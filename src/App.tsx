import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { openDB, type DBSchema } from 'idb'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  BookHeart,
  CalendarDays,
  Camera,
  Check,
  Clock3,
  Download,
  Eye,
  EyeOff,
  Film,
  Heart,
  ImagePlus,
  LockKeyhole,
  Menu,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Printer,
  Search,
  Sparkles,
  Stars,
  Trash2,
  Upload,
  UnlockKeyhole,
  Volume2,
  X,
} from 'lucide-react'
import { FFmpeg } from '@ffmpeg/ffmpeg'
import coreURL from '@ffmpeg/core?url'
import wasmURL from '@ffmpeg/core/wasm?url'
import JSZip from 'jszip'
import { z } from 'zod'
import './App.css'

type MediaKind = 'image' | 'video' | 'audio'
type VisualMediaItem = MediaItem & { kind: 'image' | 'video' }
type MovieAspectRatio = 'auto' | '16:9' | '9:16' | '1:1'
type MovieStyle = 'cinematic' | 'soft' | 'midnight' | 'minimal'
type MovieTransition = 'crossfade' | 'cut'
type ColorTheme = 'space' | 'rose' | 'lavender' | 'ocean'
type GallerySort = 'newest' | 'oldest' | 'title' | 'favorites'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

type MediaItem = {
  id: string
  title: string
  caption: string
  date: string
  album: string
  kind: MediaKind
  mime: string
  favorite: boolean
}

type StoryEntry = {
  id: string
  title: string
  date: string
  description: string
  mediaIds: string[]
}

type StoryDraft = Pick<StoryEntry, 'title' | 'date' | 'description' | 'mediaIds'>

type ScrapbookPage = {
  id: string
  title: string
  date: string
  note: string
  mediaIds: string[]
}

type OpenWhenCard = {
  id: string
  title: string
  message: string
}

type CelebrationDate = {
  id: string
  title: string
  date: string
}

type SiteContent = {
  timeline: StoryEntry[]
  letter: string
  reasons: string[]
  specialTitle: string
  specialDescription: string
  openWhen: OpenWhenCard[]
  scrapbookPages: ScrapbookPage[]
  celebrationDates: CelebrationDate[]
  surpriseTitle: string
  surpriseMessage: string
  theme: ColorTheme
}

const mediaItemSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  caption: z.string(),
  date: z.string(),
  album: z.string(),
  kind: z.enum(['image', 'video', 'audio']),
  mime: z.string(),
  favorite: z.boolean(),
})

const storyEntrySchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  date: z.string(),
  description: z.string(),
  mediaIds: z.array(z.string()).default([]),
})

const scrapbookPageSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  date: z.string(),
  note: z.string(),
  mediaIds: z.array(z.string()),
})

const celebrationDateSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

const siteContentSchema = z.object({
  timeline: z.array(storyEntrySchema),
  letter: z.string(),
  reasons: z.array(z.string()),
  specialTitle: z.string(),
  specialDescription: z.string(),
  openWhen: z.array(z.object({ id: z.string().min(1), title: z.string(), message: z.string() })),
  scrapbookPages: z.array(scrapbookPageSchema).default([]),
  celebrationDates: z.array(celebrationDateSchema).default([]),
  surpriseTitle: z.string().default('A little surprise for you'),
  surpriseMessage: z.string().default(''),
  theme: z.enum(['space', 'rose', 'lavender', 'ocean']).default('space'),
})

const backupManifestSchema = z.object({
  format: z.literal('our-little-universe-backup'),
  version: z.literal(1),
  content: siteContentSchema,
  media: z.array(z.object({ item: mediaItemSchema, path: z.string().min(1) })),
})

interface UniverseDB extends DBSchema {
  content: {
    key: string
    value: SiteContent
  }
  media: {
    key: string
    value: { item: MediaItem; blob: Blob }
  }
}

const dbPromise = openDB<UniverseDB>('our-little-universe', 1, {
  upgrade(db) {
    db.createObjectStore('content')
    db.createObjectStore('media')
  },
})

const START_DATE = '2026-08-16T00:00:00'
const ENCRYPTED_BACKUP_MAGIC = 'OLUBKUP1'
let clockSnapshot = Date.now()
let clockInterval: number | undefined
const clockListeners = new Set<() => void>()
const subscribeToClock = (listener: () => void) => {
  clockListeners.add(listener)
  if (clockInterval === undefined) {
    clockInterval = window.setInterval(() => {
      clockSnapshot = Date.now()
      clockListeners.forEach((notify) => notify())
    }, 1000)
  }
  return () => {
    clockListeners.delete(listener)
    if (clockListeners.size === 0 && clockInterval !== undefined) {
      window.clearInterval(clockInterval)
      clockInterval = undefined
    }
  }
}
const getClockSnapshot = () => clockSnapshot
const NAV_ITEMS = [
  ['Home', 'home'],
  ['Our story', 'story'],
  ['Memories', 'memories'],
  ['Scrapbook', 'scrapbook'],
  ['Our movie', 'movie'],
  ['Letters', 'letters'],
  ['Playlist', 'playlist'],
] as const

const initialContent: SiteContent = {
  timeline: [
    {
      id: 'beginning',
      title: 'The beginning',
      date: 'A conversation on LinkedIn',
      description:
        'Some stories begin in unexpected places. Ours began with a work-related conversation on LinkedIn. It was just a conversation at first, but sometimes the most beautiful stories begin with the smallest things.',
      mediaIds: [],
    },
    {
      id: 'special-date',
      title: 'Our special date',
      date: '25 June 2026',
      description: 'A date to give your own meaning to.',
      mediaIds: [],
    },
    {
      id: 'relationship',
      title: 'Our relationship',
      date: '16 August 2026',
      description: 'The day our little universe officially became ours.',
      mediaIds: [],
    },
  ],
  letter:
    'To my Anii😚💌,\n\nThis little space is for the moments, memories, and words we want to keep close. Add your own letter here whenever you are ready.\n\nAlways yours,\n😣✨',
  reasons: [
    'The way you smile.',
    'The little things you do.',
    'The way spending time with you feels.',
    'The memories we create.',
    'The way ordinary days feel special.',
  ],
  specialTitle: 'Our special date',
  specialDescription: 'Add the story behind 25 June 2026 when you are ready.',
  openWhen: [
    {
      id: 'miss-me',
      title: 'Open when you miss me 🥺',
      message: "Hey Anii,\n\nIf you're reading this, I guess you’re missing me right now. I wish I could be there beside you, hold your hand and remind you that you're never far from my heart. Distance doesn't change how much someone means to you. Even when we're not together, a part of me is always with you.\n\nClose your eyes and imagine a big hug from me. I hope it makes you smile.\n\nI miss you too, more than words can explain. ❤️",
    },
    {
      id: 'sad',
      title: "Open when you're sad 🫂",
      message: "Hey Anii,\n\nI don't know what's making you sad right now, but I wish I could take away everything that's hurting you. Please remember that it's okay not to be okay. You don't have to be strong every single day.\n\nTake your time, cry if you need to, and never feel that you have to face everything alone. Better days are coming, I promise.\n\nYou deserve happiness, and I'll always wish to see you smiling. ❤️",
    },
    {
      id: 'happy',
      title: "Open when you're happy 🥰",
      message: "Hey Anii,\n\nI hope you're smiling so beautifully right now! I wish I could see your happiness and celebrate this moment with you.\n\nNever let the little things stop you from enjoying life. Keep smiling, keep dreaming, and keep being the wonderful person you are.\n\nYour happiness makes my heart happy too.\n\nMay you always have a thousand reasons to smile. ❤️",
    },
    {
      id: 'hug',
      title: 'Open when you need a hug 🤗',
      message: "Hey Anii,\n\nImagine me standing right in front of you, opening my arms and giving you the warmest, longest hug ever.\n\nNo questions, no explanations, no words needed. Just a hug that says everything will be okay.\n\nSometimes a hug can express what thousands of words cannot.\n\nHere's a tight virtual hug. Hold it as long as you need. ❤️",
    },
    {
      id: 'alone',
      title: 'Open when you feel alone 🌙',
      message: "Dear Anii,\n\nEven if the world feels distant and nobody seems to understand you, please remember that you matter. You are important, you are loved, and your presence makes a difference.\n\nDon't ever think that you're alone or that your feelings don't matter. You deserve people who listen, understand and care for you.\n\nWhenever you feel alone, read this again and remember that someone is wishing you the very best.\n\nYou are never less special than you think. ❤️",
    },
    {
      id: 'sleep',
      title: "Open when you can't sleep 🌌",
      message: "Hey Anii,\n\nStill awake? I wish I could sit beside you and talk about all the random things until you finally fall asleep.\n\nFor now, take a deep breath, relax your mind, and let go of everything worrying you. Tomorrow is a new day, with new possibilities and new reasons to smile.\n\nDon't overthink everything tonight. You deserve a peaceful sleep.\n\nGood night, Anii. Sending you the sweetest dreams and a warm hug. ❤️",
    },
    { id: 'angry', title: "Open when you're angry with me", message: '' },
    { id: 'smile', title: 'Open when you need a smile', message: '' },
    { id: 'anniversary', title: 'Open on our anniversary', message: '' },
  ],
  scrapbookPages: [],
  celebrationDates: [],
  surpriseTitle: 'A little surprise for you',
  surpriseMessage: '',
  theme: 'space',
}

const daysUntilAnnualDate = (date: string, from: Date) => {
  const [, month, day] = date.split('-').map(Number)
  if (!month || !day) return null
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const next = new Date(from.getFullYear(), month - 1, day)
  if (next < today) next.setFullYear(next.getFullYear() + 1)
  return Math.round((next.getTime() - today.getTime()) / 86400000)
}

const copyToArrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  return buffer
}

const deriveBackupKey = async (password: string, salt: Uint8Array) => {
  const material = await crypto.subtle.importKey('raw', copyToArrayBuffer(new TextEncoder().encode(password)), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: copyToArrayBuffer(salt), iterations: 310000, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

const encryptBackup = async (archive: Blob, password: string) => {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveBackupKey(password, salt)
  const encrypted = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: copyToArrayBuffer(iv) },
    key,
    await archive.arrayBuffer(),
  ))
  const output = new Uint8Array(ENCRYPTED_BACKUP_MAGIC.length + salt.length + iv.length + encrypted.length)
  output.set(new TextEncoder().encode(ENCRYPTED_BACKUP_MAGIC), 0)
  output.set(salt, ENCRYPTED_BACKUP_MAGIC.length)
  output.set(iv, ENCRYPTED_BACKUP_MAGIC.length + salt.length)
  output.set(encrypted, ENCRYPTED_BACKUP_MAGIC.length + salt.length + iv.length)
  return new Blob([output], { type: 'application/octet-stream' })
}

const decryptBackup = async (file: File, password: string) => {
  const input = new Uint8Array(await file.arrayBuffer())
  const headerLength = ENCRYPTED_BACKUP_MAGIC.length + 16 + 12
  const header = new TextDecoder().decode(input.subarray(0, ENCRYPTED_BACKUP_MAGIC.length))
  if (header !== ENCRYPTED_BACKUP_MAGIC || input.length <= headerLength) {
    throw new Error('This is not a valid encrypted backup file.')
  }
  const saltStart = ENCRYPTED_BACKUP_MAGIC.length
  const ivStart = saltStart + 16
  const key = await deriveBackupKey(password, input.subarray(saltStart, ivStart))
  try {
    const archive = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: copyToArrayBuffer(input.subarray(ivStart, headerLength)) },
      key,
      copyToArrayBuffer(input.subarray(headerLength)),
    )
    return new Blob([archive], { type: 'application/zip' })
  } catch {
    throw new Error('The password is incorrect or this backup has been damaged.')
  }
}

