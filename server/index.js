import 'dotenv/config'
import { createHmac, randomUUID, scrypt, scryptSync, timingSafeEqual } from 'node:crypto'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import express from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import { GridFSBucket, MongoClient, ObjectId } from 'mongodb'
import { z } from 'zod'

const COOKIE_NAME = 'olu_sync_session'
const SESSION_LIFETIME_SECONDS = 12 * 60 * 60
const MAX_SNAPSHOT_BYTES = 512 * 1024 * 1024
const ENCRYPTED_BACKUP_MAGIC = 'OLUBKUP1'
const loginSchema = z.object({
  username: z.string().min(1).max(100),
  password: z.string().min(1).max(1000),
}).strict()

const httpError = (status, message) => Object.assign(new Error(message), { status })
const isProduction = process.env.NODE_ENV === 'production'

function requiredEnvironment() {
  const required = ['MONGODB_URI', 'SYNC_USERNAME', 'SYNC_PASSWORD', 'SESSION_SECRET']
  const missing = required.filter((name) => !process.env[name]?.trim())
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`)
  }
  if (process.env.SYNC_PASSWORD.length < 12) {
    throw new Error('SYNC_PASSWORD must be at least 12 characters.')
  }
  if (Buffer.byteLength(process.env.SESSION_SECRET) < 32) {
    throw new Error('SESSION_SECRET must contain at least 32 bytes.')
  }
}

function parseAllowedOrigins(value = '') {
  return new Set(value.split(',').map((entry) => entry.trim()).filter(Boolean).map((entry) => {
    const url = new URL(entry)
    if (url.origin !== 'null') return url.origin
    if (!['capacitor:', 'tauri:'].includes(url.protocol) || !url.host || (url.pathname && url.pathname !== '/')) {
      throw new Error('APP_ALLOWED_ORIGINS entries must be valid app origins.')
    }
    return `${url.protocol}//${url.host}`
  }))
}

function expectedAppOrigin(request) {
  return process.env.APP_ORIGIN
    ? new URL(process.env.APP_ORIGIN).origin
    : `${request.protocol}://${request.get('host')}`
}

function derivePasswordKey(password, salt) {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) => {
      if (error) reject(error)
      else resolve(key)
    })
  })
}

function parseCookies(request) {
  const cookieHeader = request.headers.cookie
  if (!cookieHeader) return {}
  return Object.fromEntries(cookieHeader.split(';').map((part) => {
    const separator = part.indexOf('=')
    if (separator < 0) return ['', '']
    return [part.slice(0, separator).trim(), part.slice(separator + 1).trim()]
  }).filter(([name]) => name))
}

function createSessionToken(username, secret) {
  const payload = Buffer.from(JSON.stringify({
    username,
    expiresAt: Date.now() + SESSION_LIFETIME_SECONDS * 1000,
  })).toString('base64url')
  const signature = createHmac('sha256', secret).update(payload).digest('base64url')
  return `${payload}.${signature}`
}

function readSession(request, secret, allowedUsername) {
  const token = parseCookies(request)[COOKIE_NAME]
  if (!token) return null
  const [payload, signature, extra] = token.split('.')
  if (!payload || !signature || extra) return null
  const expected = createHmac('sha256', secret).update(payload).digest()
  const supplied = Buffer.from(signature, 'base64url')
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return session.username === allowedUsername && session.expiresAt > Date.now()
      ? session
      : null
  } catch {
    return null
  }
}

function setSessionCookie(response, token) {
  const attributes = [
    `${COOKIE_NAME}=${token}`,
    'HttpOnly',
    `SameSite=${isProduction ? 'None' : 'Lax'}`,
    'Path=/api',
    `Max-Age=${SESSION_LIFETIME_SECONDS}`,
  ]
  if (isProduction) attributes.push('Secure')
  response.setHeader('Set-Cookie', attributes.join('; '))
}

function clearSessionCookie(response) {
  const attributes = [`${COOKIE_NAME}=`, 'HttpOnly', `SameSite=${isProduction ? 'None' : 'Lax'}`, 'Path=/api', 'Max-Age=0']
  if (isProduction) attributes.push('Secure')
  response.setHeader('Set-Cookie', attributes.join('; '))
}

function allowNativeOrigins(allowedOrigins) {
  return (request, response, next) => {
    const origin = request.get('origin')
    const trusted = origin && (origin === expectedAppOrigin(request) || allowedOrigins.has(origin))
    if (trusted) {
      response.setHeader('Access-Control-Allow-Origin', origin)
      response.setHeader('Access-Control-Allow-Credentials', 'true')
      response.vary('Origin')
    }
    if (request.method === 'OPTIONS') {
      if (!trusted) {
        response.status(403).json({ error: 'This request must come from an allowed app origin.' })
        return
      }
      response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS')
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type, If-Match, If-None-Match')
      response.setHeader('Access-Control-Max-Age', '600')
      response.status(204).end()
      return
    }
    next()
  }
}

function requireSameOrigin(request, response, next, allowedOrigins) {
  const origin = request.get('origin')
  const fetchSite = request.get('sec-fetch-site')
  const trustedNativeOrigin = origin && allowedOrigins.has(origin)
  if ((origin !== expectedAppOrigin(request) && !trustedNativeOrigin)
    || (fetchSite && fetchSite !== 'same-origin' && !trustedNativeOrigin)) {
    response.status(403).json({ error: 'This request must come from the app origin.' })
    return
  }
  next()
}

function sessionMiddleware(secret, username) {
  return (request, response, next) => {
    const session = readSession(request, secret, username)
    if (!session) {
      response.status(401).json({ error: 'Sign in to use cloud sync.' })
      return
    }
    request.syncUsername = session.username
    next()
  }
}