const formatDuration = (milliseconds: number) => {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000))
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return { days, hours, minutes, seconds }
}

const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

function StoryMediaPicker({
  items,
  objectURLs,
  selectedIds,
  onToggle,
}: {
  items: MediaItem[]
  objectURLs: Record<string, string>
  selectedIds: string[]
  onToggle: (id: string) => void
}) {
  return (
    <div className="story-media-picker">
      <span>Attach photos or videos from Memories</span>
      {items.length ? <div className="story-media-options">
        {items.map((item) => {
          const selected = selectedIds.includes(item.id)
          return <button
            type="button"
            className={selected ? 'story-media-option selected' : 'story-media-option'}
            key={item.id}
            aria-pressed={selected}
            onClick={() => onToggle(item.id)}
            title={item.title}
          >
            {item.kind === 'image' ? <img src={objectURLs[item.id]} alt="" /> : <video src={objectURLs[item.id]} muted preload="metadata" />}
            <span>{item.title}</span>
            {selected && <Check size={13} />}
          </button>
        })}
      </div> : <p className="story-media-empty">Add photos or videos in Memories first.</p>}
    </div>
  )
}

const createMovieCard = async (text: string, width: number, height: number, caption = false) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Your browser could not prepare movie text overlays.')

  if (caption) {
    const gradient = context.createLinearGradient(0, height * 0.66, 0, height)
    gradient.addColorStop(0, 'rgba(0,0,0,0)')
    gradient.addColorStop(1, 'rgba(0,0,0,0.82)')
    context.fillStyle = gradient
    context.fillRect(0, 0, width, height)
    context.fillStyle = '#fff7fb'
    context.textAlign = 'center'
    context.font = `${Math.round(width * 0.035)}px Georgia, serif`
    const words = text.split(/\s+/)
    const lines: string[] = []
    let line = ''
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word
      if (context.measureText(candidate).width > width * 0.82 && line) {
        lines.push(line)
        line = word
      } else {
        line = candidate
      }
    }
    if (line) lines.push(line)
    const lineHeight = width * 0.043
    const firstLineY = height - Math.round(height * 0.055) - ((lines.length - 1) * lineHeight)
    lines.forEach((value, index) => context.fillText(value, width / 2, firstLineY + index * lineHeight, width * 0.84))
  } else {
    const glow = context.createRadialGradient(width * 0.5, height * 0.45, 0, width * 0.5, height * 0.45, width * 0.72)
    glow.addColorStop(0, 'rgba(105, 65, 92, 0.32)')
    glow.addColorStop(1, '#080808')
    context.fillStyle = glow
    context.fillRect(0, 0, width, height)
    context.fillStyle = 'rgba(243, 182, 206, 0.75)'
    context.font = `${Math.round(width * 0.022)}px sans-serif`
    context.textAlign = 'center'
    context.fillText('OUR LITTLE UNIVERSE', width / 2, height * 0.39)
    context.fillStyle = '#fff7fb'
    context.font = `${Math.round(width * 0.045)}px Georgia, serif`
    const words = text.split(/\s+/)
    const lines: string[] = []
    let line = ''
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word
      if (context.measureText(candidate).width > width * 0.78 && line) {
        lines.push(line)
        line = word
      } else {
        line = candidate
      }
    }
    if (line) lines.push(line)
    const lineHeight = width * 0.057
    const startY = height * 0.53 - ((lines.length - 1) * lineHeight) / 2
    lines.forEach((value, index) => context.fillText(value, width / 2, startY + index * lineHeight, width * 0.82))
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not prepare a movie text overlay.')), 'image/png')
  })
}

const getMediaDimensions = (blob: Blob, kind: VisualMediaItem['kind']) =>
  new Promise<{ width: number; height: number }>((resolve, reject) => {
    if (kind === 'image') {
      createImageBitmap(blob).then((bitmap) => {
        const dimensions = { width: bitmap.width, height: bitmap.height }
        bitmap.close()
        resolve(dimensions)
      }).catch(() => reject(new Error('Could not read the dimensions of one of the selected photos.')))
      return
    }

    const url = URL.createObjectURL(blob)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url)
      resolve({ width: video.videoWidth, height: video.videoHeight })
    }
    video.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read the dimensions of one of the selected videos.'))
    }
    video.src = url
  })

function App() {
  const [entered, setEntered] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const now = useSyncExternalStore(subscribeToClock, getClockSnapshot, getClockSnapshot)
  const [content, setContent] = useState(initialContent)
  const [contentLoaded, setContentLoaded] = useState(false)
  const [media, setMedia] = useState<MediaItem[]>([])
  const [objectURLs, setObjectURLs] = useState<Record<string, string>>({})
  const [activeMedia, setActiveMedia] = useState<string | null>(null)
  const [editingStory, setEditingStory] = useState(false)
  const [editingStoryId, setEditingStoryId] = useState<string | null>(null)
  const [storyDraft, setStoryDraft] = useState<StoryDraft>({ title: '', date: '', description: '', mediaIds: [] })
  const [albumFilter, setAlbumFilter] = useState('All memories')
  const [mediaSearch, setMediaSearch] = useState('')
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'all' | 'image' | 'video'>('all')
  const [mediaSort, setMediaSort] = useState<GallerySort>('newest')
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)
  const [appInstalled, setAppInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches)
  const [celebrationDraft, setCelebrationDraft] = useState({ title: '', date: '' })
  const [selectedForMovie, setSelectedForMovie] = useState<string[]>([])
  const [movieMusicId, setMovieMusicId] = useState('')
  const [movieDuration, setMovieDuration] = useState(30)
  const [movieAspectRatio, setMovieAspectRatio] = useState<MovieAspectRatio>('auto')
  const [resolvedMovieFormat, setResolvedMovieFormat] = useState('')
  const [movieStyle, setMovieStyle] = useState<MovieStyle>('cinematic')
  const [movieTransition, setMovieTransition] = useState<MovieTransition>('crossfade')
  const [movieIntroText, setMovieIntroText] = useState('Every little moment with you became a memory worth keeping.')
  const [movieOutroText, setMovieOutroText] = useState('To my Anii😚💌, thank you for being part of my little universe.')
  const [movieIntroEnabled, setMovieIntroEnabled] = useState(true)
  const [movieOutroEnabled, setMovieOutroEnabled] = useState(true)
  const [movieMusicVolume, setMovieMusicVolume] = useState(0.7)
  const [rendering, setRendering] = useState(false)
  const [renderProgress, setRenderProgress] = useState(0)
  const [renderStatus, setRenderStatus] = useState('')
  const [movieURL, setMovieURL] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [openReasonCount, setOpenReasonCount] = useState(1)
  const [openCardId, setOpenCardId] = useState<string | null>(null)
  const [editingOpenCardId, setEditingOpenCardId] = useState<string | null>(null)
  const [musicId, setMusicId] = useState<string | null>(null)
  const [musicPlaying, setMusicPlaying] = useState(false)
  const [musicVolume, setMusicVolume] = useState(0.7)
  const [recordingVoice, setRecordingVoice] = useState(false)
  const [backupBusy, setBackupBusy] = useState(false)
  const [backupStatus, setBackupStatus] = useState('')
  const [backupDialog, setBackupDialog] = useState<'encrypt' | 'decrypt' | null>(null)
  const [backupDialogFile, setBackupDialogFile] = useState<File | null>(null)
  const [backupPassword, setBackupPassword] = useState('')
  const [backupPasswordConfirm, setBackupPasswordConfirm] = useState('')
  const [backupDialogError, setBackupDialogError] = useState('')
  const [surpriseRevealed, setSurpriseRevealed] = useState(false)
  const [editingSurprise, setEditingSurprise] = useState(false)
  const uploadRef = useRef<HTMLInputElement>(null)
  const movieAudioRef = useRef<HTMLInputElement>(null)
  const backupInputRef = useRef<HTMLInputElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const objectURLsRef = useRef<Record<string, string>>({})
  const movieURLRef = useRef<string | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)

  const activeItem = media.find((item) => item.id === activeMedia)
  const galleryItems = media.filter((item) => item.kind !== 'audio')
  const todayDate = localDateKey(new Date(now))
  const todayLabel = new Date(now).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
  const onThisDayMemories = galleryItems
    .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.date.slice(5) === todayDate.slice(5) && item.date < todayDate)
    .sort((first, second) => second.date.localeCompare(first.date))
    .slice(0, 3)
  const musicItems = media.filter((item) => item.kind === 'audio' && item.album !== 'Voice Memories')
  const voiceItems = media.filter((item) => item.kind === 'audio' && item.album === 'Voice Memories')
  const normalizedSearch = mediaSearch.trim().toLocaleLowerCase()
  const filteredGallery = galleryItems.filter((item) => {
    const matchesAlbum = albumFilter === 'All memories'
      || (albumFilter === 'Favourite moments' ? item.favorite : item.album === albumFilter)
    const matchesType = mediaTypeFilter === 'all' || item.kind === mediaTypeFilter
    const matchesSearch = !normalizedSearch
      || `${item.title} ${item.caption} ${item.album} ${item.date}`.toLocaleLowerCase().includes(normalizedSearch)
    return matchesAlbum && matchesType && matchesSearch
  }).sort((first, second) => {
    if (mediaSort === 'title') return first.title.localeCompare(second.title, undefined, { sensitivity: 'base' })
    if (mediaSort === 'favorites') {
      return Number(second.favorite) - Number(first.favorite) || second.date.localeCompare(first.date)
    }
    return mediaSort === 'newest'
      ? second.date.localeCompare(first.date) || first.title.localeCompare(second.title)
      : first.date.localeCompare(second.date) || first.title.localeCompare(second.title)
  })
  const albums = ['All memories', 'Favourite moments', ...new Set(galleryItems.map((item) => item.album))]

  useEffect(() => {
    const onInstallPrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as InstallPromptEvent)
    }
    const onInstalled = () => {
      setAppInstalled(true)
      setInstallPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', onInstallPrompt)
    window.addEventListener('appinstalled', onInstalled)
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
        console.error('The offline app shell could not be registered.', error)
      })
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  useEffect(() => {
    let active = true
    const load = async () => {
      const db = await dbPromise
      const savedContent = await db.get('content', 'site')
      const savedMedia = await db.getAll('media')
      if (!active) return
      if (savedContent) {
        const savedOpenWhen = savedContent.openWhen ?? []
        const openWhen = [
          ...initialContent.openWhen.map((defaultCard) => {
            const savedCard = savedOpenWhen.find((card) => card.id === defaultCard.id)
            return typeof savedCard?.message === 'string' && savedCard.message.trim() ? savedCard : defaultCard
          }),
          ...savedOpenWhen.filter((card) => !initialContent.openWhen.some((defaultCard) => defaultCard.id === card.id)),
        ]
        setContent({
          ...initialContent,
          ...savedContent,
          timeline: (savedContent.timeline ?? initialContent.timeline).map((entry) => ({
            ...entry,
            mediaIds: entry.mediaIds ?? [],
          })),
          openWhen,
          scrapbookPages: savedContent.scrapbookPages ?? [],
          celebrationDates: savedContent.celebrationDates ?? [],
          surpriseTitle: savedContent.surpriseTitle ?? initialContent.surpriseTitle,
          surpriseMessage: savedContent.surpriseMessage ?? '',
          theme: savedContent.theme ?? initialContent.theme,
        })
      }
      setMedia(savedMedia.map(({ item }) => item))
      const urls: Record<string, string> = {}
      savedMedia.forEach(({ item, blob }) => {
        urls[item.id] = URL.createObjectURL(blob)
      })
      objectURLsRef.current = urls
      setObjectURLs(urls)
      setContentLoaded(true)
    }
    load().catch(() => setErrorMessage('Your browser could not open local memory storage.'))
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!contentLoaded) return
    dbPromise.then((db) => db.put('content', content, 'site')).catch(() => {
      setErrorMessage('Changes could not be saved in this browser.')
    })
  }, [content, contentLoaded])

  useEffect(() => () => {
    Object.values(objectURLsRef.current).forEach((url) => URL.revokeObjectURL(url))
    if (movieURLRef.current) URL.revokeObjectURL(movieURLRef.current)
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const src = musicId ? objectURLs[musicId] : undefined
    if (audio.src !== src) audio.src = src ?? ''
    audio.volume = musicVolume
    if (musicPlaying && src) void audio.play().catch(() => setMusicPlaying(false))
    else audio.pause()
  }, [musicId, musicPlaying, musicVolume, objectURLs])

  const start = new Date(START_DATE).getTime()
  const countdown = formatDuration(Math.abs(now - start))
  const isBeforeStart = now < start
  const elapsedLabel = isBeforeStart ? 'until our beginning' : 'of our little universe'

  const saveMediaBlob = async (item: MediaItem, blob: Blob) => {
    const db = await dbPromise
    await db.put('media', { item, blob }, item.id)
    const url = URL.createObjectURL(blob)
    objectURLsRef.current[item.id] = url
    setObjectURLs((current) => ({ ...current, [item.id]: url }))
    setMedia((current) => [item, ...current])
  }

  const downloadBackup = async (password?: string) => {
    setBackupBusy(true)
    setBackupStatus('Preparing your backup…')
    setErrorMessage('')
    try {
      if (password && !crypto.subtle) throw new Error('Encrypted backups require a secure browser context such as localhost or HTTPS.')
      const db = await dbPromise
      const [savedContent, savedMedia] = await Promise.all([
        db.get('content', 'site'),
        db.getAll('media'),
      ])
      const zip = new JSZip()
      const mediaManifest = savedMedia.map(({ item, blob }) => {
        const extension = item.mime.split('/')[1]?.split(';')[0]?.replace(/[^a-zA-Z0-9]/g, '') || 'bin'
        const path = `media/${item.id}.${extension}`
        zip.file(path, blob, { binary: true, compression: 'STORE' })
        return { item, path }
      })
      const backupContent = savedContent ?? content
      zip.file('backup.json', JSON.stringify({
        format: 'our-little-universe-backup',
        version: 1,
        content: {
          ...initialContent,
          ...backupContent,
          timeline: backupContent.timeline.map((entry) => ({
            ...entry,
            mediaIds: entry.mediaIds ?? [],
          })),
          scrapbookPages: savedContent?.scrapbookPages ?? content.scrapbookPages,
        },
        media: mediaManifest,
      }))
      const archive = await zip.generateAsync({ type: 'blob', compression: 'STORE' })
      const backupBlob = password ? await encryptBackup(archive, password) : archive
      const url = URL.createObjectURL(backupBlob)
      const link = document.createElement('a')
      link.href = url
      link.download = `our-little-universe-backup-${new Date().toISOString().slice(0, 10)}.${password ? 'olu-backup' : 'zip'}`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30000)
      setBackupStatus(`Backup ready · ${savedMedia.length} media files`)
    } catch (error) {
      setBackupStatus('')
      setErrorMessage(error instanceof Error ? `Backup failed: ${error.message}` : 'Backup failed. Please try again.')
    } finally {
      setBackupBusy(false)
    }
  }

  const restoreBackup = async (file: File, password?: string) => {
    setBackupBusy(true)
    setBackupStatus('Checking backup file…')
    setErrorMessage('')
    try {
      if (file.size > 512 * 1024 * 1024) throw new Error('Backup file must be smaller than 512 MB.')
      const header = new TextDecoder().decode(new Uint8Array(await file.slice(0, ENCRYPTED_BACKUP_MAGIC.length).arrayBuffer()))
      const encrypted = header === ENCRYPTED_BACKUP_MAGIC
      if (encrypted && !password) throw new Error('Enter the password used to encrypt this backup.')
      if (encrypted && !crypto.subtle) throw new Error('Encrypted backups require a secure browser context such as localhost or HTTPS.')
      const archiveFile = encrypted ? await decryptBackup(file, password ?? '') : file
      const zip = await JSZip.loadAsync(archiveFile)
      const manifestFile = zip.file('backup.json')
      if (!manifestFile) throw new Error('This ZIP does not contain an Our Little Universe backup.')
      let rawManifest: unknown
      try {
        rawManifest = JSON.parse(await manifestFile.async('string'))
      } catch {
        throw new Error('The backup manifest is not valid JSON.')
      }
      const parsed = backupManifestSchema.safeParse(rawManifest)
      if (!parsed.success) throw new Error('The backup format is invalid or unsupported.')
      const manifest = parsed.data
      const mediaIds = new Set<string>()
      const mediaPaths = new Set<string>()
      for (const record of manifest.media) {
        if (mediaIds.has(record.item.id)) throw new Error('The backup contains duplicate media IDs.')
        if (mediaPaths.has(record.path) || !record.path.startsWith('media/') || record.path.includes('..')) {
          throw new Error('The backup contains an invalid media path.')
        }
        mediaIds.add(record.item.id)
        mediaPaths.add(record.path)
        if (!zip.file(record.path)) throw new Error(`The backup is missing ${record.item.title}.`)
      }
      const visualMediaIds = new Set(manifest.media.filter(({ item }) => item.kind !== 'audio').map(({ item }) => item.id))
      if (manifest.content.timeline.some((entry) => entry.mediaIds.some((id) => !visualMediaIds.has(id)))) {
        throw new Error('A timeline chapter refers to media that is missing or is not a photo/video.')
      }
      if (manifest.content.scrapbookPages.some((page) => page.mediaIds.some((id) => !visualMediaIds.has(id)))) {
        throw new Error('A scrapbook page refers to media that is missing or is not a photo/video.')
      }
      const entries = await Promise.all(manifest.media.map(async ({ item, path }) => {
        const zipEntry = zip.file(path)
        if (!zipEntry) throw new Error(`The backup is missing ${item.title}.`)
        const blob = await zipEntry.async('blob')
        return { item, blob: blob.slice(0, blob.size, item.mime) }
      }))
      if (!window.confirm(`Restore ${entries.length} media files and saved content? This replaces the data currently stored in this browser.`)) {
        setBackupStatus('Restore cancelled.')
        return
      }
      const db = await dbPromise
      const transaction = db.transaction(['content', 'media'], 'readwrite')
      await Promise.all([
        transaction.objectStore('content').put(manifest.content, 'site'),
        transaction.objectStore('media').clear(),
      ])
      await Promise.all(entries.map(({ item, blob }) => transaction.objectStore('media').put({ item, blob }, item.id)))
      await transaction.done
      Object.values(objectURLsRef.current).forEach((url) => URL.revokeObjectURL(url))
      const nextURLs: Record<string, string> = {}
      entries.forEach(({ item, blob }) => {
        nextURLs[item.id] = URL.createObjectURL(blob)
      })
      objectURLsRef.current = nextURLs
      setObjectURLs(nextURLs)
      setContent(manifest.content)
      setMedia(entries.map(({ item }) => item))
      setSelectedForMovie([])
      setActiveMedia(null)
      setMusicId(null)
      setMusicPlaying(false)
      setBackupStatus(`Restore complete · ${entries.length} media files`)
    } catch (error) {
      setBackupStatus('')
      setErrorMessage(error instanceof Error ? `Restore failed: ${error.message}` : 'Restore failed. Please check the ZIP and try again.')
    } finally {
      setBackupBusy(false)
    }
  }

  const handleBackupFile = async (file: File) => {
    const header = new TextDecoder().decode(new Uint8Array(await file.slice(0, ENCRYPTED_BACKUP_MAGIC.length).arrayBuffer()))
    if (header === ENCRYPTED_BACKUP_MAGIC) {
      setBackupDialogFile(file)
      setBackupPassword('')
      setBackupPasswordConfirm('')
      setBackupDialogError('')
      setBackupDialog('decrypt')
    } else {
      void restoreBackup(file)
    }
  }

  const closeBackupDialog = () => {
    setBackupDialog(null)
    setBackupDialogFile(null)
    setBackupPassword('')
    setBackupPasswordConfirm('')
    setBackupDialogError('')
  }

  const submitBackupDialog = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (backupDialog === 'encrypt') {
      if (backupPassword.length < 8) {
        setBackupDialogError('Use at least 8 characters for the backup password.')
        return
      }
      if (backupPassword !== backupPasswordConfirm) {
        setBackupDialogError('The backup passwords do not match.')
        return
      }
      const password = backupPassword
      closeBackupDialog()
      await downloadBackup(password)
    } else if (backupDialog === 'decrypt' && backupDialogFile) {
      if (!backupPassword) {
        setBackupDialogError('Enter the password used to encrypt this backup.')
        return
      }
      const password = backupPassword
      const file = backupDialogFile
      closeBackupDialog()
      await restoreBackup(file, password)
    }
  }

  const uploadFiles = async (files: FileList | File[], onUploaded?: (id: string) => void) => {
    setErrorMessage('')
    for (const file of Array.from(files)) {
      const kind: MediaKind | null = file.type.startsWith('image/')
        ? 'image'
        : file.type.startsWith('video/')
          ? 'video'
          : file.type.startsWith('audio/')
            ? 'audio'
            : null
      if (!kind) {
        setErrorMessage(`${file.name} is not a supported image, video, or audio file.`)
        continue
      }
      if (file.size > 100 * 1024 * 1024) {
        setErrorMessage(`${file.name} is larger than the 100 MB per-file limit.`)
        continue
      }
      const item: MediaItem = {
        id: crypto.randomUUID(),
        title: file.name.replace(/\.[^.]+$/, ''),
        caption: '',
        date: new Date(file.lastModified).toISOString().slice(0, 10),
        album: kind === 'audio' ? 'Our playlist' : 'Random Moments',
        kind,
        mime: file.type,
        favorite: false,
      }
      try {
        await saveMediaBlob(item, file)
        onUploaded?.(item.id)
      } catch {
        setErrorMessage('The file could not be saved. Check available browser storage.')
      }
    }
  }

  const deleteMedia = async (id: string) => {
    const db = await dbPromise
    await db.delete('media', id)
    setMedia((current) => current.filter((item) => item.id !== id))
    setObjectURLs((current) => {
      const next = { ...current }
      if (next[id]) URL.revokeObjectURL(next[id])
      delete next[id]
      delete objectURLsRef.current[id]
      return next
    })
    setSelectedForMovie((current) => current.filter((selected) => selected !== id))
    if (musicId === id) {
      setMusicId(null)
      setMusicPlaying(false)
    }
    if (activeMedia === id) setActiveMedia(null)
    setContent((current) => ({
      ...current,
      timeline: current.timeline.map((entry) => ({
        ...entry,
        mediaIds: entry.mediaIds.filter((mediaId) => mediaId !== id),
      })),
      scrapbookPages: current.scrapbookPages.map((page) => ({
        ...page,
        mediaIds: page.mediaIds.filter((mediaId) => mediaId !== id),
      })),
    }))
  }

  const updateMedia = async (id: string, patch: Partial<MediaItem>) => {
    const item = media.find((candidate) => candidate.id === id)
    if (!item) return
    const nextItem = { ...item, ...patch }
    const db = await dbPromise
    const stored = await db.get('media', id)
    if (!stored) return
    await db.put('media', { ...stored, item: nextItem }, id)
    setMedia((current) => current.map((candidate) => candidate.id === id ? nextItem : candidate))
  }

  const addStory = () => {
    if (!storyDraft.title.trim() || !storyDraft.date.trim()) return
    setContent((current) => ({
      ...current,
      timeline: [...current.timeline, {
        ...storyDraft,
        mediaIds: storyDraft.mediaIds.filter((id) => galleryItems.some((item) => item.id === id)),
        title: storyDraft.title.trim(),
        date: storyDraft.date.trim(),
        id: crypto.randomUUID(),
      }],
    }))
    setStoryDraft({ title: '', date: '', description: '', mediaIds: [] })
    setEditingStory(false)
  }

  const updateStory = () => {
    if (!editingStoryId || !storyDraft.title.trim() || !storyDraft.date.trim()) return
    setContent((current) => ({
      ...current,
      timeline: current.timeline.map((entry) => entry.id === editingStoryId ? {
        ...entry,
        ...storyDraft,
        mediaIds: storyDraft.mediaIds.filter((id) => galleryItems.some((item) => item.id === id)),
        title: storyDraft.title.trim(),
        date: storyDraft.date.trim(),
      } : entry),
    }))
    setEditingStoryId(null)
  }

  const toggleStoryMedia = (id: string) => {
    setStoryDraft((current) => ({
      ...current,
      mediaIds: current.mediaIds.includes(id)
        ? current.mediaIds.filter((mediaId) => mediaId !== id)
        : [...current.mediaIds, id],
    }))
  }

  const promptInstallApp = async () => {
    if (!installPrompt) return
    try {
      await installPrompt.prompt()
      const { outcome } = await installPrompt.userChoice
      setInstallPrompt(null)
      if (outcome === 'accepted') setAppInstalled(true)
    } catch (error) {
      setErrorMessage(error instanceof Error ? `App installation failed: ${error.message}` : 'App installation failed.')
    }
  }

  const addCelebrationDate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!celebrationDraft.title.trim() || !celebrationDraft.date) return
    setContent((current) => ({
      ...current,
      celebrationDates: [...current.celebrationDates, {
        id: crypto.randomUUID(),
        title: celebrationDraft.title.trim(),
        date: celebrationDraft.date,
      }],
    }))
    setCelebrationDraft({ title: '', date: '' })
  }

  const toggleVoiceRecording = async () => {
    if (recordingVoice) {
      recorderRef.current?.stop()
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setErrorMessage('Voice recording is not supported by this browser.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      const chunks: Blob[] = []
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data)
      }
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        const item: MediaItem = {
          id: crypto.randomUUID(),
          title: `Voice memory · ${new Date().toLocaleDateString()}`,
          caption: '',
          date: new Date().toISOString().slice(0, 10),
          album: 'Voice Memories',
          kind: 'audio',
          mime: blob.type,
          favorite: false,
        }
        void saveMediaBlob(item, blob).catch(() => setErrorMessage('The voice recording could not be saved in this browser.'))
        setRecordingVoice(false)
        recorderRef.current = null
      }
      recorder.onerror = () => {
        stream.getTracks().forEach((track) => track.stop())
        setRecordingVoice(false)
        setErrorMessage('The voice recording stopped unexpectedly.')
      }
      recorderRef.current = recorder
      recorder.start()
      setRecordingVoice(true)
    } catch {
      setErrorMessage('Microphone access was not granted, so recording could not start.')
    }
  }

  const generateMovie = async () => {
    if (selectedForMovie.length === 0) {
      setErrorMessage('Choose at least one photo or video to make your movie.')
      return
    }
    if (!window.crossOriginIsolated) {
      setErrorMessage('Video rendering needs cross-origin isolation. Restart this app using the configured Vite server, then try again.')
      return
    }
    if (movieIntroEnabled && !movieIntroText.trim()) {
      setErrorMessage('Add intro text or turn off the intro card.')
      return
    }
    if (movieOutroEnabled && !movieOutroText.trim()) {
      setErrorMessage('Add ending text or turn off the ending card.')
      return
    }
    setErrorMessage('')
    if (movieURLRef.current) URL.revokeObjectURL(movieURLRef.current)
    movieURLRef.current = null
    setMovieURL(null)
    setRendering(true)
    setRenderProgress(0)
    setRenderStatus('Preparing your memories…')
    const ffmpeg = new FFmpeg()
    ffmpeg.on('progress', ({ progress }) => setRenderProgress(Math.min(99, Math.round(progress * 100))))
    try {
      await ffmpeg.load({ coreURL, wasmURL })
      const chosen = selectedForMovie
        .map((id) => media.find((item) => item.id === id))
        .filter((item): item is VisualMediaItem => Boolean(item && item.kind !== 'audio'))
      if (chosen.length === 0) throw new Error('Choose at least one photo or video to make your movie.')
      const selectedDimensions = await Promise.all(chosen.map(async (item) => {
        const stored = await (await dbPromise).get('media', item.id)
        if (!stored) throw new Error(`Could not read ${item.title} from local storage.`)
        return getMediaDimensions(stored.blob, item.kind)
      }))
      const resolvedAspectRatio = movieAspectRatio === 'auto'
        ? (() => {
          const counts = { portrait: 0, landscape: 0, square: 0 }
          selectedDimensions.forEach(({ width, height }) => {
            const ratio = width / height
            if (ratio > 1.08) counts.landscape += 1
            else if (ratio < 0.92) counts.portrait += 1
            else counts.square += 1
          })
          if (counts.square > counts.portrait && counts.square > counts.landscape) return '1:1'
          if (counts.portrait > counts.landscape) return '9:16'
          if (counts.landscape > counts.portrait) return '16:9'
          const first = selectedDimensions[0]
          if (first.width / first.height < 0.92) return '9:16'
          if (first.width / first.height > 1.08) return '16:9'
          return '1:1'
        })()
        : movieAspectRatio
      setResolvedMovieFormat(`${resolvedAspectRatio} · ${resolvedAspectRatio === '9:16' ? 'Portrait' : resolvedAspectRatio === '1:1' ? 'Square' : 'Landscape'} · all media fitted`)
      const [width, height] = resolvedAspectRatio === '9:16' ? [720, 1280] : resolvedAspectRatio === '1:1' ? [720, 720] : [1280, 720]
      const cardDuration = 3
      const segmentCount = chosen.length + Number(movieIntroEnabled) + Number(movieOutroEnabled)
      const transitionDuration = movieTransition === 'crossfade' && segmentCount > 1 ? 0.6 : 0
      const cardTotal = cardDuration * (Number(movieIntroEnabled) + Number(movieOutroEnabled))
      const clipDuration = (movieDuration - cardTotal + transitionDuration * (segmentCount - 1)) / chosen.length
      if (clipDuration <= transitionDuration) throw new Error('Choose more time for this movie or turn off the intro/outro.')
      const filters: string[] = []
      const inputArguments: string[] = []
      const videoLabels: string[] = []
      const segmentDurations: number[] = []
      for (let index = 0; index < chosen.length; index += 1) {
        const item = chosen[index]
        const stored = await (await dbPromise).get('media', item.id)
        if (!stored) throw new Error(`Could not read ${item.title} from local storage.`)
        const extension = item.mime.split('/')[1]?.split(';')[0] || (item.kind === 'video' ? 'mp4' : 'jpg')
        const inputName = `memory-${index}.${extension}`
        await ffmpeg.writeFile(inputName, new Uint8Array(await stored.blob.arrayBuffer()))
        if (item.kind === 'image') inputArguments.push('-loop', '1', '-t', String(clipDuration), '-i', inputName)
        else inputArguments.push('-stream_loop', '-1', '-t', String(clipDuration), '-i', inputName)
      }

      const introInput = chosen.length
      const outroInput = introInput + Number(movieIntroEnabled)
      if (movieIntroEnabled) {
        const introBlob = await createMovieCard(movieIntroText.trim(), width, height)
        await ffmpeg.writeFile('movie-intro.png', new Uint8Array(await introBlob.arrayBuffer()))
        inputArguments.push('-loop', '1', '-t', String(cardDuration), '-i', 'movie-intro.png')
      }
      if (movieOutroEnabled) {
        const outroBlob = await createMovieCard(movieOutroText.trim(), width, height)
        await ffmpeg.writeFile('movie-outro.png', new Uint8Array(await outroBlob.arrayBuffer()))
        inputArguments.push('-loop', '1', '-t', String(cardDuration), '-i', 'movie-outro.png')
      }

      const styleFilter = movieStyle === 'cinematic'
        ? 'eq=contrast=1.08:saturation=0.88:brightness=-0.012'
        : movieStyle === 'soft'
          ? 'eq=contrast=0.96:saturation=0.82:brightness=0.018'
          : movieStyle === 'midnight'
            ? 'eq=contrast=1.12:saturation=0.68:brightness=-0.035'
            : 'eq=contrast=1:saturation=1:brightness=0'
      const fitFilter = `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1`
      const makeVideoFilter = (inputIndex: number, output: string, duration: number) => {
        return `[${inputIndex}:v]${fitFilter},fps=24,${styleFilter},trim=duration=${duration},setpts=PTS-STARTPTS,format=yuv420p[${output}]`
      }

      let nextSegment = 0
      if (movieIntroEnabled) {
        filters.push(makeVideoFilter(introInput, 'segment0', cardDuration))
        videoLabels.push('[segment0]')
        segmentDurations.push(cardDuration)
        nextSegment = 1
      }
      const captions: Array<{ index: number; segmentLabel: string; blob: Blob }> = []
      for (let index = 0; index < chosen.length; index += 1) {
        const item = chosen[index]
        const segmentLabel = `segment${nextSegment}`
        const baseLabel = `base${index}`
        filters.push(makeVideoFilter(index, baseLabel, clipDuration))
        if (item.caption.trim()) {
          captions.push({ index, segmentLabel, blob: await createMovieCard(item.caption.trim(), width, height, true) })
        } else {
          filters.push(`[${baseLabel}]null[${segmentLabel}]`)
        }
        videoLabels.push(`[${segmentLabel}]`)
        segmentDurations.push(clipDuration)
        nextSegment += 1
      }
      if (movieOutroEnabled) {
        filters.push(makeVideoFilter(outroInput, `segment${nextSegment}`, cardDuration))
        videoLabels.push(`[segment${nextSegment}]`)
        segmentDurations.push(cardDuration)
      }

      const captionStartIndex = chosen.length + Number(movieIntroEnabled) + Number(movieOutroEnabled)
      for (const [captionIndex, caption] of captions.entries()) {
        const captionName = `caption-${caption.index}.png`
        await ffmpeg.writeFile(captionName, new Uint8Array(await caption.blob.arrayBuffer()))
        inputArguments.push('-loop', '1', '-t', String(clipDuration), '-i', captionName)
        const baseLabel = `base${caption.index}`
        const captionInputIndex = captionStartIndex + captionIndex
        filters.push(`[${baseLabel}][${captionInputIndex}:v]overlay=0:0:shortest=1,format=yuv420p[${caption.segmentLabel}]`)
      }

      let lastVideoLabel = videoLabels[0]
      if (movieTransition === 'crossfade') {
        let accumulatedDuration = segmentDurations[0]
        for (let index = 1; index < videoLabels.length; index += 1) {
          const outputLabel = index === videoLabels.length - 1 ? 'outv' : `transition${index}`
          const offset = accumulatedDuration - transitionDuration
          filters.push(`${lastVideoLabel}${videoLabels[index]}xfade=transition=fade:duration=${transitionDuration}:offset=${offset}[${outputLabel}]`)
          lastVideoLabel = `[${outputLabel}]`
          accumulatedDuration += segmentDurations[index] - transitionDuration
        }
      } else if (videoLabels.length > 1) {
        filters.push(`${videoLabels.join('')}concat=n=${videoLabels.length}:v=1:a=0[outv]`)
        lastVideoLabel = '[outv]'
      } else {
        filters.push(`${videoLabels[0]}null[outv]`)
        lastVideoLabel = '[outv]'
      }

      const soundtrack = musicItems.find((item) => item.id === movieMusicId)
      let soundtrackInputIndex = -1
      if (soundtrack) {
        const stored = await (await dbPromise).get('media', soundtrack.id)
        if (!stored) throw new Error(`Could not read ${soundtrack.title} from local storage.`)
        const extension = soundtrack.mime.split('/')[1]?.split(';')[0] || 'mp3'
        await ffmpeg.writeFile(`soundtrack.${extension}`, new Uint8Array(await stored.blob.arrayBuffer()))
        soundtrackInputIndex = chosen.length + Number(movieIntroEnabled) + Number(movieOutroEnabled) + captions.length
        inputArguments.push('-stream_loop', '-1', '-i', `soundtrack.${extension}`)
        const fadeDuration = Math.min(2, movieDuration / 2)
        const fadeOutStart = Math.max(0, movieDuration - fadeDuration)
        filters.push(`[${soundtrackInputIndex}:a]atrim=duration=${movieDuration},asetpts=PTS-STARTPTS,volume=${movieMusicVolume},afade=t=in:st=0:d=${fadeDuration},afade=t=out:st=${fadeOutStart}:d=${fadeDuration}[outa]`)
      }
      const args = [...inputArguments, '-filter_complex', filters.join(';'), '-map', lastVideoLabel, '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-t', String(movieDuration)]
      if (soundtrackInputIndex >= 0) args.push('-map', '[outa]', '-c:a', 'aac', '-b:a', '192k')
      args.push('our-movie.mp4')
      setRenderStatus('Rendering an MP4 on this device…')
      const result = await ffmpeg.exec(args)
      if (result !== 0) throw new Error('FFmpeg could not render these files. Try another media format.')
      const output = await ffmpeg.readFile('our-movie.mp4')
      if (typeof output === 'string') throw new Error('The rendered video was not returned as binary data.')
      const movieBuffer = new ArrayBuffer(output.byteLength)
      new Uint8Array(movieBuffer).set(output)
      const newMovieURL = URL.createObjectURL(new Blob([movieBuffer], { type: 'video/mp4' }))
      if (movieURLRef.current) URL.revokeObjectURL(movieURLRef.current)
      movieURLRef.current = newMovieURL
      setMovieURL(newMovieURL)
      setRenderProgress(100)
      setRenderStatus('Your movie is ready.')
    } catch (error) {
      setRenderStatus('')
      setErrorMessage(error instanceof Error ? error.message : 'Video rendering failed. Please try again.')
    } finally {
      ffmpeg.terminate()
      setRendering(false)
    }
  }

  const reorderMovie = (id: string, direction: -1 | 1) => {
    setSelectedForMovie((current) => {
      const index = current.indexOf(id)
      const nextIndex = index + direction
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current
      const next = [...current]
      ;[next[index], next[nextIndex]] = [next[nextIndex], next[index]]
      return next
    })
  }

  const scrollTo = (id: string) => {
    setMobileMenuOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }

  const activeIndex = galleryItems.findIndex((item) => item.id === activeMedia)
  const changeActiveMedia = (direction: -1 | 1) => {
    if (!galleryItems.length) return
    const next = (activeIndex + direction + galleryItems.length) % galleryItems.length
    setActiveMedia(galleryItems[next].id)
  }

  return (
    <div className="app-shell" data-theme={content.theme}>
      <div className="star-field" aria-hidden="true" />
      <header className="topbar">
        <button className="brand" onClick={() => scrollTo('home')} aria-label="Our Little Universe home">
          <span className="brand-mark"><Stars size={17} /></span>
          <span>our little <i>universe</i></span>
        </button>
        <button className="mobile-menu-button" onClick={() => setMobileMenuOpen((open) => !open)} aria-label="Toggle navigation">
          {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
        <nav className={mobileMenuOpen ? 'main-nav is-open' : 'main-nav'}>
          {NAV_ITEMS.map(([label, id]) => (
            <button key={id} onClick={() => scrollTo(id)}>{label}</button>
          ))}
          <button className="nav-upload" onClick={() => uploadRef.current?.click()}><Plus size={14} /> Add a memory</button>
        </nav>
        <div className="private-badge"><LockKeyhole size={12} /> On this device</div>
      </header>

      <main>
        <section className="hero-section" id="home">
          <div className="orbit orbit-one" /><div className="orbit orbit-two" />
          <div className="hero-copy">
            <motion.div className="eyebrow" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <span className="eyebrow-line" /> A LITTLE SPACE, JUST FOR US <span className="eyebrow-line" />
            </motion.div>
            <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              To my <em>Anii</em><span className="hero-emoji">😚💌</span>
            </motion.h1>
            <motion.p className="hero-subtitle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}>
              Somewhere between an ordinary conversation and countless little moments,<br className="desktop-break" /> you became my favourite person.
            </motion.p>
            <motion.div className="hero-date" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }}>
              <span className="date-star">✦</span>
              <span><strong>16 August 2026</strong><small>That's when our little forever began</small></span>
              <span className="date-star">✦</span>
            </motion.div>
            <motion.div className="counter-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }}>
              <span className="counter-label">{isBeforeStart ? 'COUNTING DOWN' : 'EVER SINCE'}</span>
              <div className="counter" aria-label={`${countdown.days} days ${elapsedLabel}`}>
                {[
                  [countdown.days, 'days'],
                  [countdown.hours, 'hours'],
                  [countdown.minutes, 'minutes'],
                  [countdown.seconds, 'seconds'],
                ].map(([value, unit]) => (
                  <div className="counter-unit" key={unit}><strong>{String(value).padStart(2, '0')}</strong><span>{unit}</span></div>
                ))}
              </div>
              <span className="counter-caption">{elapsedLabel}</span>
            </motion.div>
            <button className="scroll-cue" onClick={() => scrollTo('story')}><span>SCROLL TO EXPLORE</span><ArrowDown size={14} /></button>
          </div>
          <div className="hero-planet" aria-hidden="true">
            <div className="planet-glow" /><div className="planet" /><div className="planet-ring" />
            <span className="planet-spark spark-a">✦</span><span className="planet-spark spark-b">✧</span>
          </div>
          <span className="hero-coordinate">A SMALL PLACE IN THE UNIVERSE · 2026</span>
        </section>

        <section className="section on-this-day-section" id="on-this-day">
          <div className="on-this-day-heading">
            <span className="kicker">ON THIS DAY · {todayLabel.toLocaleUpperCase()}</span>
            <h2>A little memory from <em>today.</em></h2>
            <p>Moments from earlier years, brought back by their date.</p>
          </div>
          {onThisDayMemories.length ? <div className="on-this-day-grid">
            {onThisDayMemories.map((item) => (
              <button className="on-this-day-card" key={item.id} onClick={() => setActiveMedia(item.id)} aria-label={`View ${item.title}, from ${new Date(`${item.date}T00:00:00`).toLocaleDateString()}`}>
                <span className="on-this-day-image">
                  {item.kind === 'image' ? <img src={objectURLs[item.id]} alt="" loading="lazy" /> : <video src={objectURLs[item.id]} muted preload="metadata" />}
                  {item.kind === 'video' && <span className="on-this-day-play"><Play size={14} fill="currentColor" /></span>}
                </span>
                <span className="on-this-day-meta">
                  <strong>{item.title}</strong>
                  <small>{new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</small>
                  {item.caption && <span>{item.caption}</span>}
                </span>
              </button>
            ))}
          </div> : <div className="on-this-day-empty">
            <CalendarDays size={20} />
            <p>No older memories are dated {todayLabel} yet.</p>
            <button className="text-link" onClick={() => scrollTo('memories')}>Add or date a memory <ArrowRight size={14} /></button>
          </div>}
        </section>

        <section className="section story-section" id="story">
          <SectionHeading kicker="A FEW POINTS IN OUR ORBIT" title={<>Our story, <em>so far.</em></>} description="Every universe has a beginning. Here's a little of ours." />
          <div className="timeline">
            {content.timeline.map((entry, index) => (
              <motion.article className="timeline-entry" key={entry.id} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.25 }} transition={{ delay: index * 0.08 }}>
                <div className="timeline-marker"><span>{String(index + 1).padStart(2, '0')}</span></div>
                <div className="timeline-card">
                  {editingStoryId === entry.id ? (
                    <div className="form-card inline-story-form">
                      <input aria-label="Story title" placeholder="Memory title" value={storyDraft.title} onChange={(event) => setStoryDraft({ ...storyDraft, title: event.target.value })} />
                      <input aria-label="Story date" placeholder="Date or date label" value={storyDraft.date} onChange={(event) => setStoryDraft({ ...storyDraft, date: event.target.value })} />
                      <textarea aria-label="Story description" placeholder="A few words about this moment…" value={storyDraft.description} onChange={(event) => setStoryDraft({ ...storyDraft, description: event.target.value })} />
                      <StoryMediaPicker items={galleryItems} objectURLs={objectURLs} selectedIds={storyDraft.mediaIds} onToggle={toggleStoryMedia} />
                      <div className="form-actions"><button className="button button-primary" disabled={!storyDraft.title.trim() || !storyDraft.date.trim()} onClick={updateStory}>Save changes</button><button className="icon-button" onClick={() => setEditingStoryId(null)} aria-label="Cancel editing"><X size={16} /></button></div>
                    </div>
                  ) : <>
                    <span className="timeline-date">{entry.date}</span>
                    <h3>{entry.title}</h3>
                    <p>{entry.description}</p>
                    {!!entry.mediaIds.length && <div className="timeline-media-strip">
                      {galleryItems.filter((item) => entry.mediaIds.includes(item.id)).map((item) => <button key={item.id} onClick={() => setActiveMedia(item.id)} aria-label={`View ${item.title}`}>
                        {item.kind === 'image' ? <img src={objectURLs[item.id]} alt={item.title} /> : <video src={objectURLs[item.id]} muted preload="metadata" />}
                      </button>)}
                    </div>}
                    <div className="timeline-card-actions">
                      {entry.id === 'special-date' && <button className="text-link" onClick={() => scrollTo('special-date')}>Open this memory <ArrowRight size={14} /></button>}
                      <button className="timeline-edit-button" onClick={() => { setEditingStoryId(entry.id); setEditingStory(false); setStoryDraft({ title: entry.title, date: entry.date, description: entry.description, mediaIds: entry.mediaIds ?? [] }) }}><Pencil size={12} /> Edit</button>
                      <button className="timeline-delete-button" onClick={() => {
                        if (window.confirm(`Delete “${entry.title}” from the timeline?`)) {
                          setContent((current) => ({ ...current, timeline: current.timeline.filter((item) => item.id !== entry.id) }))
                        }
                      }}><Trash2 size={12} /> Delete</button>
                    </div>
                  </>}
                </div>
              </motion.article>
            ))}
            <div className="timeline-add">
              {editingStoryId ? null : editingStory ? (
                <div className="form-card">
                  <input aria-label="Story title" placeholder="Memory title" value={storyDraft.title} onChange={(event) => setStoryDraft({ ...storyDraft, title: event.target.value })} />
                  <input aria-label="Story date" placeholder="Date or date label" value={storyDraft.date} onChange={(event) => setStoryDraft({ ...storyDraft, date: event.target.value })} />
                  <textarea aria-label="Story description" placeholder="A few words about this moment…" value={storyDraft.description} onChange={(event) => setStoryDraft({ ...storyDraft, description: event.target.value })} />
                  <StoryMediaPicker items={galleryItems} objectURLs={objectURLs} selectedIds={storyDraft.mediaIds} onToggle={toggleStoryMedia} />
                  <div className="form-actions"><button className="button button-primary" disabled={!storyDraft.title.trim() || !storyDraft.date.trim()} onClick={addStory}>Save memory</button><button className="icon-button" onClick={() => setEditingStory(false)} aria-label="Cancel"><X size={16} /></button></div>
                </div>
              ) : <button className="add-story-button" onClick={() => { setStoryDraft({ title: '', date: '', description: '', mediaIds: [] }); setEditingStory(true) }}><Plus size={15} /> Add a chapter</button>}
            </div>
          </div>
        </section>

        <section className="section special-date-section" id="special-date">
          <div className="special-date-card">
            <div className="special-date-icon"><Sparkles size={20} /></div>
            <div><span className="kicker">A DATE TO MAKE YOUR OWN</span><h2>{content.specialTitle}</h2><p>{content.specialDescription}</p><span className="special-date-value">25 · 06 · 2026</span></div>
            <button className="icon-button edit-special" onClick={() => {
              const title = window.prompt('Edit the title for 25 June 2026', content.specialTitle)
              if (title === null) return
              const description = window.prompt('Add a description', content.specialDescription)
              if (description !== null) setContent((current) => ({ ...current, specialTitle: title, specialDescription: description }))
            }} aria-label="Edit special date"><span aria-hidden="true">✎</span></button>
          </div>
          <div className="celebration-panel">
            <div className="celebration-heading"><div><span className="kicker">MARK THE DAYS THAT MATTER</span><h3>Our <em>anniversaries.</em></h3></div><CalendarDays size={20} /></div>
            {content.celebrationDates.length > 0 && <div className="celebration-list">
              {[...content.celebrationDates].sort((a, b) => (daysUntilAnnualDate(a.date, new Date(now)) ?? Infinity) - (daysUntilAnnualDate(b.date, new Date(now)) ?? Infinity)).map((date) => {
                const daysAway = daysUntilAnnualDate(date.date, new Date(now))
                return <div className="celebration-item" key={date.id}>
                  <div><strong>{date.title}</strong><span>{new Date(`${date.date}T00:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })} · every year</span></div>
                  <span className="celebration-countdown">{daysAway === 0 ? 'Today!' : `${daysAway} days`}</span>
                  <button className="delete-button" onClick={() => setContent((current) => ({ ...current, celebrationDates: current.celebrationDates.filter((entry) => entry.id !== date.id) }))} aria-label={`Delete ${date.title}`}><Trash2 size={14} /></button>
                </div>
              })}
            </div>}
            <form className="celebration-form" onSubmit={addCelebrationDate}>
              <input aria-label="Anniversary name" placeholder="Birthday, anniversary…" value={celebrationDraft.title} onChange={(event) => setCelebrationDraft((current) => ({ ...current, title: event.target.value }))} required />
              <input aria-label="Anniversary date" type="date" value={celebrationDraft.date} onChange={(event) => setCelebrationDraft((current) => ({ ...current, date: event.target.value }))} required />
              <button className="button button-outline" type="submit" disabled={!celebrationDraft.title.trim() || !celebrationDraft.date}><Plus size={14} /> Add date</button>
            </form>
            <p className="celebration-note">Dates repeat yearly and stay saved on this browser.</p>
          </div>
        </section>

        <section className="section memories-section" id="memories">
          <SectionHeading kicker="LITTLE MOMENTS, KEPT CLOSE" title={<>Our <em>memories.</em></>} description="Your photos and videos stay in this browser, on this device." />
          <div className="gallery-toolbar">
            <div className="album-tabs">
              {albums.map((album) => <button key={album} className={albumFilter === album ? 'album-tab active' : 'album-tab'} onClick={() => setAlbumFilter(album)}>{album}</button>)}
            </div>
            <button className="button button-outline" onClick={() => uploadRef.current?.click()}><ImagePlus size={15} /> Add photos & videos</button>
            <input ref={uploadRef} className="hidden-input" type="file" accept="image/*,video/*,audio/*" multiple onChange={(event) => { if (event.target.files) void uploadFiles(event.target.files); event.target.value = '' }} />
          </div>
          <div className="gallery-filter-row">
            <label className="gallery-search"><Search size={15} /><input type="search" aria-label="Search photos and videos" placeholder="Search title, caption, date or album…" value={mediaSearch} onChange={(event) => setMediaSearch(event.target.value)} /></label>
            <label className="gallery-type-filter">Show<select aria-label="Filter by media type" value={mediaTypeFilter} onChange={(event) => {
              const value = event.target.value
              if (value === 'all' || value === 'image' || value === 'video') setMediaTypeFilter(value)
            }}><option value="all">Photos & videos</option><option value="image">Photos only</option><option value="video">Videos only</option></select></label>
            <label className="gallery-type-filter">Sort<select aria-label="Sort photos and videos" value={mediaSort} onChange={(event) => {
              const value = event.target.value
              if (value === 'newest' || value === 'oldest' || value === 'title' || value === 'favorites') setMediaSort(value)
            }}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option><option value="favorites">Favourites first</option></select></label>
          </div>
          <div className="drop-zone" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void uploadFiles(event.dataTransfer.files) }}>
            {filteredGallery.length ? (
              <div className="memory-grid">
                {filteredGallery.map((item, index) => (
                  <motion.article className={`memory-card memory-card-${index % 3}`} key={item.id} layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
                    <button className="memory-image" onClick={() => setActiveMedia(item.id)} aria-label={`View ${item.title}`}>
                      {item.kind === 'image' ? <img src={objectURLs[item.id]} alt={item.title} /> : <video src={objectURLs[item.id]} muted preload="metadata" />}
                      {item.kind === 'video' && <span className="video-indicator"><Play size={14} fill="currentColor" /></span>}
                    </button>
                    <div className="memory-meta">
                      <div className="memory-title-row">
                        <input aria-label="Memory title" value={item.title} onChange={(event) => void updateMedia(item.id, { title: event.target.value })} />
                        <button className={item.favorite ? 'favorite-button selected' : 'favorite-button'} onClick={() => void updateMedia(item.id, { favorite: !item.favorite })} aria-label={item.favorite ? 'Remove favourite' : 'Mark favourite'}><Heart size={15} fill={item.favorite ? 'currentColor' : 'none'} /></button>
                        <button className="delete-button" onClick={() => void deleteMedia(item.id)} aria-label="Delete memory"><Trash2 size={14} /></button>
                      </div>
                      <input className="memory-caption" aria-label="Memory caption" placeholder="Caption shown in your movie…" value={item.caption} onChange={(event) => void updateMedia(item.id, { caption: event.target.value })} />
                      <div className="memory-foot"><input aria-label="Memory date" type="date" value={item.date} onChange={(event) => void updateMedia(item.id, { date: event.target.value })} /><input className="album-name" aria-label="Memory album" value={item.album} onChange={(event) => void updateMedia(item.id, { album: event.target.value || 'Random Moments' })} /></div>
                    </div>
                  </motion.article>
                ))}
              </div>
            ) : (
              galleryItems.length ? <div className="empty-gallery filtered-empty">
                <Search size={22} />
                <h3>No matching memories found.</h3>
                <p>Try a different search or filter.</p>
                <button className="text-link" onClick={() => { setMediaSearch(''); setMediaTypeFilter('all'); setAlbumFilter('All memories') }}>Clear filters</button>
              </div> : <div className="empty-gallery">
                <div className="empty-orbit"><Camera size={24} /></div>
                <h3>Your moments will live here.</h3>
                <p>Drop photos or videos here, or choose files from your device.</p>
                <button className="button button-primary" onClick={() => uploadRef.current?.click()}><Upload size={15} /> Choose memories</button>
              </div>
            )}
          </div>
        </section>

        <section className="section scrapbook-section" id="scrapbook">
          <SectionHeading kicker="PAGES FROM OUR LITTLE WORLD" title={<>Our <em>scrapbook.</em></>} description="Gather favorite photos and videos with the words you want to remember." />
          <div className="scrapbook-toolbar"><span>Print these pages or choose “Save as PDF” in the print dialog.</span><button className="button button-outline" disabled={!content.scrapbookPages.length} onClick={() => window.print()}><Printer size={14} /> Print / Save as PDF</button></div>
          {content.scrapbookPages.length ? <div className="scrapbook-grid">
            {content.scrapbookPages.map((page, index) => {
              const pageMedia = media.filter((item) => page.mediaIds.includes(item.id) && item.kind !== 'audio')
              return <article className="scrapbook-page" key={page.id}>
                <div className="scrapbook-page-heading"><span>PAGE {String(index + 1).padStart(2, '0')}</span><button className="timeline-delete-button" onClick={() => {
                  if (window.confirm(`Delete scrapbook page “${page.title || 'Untitled page'}”?`)) {
                    setContent((current) => ({ ...current, scrapbookPages: current.scrapbookPages.filter((entry) => entry.id !== page.id) }))
                  }
                }} aria-label={`Delete ${page.title || 'scrapbook page'}`}><Trash2 size={12} /> Delete page</button></div>
                <input className="scrapbook-title" aria-label="Scrapbook page title" placeholder="A day worth keeping…" value={page.title} onChange={(event) => setContent((current) => ({ ...current, scrapbookPages: current.scrapbookPages.map((entry) => entry.id === page.id ? { ...entry, title: event.target.value } : entry) }))} />
                <input className="scrapbook-date" aria-label="Scrapbook page date" type="date" value={page.date} onChange={(event) => setContent((current) => ({ ...current, scrapbookPages: current.scrapbookPages.map((entry) => entry.id === page.id ? { ...entry, date: event.target.value } : entry) }))} />
                <textarea className="scrapbook-note" aria-label="Scrapbook page note" placeholder="Write what you want to remember about this day…" value={page.note} onChange={(event) => setContent((current) => ({ ...current, scrapbookPages: current.scrapbookPages.map((entry) => entry.id === page.id ? { ...entry, note: event.target.value } : entry) }))} />
                {pageMedia.length > 0 && <div className="scrapbook-media-grid">
                  {pageMedia.map((item) => <button className={item.kind === 'video' ? 'scrapbook-media video-attached' : 'scrapbook-media'} key={item.id} onClick={() => setActiveMedia(item.id)} aria-label={`View ${item.title}`}>
                    {item.kind === 'image' ? <img src={objectURLs[item.id]} alt={item.title} /> : <><video src={objectURLs[item.id]} muted preload="metadata" /><span className="scrapbook-video-print">{item.title} · video</span></>}
                  </button>)}
                </div>}
                <div className="scrapbook-attach">
                  <span>Add photos or videos from Memories</span>
                  {galleryItems.length ? <div className="scrapbook-choices">
                    {galleryItems.map((item) => {
                      const attached = page.mediaIds.includes(item.id)
                      return <button className={attached ? 'scrapbook-choice selected' : 'scrapbook-choice'} key={item.id} aria-pressed={attached} onClick={() => setContent((current) => ({
                        ...current,
                        scrapbookPages: current.scrapbookPages.map((entry) => entry.id === page.id ? {
                          ...entry,
                          mediaIds: attached ? entry.mediaIds.filter((id) => id !== item.id) : [...entry.mediaIds, item.id],
                        } : entry),
                      }))}><span>{attached ? <Check size={12} /> : <Plus size={12} />}</span>{item.title}</button>
                    })}
                  </div> : <p className="scrapbook-empty-media">Add photos or videos in Memories first.</p>}
                </div>
              </article>
            })}
          </div> : <div className="scrapbook-empty"><BookHeart size={25} /><p>Your scrapbook is ready for its first page.</p></div>}
          <button className="add-scrapbook-page" onClick={() => setContent((current) => ({
            ...current,
            scrapbookPages: [...current.scrapbookPages, { id: crypto.randomUUID(), title: '', date: new Date().toISOString().slice(0, 10), note: '', mediaIds: [] }],
          }))}><Plus size={15} /> Add a scrapbook page</button>
        </section>

        <section className="section movie-section" id="movie">
          <div className="movie-intro">
            <div><span className="kicker">A LITTLE FILM OF US</span><h2>Turn our memories<br />into a <em>movie.</em></h2><p>Choose photos and videos, put them in order, and render an MP4 right here on this device.</p></div>
            <div className="movie-icon"><Film size={30} /><span>01</span><span>02</span><span>03</span></div>
          </div>
          <div className="movie-workspace">
            <div className="movie-select-panel">
              <div className="panel-heading"><span>01</span><div><h3>Choose your moments</h3><p>Select two or more for a little film.</p></div></div>
              {galleryItems.length ? <div className="movie-picker">
                {galleryItems.map((item) => <button key={item.id} className={selectedForMovie.includes(item.id) ? 'movie-pick selected' : 'movie-pick'} onClick={() => setSelectedForMovie((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])}>
                  <span className="pick-thumb">{item.kind === 'image' ? <img src={objectURLs[item.id]} alt="" /> : <video src={objectURLs[item.id]} muted />}</span>
                  <span className="pick-title">{item.title}</span><span className="pick-check">{selectedForMovie.includes(item.id) && <Check size={12} />}</span>
                </button>)}
              </div> : <div className="movie-empty"><ImagePlus size={18} /><span>Add photos or videos above to start your film.</span></div>}
              <div className="movie-options">
                <label>Film length<select value={[30, 60, 90, 120].includes(movieDuration) ? movieDuration : 'custom'} onChange={(event) => setMovieDuration(event.target.value === 'custom' ? 45 : Number(event.target.value))}><option value={30}>30 seconds</option><option value={60}>60 seconds</option><option value={90}>90 seconds</option><option value={120}>2 minutes</option><option value="custom">Custom</option></select></label>
                <div className="movie-soundtrack"><span>Soundtrack</span><select aria-label="Soundtrack" value={movieMusicId} onChange={(event) => setMovieMusicId(event.target.value)}><option value="">No soundtrack</option>{musicItems.map((song) => <option key={song.id} value={song.id}>{song.title}</option>)}</select><button className="file-audio-button" type="button" onClick={() => movieAudioRef.current?.click()}><Upload size={12} /> Choose an audio file</button></div>
                <label>Video format<select value={movieAspectRatio} onChange={(event) => { const value = event.target.value; if (value === 'auto' || value === '16:9' || value === '9:16' || value === '1:1') setMovieAspectRatio(value) }}><option value="auto">Auto · match selected photos</option><option value="16:9">16:9 · Landscape</option><option value="9:16">9:16 · Portrait</option><option value="1:1">1:1 · Square</option></select></label>
                <label>Movie style<select value={movieStyle} onChange={(event) => { const value = event.target.value; if (value === 'cinematic' || value === 'soft' || value === 'midnight' || value === 'minimal') setMovieStyle(value) }}><option value="cinematic">Romantic cinematic</option><option value="soft">Soft memories</option><option value="midnight">Midnight love</option><option value="minimal">Minimal film</option></select></label>
                <label>Transitions<select value={movieTransition} onChange={(event) => { const value = event.target.value; if (value === 'crossfade' || value === 'cut') setMovieTransition(value) }}><option value="crossfade">Gentle crossfade</option><option value="cut">Simple cut</option></select></label>
              </div>
              {![30, 60, 90, 120].includes(movieDuration) && <label className="custom-duration">Custom length in seconds<input type="number" min="10" max="300" step="5" value={movieDuration} onChange={(event) => setMovieDuration(Math.max(10, Math.min(300, Number(event.target.value) || 10)))} /></label>}
              <input ref={movieAudioRef} className="hidden-input" type="file" accept="audio/*" onChange={(event) => { if (event.target.files) void uploadFiles(event.target.files, setMovieMusicId); event.target.value = '' }} />
              <div className="movie-scene-options">
                <label className="movie-check-option"><input type="checkbox" checked={movieIntroEnabled} onChange={(event) => setMovieIntroEnabled(event.target.checked)} /> Add intro card</label>
                {movieIntroEnabled && <input aria-label="Movie intro text" value={movieIntroText} maxLength={140} onChange={(event) => setMovieIntroText(event.target.value)} />}
                <label className="movie-check-option"><input type="checkbox" checked={movieOutroEnabled} onChange={(event) => setMovieOutroEnabled(event.target.checked)} /> Add ending card</label>
                {movieOutroEnabled && <input aria-label="Movie ending text" value={movieOutroText} maxLength={140} onChange={(event) => setMovieOutroText(event.target.value)} />}
                <p>Photos and videos are fully fitted without cropping. Captions are burned into scenes; music fades in and out.</p>
                {movieMusicId && <label className="movie-volume">Music volume<input type="range" min="0.1" max="1" step="0.05" value={movieMusicVolume} onChange={(event) => setMovieMusicVolume(Number(event.target.value))} /></label>}
              </div>
              <button className="button button-primary render-button" disabled={!selectedForMovie.length || rendering} onClick={() => void generateMovie()}>{rendering ? <><span className="spinner" /> Rendering…</> : <><Sparkles size={15} /> Render MP4</>}</button>
              <p className="privacy-note"><LockKeyhole size={12} /> Rendering happens locally. Your media is not uploaded.</p>
            </div>
            <div className="movie-preview">
              <div className="panel-heading"><span>02</span><div><h3>Your little premiere</h3><p>{resolvedMovieFormat || 'Auto format follows your selected media; every image stays fully visible.'}</p></div></div>
              {selectedForMovie.length ? <div className="movie-order">
                {selectedForMovie.map((id, index) => {
                  const item = media.find((entry) => entry.id === id)
                  if (!item) return null
                  return <div className="order-item" key={id}><span className="order-number">{String(index + 1).padStart(2, '0')}</span><span>{item.title}</span><div><button className="icon-button" onClick={() => reorderMovie(id, -1)} aria-label="Move earlier" disabled={index === 0}><ArrowLeft size={14} /></button><button className="icon-button" onClick={() => reorderMovie(id, 1)} aria-label="Move later" disabled={index === selectedForMovie.length - 1}><ArrowRight size={14} /></button></div></div>
                })}
              </div> : <div className="preview-placeholder"><div className="preview-stars">✦ <span>✧</span> ✦</div><Film size={27} /><p>Your movie preview will appear here.</p></div>}
              {rendering && <div className="progress-wrap"><div className="progress-label"><span>{renderStatus}</span><span>{renderProgress}%</span></div><div className="progress-track"><span style={{ width: `${renderProgress}%` }} /></div></div>}
              {movieURL && <div className="rendered-movie"><video controls playsInline preload="metadata" src={movieURL} /><p className="player-compatibility">MP4 video · H.264 + AAC · Plays here or in VLC and other media players</p><a className="button button-primary" href={movieURL} download="our-little-universe.mp4"><Film size={15} /> Download MP4 for VLC or another player</a></div>}
            </div>
          </div>
        </section>

        <section className="section letter-section" id="letters">
          <div className="letter-card">
            <div className="letter-decoration"><span>WITH LOVE</span><span className="letter-seal">✦</span></div>
            <div className="letter-content"><span className="kicker">SOMETHING FROM THE HEART</span><h2>A little letter<br /><em>for you.</em></h2><textarea aria-label="Letter to Anii" value={content.letter} onChange={(event) => setContent((current) => ({ ...current, letter: event.target.value }))} /><span className="letter-signature">😣✨</span></div>
          </div>
          <div className="reasons-card"><span className="kicker">A FEW LITTLE THINGS</span><h3>Reasons I <em>love you.</em></h3><div className="reason-list">{content.reasons.slice(0, openReasonCount).map((reason, index) => <motion.div className="reason-item" key={`${index}-${reason}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}><span>✧</span>{reason}</motion.div>)}</div><button className="text-link" onClick={() => setOpenReasonCount((count) => count >= content.reasons.length ? 1 : count + 1)}>Reveal another reason <Heart size={14} /></button><button className="edit-reasons" onClick={() => {
            const value = window.prompt('Edit your reasons, one per line', content.reasons.join('\n'))
            if (value !== null) setContent((current) => ({ ...current, reasons: value.split('\n').map((line) => line.trim()).filter(Boolean) }))
          }}>Edit reasons</button></div>
        </section>

        <section className="section open-when-section">
          <SectionHeading kicker="A NOTE FOR A MOMENT" title={<>Open when <em>you need it.</em></>} description="Write each note yourself; the cards start blank and stay editable." />
          <div className="open-when-grid">
            {content.openWhen.map((card) => {
              const isOpen = openCardId === card.id
              const isEditing = editingOpenCardId === card.id
              const paragraphs = card.message.split('\n\n').filter(Boolean)
              return <motion.article layout className={isOpen ? 'open-when-card is-open' : 'open-when-card'} key={card.id} transition={{ layout: { duration: 0.28 } }}>
                <button className="open-when-trigger" aria-expanded={isOpen} onClick={() => {
                  if (isOpen) {
                    setOpenCardId(null)
                    setEditingOpenCardId(null)
                  } else {
                    setOpenCardId(card.id)
                    setEditingOpenCardId(null)
                  }
                }}><span className="envelope-icon">✉</span><strong>{card.title}</strong><span className="open-when-chevron">{isOpen ? '−' : '+'}</span></button>
                <AnimatePresence initial={false}>
                  {isOpen && <motion.div className="open-when-content" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.22 }}>
                    {isEditing ? <textarea aria-label={`Message for ${card.title}`} placeholder="Write a little note for this moment…" value={card.message} onChange={(event) => setContent((current) => ({ ...current, openWhen: current.openWhen.map((entry) => entry.id === card.id ? { ...entry, message: event.target.value } : entry) }))} /> : card.message.trim() ? <div className="open-when-message">{paragraphs.map((paragraph, index) => index === paragraphs.length - 1 ? <p className="open-when-signoff" key={index}>{paragraph}</p> : <p key={index}>{paragraph}</p>)}</div> : <p className="open-when-empty">This letter is waiting for your words.</p>}
                    <button className="open-when-edit" onClick={() => setEditingOpenCardId((current) => current === card.id ? null : card.id)}>{isEditing ? 'Done editing' : card.message.trim() ? 'Edit this letter' : 'Write this letter'}</button>
                  </motion.div>}
                </AnimatePresence>
              </motion.article>
            })}
            <button className="add-open-when" onClick={() => {
              const title = window.prompt('Name your new open-when letter')
              if (title?.trim()) setContent((current) => ({ ...current, openWhen: [...current.openWhen, { id: crypto.randomUUID(), title: title.trim(), message: '' }] }))
            }}><Plus size={15} /> Add your own card</button>
          </div>
          <p className="open-when-reminder">One little reminder: No matter which letter you open, remember that you are special to me. ❤️</p>
        </section>

        <section className="section surprise-section">
          <div className="surprise-card">
            <span className="kicker">A LITTLE SOMETHING, HIDDEN UNTIL YOU'RE READY</span>
            <h2>{content.surpriseTitle || 'A little surprise for you'}</h2>
            {editingSurprise ? <div className="surprise-editor">
              <input aria-label="Surprise title" value={content.surpriseTitle} maxLength={100} onChange={(event) => setContent((current) => ({ ...current, surpriseTitle: event.target.value }))} placeholder="Give your surprise a title…" />
              <textarea aria-label="Surprise message" value={content.surpriseMessage} maxLength={5000} onChange={(event) => setContent((current) => ({ ...current, surpriseMessage: event.target.value }))} placeholder="Write the surprise message…" />
              <button className="button button-primary" onClick={() => { setEditingSurprise(false); setSurpriseRevealed(false) }}>Save surprise</button>
            </div> : <>
              {surpriseRevealed ? <div className="surprise-message">{content.surpriseMessage}</div> : <p className="surprise-hidden">Your surprise is tucked away. Reveal it whenever you feel like it.</p>}
              <div className="surprise-actions">
                <button className="button button-primary" disabled={!content.surpriseMessage.trim()} onClick={() => setSurpriseRevealed((revealed) => !revealed)}>{surpriseRevealed ? <><EyeOff size={14} /> Hide surprise</> : <><Eye size={14} /> Reveal surprise</>}</button>
                <button className="button button-outline" onClick={() => { setSurpriseRevealed(false); setEditingSurprise(true) }}><Pencil size={13} /> Edit message</button>
              </div>
            </>}
            <p className="surprise-privacy"><LockKeyhole size={12} /> Hidden until tapped, but not password-protected—content is stored in this browser.</p>
          </div>
        </section>

        <section className="section playlist-section" id="playlist">
          <div className="playlist-heading"><div><span className="kicker">A SOUNDTRACK, STILL UNWRITTEN</span><h2>Our <em>playlist.</em></h2><p>Add songs that mean something to you both.</p></div><button className="button button-outline" onClick={() => uploadRef.current?.click()}><Music2 size={15} /> Add audio</button></div>
          <audio ref={audioRef} onEnded={() => setMusicPlaying(false)} />
          {musicItems.length ? <div className="song-list">{musicItems.map((song, index) => <div className="song-row" key={song.id}><span className="song-number">{String(index + 1).padStart(2, '0')}</span><span className="song-cover"><AudioLines size={17} /></span><div className="song-details"><strong>{song.title}</strong><span>{song.caption || 'A song for the two of you'}</span></div><button className="play-song" onClick={() => { if (musicId === song.id) setMusicPlaying((playing) => !playing); else { setMusicId(song.id); setMusicPlaying(true) } }} aria-label={musicId === song.id && musicPlaying ? 'Pause song' : 'Play song'}>{musicId === song.id && musicPlaying ? <Pause size={15} /> : <Play size={15} />}</button><button className="delete-button" onClick={() => void deleteMedia(song.id)} aria-label="Delete song"><Trash2 size={14} /></button></div>)}</div> : <div className="playlist-empty"><Music2 size={21} /><p>No songs added yet. Your soundtrack is yours to choose.</p></div>}
          <div className="volume-note"><Volume2 size={14} /> Music starts only after you press play.<input aria-label="Music volume" type="range" min="0" max="1" step="0.05" value={musicVolume} onChange={(event) => setMusicVolume(Number(event.target.value))} /></div>
        </section>

        <section className="section voice-section">
          <div className="voice-heading">
            <div><span className="kicker">SAVED IN YOUR OWN VOICE</span><h2>Voice <em>memories.</em></h2><p>Record a note with your microphone or add an audio file above.</p></div>
            <button className={recordingVoice ? 'button button-recording' : 'button button-outline'} onClick={() => void toggleVoiceRecording()}>{recordingVoice ? <><span className="recording-dot" /> Stop recording</> : <><AudioLines size={15} /> Record a voice note</>}</button>
          </div>
          {voiceItems.length ? <div className="voice-list">{voiceItems.map((voice) => <div className="song-row" key={voice.id}><span className="song-cover"><AudioLines size={17} /></span><div className="song-details"><input aria-label="Voice memory title" value={voice.title} onChange={(event) => void updateMedia(voice.id, { title: event.target.value })} /><input aria-label="Voice memory description" value={voice.caption} placeholder="Add a description…" onChange={(event) => void updateMedia(voice.id, { caption: event.target.value })} /></div><button className="play-song" onClick={() => { if (musicId === voice.id) setMusicPlaying((playing) => !playing); else { setMusicId(voice.id); setMusicPlaying(true) } }} aria-label="Play voice memory">{musicId === voice.id && musicPlaying ? <Pause size={15} /> : <Play size={15} />}</button><button className="delete-button" onClick={() => void deleteMedia(voice.id)} aria-label="Delete voice memory"><Trash2 size={14} /></button></div>)}</div> : <div className="voice-empty"><AudioLines size={19} /><span>Your voice memories will find a home here.</span></div>}
        </section>

        <section className="section backup-section">
          <div className="backup-card">
            <div><span className="kicker">KEEP YOUR MEMORIES SAFE</span><h2>A little <em>backup.</em></h2><p>Download a regular ZIP or a password-encrypted backup. Restore either format on this device.</p></div>
            <div className="backup-actions">
              <button className="button button-primary" disabled={backupBusy || !contentLoaded} onClick={() => void downloadBackup()}><Download size={14} /> Download backup</button>
              <button className="button button-outline" disabled={backupBusy || !contentLoaded} onClick={() => { setBackupPassword(''); setBackupPasswordConfirm(''); setBackupDialogError(''); setBackupDialog('encrypt') }}><LockKeyhole size={14} /> Encrypted backup</button>
              <button className="button button-outline" disabled={backupBusy || !contentLoaded} onClick={() => backupInputRef.current?.click()}><Upload size={14} /> Restore backup</button>
              <input ref={backupInputRef} className="hidden-input" type="file" accept=".zip,.olu-backup,application/zip,application/octet-stream" onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleBackupFile(file); event.target.value = '' }} />
              <span className="backup-status" aria-live="polite">{backupBusy ? <><span className="spinner" /> {backupStatus}</> : backupStatus}</span>
            </div>
            <p className="backup-warning"><LockKeyhole size={12} /> Restoring replaces this browser’s saved content and media after you confirm. Regular ZIP backups are not encrypted; encrypted backups use AES-GCM and require your password to restore.</p>
          </div>
        </section>

        <section className="final-scene">
          <div className="final-stars">✦ <span>✧</span> ✦ <span>✦</span> ✧</div>
          <span className="kicker">SOMEWHERE IN THIS UNIVERSE</span>
          <h2>I found my<br /><em>favourite person.</em></h2>
          <p>To my Anii😚💌</p>
          <span className="final-rule" />
          <p className="final-message">Thank you for being a part of my little universe.</p>
          <button className="button button-outline" onClick={() => scrollTo('home')}><ArrowLeft size={14} /> Back to our universe</button>
          <span className="final-footer">MADE OF MOMENTS · KEPT WITH LOVE</span>
        </section>
      </main>

      <footer className="site-footer">
        <span>Our Little Universe <i>✦</i></span>
        <label className="theme-picker">Color theme<select aria-label="Choose a color theme" value={content.theme} onChange={(event) => {
          const value = event.target.value
          if (value === 'space' || value === 'rose' || value === 'lavender' || value === 'ocean') {
            setContent((current) => ({ ...current, theme: value }))
          }
        }}>
          <option value="space">Space</option><option value="rose">Rose</option><option value="lavender">Lavender</option><option value="ocean">Ocean</option>
        </select></label>
        {installPrompt && !appInstalled
          ? <button className="install-app-button" onClick={() => void promptInstallApp()}><Download size={13} /> Install app</button>
          : !appInstalled && <span className="install-hint">{import.meta.env.PROD ? 'Use your browser menu to install for offline use' : 'Offline install is available in the production build'}</span>}
        <span>Private to this browser · Your memories stay on this device</span>
      </footer>

      <AnimatePresence>
        {!entered && <motion.div className="intro-screen" initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.8 }}>
          <div className="intro-nebula" /><div className="intro-content">
            <div className="intro-mark"><Stars size={24} /></div>
            <span className="intro-overline">A PRIVATE LITTLE UNIVERSE</span>
            <h1>Welcome to<br /><em>Our Little Universe</em></h1>
            <p>A universe made of moments, memories and you.</p>
            <button className="button button-primary intro-button" onClick={() => setEntered(true)}>Enter our universe <Sparkles size={15} /></button>
            <span className="intro-private"><LockKeyhole size={11} /> Your memories stay on this device</span>
          </div>
        </motion.div>}
      </AnimatePresence>

      <AnimatePresence>
        {activeItem && <motion.div className="lightbox" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setActiveMedia(null)}>
          <button className="lightbox-close" onClick={() => setActiveMedia(null)} aria-label="Close viewer"><X size={22} /></button>
          <button className="lightbox-arrow previous" onClick={(event) => { event.stopPropagation(); changeActiveMedia(-1) }} aria-label="Previous memory"><ArrowLeft size={20} /></button>
          <div className="lightbox-content" onClick={(event) => event.stopPropagation()}>
            {activeItem.kind === 'image' ? <img src={objectURLs[activeItem.id]} alt={activeItem.title} /> : <video src={objectURLs[activeItem.id]} controls autoPlay />}
            <div className="lightbox-caption"><strong>{activeItem.title}</strong><span>{activeItem.caption}</span></div>
          </div>
          <button className="lightbox-arrow next" onClick={(event) => { event.stopPropagation(); changeActiveMedia(1) }} aria-label="Next memory"><ArrowRight size={20} /></button>
        </motion.div>}
      </AnimatePresence>

      <AnimatePresence>
        {backupDialog && <motion.div className="backup-dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeBackupDialog}>
          <motion.form className="backup-dialog" role="dialog" aria-modal="true" aria-labelledby="backup-dialog-title" onSubmit={(event) => void submitBackupDialog(event)} onClick={(event) => event.stopPropagation()} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}>
            <button type="button" className="icon-button backup-dialog-close" onClick={closeBackupDialog} aria-label="Close dialog"><X size={17} /></button>
            <span className="kicker">{backupDialog === 'encrypt' ? 'PROTECT THIS BACKUP' : 'RESTORE ENCRYPTED BACKUP'}</span>
            <h2 id="backup-dialog-title">{backupDialog === 'encrypt' ? 'Set a backup password' : 'Enter your backup password'}</h2>
            <p>{backupDialog === 'encrypt' ? 'This password encrypts the backup file. It cannot be recovered if you forget it.' : `Unlock ${backupDialogFile?.name ?? 'the selected backup'} to continue.`}</p>
            {backupDialogError && <p className="backup-dialog-error" role="alert">{backupDialogError}</p>}
            <label>Password<input type="password" autoComplete="new-password" minLength={8} required autoFocus value={backupPassword} onChange={(event) => setBackupPassword(event.target.value)} /></label>
            {backupDialog === 'encrypt' && <label>Confirm password<input type="password" autoComplete="new-password" minLength={8} required value={backupPasswordConfirm} onChange={(event) => setBackupPasswordConfirm(event.target.value)} /></label>}
            <div className="backup-dialog-actions"><button className="button button-primary" type="submit">{backupDialog === 'encrypt' ? <><LockKeyhole size={14} /> Encrypt & download</> : <><UnlockKeyhole size={14} /> Unlock backup</>}</button><button className="button button-outline" type="button" onClick={closeBackupDialog}>Cancel</button></div>
          </motion.form>
        </motion.div>}
      </AnimatePresence>

      {errorMessage && <div className="toast" role="alert"><span>{errorMessage}</span><button onClick={() => setErrorMessage('')} aria-label="Dismiss error"><X size={15} /></button></div>}
      <div className="date-hint"><Clock3 size={12} /> {isBeforeStart ? 'Counting down to 16 Aug 2026' : 'Since 16 Aug 2026'}</div>
    </div>
  )
}

function SectionHeading({ kicker, title, description }: { kicker: string; title: React.ReactNode; description: string }) {
  return <div className="section-heading"><span className="kicker">{kicker}</span><h2>{title}</h2><p>{description}</p></div>
}

export default App