async function main() {
  requiredEnvironment()
  const allowedOrigins = parseAllowedOrigins(process.env.APP_ALLOWED_ORIGINS)
  if (process.env.APP_ORIGIN) {
    const appOrigin = new URL(process.env.APP_ORIGIN)
    if (!['http:', 'https:'].includes(appOrigin.protocol)) {
      throw new Error('APP_ORIGIN must use HTTP or HTTPS.')
    }
  }
  const {
    MONGODB_URI,
    SYNC_USERNAME,
    SYNC_PASSWORD,
    SESSION_SECRET,
  } = process.env
  const passwordSalt = createHmac('sha256', SESSION_SECRET).update(`sync-login:${SYNC_USERNAME}`).digest()
  const expectedPasswordKey = scryptSync(SYNC_PASSWORD, passwordSalt, 64)
  const mongoClient = new MongoClient(MONGODB_URI, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000,
  })
  await mongoClient.connect()
  const database = mongoClient.db()
  const snapshots = database.collection('sync_snapshots')
  const bucket = new GridFSBucket(database, { bucketName: 'sync_backups' })
  await database.collection('sync_backups.files').createIndex({ 'metadata.owner': 1 })

  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: { policy: 'require-corp' },
  }))
  app.use((request, response, next) => {
    response.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    response.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
    next()
  })
  app.use('/api', (request, response, next) => {
    response.setHeader('Cache-Control', 'no-store')
    next()
  })
  app.use('/api', allowNativeOrigins(allowedOrigins))
  app.use('/api', (request, response, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      requireSameOrigin(request, response, next, allowedOrigins)
      return
    }
    next()
  })
  app.use(express.json({ limit: '16kb' }))

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 8,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) => response.status(429).json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' }),
  })
  const uploadLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) => response.status(429).json({ error: 'Cloud upload limit reached. Try again later.' }),
  })
  const requireAuth = sessionMiddleware(SESSION_SECRET, SYNC_USERNAME)

  app.get('/api/health', (_request, response) => response.json({ status: 'ok' }))

  app.get('/api/auth/session', (request, response) => {
    const session = readSession(request, SESSION_SECRET, SYNC_USERNAME)
    response.json({ authenticated: Boolean(session), username: session?.username ?? null })
  })

  app.post('/api/auth/login', loginLimiter, async (request, response, next) => {
    const parsed = loginSchema.safeParse(request.body)
    if (!parsed.success) {
      response.status(400).json({ error: 'Enter a username and password.' })
      return
    }
    try {
      const { username, password } = parsed.data
      const receivedPasswordKey = await derivePasswordKey(password, passwordSalt)
      const expectedUsername = Buffer.from(SYNC_USERNAME)
      const receivedUsername = Buffer.from(username)
      const usernameMatches = expectedUsername.length === receivedUsername.length
        && timingSafeEqual(expectedUsername, receivedUsername)
      const passwordMatches = timingSafeEqual(expectedPasswordKey, receivedPasswordKey)
      if (!usernameMatches || !passwordMatches) {
        response.status(401).json({ error: 'The username or password is incorrect.' })
        return
      }
      setSessionCookie(response, createSessionToken(SYNC_USERNAME, SESSION_SECRET))
      response.json({ authenticated: true, username: SYNC_USERNAME })
    } catch (error) {
      next(error)
    }
  })

  app.post('/api/auth/logout', (_request, response) => {
    clearSessionCookie(response)
    response.status(204).end()
  })

  app.get('/api/sync', requireAuth, async (request, response, next) => {
    try {
      const snapshot = await snapshots.findOne({ _id: request.syncUsername })
      if (!snapshot) {
        response.json({ exists: false, revision: null, updatedAt: null, size: 0 })
        return
      }
      response.json({
        exists: true,
        revision: snapshot.revision,
        updatedAt: snapshot.updatedAt,
        size: snapshot.size,
      })
    } catch (error) {
      next(error)
    }
  })

  app.get('/api/sync/download', requireAuth, async (request, response, next) => {
    try {
      const snapshot = await snapshots.findOne({ _id: request.syncUsername })
      if (!snapshot) {
        response.status(404).json({ error: 'There is no cloud snapshot yet.' })
        return
      }
      response.setHeader('Content-Type', 'application/octet-stream')
      response.setHeader('Content-Length', snapshot.size)
      response.setHeader('Content-Disposition', 'attachment; filename="our-little-universe-cloud.olu-backup"')
      await pipeline(bucket.openDownloadStream(snapshot.fileId), response)
    } catch (error) {
      next(error)
    }
  })

  app.put('/api/sync', requireAuth, uploadLimiter, async (request, response, next) => {
    const declaredSize = Number(request.get('content-length'))
    if (Number.isFinite(declaredSize) && declaredSize > MAX_SNAPSHOT_BYTES) {
      response.status(413).json({ error: 'Cloud snapshots are limited to 512 MB.' })
      return
    }
    if (request.get('content-type')?.split(';')[0] !== 'application/octet-stream') {
      response.status(415).json({ error: 'Upload an encrypted Our Little Universe backup.' })
      return
    }

    let uploadedFileId
    try {
      const current = await snapshots.findOne({ _id: request.syncUsername })
      const ifMatch = request.get('if-match')
      const ifNoneMatch = request.get('if-none-match')
      if ((current && ifMatch !== current.revision) || (!current && ifNoneMatch !== '*')) {
        response.status(409).json({
          error: 'The cloud snapshot changed. Refresh its status before uploading again.',
          revision: current?.revision ?? null,
        })
        return
      }

      uploadedFileId = new ObjectId()
      let totalBytes = 0
      let prefix = Buffer.alloc(0)
      const validator = new Transform({
        transform(chunk, _encoding, callback) {
          totalBytes += chunk.length
          if (totalBytes > MAX_SNAPSHOT_BYTES) {
            callback(httpError(413, 'Cloud snapshots are limited to 512 MB.'))
            return
          }
          if (prefix.length < ENCRYPTED_BACKUP_MAGIC.length) {
            prefix = Buffer.concat([
              prefix,
              chunk.subarray(0, ENCRYPTED_BACKUP_MAGIC.length - prefix.length),
            ])
          }
          if (prefix.length === ENCRYPTED_BACKUP_MAGIC.length && prefix.toString('ascii') !== ENCRYPTED_BACKUP_MAGIC) {
            callback(httpError(400, 'Only encrypted backup files can be stored in cloud sync.'))
            return
          }
          callback(null, chunk)
        },
        flush(callback) {
          if (prefix.length !== ENCRYPTED_BACKUP_MAGIC.length || prefix.toString('ascii') !== ENCRYPTED_BACKUP_MAGIC) {
            callback(httpError(400, 'The upload is not a valid encrypted backup file.'))
            return
          }
          callback()
        },
      })
      const uploadStream = bucket.openUploadStreamWithId(
        uploadedFileId,
        'cloud-sync.olu-backup',
        { metadata: { owner: request.syncUsername, encrypted: true } },
      )
      await pipeline(request, validator, uploadStream)

      const revision = randomUUID()
      const updatedAt = new Date()
      const replacement = {
        _id: request.syncUsername,
        fileId: uploadedFileId,
        revision,
        updatedAt,
        size: totalBytes,
      }
      if (current) {
        const result = await snapshots.replaceOne(
          { _id: request.syncUsername, revision: current.revision },
          replacement,
        )
        if (result.modifiedCount !== 1) {
          await bucket.delete(uploadedFileId)
          response.status(409).json({
            error: 'The cloud snapshot changed while this upload was finishing. Refresh its status and try again.',
          })
          return
        }
      } else {
        try {
          await snapshots.insertOne(replacement)
        } catch (error) {
          if (error?.code === 11000) {
            await bucket.delete(uploadedFileId)
            response.status(409).json({
              error: 'A cloud snapshot was created on another device. Refresh its status before uploading again.',
            })
            return
          }
          throw error
        }
      }
      if (current) {
        try {
          await bucket.delete(current.fileId)
        } catch (error) {
          console.error('An old cloud snapshot could not be removed.', error)
        }
      }
      response.status(201).json({ revision, updatedAt, size: totalBytes })
    } catch (error) {
      if (uploadedFileId) {
        try {
          await bucket.delete(uploadedFileId)
        } catch (cleanupError) {
          console.error('A failed cloud upload could not be cleaned up.', cleanupError)
        }
      }
      next(error)
    }
  })

  app.use('/api', (_request, response) => response.status(404).json({ error: 'API route not found.' }))

  const distPath = fileURLToPath(new URL('../dist', import.meta.url))
  app.use(express.static(distPath, { index: false, maxAge: isProduction ? '1h' : 0 }))
  app.get(/.*/, (_request, response, next) => {
    response.sendFile(fileURLToPath(new URL('../dist/index.html', import.meta.url)), (error) => {
      if (error) next(error)
    })
  })

  app.use((error, request, response, _next) => {
    const status = Number.isInteger(error.status) ? error.status : 500
    console.error('Request failed.', { method: request.method, path: request.path, status, error })
    if (response.headersSent) return
    response.status(status).json({
      error: status < 500 ? error.message : 'The server could not complete this request.',
    })
  })

  const port = Number(process.env.PORT ?? 3001)
  const server = app.listen(port, () => {
    console.info(`Our Little Universe server is listening on port ${port}.`)
  })

  const shutdown = async () => {
    server.close()
    await mongoClient.close()
  }
  process.once('SIGINT', () => void shutdown())
  process.once('SIGTERM', () => void shutdown())
}

main().catch((error) => {
  console.error('The sync server could not start.', error)
  process.exitCode = 1
})
