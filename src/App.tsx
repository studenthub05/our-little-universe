import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { openDB, type DBSchema } from 'idb'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Bell,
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
  MapPin,
  Menu,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Printer,
  Search,
  Share2,
  Sparkles,
  Stars,
  Shuffle,
  Trash2,
  Upload,
  UnlockKeyhole,
  Volume2,
  X,
} from 'lucide-react'
import { FFmpeg } from '@ffmpeg/ffmpeg'
import coreURL from '@ffmpeg/core?url'
import wasmURL from '@ffmpeg/core/wasm?url'
import { gps as readGps } from 'exifr'
import JSZip from 'jszip'
import { z } from 'zod'
import { isTauri } from '@tauri-apps/api/core'
import './App.css'

type MediaKind = 'image' | 'video' | 'audio'
type VisualMediaItem = MediaItem & { kind: 'image' | 'video' }
type MovieAspectRatio = 'auto' | '16:9' | '9:16' | '1:1'
type MovieStyle = 'cinematic' | 'soft' | 'midnight' | 'minimal'
type MovieTransition = 'crossfade' | 'cut'
type ColorTheme = 'space' | 'rose' | 'lavender' | 'ocean'
type GallerySort = 'newest' | 'oldest' | 'title' | 'favorites'

const nativeShell = Capacitor.isNativePlatform() || isTauri()
const syncApiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
const syncApiUrl = (path: string) => {
  if (nativeShell && !syncApiBaseUrl) {
    throw new Error('Cloud sync needs VITE_API_BASE_URL in the native build environment.')
  }
  return `${syncApiBaseUrl}${path}`
}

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
  relatedMemoryId?: string | null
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

type DailyAnswer = {
  date: string
  question: string
  firstAnswer: string
  secondAnswer: string
}

type BucketListItem = {
  id: string
  title: string
  completed: boolean
}

type MoodLevel = 'joyful' | 'good' | 'calm' | 'low' | 'stressed'

type MoodEntry = {
  date: string
  mood: MoodLevel | null
  note: string
}

type PhotoLocation = {
  id: string
  latitude: number
  longitude: number
}

type CoupleQuizQuestion = {
  id: string
  prompt: string
  answer: string
  pack: string
}

type QuizHistoryEntry = {
  id: string
  pack: string
  prompt: string
  date: string
  correct: boolean
}

type DatePlan = {
  id: string
  date: string
  idea: string
  notes: string
  completed: boolean
}

type CloudSnapshot = {
  exists: boolean
  revision: string | null
  updatedAt: string | null
  size: number
}

type AutomaticCloudSyncActions = {
  getSnapshot: () => Promise<CloudSnapshot | null>
  upload: (mode?: 'manual' | 'enable' | 'automatic', expectedRevision?: string | null) => Promise<boolean>
  download: (mode?: 'manual' | 'enable' | 'automatic', expectedRevision?: string | null, expectedLocalFingerprint?: string | null) => Promise<boolean>
}

type CollagePhoto = {
  blob: Blob
  title: string
  caption: string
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
  celebrationSeedVersion: number
  surpriseTitle: string
  surpriseMessage: string
  theme: ColorTheme
  dateIdeas: string[]
  dailyAnswers: DailyAnswer[]
  bucketList: BucketListItem[]
  moodEntries: MoodEntry[]
  quizQuestions: CoupleQuizQuestion[]
  quizPacks: string[]
  quizHistory: QuizHistoryEntry[]
  datePlans: DatePlan[]
  reminderLog: string[]
  featuredMemoryId: string | null
}

const DEFAULT_QUIZ_PACK = 'Our little universe'
const DEFAULT_DATE_IDEAS = [
  'Cook a new recipe together',
  'Take a sunset walk',
  'Make a playlist for each other',
  'Plan a screen-free picnic',
  'Choose a film neither of you has seen',
]

function pickRandomItem<T>(items: T[]): T | undefined {
  return items[Math.floor(Math.random() * items.length)]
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
  relatedMemoryId: z.string().min(1).nullable().optional(),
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

const dailyAnswerSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  question: z.string(),
  firstAnswer: z.string(),
  secondAnswer: z.string(),
})

const bucketListItemSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  completed: z.boolean(),
})

const moodEntrySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mood: z.enum(['joyful', 'good', 'calm', 'low', 'stressed']).nullable().default(null),
  note: z.string(),
})

const quizQuestionSchema = z.object({
  id: z.string().min(1),
  prompt: z.string(),
  answer: z.string(),
  pack: z.string().default(DEFAULT_QUIZ_PACK),
})

const quizHistorySchema = z.object({
  id: z.string().min(1),
  pack: z.string(),
  prompt: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  correct: z.boolean(),
})

const datePlanSchema = z.object({
  id: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  idea: z.string(),
  notes: z.string(),
  completed: z.boolean(),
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
  celebrationSeedVersion: z.number().int().default(0),
  surpriseTitle: z.string().default('A little surprise for you'),
  surpriseMessage: z.string().default(''),
  theme: z.enum(['space', 'rose', 'lavender', 'ocean']).default('space'),
  dateIdeas: z.array(z.string()).default(DEFAULT_DATE_IDEAS),
  dailyAnswers: z.array(dailyAnswerSchema).default([]),
  bucketList: z.array(bucketListItemSchema).default([]),
  moodEntries: z.array(moodEntrySchema).default([]),
  quizQuestions: z.array(quizQuestionSchema).default([]),
  quizPacks: z.array(z.string().trim().min(1).max(40)).min(1).max(30).default([DEFAULT_QUIZ_PACK]),
  quizHistory: z.array(quizHistorySchema).max(500).default([]),
  datePlans: z.array(datePlanSchema).default([]),
  reminderLog: z.array(z.string()).max(500).default([]),
  featuredMemoryId: z.string().min(1).nullable().default(null),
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
  ['Together', 'together'],
  ['Our movie', 'movie'],
  ['Letters', 'letters'],
  ['Playlist', 'playlist'],
] as const

const DEFAULT_LETTER =
  'Dear Anii, ❤️\n\nI don\'t know how to put everything I feel into words, but I just want you to know that you are truly special to me.\n\nSome people come into our lives and make ordinary moments feel beautiful. You are one of those people. Your presence, your smile, and even the little things about you mean more to me than you might realize.\n\nI may not always express my feelings perfectly, but I hope you never doubt that you hold a special place in my heart. No matter where life takes us, I wish you endless happiness, beautiful memories, and all the love you deserve.\n\nThank you for being you. Some feelings are too precious to explain, and you are one of them.\n\nWith lots of love. ❤️'
const PREVIOUS_DEFAULT_LETTER =
  'To my Anii😚💌,\n\nThis little space is for the moments, memories, and words we want to keep close. Add your own letter here whenever you are ready.\n\nAlways yours,\n😣✨'

const CELEBRATION_SEED_VERSION = 1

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
  letter: DEFAULT_LETTER,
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
    {
      id: 'angry',
      title: "Open when you're angry with me ❤️",
      message:
        "Dear Anii, 🥺\n\nI know you might be upset with me right now, and maybe I did something that hurt you. I'm truly sorry if my words or actions made you feel that way.\n\nI never want my ego to become bigger than the bond we share. Your feelings matter to me, and I want to understand them, not ignore them.\n\nWe don't have to be perfect. We just need to listen, understand and never stop caring.\n\nEven when you're angry with me, please remember that you are still very special to me. ❤️",
    },
    {
      id: 'smile',
      title: 'Open when you need a smile 😊',
      message:
        "Hey Anii! 💖\n\nStop whatever you're doing and give me your cutest smile right now! Yes, I'm serious. 😄\n\nYou know what? Life isn't always perfect, but there are so many little things worth smiling about. Don't let one bad moment ruin your beautiful day.\n\nAnd if nothing else makes you smile, just remember there's someone who thinks you're amazing and wishes you happiness every single day.\n\nNow smile! You look beautiful when you're happy. ❤️",
    },
    {
      id: 'anniversary',
      title: 'Open on our anniversary 💌',
      message:
        "Dear Anii, ❤️\n\nHappy Anniversary! ❤️\n\nToday is a reminder of all the beautiful moments, little memories, laughter and feelings that make our bond special.\n\nI'm grateful for every conversation, every smile and every little moment we've shared. I hope we continue creating countless beautiful memories together.\n\nI don't know what the future holds, but I hope it brings us more happiness, understanding, adventures and reasons to smile.\n\nThank you for being such a special part of my universe.\n\nHere's to us, our memories, and all the beautiful moments still waiting for us. ❤️\n\nForever with lots of love. 💗",
    },
  ],
  scrapbookPages: [],
  celebrationDates: [
    { id: 'special-date-anii', title: 'Anii😚💌', date: '2026-07-31' },
    { id: 'special-date-anniversary', title: 'Anniversary💌💋', date: '2026-08-16' },
    { id: 'special-date-hug', title: '🫂', date: '2026-09-14' },
    { id: 'special-date-kiss', title: '💋', date: '2026-09-14' },
    { id: 'special-date-scooter', title: '🛵', date: '2026-09-19' },
    { id: 'special-date-sparkles', title: '😣✨', date: '2026-11-05' },
  ],
  celebrationSeedVersion: CELEBRATION_SEED_VERSION,
  surpriseTitle: 'A little surprise for you',
  surpriseMessage: '',
  theme: 'space',
  dateIdeas: [...DEFAULT_DATE_IDEAS],
  dailyAnswers: [],
  bucketList: [],
  moodEntries: [],
  quizQuestions: [],
  quizPacks: [DEFAULT_QUIZ_PACK],
  quizHistory: [],
  datePlans: [],
  reminderLog: [],
  featuredMemoryId: null,
}

const DAILY_QUESTIONS = [
  'What small moment from today would you like to remember?',
  'What is something new you would like us to try together?',
  'Which song feels like it belongs in our story right now?',
  'What is one thing that made you smile this week?',
  'If we had a free day together, how would you spend it?',
  'What is a place you would love to explore with me?',
  'What is one little tradition we could start?',
  'What meal would you like us to cook together?',
  'Which memory always makes you feel warm inside?',
  'What is something you appreciate about our time together?',
  'What would your perfect cozy evening look like?',
  'What is a skill or hobby we could learn together?',
  'What is one thing you hope we do this year?',
  'Which photo in our memories deserves a story behind it?',
]

const MOOD_OPTIONS: { value: MoodLevel; label: string; emoji: string }[] = [
  { value: 'joyful', label: 'Joyful', emoji: '😊' },
  { value: 'good', label: 'Good', emoji: '🙂' },
  { value: 'calm', label: 'Calm', emoji: '😌' },
  { value: 'low', label: 'Low', emoji: '😔' },
  { value: 'stressed', label: 'Stressed', emoji: '😣' },
]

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
const monthDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
const reminderScheduleDate = (date: string, yearly: boolean, now: Date) => {
  const [year, month, day] = date.split('-').map(Number)
  let scheduled = new Date(yearly ? now.getFullYear() : year, month - 1, day, 9)
  if (localDateKey(scheduled) < localDateKey(now)) {
    if (!yearly) return null
    scheduled.setFullYear(scheduled.getFullYear() + 1)
  }
  if (localDateKey(scheduled) === localDateKey(now) && scheduled <= now) {
    scheduled = new Date(now.getTime() + 5000)
  }
  return scheduled
}
const reminderNotificationId = (key: string) => {
  let hash = 2166136261
  for (const character of key) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  return (hash >>> 0) % 2147483647 + 1
}
const isDateKey = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00`)
  return !Number.isNaN(date.getTime()) && localDateKey(date) === value
}
const yearFromDateLabel = (value: string) => isDateKey(value) ? value.slice(0, 4) : value.match(/\b(?:19|20)\d{2}\b/)?.[0] ?? ''

const createLocalPhotoCollage = async (photos: CollagePhoto[], title: string, kicker: string, detail = '') => {
  if (!photos.length) throw new Error('Choose at least one photo first.')
  const columns = photos.length <= 2 ? photos.length : 3
  const rows = Math.ceil(photos.length / columns)
  const tileSize = 360
  const captionHeight = 50
  const cellHeight = tileSize + captionHeight
  const margin = 36
  const gap = 16
  const headingHeight = 160
  const canvas = document.createElement('canvas')
  canvas.width = margin * 2 + columns * tileSize + (columns - 1) * gap
  canvas.height = headingHeight + margin + rows * cellHeight + (rows - 1) * gap + margin
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Your browser could not create the collage canvas.')

  const background = context.createLinearGradient(0, 0, canvas.width, canvas.height)
  background.addColorStop(0, '#241a25')
  background.addColorStop(1, '#111319')
  context.fillStyle = background
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.textAlign = 'center'
  context.fillStyle = '#f3b6ce'
  context.font = '22px Georgia, serif'
  context.fillText(kicker, canvas.width / 2, 46)
  context.fillStyle = '#fff7fb'
  context.font = '40px Georgia, serif'
  context.fillText(title, canvas.width / 2, 98, canvas.width - margin * 2)
  if (detail) {
    context.fillStyle = 'rgba(255,247,251,.7)'
    context.font = '16px sans-serif'
    context.fillText(detail, canvas.width / 2, 132, canvas.width - margin * 2)
  }

  for (const [index, photo] of photos.entries()) {
    const bitmap = await createImageBitmap(photo.blob)
    const column = index % columns
    const row = Math.floor(index / columns)
    const x = margin + column * (tileSize + gap)
    const y = headingHeight + margin + row * (cellHeight + gap)
    const scale = Math.min(tileSize / bitmap.width, tileSize / bitmap.height)
    const width = bitmap.width * scale
    const height = bitmap.height * scale
    try {
      context.fillStyle = 'rgba(255,255,255,.08)'
      context.fillRect(x, y, tileSize, tileSize)
      context.drawImage(bitmap, x + (tileSize - width) / 2, y + (tileSize - height) / 2, width, height)
      context.strokeStyle = 'rgba(243,182,206,.48)'
      context.lineWidth = 2
      context.strokeRect(x + 1, y + 1, tileSize - 2, tileSize - 2)
      context.fillStyle = 'rgba(255,255,255,.06)'
      context.fillRect(x, y + tileSize, tileSize, captionHeight)
      context.fillStyle = '#e9dbe4'
      context.textAlign = 'left'
      context.font = '14px sans-serif'
      context.fillText(photo.caption.trim() || photo.title, x + 10, y + tileSize + 21, tileSize - 20)
      context.fillStyle = '#b89eaf'
      context.font = '11px sans-serif'
      const dateLabel = isDateKey(photo.date)
        ? new Date(`${photo.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
        : ''
      if (dateLabel) context.fillText(dateLabel, x + 10, y + tileSize + 39)
    } finally {
      bitmap.close()
    }
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob
      ? resolve(blob)
      : reject(new Error('Your browser could not export the collage as a PNG.')), 'image/png')
  })
}

const wrapCanvasLines = (context: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) => {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word
    if (context.measureText(candidate).width > maxWidth && line) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  if (lines.length > maxLines) {
    lines.length = maxLines
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.…]+$/, '')}…`
  }
  return lines
}

const createMemoryCardImage = async (blob: Blob, title: string, caption: string, date: string) => {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Your browser could not create the memory card.')

  const background = context.createLinearGradient(0, 0, canvas.width, canvas.height)
  background.addColorStop(0, '#211721')
  background.addColorStop(1, '#0b1115')
  context.fillStyle = background
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.textAlign = 'center'
  context.fillStyle = '#f3b6ce'
  context.font = '22px sans-serif'
  context.fillText('A MOMENT IN OUR LITTLE UNIVERSE', 540, 88)
  context.fillStyle = '#fff7fb'
  context.font = '48px Georgia, serif'
  const titleLines = wrapCanvasLines(context, title || 'A little memory', 900, 2)
  titleLines.forEach((line, index) => context.fillText(line, 540, 160 + index * 58))

  const photoBox = { x: 70, y: 230, width: 940, height: 700 }
  context.fillStyle = 'rgba(255,255,255,.08)'
  context.fillRect(photoBox.x, photoBox.y, photoBox.width, photoBox.height)
  const bitmap = await createImageBitmap(blob)
  try {
    const scale = Math.min(photoBox.width / bitmap.width, photoBox.height / bitmap.height)
    const width = bitmap.width * scale
    const height = bitmap.height * scale
    context.drawImage(bitmap, photoBox.x + (photoBox.width - width) / 2, photoBox.y + (photoBox.height - height) / 2, width, height)
  } finally {
    bitmap.close()
  }
  context.strokeStyle = 'rgba(243,182,206,.55)'
  context.lineWidth = 2
  context.strokeRect(photoBox.x + 1, photoBox.y + 1, photoBox.width - 2, photoBox.height - 2)

  context.fillStyle = '#fff7fb'
  context.font = '30px Georgia, serif'
  wrapCanvasLines(context, caption, 880, 3).forEach((line, index) => context.fillText(line, 540, 1010 + index * 42))
  const dateLabel = isDateKey(date)
    ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })
    : ''
  context.fillStyle = '#f3b6ce'
  context.font = '20px sans-serif'
  if (dateLabel) context.fillText(dateLabel, 540, 1220)
  context.fillStyle = 'rgba(255,247,251,.65)'
  context.font = '16px sans-serif'
  context.fillText('MADE WITH LOVE · KEPT ON THIS DEVICE', 540, 1290)

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => result
      ? resolve(result)
      : reject(new Error('Your browser could not export the memory card as a PNG.')), 'image/png')
  })
}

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
  const [dateIdeaDraft, setDateIdeaDraft] = useState('')
  const [pickedDateIdea, setPickedDateIdea] = useState('')
  const [bucketListDraft, setBucketListDraft] = useState('')
  const [moodDate, setMoodDate] = useState(() => localDateKey(new Date()))
  const [calendarMonth, setCalendarMonth] = useState(() => monthDateKey(new Date()))
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => localDateKey(new Date()))
  const [quizDraft, setQuizDraft] = useState({ prompt: '', answer: '' })
  const [quizPackDraft, setQuizPackDraft] = useState('')
  const [activeQuizPack, setActiveQuizPack] = useState(DEFAULT_QUIZ_PACK)
  const [activeQuizId, setActiveQuizId] = useState<string | null>(null)
  const [quizGuess, setQuizGuess] = useState('')
  const [quizRevealed, setQuizRevealed] = useState(false)
  const [quizScore, setQuizScore] = useState({ correct: 0, answered: 0 })
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() => (
    Capacitor.isNativePlatform()
      ? 'default'
      : typeof Notification === 'undefined'
        ? 'unsupported'
        : Notification.permission
  ))
  const [datePlanDraft, setDatePlanDraft] = useState(() => ({ date: localDateKey(new Date()), idea: '', notes: '' }))
  const [yearReviewYear, setYearReviewYear] = useState(() => String(new Date().getFullYear()))
  const [yearReviewURL, setYearReviewURL] = useState<string | null>(null)
  const [yearReviewBusy, setYearReviewBusy] = useState(false)
  const [selectedMemoryCardId, setSelectedMemoryCardId] = useState('')
  const [memoryCardTitle, setMemoryCardTitle] = useState('')
  const [memoryCardCaption, setMemoryCardCaption] = useState('')
  const [memoryCardDate, setMemoryCardDate] = useState('')
  const [memoryCardURL, setMemoryCardURL] = useState<string | null>(null)
  const [memoryCardBusy, setMemoryCardBusy] = useState(false)
  const [selectedForCollage, setSelectedForCollage] = useState<string[]>([])
  const [collageTitle, setCollageTitle] = useState('Our Little Universe')
  const [collageURL, setCollageURL] = useState<string | null>(null)
  const [collageBusy, setCollageBusy] = useState(false)
  const [printingCollage, setPrintingCollage] = useState(false)
  const [photoLocations, setPhotoLocations] = useState<PhotoLocation[]>([])
  const [scanningPhotoLocations, setScanningPhotoLocations] = useState(false)
  const [photoLocationStatus, setPhotoLocationStatus] = useState('')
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
  const [recordingMemoryId, setRecordingMemoryId] = useState<string | null>(null)
  const [backupBusy, setBackupBusy] = useState(false)
  const [backupStatus, setBackupStatus] = useState('')
  const [backupDialog, setBackupDialog] = useState<'encrypt' | 'decrypt' | null>(null)
  const [backupDialogFile, setBackupDialogFile] = useState<File | null>(null)
  const [backupPassword, setBackupPassword] = useState('')
  const [backupPasswordConfirm, setBackupPasswordConfirm] = useState('')
  const [backupDialogError, setBackupDialogError] = useState('')
  const [cloudAuthenticated, setCloudAuthenticated] = useState(false)
  const [cloudUsername, setCloudUsername] = useState('')
  const [cloudLoginDraft, setCloudLoginDraft] = useState({ username: '', password: '' })
  const [cloudEncryptionPassword, setCloudEncryptionPassword] = useState('')
  const [cloudSnapshot, setCloudSnapshot] = useState<CloudSnapshot | null>(null)
  const [cloudBusy, setCloudBusy] = useState(false)
  const [cloudStatus, setCloudStatus] = useState('')
  const [automaticCloudSync, setAutomaticCloudSync] = useState(false)
  const [surpriseRevealed, setSurpriseRevealed] = useState(false)
  const [editingSurprise, setEditingSurprise] = useState(false)
  const uploadRef = useRef<HTMLInputElement>(null)
  const movieAudioRef = useRef<HTMLInputElement>(null)
  const backupInputRef = useRef<HTMLInputElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const objectURLsRef = useRef<Record<string, string>>({})
  const movieURLRef = useRef<string | null>(null)
  const collageURLRef = useRef<string | null>(null)
  const yearReviewURLRef = useRef<string | null>(null)
  const memoryCardURLRef = useRef<string | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const sentReminderKeysRef = useRef(new Set<string>())
  const localStateFingerprintRef = useRef<string | null>(null)
  const lastSyncedFingerprintRef = useRef<string | null>(null)
  const lastSyncedRevisionRef = useRef<string | null>(null)
  const automaticSyncLockRef = useRef(false)
  const lastAutomaticUploadAtRef = useRef(0)
  const automaticCloudSyncActionsRef = useRef<AutomaticCloudSyncActions | null>(null)

  const activeItem = media.find((item) => item.id === activeMedia)
  const galleryItems = media.filter((item) => item.kind !== 'audio')
  const photoItems = media.filter((item): item is MediaItem & { kind: 'image' } => item.kind === 'image')
  const featuredMemory = galleryItems.find((item) => item.id === content.featuredMemoryId)
  const memoryCardPhoto = photoItems.find((item) => item.id === selectedMemoryCardId)
  const todayDate = localDateKey(new Date(now))
  const todayYear = new Date(now).getFullYear()
  const todayLabel = new Date(now).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })
  const onThisDayMemories = galleryItems
    .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.date) && item.date.slice(5) === todayDate.slice(5) && item.date < todayDate)
    .sort((first, second) => second.date.localeCompare(first.date))
    .slice(0, 3)
  const musicItems = media.filter((item) => item.kind === 'audio' && item.album !== 'Voice Memories')
  const voiceItems = media.filter((item) => item.kind === 'audio' && item.album === 'Voice Memories')
  const voiceNotesByMemory = new Map<string, MediaItem[]>()
  voiceItems.forEach((item) => {
    if (!item.relatedMemoryId) return
    const notes = voiceNotesByMemory.get(item.relatedMemoryId) ?? []
    notes.push(item)
    voiceNotesByMemory.set(item.relatedMemoryId, notes)
  })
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
  const availableReviewYears = [...new Set([
    String(new Date(now).getFullYear()),
    ...galleryItems.filter((item) => isDateKey(item.date)).map((item) => item.date.slice(0, 4)),
  ])].sort((first, second) => second.localeCompare(first))
  const yearReviewItems = galleryItems.filter((item) => isDateKey(item.date) && item.date.startsWith(`${yearReviewYear}-`))
  const yearReviewPhotos = photoItems
    .filter((item) => isDateKey(item.date) && item.date.startsWith(`${yearReviewYear}-`))
    .sort((first, second) => Number(second.favorite) - Number(first.favorite) || second.date.localeCompare(first.date))
    .slice(0, 9)
  const yearReviewMilestones = content.timeline
    .filter((entry) => yearFromDateLabel(entry.date) === yearReviewYear)
    .sort((first, second) => first.date.localeCompare(second.date))
  const [calendarYear, calendarMonthNumber] = calendarMonth.split('-').map(Number)
  const firstDayOfCalendarMonth = new Date(calendarYear, calendarMonthNumber - 1, 1)
  const calendarDaysInMonth = new Date(calendarYear, calendarMonthNumber, 0).getDate()
  const calendarCellCount = Math.ceil((firstDayOfCalendarMonth.getDay() + calendarDaysInMonth) / 7) * 7
  const calendarDays = Array.from({ length: calendarCellCount }, (_, index) => {
    const day = index - firstDayOfCalendarMonth.getDay() + 1
    return day > 0 && day <= calendarDaysInMonth
      ? localDateKey(new Date(calendarYear, calendarMonthNumber - 1, day))
      : null
  })
  const calendarMemoryCounts = new Map<string, number>()
  galleryItems.filter((item) => isDateKey(item.date) && item.date.startsWith(`${calendarMonth}-`)).forEach((item) => {
    calendarMemoryCounts.set(item.date, (calendarMemoryCounts.get(item.date) ?? 0) + 1)
  })
  const selectedCalendarMemories = galleryItems.filter((item) => item.date === selectedCalendarDate)
  const questionDay = Math.floor(new Date(`${todayDate}T00:00:00Z`).getTime() / 86400000)
  const questionOfDay = DAILY_QUESTIONS[questionDay % DAILY_QUESTIONS.length]
  const todayAnswer = content.dailyAnswers.find((entry) => entry.date === todayDate)
  const recentAnswers = [...content.dailyAnswers]
    .filter((entry) => entry.date !== todayDate && (entry.firstAnswer.trim() || entry.secondAnswer.trim()))
    .sort((first, second) => second.date.localeCompare(first.date))
    .slice(0, 3)
  const moodForDate = content.moodEntries.find((entry) => entry.date === moodDate)
  const recentMoods = [...content.moodEntries]
    .filter((entry) => entry.date !== moodDate && (entry.mood || entry.note.trim()))
    .sort((first, second) => second.date.localeCompare(first.date))
    .slice(0, 4)
  const selectedCollageItems = photoItems.filter((item) => selectedForCollage.includes(item.id))
  const activeQuizQuestion = content.quizQuestions.find((question) => question.id === activeQuizId)
  const activeQuizQuestions = content.quizQuestions.filter((question) => question.pack === activeQuizPack)
  const quizHistoryForPack = content.quizHistory.filter((entry) => entry.pack === activeQuizPack)
  const recentQuizHistory = quizHistoryForPack.slice(0, 5)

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
    if (!nativeShell && import.meta.env.PROD && 'serviceWorker' in navigator) {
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
        const quizQuestions = (savedContent.quizQuestions ?? []).map((question) => ({
          ...question,
          pack: typeof question.pack === 'string' && question.pack.trim()
            ? question.pack.trim()
            : DEFAULT_QUIZ_PACK,
        }))
        const quizPacks = [...new Set([
          ...(savedContent.quizPacks ?? []).map((pack) => pack.trim()).filter(Boolean),
          DEFAULT_QUIZ_PACK,
          ...quizQuestions.map((question) => question.pack),
        ])]
        const openWhen = [
          ...initialContent.openWhen.map((defaultCard) => {
            const savedCard = savedOpenWhen.find((card) => card.id === defaultCard.id)
            return typeof savedCard?.message === 'string' && savedCard.message.trim()
              ? { ...savedCard, title: defaultCard.title }
              : defaultCard
          }),
          ...savedOpenWhen.filter((card) => !initialContent.openWhen.some((defaultCard) => defaultCard.id === card.id)),
        ]
        const savedCelebrationDates = savedContent.celebrationDates ?? []
        const seededCelebrationDates = (savedContent.celebrationSeedVersion ?? 0) < CELEBRATION_SEED_VERSION
          ? initialContent.celebrationDates.filter((date) => !savedCelebrationDates.some((savedDate) => (
            savedDate.id === date.id
            || (savedDate.date === date.date && savedDate.title.trim().toLocaleLowerCase() === date.title.trim().toLocaleLowerCase())
          )))
          : []
        setActiveQuizPack((current) => quizPacks.includes(current) ? current : quizPacks[0] ?? DEFAULT_QUIZ_PACK)
        setContent({
          ...initialContent,
          ...savedContent,
          letter:
            savedContent.letter === PREVIOUS_DEFAULT_LETTER
              ? DEFAULT_LETTER
              : typeof savedContent.letter === 'string'
                ? savedContent.letter
                : initialContent.letter,
          timeline: (savedContent.timeline ?? initialContent.timeline).map((entry) => ({
            ...entry,
            mediaIds: entry.mediaIds ?? [],
          })),
          openWhen,
          scrapbookPages: savedContent.scrapbookPages ?? [],
          celebrationDates: [...savedCelebrationDates, ...seededCelebrationDates],
          celebrationSeedVersion: CELEBRATION_SEED_VERSION,
          surpriseTitle: savedContent.surpriseTitle ?? initialContent.surpriseTitle,
          surpriseMessage: savedContent.surpriseMessage ?? '',
          theme: savedContent.theme ?? initialContent.theme,
          dateIdeas: savedContent.dateIdeas ?? initialContent.dateIdeas,
          dailyAnswers: savedContent.dailyAnswers ?? [],
          bucketList: savedContent.bucketList ?? [],
          moodEntries: savedContent.moodEntries ?? [],
          quizQuestions,
          quizPacks,
          quizHistory: savedContent.quizHistory ?? [],
          datePlans: savedContent.datePlans ?? [],
          reminderLog: savedContent.reminderLog ?? [],
          featuredMemoryId: savedContent.featuredMemoryId ?? null,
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
    if (!Capacitor.isNativePlatform()) return
    LocalNotifications.checkPermissions()
      .then(({ display }) => {
        setNotificationPermission(display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'default')
      })
      .catch((error: unknown) => {
        setErrorMessage(error instanceof Error ? `Notification permission check failed: ${error.message}` : 'Notification permission check failed.')
      })
  }, [])

  useEffect(() => {
    if (!contentLoaded || !Capacitor.isNativePlatform() || notificationPermission !== 'granted') return
    let active = true
    const synchronizeReminders = async () => {
      const now = new Date()
      const reminders = [
        ...content.celebrationDates.flatMap((entry) => {
          const at = reminderScheduleDate(entry.date, true, now)
          if (!at) return []
          const key = `${localDateKey(at)}:anniversary:${entry.id}`
          return [{
            id: reminderNotificationId(key),
            key,
            title: `Today is ${entry.title} 💌`,
            body: 'A little reminder to celebrate a day that matters to you both.',
            schedule: { at },
          }]
        }),
        ...content.datePlans.flatMap((entry) => {
          if (entry.completed) return []
          const at = reminderScheduleDate(entry.date, false, now)
          if (!at) return []
          const key = `${entry.date}:date-plan:${entry.id}`
          return [{
            id: reminderNotificationId(key),
            key,
            title: 'Your date plan is today ✨',
            body: entry.idea,
            schedule: { at },
          }]
        }),
      ]
      const pending = await LocalNotifications.getPending()
      if (!active) return
      const pendingById = new Map(pending.notifications.map((notification) => [notification.id, notification]))
      const scheduledReminders = reminders.filter(({ key, id }) => (
        !content.reminderLog.includes(key) || pendingById.has(id)
      ))
      const scheduledIds = new Set(scheduledReminders.map(({ id }) => id))
      const staleNotifications = pending.notifications.filter(({ id }) => !scheduledIds.has(id))
      if (staleNotifications.length) {
        await LocalNotifications.cancel({ notifications: staleNotifications.map(({ id }) => ({ id })) })
      }
      if (!active) return
      const changedReminders = scheduledReminders.filter(({ id, title, body }) => {
        const existing = pendingById.get(id)
        return !existing || existing.title !== title || existing.body !== body
      })
      if (changedReminders.length) {
        await LocalNotifications.schedule({
          notifications: changedReminders.map(({ key: _key, ...notification }) => notification),
        })
        setContent((current) => ({
          ...current,
          reminderLog: [...new Set([
            ...current.reminderLog,
            ...changedReminders.map(({ key }) => key),
          ])].slice(-500),
        }))
      }
    }
    void synchronizeReminders().catch((error: unknown) => {
      if (active) {
        setErrorMessage(error instanceof Error ? `A date reminder could not be scheduled: ${error.message}` : 'A date reminder could not be scheduled.')
      }
    })
    return () => {
      active = false
    }
  }, [contentLoaded, content.celebrationDates, content.datePlans, content.reminderLog, notificationPermission])

  useEffect(() => {
    if (!contentLoaded || Capacitor.isNativePlatform() || notificationPermission !== 'granted') return
    const dueReminders = [
      ...content.celebrationDates
        .filter((entry) => entry.date.slice(5) === todayDate.slice(5))
        .map((entry) => ({
          key: `${todayDate}:anniversary:${entry.id}`,
          title: `Today is ${entry.title} 💌`,
          body: 'A little reminder to celebrate a day that matters to you both.',
        })),
      ...content.datePlans
        .filter((entry) => entry.date === todayDate && !entry.completed)
        .map((entry) => ({
          key: `${todayDate}:date-plan:${entry.id}`,
          title: 'Your date plan is today ✨',
          body: entry.idea,
        })),
    ].filter((entry) => (
      !content.reminderLog.includes(entry.key) && !sentReminderKeysRef.current.has(entry.key)
    ))
    if (!dueReminders.length) return

    const deliverReminders = async () => {
      const sentKeys: string[] = []
      for (const reminder of dueReminders) {
        try {
          const registration = 'serviceWorker' in navigator
            ? await navigator.serviceWorker.getRegistration()
            : undefined
          if (registration) {
            await registration.showNotification(reminder.title, { body: reminder.body, icon: '/app-icon.svg' })
          } else {
            new Notification(reminder.title, { body: reminder.body, icon: '/app-icon.svg' })
          }
          sentReminderKeysRef.current.add(reminder.key)
          sentKeys.push(reminder.key)
        } catch (error) {
          setErrorMessage(error instanceof Error ? `A date reminder could not be shown: ${error.message}` : 'A date reminder could not be shown.')
          break
        }
      }
      if (sentKeys.length) {
        setContent((current) => ({
          ...current,
          reminderLog: [...new Set([...current.reminderLog, ...sentKeys])].slice(-500),
        }))
      }
    }
    void deliverReminders()
  }, [contentLoaded, content.celebrationDates, content.datePlans, content.reminderLog, notificationPermission, todayDate])

  useEffect(() => {
    if (!contentLoaded) return
    dbPromise.then((db) => db.put('content', content, 'site')).catch(() => {
      setErrorMessage('Changes could not be saved in this browser.')
    })
  }, [content, contentLoaded])

  useEffect(() => {
    if (!contentLoaded) return
    localStateFingerprintRef.current = JSON.stringify([content, media])
  }, [content, contentLoaded, media])

  useEffect(() => () => {
    Object.values(objectURLsRef.current).forEach((url) => URL.revokeObjectURL(url))
    if (movieURLRef.current) URL.revokeObjectURL(movieURLRef.current)
    if (collageURLRef.current) URL.revokeObjectURL(collageURLRef.current)
    if (yearReviewURLRef.current) URL.revokeObjectURL(yearReviewURLRef.current)
    if (memoryCardURLRef.current) URL.revokeObjectURL(memoryCardURLRef.current)
  }, [])

  useEffect(() => {
    const resetPrintMode = () => {
      setPrintingCollage(false)
      document.body.classList.remove('printing-collage')
      document.body.classList.remove('printing-photobook')
    }
    window.addEventListener('afterprint', resetPrintMode)
    return () => {
      window.removeEventListener('afterprint', resetPrintMode)
      document.body.classList.remove('printing-collage')
      document.body.classList.remove('printing-photobook')
    }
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

  const createBackupBlob = async (password?: string) => {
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
    return {
      blob: password ? await encryptBackup(archive, password) : archive,
      mediaCount: savedMedia.length,
    }
  }

  const downloadBackup = async (password?: string) => {
    setBackupBusy(true)
    setBackupStatus('Preparing your backup…')
    setErrorMessage('')
    try {
      const { blob, mediaCount } = await createBackupBlob(password)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `our-little-universe-backup-${new Date().toISOString().slice(0, 10)}.${password ? 'olu-backup' : 'zip'}`
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30000)
      setBackupStatus(`Backup ready · ${mediaCount} media files`)
    } catch (error) {
      setBackupStatus('')
      setErrorMessage(error instanceof Error ? `Backup failed: ${error.message}` : 'Backup failed. Please try again.')
    } finally {
      setBackupBusy(false)
    }
  }

  const restoreBackup = async (
    file: File,
    password?: string,
    confirmReplace = true,
    expectedLocalFingerprint?: string | null,
  ): Promise<boolean> => {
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
      if (manifest.media.some(({ item }) => (
        item.relatedMemoryId && !visualMediaIds.has(item.relatedMemoryId)
      ))) {
        throw new Error('A voice note refers to a memory that is missing or is not a photo/video.')
      }
      if (manifest.content.timeline.some((entry) => entry.mediaIds.some((id) => !visualMediaIds.has(id)))) {
        throw new Error('A timeline chapter refers to media that is missing or is not a photo/video.')
      }
      if (manifest.content.scrapbookPages.some((page) => page.mediaIds.some((id) => !visualMediaIds.has(id)))) {
        throw new Error('A scrapbook page refers to media that is missing or is not a photo/video.')
      }
      if (manifest.content.featuredMemoryId && !visualMediaIds.has(manifest.content.featuredMemoryId)) {
        throw new Error('The featured memory is missing or is not a photo/video.')
      }
      const entries = await Promise.all(manifest.media.map(async ({ item, path }) => {
        const zipEntry = zip.file(path)
        if (!zipEntry) throw new Error(`The backup is missing ${item.title}.`)
        const blob = await zipEntry.async('blob')
        return { item, blob: blob.slice(0, blob.size, item.mime) }
      }))
      if (confirmReplace && !window.confirm(`Restore ${entries.length} media files and saved content? This replaces the data currently stored in this browser.`)) {
        setBackupStatus('Restore cancelled.')
        return false
      }
      if (!confirmReplace && expectedLocalFingerprint !== undefined && localStateFingerprintRef.current !== expectedLocalFingerprint) {
        setBackupStatus('Restore stopped because this device changed during sync. Your local edits were kept.')
        return false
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
      const restoredMedia = entries.map(({ item }) => item)
      localStateFingerprintRef.current = JSON.stringify([manifest.content, restoredMedia])
      objectURLsRef.current = nextURLs
      setObjectURLs(nextURLs)
      setContent(manifest.content)
      setActiveQuizPack(manifest.content.quizPacks[0] ?? DEFAULT_QUIZ_PACK)
      setActiveQuizId(null)
      setQuizScore({ correct: 0, answered: 0 })
      setMedia(restoredMedia)
      setSelectedForMovie([])
      setSelectedForCollage([])
      setSelectedMemoryCardId('')
      setPhotoLocations([])
      setActiveMedia(null)
      setMusicId(null)
      setMusicPlaying(false)
      if (collageURLRef.current) URL.revokeObjectURL(collageURLRef.current)
      if (yearReviewURLRef.current) URL.revokeObjectURL(yearReviewURLRef.current)
      if (memoryCardURLRef.current) URL.revokeObjectURL(memoryCardURLRef.current)
      collageURLRef.current = null
      yearReviewURLRef.current = null
      memoryCardURLRef.current = null
      setCollageURL(null)
      setYearReviewURL(null)
      setMemoryCardURL(null)
      setBackupStatus(`Restore complete · ${entries.length} media files`)
      return true
    } catch (error) {
      setBackupStatus('')
      setErrorMessage(error instanceof Error ? `Restore failed: ${error.message}` : 'Restore failed. Please check the ZIP and try again.')
      return false
    } finally {
      setBackupBusy(false)
    }
  }

  const readCloudResponse = async (response: Response): Promise<unknown> => {
    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw new Error(`Cloud sync returned an invalid response (HTTP ${response.status}).`)
    }
    if (!response.ok) {
      const parsedError = z.object({ error: z.string() }).safeParse(body)
      throw new Error(parsedError.success ? parsedError.data.error : `Cloud sync failed (HTTP ${response.status}).`)
    }
    return body
  }

  const getCloudSnapshot = async (): Promise<CloudSnapshot | null> => {
    const response = await fetch(syncApiUrl('/api/sync'), { credentials: 'include' })
    if (response.status === 401) {
      setCloudAuthenticated(false)
      setCloudUsername('')
      setCloudSnapshot(null)
      setCloudEncryptionPassword('')
      setAutomaticCloudSync(false)
      setCloudStatus('Your cloud session expired. Sign in again to continue.')
      return null
    }
    const body = await readCloudResponse(response)
    const parsedSnapshot = z.object({
      exists: z.boolean(),
      revision: z.string().nullable(),
      updatedAt: z.string().nullable(),
      size: z.number(),
    }).safeParse(body)
    if (!parsedSnapshot.success) throw new Error('Cloud sync returned invalid snapshot details.')
    setCloudSnapshot(parsedSnapshot.data)
    return parsedSnapshot.data
  }

  const refreshCloudSnapshot = async () => {
    try {
      const snapshot = await getCloudSnapshot()
      if (snapshot) setCloudStatus(snapshot.exists ? 'Cloud snapshot is ready.' : 'No cloud snapshot yet. Upload one from this device.')
    } catch (error) {
      setCloudStatus(error instanceof Error ? error.message : 'Could not check cloud snapshot.')
    }
  }

  useEffect(() => {
    let cancelled = false
    const checkCloudSession = async () => {
      try {
        const response = await fetch(syncApiUrl('/api/auth/session'), { credentials: 'include' })
        const body = await readCloudResponse(response)
        const parsedSession = z.object({
          authenticated: z.boolean(),
          username: z.string().nullable().optional(),
        }).safeParse(body)
        if (!parsedSession.success) throw new Error('Cloud sync returned invalid session details.')
        if (cancelled) return
        setCloudAuthenticated(parsedSession.data.authenticated)
        setCloudUsername(parsedSession.data.username ?? '')
        if (!parsedSession.data.authenticated) return
        const snapshotResponse = await fetch(syncApiUrl('/api/sync'), { credentials: 'include' })
        const snapshotBody = await readCloudResponse(snapshotResponse)
        const parsedSnapshot = z.object({
          exists: z.boolean(),
          revision: z.string().nullable(),
          updatedAt: z.string().nullable(),
          size: z.number(),
        }).safeParse(snapshotBody)
        if (!parsedSnapshot.success) throw new Error('Cloud sync returned invalid snapshot details.')
        if (cancelled) return
        setCloudSnapshot(parsedSnapshot.data)
        setCloudStatus(parsedSnapshot.data.exists ? 'Cloud snapshot is ready.' : 'No cloud snapshot yet. Upload one from this device.')
      } catch (error) {
        if (!cancelled) {
          setCloudStatus(error instanceof Error
            ? `Cloud sync is unavailable: ${error.message}`
            : 'Cloud sync is unavailable. Check the API setup and try again.')
        }
      }
    }
    void checkCloudSession()
    return () => { cancelled = true }
  }, [])

  const signInToCloud = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setCloudBusy(true)
    setCloudStatus('Signing in…')
    try {
      const response = await fetch(syncApiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(cloudLoginDraft),
      })
      const body = await readCloudResponse(response)
      const parsedSession = z.object({ username: z.string() }).safeParse(body)
      if (!parsedSession.success) throw new Error('Cloud sync returned invalid sign-in details.')
      setCloudAuthenticated(true)
      setCloudUsername(parsedSession.data.username)
      setCloudLoginDraft((current) => ({ ...current, password: '' }))
      await refreshCloudSnapshot()
    } catch (error) {
      setCloudStatus(error instanceof Error ? error.message : 'Could not sign in to cloud sync.')
    } finally {
      setCloudLoginDraft((current) => ({ ...current, password: '' }))
      setCloudBusy(false)
    }
  }

  const signOutOfCloud = async () => {
    setCloudBusy(true)
    try {
      const response = await fetch(syncApiUrl('/api/auth/logout'), { method: 'POST', credentials: 'include' })
      if (!response.ok) await readCloudResponse(response)
      setCloudAuthenticated(false)
      setCloudUsername('')
      setCloudSnapshot(null)
      setCloudEncryptionPassword('')
      setAutomaticCloudSync(false)
      setCloudStatus('Signed out of cloud sync.')
    } catch (error) {
      setCloudStatus(error instanceof Error ? error.message : 'Could not sign out of cloud sync.')
    } finally {
      setCloudBusy(false)
    }
  }

  const uploadCloudSnapshot = async (mode: 'manual' | 'enable' | 'automatic' = 'manual', expectedRevision?: string | null) => {
    if (cloudEncryptionPassword.length < 8) {
      setCloudStatus('Use an encryption password with at least 8 characters.')
      return false
    }
    setCloudBusy(true)
    setCloudStatus('Checking the cloud snapshot…')
    try {
      const currentSnapshot = await getCloudSnapshot()
      if (!currentSnapshot) return false
      if (mode === 'automatic' && currentSnapshot.revision !== expectedRevision) {
        setAutomaticCloudSync(false)
        setCloudEncryptionPassword('')
        setCloudStatus('Cloud data changed on another device while this phone had edits. Automatic sync paused to protect both copies; review them and sync manually.')
        return false
      }
      if (mode !== 'automatic' && currentSnapshot.exists && !window.confirm('Replace the existing cloud snapshot with this phone’s data? This replaces the cloud copy; download it first if you need to keep it.')) {
        setCloudStatus('Upload cancelled.')
        return false
      }
      setCloudStatus('Preparing and encrypting this browser’s backup…')
      const uploadFingerprint = localStateFingerprintRef.current
      const { blob } = await createBackupBlob(cloudEncryptionPassword)
      if (blob.size > 512 * 1024 * 1024) throw new Error('The encrypted backup must be smaller than 512 MB to upload.')
      const headers: Record<string, string> = { 'Content-Type': 'application/octet-stream' }
      if (currentSnapshot.exists) {
        if (!currentSnapshot.revision) throw new Error('The cloud snapshot has no revision. Refresh and try again.')
        headers['If-Match'] = currentSnapshot.revision
      } else {
        headers['If-None-Match'] = '*'
      }
      const response = await fetch(syncApiUrl('/api/sync'), {
        method: 'PUT',
        headers,
        credentials: 'include',
        body: blob,
      })
      const body = await readCloudResponse(response)
      const parsedUpload = z.object({
        revision: z.string(),
        updatedAt: z.string(),
        size: z.number(),
      }).safeParse(body)
      if (!parsedUpload.success) throw new Error('Cloud sync returned invalid upload details.')
      setCloudSnapshot({ exists: true, ...parsedUpload.data })
      lastSyncedRevisionRef.current = parsedUpload.data.revision
      lastSyncedFingerprintRef.current = uploadFingerprint
      lastAutomaticUploadAtRef.current = Date.now()
      if (mode === 'enable') setAutomaticCloudSync(true)
      setCloudStatus(mode === 'automatic'
        ? 'Changes encrypted and synced to your other devices.'
        : mode === 'enable'
          ? 'Automatic sync is on for this session. Keep the same encryption password available on each device.'
          : 'Encrypted snapshot uploaded. Use the same encryption password to restore it on another device.')
      return true
    } catch (error) {
      setCloudStatus(error instanceof Error ? error.message : 'Could not upload the encrypted snapshot.')
      if (mode === 'automatic') {
        setAutomaticCloudSync(false)
        setCloudEncryptionPassword('')
      }
      return false
    } finally {
      if (mode === 'manual') setCloudEncryptionPassword('')
      setCloudBusy(false)
    }
  }

  const downloadCloudSnapshot = async (
    mode: 'manual' | 'enable' | 'automatic' = 'manual',
    expectedRevision?: string | null,
    expectedLocalFingerprint?: string | null,
  ) => {
    if (cloudEncryptionPassword.length < 8) {
      setCloudStatus('Enter the encryption password for this snapshot (at least 8 characters).')
      return false
    }
    setCloudBusy(true)
    setCloudStatus('Checking the cloud snapshot…')
    try {
      const snapshot = await getCloudSnapshot()
      if (!snapshot) return false
      if (mode === 'automatic' && snapshot.revision !== expectedRevision) {
        setAutomaticCloudSync(false)
        setCloudEncryptionPassword('')
        setCloudStatus('Cloud data changed again while downloading. Automatic sync paused; refresh and review the latest copy.')
        return false
      }
      if (!snapshot.exists) {
        setCloudStatus('There is no cloud snapshot to download yet.')
        return false
      }
      setCloudStatus('Downloading encrypted snapshot…')
      const response = await fetch(syncApiUrl('/api/sync/download'), { credentials: 'include' })
      if (!response.ok) await readCloudResponse(response)
      const encryptedBackup = await response.blob()
      const latestSnapshot = await getCloudSnapshot()
      if (!latestSnapshot || latestSnapshot.revision !== snapshot.revision) {
        setAutomaticCloudSync(false)
        setCloudEncryptionPassword('')
        setCloudStatus('Cloud data changed during download. Nothing was restored; refresh and try again.')
        return false
      }
      if (mode === 'automatic' && localStateFingerprintRef.current !== expectedLocalFingerprint) {
        setAutomaticCloudSync(false)
        setCloudEncryptionPassword('')
        setCloudStatus('This phone changed during download. Automatic sync paused and your local edits were kept.')
        return false
      }
      const restored = await restoreBackup(
        new File([encryptedBackup], 'cloud-snapshot.olu-backup', { type: 'application/octet-stream' }),
        cloudEncryptionPassword,
        mode !== 'automatic',
        expectedLocalFingerprint,
      )
      if (restored) {
        lastSyncedRevisionRef.current = snapshot.revision
        lastSyncedFingerprintRef.current = localStateFingerprintRef.current
        if (mode === 'enable') setAutomaticCloudSync(true)
        setCloudStatus(mode === 'automatic'
          ? 'New encrypted cloud changes were received.'
          : mode === 'enable'
            ? 'Cloud data restored. Automatic sync is on for this session.'
            : 'Cloud snapshot restored to this browser.')
      } else {
        if (mode === 'automatic') {
          setAutomaticCloudSync(false)
          setCloudEncryptionPassword('')
        }
        setCloudStatus('Cloud snapshot was not restored.')
      }
      return restored
    } catch (error) {
      setCloudStatus(error instanceof Error ? error.message : 'Could not download the cloud snapshot.')
      if (mode === 'automatic') {
        setAutomaticCloudSync(false)
        setCloudEncryptionPassword('')
      }
      return false
    } finally {
      if (mode === 'manual') setCloudEncryptionPassword('')
      setCloudBusy(false)
    }
  }

  const pauseAutomaticCloudSync = () => {
    setAutomaticCloudSync(false)
    setCloudEncryptionPassword('')
    setCloudStatus('Automatic sync paused for this session.')
  }

  useEffect(() => {
    automaticCloudSyncActionsRef.current = {
      getSnapshot: getCloudSnapshot,
      upload: uploadCloudSnapshot,
      download: downloadCloudSnapshot,
    }
  })

  useEffect(() => {
    if (!automaticCloudSync || !cloudAuthenticated || !contentLoaded || cloudEncryptionPassword.length < 8) return
    let active = true
    const synchronizeAutomatically = async () => {
      if (!active || automaticSyncLockRef.current || document.visibilityState !== 'visible') return
      automaticSyncLockRef.current = true
      try {
        const actions = automaticCloudSyncActionsRef.current
        if (!actions) return
        const snapshot = await actions.getSnapshot()
        if (!active || !snapshot) return
        if (!snapshot.exists || !snapshot.revision) {
          setAutomaticCloudSync(false)
          setCloudEncryptionPassword('')
          setCloudStatus('The cloud snapshot is missing. Automatic sync paused; upload a device copy to restart it.')
          return
        }
        const localFingerprint = localStateFingerprintRef.current
        const localHasChanges = localFingerprint !== lastSyncedFingerprintRef.current
        if (snapshot.revision !== lastSyncedRevisionRef.current) {
          if (localHasChanges) {
            setAutomaticCloudSync(false)
            setCloudEncryptionPassword('')
            setCloudStatus('Both this phone and another device have unsynced changes. Automatic sync paused to avoid overwriting either copy.')
            return
          }
          await actions.download('automatic', snapshot.revision, localFingerprint)
          return
        }
        if (!localHasChanges) return
        const minimumUploadInterval = 4 * 60 * 1000
        const waitRemaining = minimumUploadInterval - (Date.now() - lastAutomaticUploadAtRef.current)
        if (waitRemaining > 0) return
        await actions.upload('automatic', snapshot.revision)
      } catch (error) {
        if (active) {
          setAutomaticCloudSync(false)
          setCloudEncryptionPassword('')
          setCloudStatus(error instanceof Error
            ? `Automatic sync paused: ${error.message}`
            : 'Automatic sync paused because the latest changes could not be checked.')
        }
      } finally {
        automaticSyncLockRef.current = false
      }
    }
    const initialCheck = window.setTimeout(() => void synchronizeAutomatically(), 5000)
    const interval = window.setInterval(() => void synchronizeAutomatically(), 15000)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void synchronizeAutomatically()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      active = false
      window.clearTimeout(initialCheck)
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [automaticCloudSync, cloudAuthenticated, cloudEncryptionPassword, contentLoaded])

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
    const transaction = db.transaction('media', 'readwrite')
    try {
      await transaction.store.delete(id)
      for (const voiceNote of media.filter((item) => item.relatedMemoryId === id)) {
        const stored = await transaction.store.get(voiceNote.id)
        if (stored) {
          await transaction.store.put({
            ...stored,
            item: { ...stored.item, relatedMemoryId: null },
          }, voiceNote.id)
        }
      }
      await transaction.done
    } catch (error) {
      setErrorMessage(error instanceof Error ? `Media could not be deleted: ${error.message}` : 'Media could not be deleted.')
      return
    }
    setMedia((current) => current
      .filter((item) => item.id !== id)
      .map((item) => item.relatedMemoryId === id ? { ...item, relatedMemoryId: null } : item))
    setObjectURLs((current) => {
      const next = { ...current }
      if (next[id]) URL.revokeObjectURL(next[id])
      delete next[id]
      delete objectURLsRef.current[id]
      return next
    })
    setSelectedForMovie((current) => current.filter((selected) => selected !== id))
    setSelectedForCollage((current) => current.filter((selected) => selected !== id))
    if (selectedMemoryCardId === id) clearMemoryCardPreview()
    setSelectedMemoryCardId((current) => current === id ? '' : current)
    setPhotoLocations((current) => current.filter((location) => location.id !== id))
    if (musicId === id) {
      setMusicId(null)
      setMusicPlaying(false)
    }
    if (activeMedia === id) setActiveMedia(null)
    setContent((current) => ({
      ...current,
      featuredMemoryId: current.featuredMemoryId === id ? null : current.featuredMemoryId,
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

  const enableDateNotifications = async () => {
    if (Capacitor.isNativePlatform()) {
      try {
        const { display } = await LocalNotifications.requestPermissions()
        const permission = display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'default'
        setNotificationPermission(permission)
        if (permission !== 'granted') {
          setErrorMessage(permission === 'denied'
            ? 'Date notifications are blocked in your device settings.'
            : 'Date notifications were not enabled.')
        }
      } catch (error) {
        setErrorMessage(error instanceof Error ? `Notification permission failed: ${error.message}` : 'Notification permission failed.')
      }
      return
    }
    if (typeof Notification === 'undefined') {
      setNotificationPermission('unsupported')
      return
    }
    try {
      const permission = await Notification.requestPermission()
      setNotificationPermission(permission)
      if (permission !== 'granted') {
        setErrorMessage(permission === 'denied'
          ? 'Date notifications are blocked in this browser’s site settings.'
          : 'Date notifications were not enabled.')
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? `Notification permission failed: ${error.message}` : 'Notification permission failed.')
    }
  }

  const addDateIdea = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const idea = dateIdeaDraft.trim()
    if (!idea) return
    setContent((current) => ({
      ...current,
      dateIdeas: current.dateIdeas.includes(idea) ? current.dateIdeas : [...current.dateIdeas, idea],
    }))
    setDateIdeaDraft('')
  }

  const pickDateIdea = () => {
    const ideas = content.dateIdeas.map((idea) => idea.trim()).filter(Boolean)
    const alternatives = ideas.filter((idea) => idea !== pickedDateIdea)
    const choices = alternatives.length ? alternatives : ideas
    setPickedDateIdea(choices[Math.floor(Math.random() * choices.length)] ?? '')
  }

  const addBucketListItem = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const title = bucketListDraft.trim()
    if (!title) return
    setContent((current) => ({
      ...current,
      bucketList: [...current.bucketList, { id: crypto.randomUUID(), title, completed: false }],
    }))
    setBucketListDraft('')
  }

  const addQuizQuestion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const prompt = quizDraft.prompt.trim()
    const answer = quizDraft.answer.trim()
    if (!prompt || !answer) return
    setContent((current) => ({
      ...current,
      quizQuestions: [...current.quizQuestions, { id: crypto.randomUUID(), prompt, answer, pack: activeQuizPack }],
    }))
    setQuizDraft({ prompt: '', answer: '' })
  }

  const addQuizPack = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const pack = quizPackDraft.trim()
    if (!pack || pack.length > 40) return
    const existing = content.quizPacks.find((entry) => entry.toLocaleLowerCase() === pack.toLocaleLowerCase())
    if (existing) {
      setActiveQuizPack(existing)
      setActiveQuizId(null)
      setQuizScore({ correct: 0, answered: 0 })
      setQuizPackDraft('')
      return
    }
    if (content.quizPacks.length >= 30) {
      setErrorMessage('You can create up to 30 quiz packs.')
      return
    }
    setContent((current) => ({ ...current, quizPacks: [...current.quizPacks, pack] }))
    setActiveQuizPack(pack)
    setActiveQuizId(null)
    setQuizScore({ correct: 0, answered: 0 })
    setQuizPackDraft('')
  }

  const startQuiz = () => {
    const available = activeQuizQuestions.filter((question) => question.prompt.trim() && question.answer.trim())
    const choices = available.filter((question) => question.id !== activeQuizId)
    const question = pickRandomItem(choices.length ? choices : available)
    if (!question) return
    setActiveQuizId(question.id)
    setQuizGuess('')
    setQuizRevealed(false)
  }

  const markQuizAnswer = (correct: boolean) => {
    if (!activeQuizQuestion) return
    setQuizScore((current) => ({
      correct: current.correct + Number(correct),
      answered: current.answered + 1,
    }))
    setContent((current) => ({
      ...current,
      quizHistory: [{
        id: crypto.randomUUID(),
        pack: activeQuizQuestion.pack,
        prompt: activeQuizQuestion.prompt,
        date: todayDate,
        correct,
      }, ...current.quizHistory].slice(0, 500),
    }))
    setActiveQuizId(null)
    setQuizGuess('')
    setQuizRevealed(false)
  }

  const addDatePlan = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const idea = datePlanDraft.idea.trim()
    if (!idea || !isDateKey(datePlanDraft.date)) return
    setContent((current) => ({
      ...current,
      datePlans: [...current.datePlans, {
        id: crypto.randomUUID(),
        date: datePlanDraft.date,
        idea,
        notes: datePlanDraft.notes.trim(),
        completed: false,
      }],
    }))
    setDatePlanDraft({ date: todayDate, idea: '', notes: '' })
  }

  const changeCalendarMonth = (amount: number) => {
    const [year, month] = calendarMonth.split('-').map(Number)
    const nextMonth = monthDateKey(new Date(year, month - 1 + amount, 1))
    setCalendarMonth(nextMonth)
    setSelectedCalendarDate(`${nextMonth}-01`)
  }

  const clearYearReview = () => {
    if (yearReviewURLRef.current) URL.revokeObjectURL(yearReviewURLRef.current)
    yearReviewURLRef.current = null
    setYearReviewURL(null)
  }

  const clearMemoryCardPreview = () => {
    if (memoryCardURLRef.current) URL.revokeObjectURL(memoryCardURLRef.current)
    memoryCardURLRef.current = null
    setMemoryCardURL(null)
  }

  const clearCollagePreview = () => {
    if (collageURLRef.current) URL.revokeObjectURL(collageURLRef.current)
    collageURLRef.current = null
    setCollageURL(null)
  }

  const toggleFeaturedMemory = (id: string) => {
    setContent((current) => ({
      ...current,
      featuredMemoryId: current.featuredMemoryId === id ? null : id,
    }))
  }

  const generateYearReview = async () => {
    if (!yearReviewPhotos.length) return
    setYearReviewBusy(true)
    setErrorMessage('')
    try {
      const db = await dbPromise
      const photos: CollagePhoto[] = []
      for (const item of yearReviewPhotos) {
        const stored = await db.get('media', item.id)
        if (!stored) throw new Error(`Could not read ${item.title} from local storage.`)
        photos.push({
          blob: stored.blob,
          title: item.title,
          caption: item.caption,
          date: item.date,
        })
      }
      const poster = await createLocalPhotoCollage(
        photos,
        `${yearReviewYear} · Our Year Together`,
        'YEAR IN REVIEW',
        `${yearReviewItems.length} memories · up to ${yearReviewPhotos.length} photos in this recap`,
      )
      if (yearReviewURLRef.current) URL.revokeObjectURL(yearReviewURLRef.current)
      const url = URL.createObjectURL(poster)
      yearReviewURLRef.current = url
      setYearReviewURL(url)
    } catch (error) {
      setErrorMessage(error instanceof Error ? `Year recap could not be created: ${error.message}` : 'Year recap could not be created.')
    } finally {
      setYearReviewBusy(false)
    }
  }

  const selectMemoryCardPhoto = (id: string) => {
    const item = photoItems.find((photo) => photo.id === id)
    if (!item) return
    clearMemoryCardPreview()
    setSelectedMemoryCardId(id)
    setMemoryCardTitle(item.title)
    setMemoryCardCaption(item.caption)
    setMemoryCardDate(item.date)
  }

  const generateMemoryCard = async () => {
    if (!memoryCardPhoto) return
    setMemoryCardBusy(true)
    setErrorMessage('')
    try {
      const stored = await (await dbPromise).get('media', memoryCardPhoto.id)
      if (!stored) throw new Error(`Could not read ${memoryCardPhoto.title} from local storage.`)
      const blob = await createMemoryCardImage(stored.blob, memoryCardTitle.trim(), memoryCardCaption.trim(), memoryCardDate)
      if (memoryCardURLRef.current) URL.revokeObjectURL(memoryCardURLRef.current)
      const url = URL.createObjectURL(blob)
      memoryCardURLRef.current = url
      setMemoryCardURL(url)
    } catch (error) {
      setErrorMessage(error instanceof Error ? `Memory card could not be created: ${error.message}` : 'Memory card could not be created.')
    } finally {
      setMemoryCardBusy(false)
    }
  }

  const shareMemoryCard = async () => {
    if (!memoryCardURL) return
    try {
      const response = await fetch(memoryCardURL)
      if (!response.ok) throw new Error('Could not read the generated card image.')
      const file = new File([await response.blob()], 'our-little-universe-memory.png', { type: 'image/png' })
      if (!navigator.share || !navigator.canShare?.({ files: [file] })) {
        const link = document.createElement('a')
        link.href = memoryCardURL
        link.download = file.name
        document.body.append(link)
        link.click()
        link.remove()
        return
      }
      await navigator.share({
        files: [file],
        title: memoryCardTitle || 'A memory from Our Little Universe',
        text: memoryCardCaption,
      })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setErrorMessage(error instanceof Error ? `Memory card could not be shared: ${error.message}` : 'Memory card could not be shared.')
    }
  }

  const updateDailyAnswer = (field: 'firstAnswer' | 'secondAnswer', value: string) => {
    setContent((current) => {
      const previous = current.dailyAnswers.find((entry) => entry.date === todayDate)
      const next: DailyAnswer = {
        date: todayDate,
        question: previous?.question ?? questionOfDay,
        firstAnswer: previous?.firstAnswer ?? '',
        secondAnswer: previous?.secondAnswer ?? '',
        [field]: value,
      }
      return {
        ...current,
        dailyAnswers: previous
          ? current.dailyAnswers.map((entry) => entry.date === todayDate ? next : entry)
          : [...current.dailyAnswers, next],
      }
    })
  }

  const updateMoodEntry = (patch: Partial<Pick<MoodEntry, 'mood' | 'note'>>) => {
    setContent((current) => {
      const previous = current.moodEntries.find((entry) => entry.date === moodDate)
      const next: MoodEntry = {
        date: moodDate,
        mood: previous?.mood ?? null,
        note: previous?.note ?? '',
        ...patch,
      }
      return {
        ...current,
        moodEntries: previous
          ? current.moodEntries.map((entry) => entry.date === moodDate ? next : entry)
          : [...current.moodEntries, next],
      }
    })
  }

  const toggleCollagePhoto = (id: string) => {
    clearCollagePreview()
    setSelectedForCollage((current) => current.includes(id)
      ? current.filter((selected) => selected !== id)
      : current.length < 9 ? [...current, id] : current)
  }

  const generateCollage = async () => {
    if (!selectedCollageItems.length) return
    setCollageBusy(true)
    setErrorMessage('')
    try {
      const db = await dbPromise
      const photos: CollagePhoto[] = []
      for (const item of selectedCollageItems) {
        const stored = await db.get('media', item.id)
        if (!stored) throw new Error(`Could not read ${item.title} from local storage.`)
        photos.push({
          blob: stored.blob,
          title: item.title,
          caption: item.caption,
          date: item.date,
        })
      }
      const blob = await createLocalPhotoCollage(photos, collageTitle.trim() || 'Our Little Universe', 'OUR LITTLE UNIVERSE')
      if (collageURLRef.current) URL.revokeObjectURL(collageURLRef.current)
      const url = URL.createObjectURL(blob)
      collageURLRef.current = url
      setCollageURL(url)
    } catch (error) {
      setErrorMessage(error instanceof Error ? `Collage could not be created: ${error.message}` : 'Collage could not be created.')
    } finally {
      setCollageBusy(false)
    }
  }

  const printCollage = () => {
    if (!collageURL) return
    setPrintingCollage(true)
    document.body.classList.add('printing-collage')
    window.setTimeout(() => window.print(), 80)
  }

  const printPhotoBook = () => {
    if (!content.scrapbookPages.length) return
    document.body.classList.add('printing-photobook')
    window.setTimeout(() => window.print(), 80)
  }

  const scanPhotoLocations = async () => {
    setErrorMessage('')
    setPhotoLocations([])
    if (!photoItems.length) {
      setPhotoLocationStatus('Add photos to Memories before scanning for GPS data.')
      return
    }
    setScanningPhotoLocations(true)
    setPhotoLocationStatus(`Scanning ${photoItems.length} photos on this device…`)
    try {
      const db = await dbPromise
      const locations: PhotoLocation[] = []
      let unreadable = 0
      for (const [index, item] of photoItems.entries()) {
        setPhotoLocationStatus(`Checking photo ${index + 1} of ${photoItems.length} on this device…`)
        const stored = await db.get('media', item.id)
        if (!stored) throw new Error(`Could not read ${item.title} from local storage.`)
        try {
          const coordinates = await readGps(stored.blob)
          if (
            coordinates
            && Number.isFinite(coordinates.latitude)
            && Number.isFinite(coordinates.longitude)
            && Math.abs(coordinates.latitude) <= 90
            && Math.abs(coordinates.longitude) <= 180
          ) {
            locations.push({
              id: item.id,
              latitude: coordinates.latitude,
              longitude: coordinates.longitude,
            })
          }
        } catch {
          unreadable += 1
        }
      }
      setPhotoLocations(locations)
      const result = locations.length
        ? `${locations.length} photo${locations.length === 1 ? '' : 's'} contain GPS coordinates.`
        : 'No GPS coordinates were found in these photos.'
      setPhotoLocationStatus(unreadable ? `${result} ${unreadable} photo${unreadable === 1 ? '' : 's'} could not be read.` : result)
    } catch (error) {
      setErrorMessage(error instanceof Error ? `Photo scan failed: ${error.message}` : 'Photo scan failed.')
      setPhotoLocationStatus('')
    } finally {
      setScanningPhotoLocations(false)
    }
  }

  const toggleVoiceRecording = async (memoryId?: string) => {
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
        const relatedMemory = memoryId ? media.find((item) => item.id === memoryId) : undefined
        const item: MediaItem = {
          id: crypto.randomUUID(),
          title: relatedMemory
            ? `${relatedMemory.title} · voice note`
            : `Voice memory · ${new Date().toLocaleDateString()}`,
          caption: '',
          date: new Date().toISOString().slice(0, 10),
          album: 'Voice Memories',
          kind: 'audio',
          mime: blob.type,
          favorite: false,
          relatedMemoryId: memoryId ?? null,
        }
        void saveMediaBlob(item, blob).catch(() => setErrorMessage('The voice recording could not be saved in this browser.'))
        setRecordingVoice(false)
        setRecordingMemoryId(null)
        recorderRef.current = null
      }
      recorder.onerror = () => {
        stream.getTracks().forEach((track) => track.stop())
        setRecordingVoice(false)
        setRecordingMemoryId(null)
        setErrorMessage('The voice recording stopped unexpectedly.')
      }
      recorderRef.current = recorder
      recorder.start()
      setRecordingVoice(true)
      setRecordingMemoryId(memoryId ?? null)
    } catch {
      setErrorMessage('Microphone access was not granted, so recording could not start.')
      setRecordingMemoryId(null)
    }
  }

  const generateMovie = async () => {
    if (selectedForMovie.length === 0) {
      setErrorMessage('Choose at least one photo or video to make your movie.')
      return
    }
    if (!window.crossOriginIsolated && !Capacitor.isNativePlatform()) {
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

        {featuredMemory && <section className="section featured-memory-section" id="featured-memory">
          <div className="featured-memory-card">
            <button className="featured-memory-visual" onClick={() => setActiveMedia(featuredMemory.id)} aria-label={`View featured memory ${featuredMemory.title}`}>
              {featuredMemory.kind === 'image'
                ? <img src={objectURLs[featuredMemory.id]} alt={featuredMemory.title} />
                : <video src={objectURLs[featuredMemory.id]} muted preload="metadata" />}
            </button>
            <div className="featured-memory-copy">
              <span className="kicker">A MOMENT TO KEEP CLOSE</span>
              <h2>{featuredMemory.title}</h2>
              <p>{featuredMemory.caption || 'One of our favourite moments, featured here.'}</p>
              {isDateKey(featuredMemory.date) && <span className="featured-memory-date">{new Date(`${featuredMemory.date}T00:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</span>}
              <button className="text-link" onClick={() => toggleFeaturedMemory(featuredMemory.id)}>Remove from home <X size={13} /></button>
            </div>
          </div>
        </section>}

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
            <div className="celebration-heading">
              <div><span className="kicker">MARK THE DAYS THAT MATTER</span><h3>Our <em>anniversaries.</em></h3></div>
              <button
                className="button button-outline"
                disabled={notificationPermission === 'unsupported' || notificationPermission === 'denied'}
                onClick={() => void enableDateNotifications()}
                title={notificationPermission === 'denied' ? 'Allow notifications in your device or browser settings.' : undefined}
              >
                <Bell size={14} />
                {notificationPermission === 'granted'
                  ? 'Reminders on'
                  : notificationPermission === 'denied'
                    ? 'Notifications blocked'
                    : notificationPermission === 'unsupported'
                      ? 'Not supported'
                      : 'Enable reminders'}
              </button>
            </div>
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
            <p className="celebration-note">Mobile apps can notify you while closed; browser reminders appear while the app is open. Dates stay on this device unless you sync or restore a backup.</p>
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
                      <button className={content.featuredMemoryId === item.id ? 'featured-memory-toggle selected' : 'featured-memory-toggle'} aria-pressed={content.featuredMemoryId === item.id} onClick={() => toggleFeaturedMemory(item.id)}><Stars size={13} />{content.featuredMemoryId === item.id ? 'Featured on home' : 'Feature on home'}</button>
                      <div className="memory-voice-notes">
                        {(voiceNotesByMemory.get(item.id) ?? []).map((voice) => (
                          <audio key={voice.id} controls preload="none" src={objectURLs[voice.id]} aria-label={`Voice note for ${item.title}`} />
                        ))}
                        <button
                          className="memory-voice-record"
                          disabled={recordingVoice && recordingMemoryId !== item.id}
                          onClick={() => void toggleVoiceRecording(item.id)}
                        >
                          <AudioLines size={13} />
                          {recordingVoice && recordingMemoryId === item.id ? 'Stop recording' : 'Record voice note'}
                        </button>
                      </div>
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
          <div className="photobook-cover">
            <span className="kicker">A LITTLE BOOK OF US</span>
            <h1>Our Little <em>Universe</em></h1>
            <p>Our story, one memory at a time.</p>
            <span>{todayYear}</span>
          </div>
          <SectionHeading kicker="PAGES FROM OUR LITTLE WORLD" title={<>Our <em>scrapbook.</em></>} description="Gather favorite photos and videos with the words you want to remember." />
          <div className="scrapbook-toolbar">
            <span>Print pages individually, or make a cover-included photo book PDF.</span>
            <div>
              <button className="button button-outline" disabled={!content.scrapbookPages.length} onClick={() => window.print()}><Printer size={14} /> Print pages</button>
              <button className="button button-primary" disabled={!content.scrapbookPages.length} onClick={printPhotoBook}><BookHeart size={14} /> Photo book / Save as PDF</button>
            </div>
          </div>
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

        <section className="section together-section" id="together">
          <SectionHeading kicker="SMALL RITUALS, BIG MEMORIES" title={<>Little things, <em>together.</em></>} description="A few gentle ways to keep dreaming, checking in, and making memories." />
          <div className="ritual-grid">
            <article className="ritual-card">
              <div className="ritual-card-heading"><span className="ritual-icon"><Shuffle size={17} /></span><div><h3>Date idea jar</h3><p>Pick a little plan for your next time together.</p></div></div>
              <div className="date-idea-pick" aria-live="polite">{pickedDateIdea || 'Give the jar a shake for an idea.'}</div>
              <button className="button button-outline" disabled={!content.dateIdeas.some((idea) => idea.trim())} onClick={pickDateIdea}><Shuffle size={14} /> Pick an idea</button>
              <form className="ritual-add-form" onSubmit={addDateIdea}>
                <input aria-label="New date idea" placeholder="Add your own date idea…" value={dateIdeaDraft} onChange={(event) => setDateIdeaDraft(event.target.value)} />
                <button className="icon-button" type="submit" disabled={!dateIdeaDraft.trim()} aria-label="Add date idea"><Plus size={15} /></button>
              </form>
              <div className="date-idea-list">
                {content.dateIdeas.map((idea, index) => <div className="ritual-list-row" key={`${index}-${idea}`}>
                  <input aria-label={`Edit date idea ${index + 1}`} value={idea} onChange={(event) => setContent((current) => ({
                    ...current,
                    dateIdeas: current.dateIdeas.map((entry, entryIndex) => entryIndex === index ? event.target.value : entry),
                  }))} />
                  <button className="delete-button" onClick={() => setContent((current) => ({
                    ...current,
                    dateIdeas: current.dateIdeas.filter((_, entryIndex) => entryIndex !== index),
                  }))} aria-label={`Delete date idea ${idea}`}><Trash2 size={13} /></button>
                </div>)}
              </div>
            </article>

            <article className="ritual-card">
              <div className="ritual-card-heading"><span className="ritual-icon"><Heart size={17} /></span><div><h3>Question of the day</h3><p>A new conversation starter each day.</p></div></div>
              <p className="daily-question">{todayAnswer?.question ?? questionOfDay}</p>
              <label className="ritual-field">Your answer<textarea value={todayAnswer?.firstAnswer ?? ''} maxLength={1000} placeholder="Write a little thought…" onChange={(event) => updateDailyAnswer('firstAnswer', event.target.value)} /></label>
              <label className="ritual-field">Anii’s answer<textarea value={todayAnswer?.secondAnswer ?? ''} maxLength={1000} placeholder="Add Anii’s answer…" onChange={(event) => updateDailyAnswer('secondAnswer', event.target.value)} /></label>
              {recentAnswers.length > 0 && <div className="ritual-history">
                <span className="ritual-subheading">Recent answers</span>
                {recentAnswers.map((entry) => <details className="answer-history-item" key={entry.date}>
                  <summary>{new Date(`${entry.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · {entry.question}</summary>
                  {entry.firstAnswer.trim() && <p><strong>You:</strong> {entry.firstAnswer}</p>}
                  {entry.secondAnswer.trim() && <p><strong>Anii:</strong> {entry.secondAnswer}</p>}
                </details>)}
              </div>}
            </article>

            <article className="ritual-card">
              <div className="ritual-card-heading"><span className="ritual-icon"><Check size={17} /></span><div><h3>Our bucket list</h3><p>Little and big things you want to do together.</p></div></div>
              <form className="ritual-add-form" onSubmit={addBucketListItem}>
                <input aria-label="Bucket list idea" placeholder="Something to do together…" value={bucketListDraft} onChange={(event) => setBucketListDraft(event.target.value)} />
                <button className="icon-button" type="submit" disabled={!bucketListDraft.trim()} aria-label="Add bucket list idea"><Plus size={15} /></button>
              </form>
              {content.bucketList.length ? <div className="bucket-list">
                {content.bucketList.map((item) => <div className={item.completed ? 'bucket-list-item completed' : 'bucket-list-item'} key={item.id}>
                  <label><input type="checkbox" checked={item.completed} onChange={(event) => setContent((current) => ({
                    ...current,
                    bucketList: current.bucketList.map((entry) => entry.id === item.id ? { ...entry, completed: event.target.checked } : entry),
                  }))} /><span>{item.title}</span></label>
                  <button className="delete-button" onClick={() => setContent((current) => ({
                    ...current,
                    bucketList: current.bucketList.filter((entry) => entry.id !== item.id),
                  }))} aria-label={`Delete ${item.title}`}><Trash2 size={13} /></button>
                </div>)}
              </div> : <p className="ritual-empty">Your list is waiting for its first adventure.</p>}
            </article>

            <article className="ritual-card">
              <div className="ritual-card-heading"><span className="ritual-icon">☀</span><div><h3>Mood journal</h3><p>A local check-in for the day.</p></div></div>
              <label className="ritual-field mood-date">Choose a date<input type="date" max={todayDate} value={moodDate} onChange={(event) => setMoodDate(event.target.value)} /></label>
              <div className="mood-options" role="group" aria-label="Choose a mood">
                {MOOD_OPTIONS.map((option) => <button className={moodForDate?.mood === option.value ? 'mood-option selected' : 'mood-option'} key={option.value} aria-pressed={moodForDate?.mood === option.value} onClick={() => updateMoodEntry({ mood: option.value })}>
                  <span>{option.emoji}</span>{option.label}
                </button>)}
              </div>
              <button className="mood-clear" disabled={!moodForDate?.mood} onClick={() => updateMoodEntry({ mood: null })}>Clear mood</button>
              <label className="ritual-field">A note to remember<textarea value={moodForDate?.note ?? ''} maxLength={1200} placeholder="What’s on your mind?" onChange={(event) => updateMoodEntry({ note: event.target.value })} /></label>
              {recentMoods.length > 0 && <div className="ritual-history">
                <span className="ritual-subheading">Recent check-ins</span>
                {recentMoods.map((entry) => <div className="mood-history-item" key={entry.date}>
                  <strong>{new Date(`${entry.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</strong>
                  <span>{MOOD_OPTIONS.find((option) => option.value === entry.mood)?.emoji ?? '✎'} {MOOD_OPTIONS.find((option) => option.value === entry.mood)?.label ?? 'Note'}</span>
                  {entry.note && <p>{entry.note}</p>}
                </div>)}
              </div>}
            </article>

            <article className="ritual-card collage-card">
              <div className="ritual-card-heading"><span className="ritual-icon"><ImagePlus size={17} /></span><div><h3>Photo collage</h3><p>Choose up to nine photos and make a PNG locally.</p></div></div>
              <label className="ritual-field">Collage title<input value={collageTitle} maxLength={60} onChange={(event) => { clearCollagePreview(); setCollageTitle(event.target.value) }} /></label>
              {photoItems.length ? <div className="collage-picker">
                {photoItems.map((item) => {
                  const selected = selectedForCollage.includes(item.id)
                  return <button className={selected ? 'collage-photo selected' : 'collage-photo'} key={item.id} aria-pressed={selected} disabled={!selected && selectedForCollage.length >= 9} onClick={() => toggleCollagePhoto(item.id)} title={item.title}>
                    <img src={objectURLs[item.id]} alt={item.title} />
                    {selected && <span><Check size={13} /></span>}
                  </button>
                })}
              </div> : <p className="ritual-empty">Add photos in Memories to start a collage.</p>}
              <p className="collage-count">{selectedForCollage.length} of 9 photos selected</p>
              <button className="button button-primary" disabled={!selectedForCollage.length || collageBusy} onClick={() => void generateCollage()}>{collageBusy ? <><span className="spinner" /> Creating…</> : <><Sparkles size={14} /> Create collage</>}</button>
              {collageURL && <div className="collage-result">
                <img src={collageURL} alt={`${collageTitle || 'Our Little Universe'} photo collage`} />
                <div><a className="button button-outline" href={collageURL} download="our-little-universe-collage.png"><Download size={14} /> Download PNG</a><button className="button button-outline" onClick={printCollage}><Printer size={14} /> Print</button></div>
              </div>}
              <div id="collage-print-area" className={printingCollage && collageURL ? 'collage-print-area active' : 'collage-print-area'}>
                {collageURL && <img src={collageURL} alt={`${collageTitle || 'Our Little Universe'} photo collage`} />}
              </div>
            </article>

            <article className="ritual-card photo-map-card">
              <div className="ritual-card-heading"><span className="ritual-icon"><MapPin size={17} /></span><div><h3>Photo map</h3><p>Look for GPS coordinates stored in photo metadata.</p></div></div>
              <p className="photo-map-privacy">Scanning happens only when you tap below and stays on this device. Opening a map link sends that photo’s coordinates to OpenStreetMap.</p>
              <button className="button button-outline" disabled={!contentLoaded || scanningPhotoLocations || !photoItems.length} onClick={() => void scanPhotoLocations()}>{scanningPhotoLocations ? <><span className="spinner" /> Scanning…</> : <><MapPin size={14} /> Scan local photos</>}</button>
              {photoLocationStatus && <p className="photo-map-status" role="status">{photoLocationStatus}</p>}
              {!!photoLocations.length && <div className="photo-location-list">
                {photoLocations.filter((location) => photoItems.some((item) => item.id === location.id)).map((location) => {
                  const item = photoItems.find((photo) => photo.id === location.id)
                  if (!item) return null
                  const latitude = location.latitude.toFixed(5)
                  const longitude = location.longitude.toFixed(5)
                  const mapURL = `https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=15/${location.latitude}/${location.longitude}`
                  return <div className="photo-location-item" key={location.id}>
                    <div><strong>{item.title}</strong><span>{latitude}, {longitude}</span></div>
                    <a href={mapURL} target="_blank" rel="noreferrer">Open map <ArrowRight size={12} /></a>
                  </div>
                })}
              </div>}
            </article>

            <article className="ritual-card year-review-card">
              <div className="ritual-card-heading"><span className="ritual-icon"><CalendarDays size={17} /></span><div><h3>Year in review</h3><p>A little recap of the moments saved this year.</p></div></div>
              <label className="ritual-field">Choose a year<select value={yearReviewYear} onChange={(event) => { clearYearReview(); setYearReviewYear(event.target.value) }}>{availableReviewYears.map((year) => <option value={year} key={year}>{year}</option>)}</select></label>
              <div className="year-review-stats">
                <div><strong>{yearReviewItems.length}</strong><span>memories</span></div>
                <div><strong>{yearReviewItems.filter((item) => item.favorite).length}</strong><span>favourites</span></div>
                <div><strong>{yearReviewItems.filter((item) => item.kind === 'video').length}</strong><span>videos</span></div>
                <div><strong>{yearReviewMilestones.length}</strong><span>chapters</span></div>
              </div>
              {!!yearReviewMilestones.length && <div className="year-review-milestones">
                <span className="ritual-subheading">Timeline milestones</span>
                {yearReviewMilestones.map((entry) => <div className="year-review-milestone" key={entry.id}><span>{entry.date}</span><strong>{entry.title}</strong></div>)}
              </div>}
              {yearReviewItems.length
                ? <p className="ritual-note">{yearReviewPhotos.length ? 'The recap uses up to nine photos, favourites first.' : 'Add a photo dated this year to make a recap collage.'}</p>
                : <p className="ritual-empty">No memories are dated {yearReviewYear} yet.</p>}
              <button className="button button-primary" disabled={!yearReviewPhotos.length || yearReviewBusy} onClick={() => void generateYearReview()}>{yearReviewBusy ? <><span className="spinner" /> Making recap…</> : <><Sparkles size={14} /> Make recap collage</>}</button>
              {yearReviewURL && <div className="collage-result">
                <img src={yearReviewURL} alt={`${yearReviewYear} year-in-review collage`} />
                <a className="button button-outline" href={yearReviewURL} download={`our-little-universe-${yearReviewYear}-recap.png`}><Download size={14} /> Download recap</a>
              </div>}
            </article>

            <article className="ritual-card memory-calendar-card">
              <div className="ritual-card-heading"><span className="ritual-icon"><CalendarDays size={17} /></span><div><h3>Memory calendar</h3><p>Find the moments you saved on a particular day.</p></div></div>
              <div className="memory-calendar-header">
                <button className="icon-button" aria-label="Previous month" onClick={() => changeCalendarMonth(-1)}><ArrowLeft size={14} /></button>
                <strong>{new Date(`${calendarMonth}-01T00:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
                <button className="icon-button" aria-label="Next month" onClick={() => changeCalendarMonth(1)}><ArrowRight size={14} /></button>
              </div>
              <div className="memory-calendar-grid memory-calendar-weekdays" aria-hidden="true">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <span key={day}>{day}</span>)}
              </div>
              <div className="memory-calendar-grid">
                {calendarDays.map((date, index) => {
                  if (!date) return <span className="memory-calendar-blank" key={`blank-${index}`} />
                  const memoryCount = calendarMemoryCounts.get(date) ?? 0
                  const selected = date === selectedCalendarDate
                  return <button className={`${selected ? 'memory-calendar-day selected' : 'memory-calendar-day'}${memoryCount ? ' has-memories' : ''}`} key={date} aria-pressed={selected} aria-label={`${new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}${memoryCount ? `, ${memoryCount} memories` : ''}`} onClick={() => setSelectedCalendarDate(date)}>
                    <span>{Number(date.slice(-2))}</span>{memoryCount > 0 && <small>{memoryCount}</small>}
                  </button>
                })}
              </div>
              <div className="calendar-memory-list">
                <span className="ritual-subheading">{new Date(`${selectedCalendarDate}T00:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</span>
                {selectedCalendarMemories.length ? selectedCalendarMemories.map((item) => <button className="calendar-memory-item" key={item.id} onClick={() => setActiveMedia(item.id)}>
                  {item.kind === 'image' ? <img src={objectURLs[item.id]} alt="" /> : <span className="calendar-video-icon"><Film size={14} /></span>}
                  <span>{item.title}</span><ArrowRight size={12} />
                </button>) : <p className="ritual-empty">No photos or videos saved on this date.</p>}
              </div>
            </article>

            <article className="ritual-card couple-quiz-card">
              <div className="ritual-card-heading"><span className="ritual-icon"><Heart size={17} /></span><div><h3>Couple quiz</h3><p>Group questions into packs, take turns guessing, and keep your scores.</p></div></div>
              <div className="quiz-pack-controls">
                <label className="ritual-field">Question pack<select aria-label="Quiz question pack" value={activeQuizPack} onChange={(event) => {
                  setActiveQuizPack(event.target.value)
                  setActiveQuizId(null)
                  setQuizScore({ correct: 0, answered: 0 })
                }}>{content.quizPacks.map((pack) => <option value={pack} key={pack}>{pack}</option>)}</select></label>
                <form className="quiz-pack-form" onSubmit={addQuizPack}>
                  <input aria-label="New quiz pack name" value={quizPackDraft} maxLength={40} placeholder="New pack name…" onChange={(event) => setQuizPackDraft(event.target.value)} />
                  <button className="button button-outline" type="submit" disabled={!quizPackDraft.trim()}><Plus size={13} /> Add pack</button>
                </form>
              </div>
              {activeQuizQuestion ? <div className="quiz-round">
                <span className="ritual-subheading">Your question</span>
                <p className="daily-question">{activeQuizQuestion.prompt}</p>
                <label className="ritual-field">Your guess<textarea value={quizGuess} disabled={quizRevealed} maxLength={500} placeholder="What do you think the answer is?" onChange={(event) => setQuizGuess(event.target.value)} /></label>
                {!quizRevealed ? <button className="button button-outline" disabled={!quizGuess.trim()} onClick={() => setQuizRevealed(true)}><Eye size={14} /> Reveal answer</button> : <>
                  <div className="quiz-answer"><span className="ritual-subheading">The answer</span><p>{activeQuizQuestion.answer}</p></div>
                  <div className="form-actions"><button className="button button-primary" onClick={() => markQuizAnswer(true)}>I got it right</button><button className="button button-outline" onClick={() => markQuizAnswer(false)}>Not this time</button></div>
                </>}
              </div> : <div className="quiz-start">
                <p>{activeQuizQuestions.length ? `Ready for a question from ${activeQuizPack}?` : 'Add a few questions and answers to this pack to begin.'}</p>
                <button className="button button-outline" disabled={!activeQuizQuestions.some((question) => question.prompt.trim() && question.answer.trim())} onClick={startQuiz}><Shuffle size={14} /> Start a round</button>
                {quizScore.answered > 0 && <span className="quiz-score">This round: {quizScore.correct} / {quizScore.answered} correct</span>}
              </div>}
              {quizHistoryForPack.length > 0 && <div className="quiz-history">
                <div className="quiz-history-summary"><span>Saved score · {activeQuizPack}</span><strong>{quizHistoryForPack.filter((entry) => entry.correct).length} / {quizHistoryForPack.length} correct</strong></div>
                {recentQuizHistory.map((entry) => <div className="quiz-history-entry" key={entry.id}>
                  <span>{entry.prompt}</span><small>{new Date(`${entry.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small>
                  <strong className={entry.correct ? 'quiz-history-correct' : 'quiz-history-incorrect'}>{entry.correct ? 'Correct' : 'Not yet'}</strong>
                </div>)}
              </div>}
              <form className="quiz-question-form" onSubmit={addQuizQuestion}>
                <label className="ritual-field">Question<input value={quizDraft.prompt} maxLength={180} placeholder="What’s a memory we both love?" onChange={(event) => setQuizDraft((current) => ({ ...current, prompt: event.target.value }))} /></label>
                <label className="ritual-field">Answer<input value={quizDraft.answer} maxLength={300} placeholder="Add the answer for the reveal" onChange={(event) => setQuizDraft((current) => ({ ...current, answer: event.target.value }))} /></label>
                <button className="button button-outline" type="submit" disabled={!quizDraft.prompt.trim() || !quizDraft.answer.trim()}><Plus size={13} /> Add quiz question</button>
              </form>
              {!!activeQuizQuestions.length && <div className="quiz-question-list">
                {activeQuizQuestions.map((question) => <details className="quiz-question-editor" key={question.id}>
                  <summary>{question.prompt || 'Untitled question'}</summary>
                  <label className="ritual-field">Edit question<input value={question.prompt} maxLength={180} onChange={(event) => setContent((current) => ({
                    ...current,
                    quizQuestions: current.quizQuestions.map((entry) => entry.id === question.id ? { ...entry, prompt: event.target.value } : entry),
                  }))} /></label>
                  <label className="ritual-field">Edit answer<input value={question.answer} maxLength={300} onChange={(event) => setContent((current) => ({
                    ...current,
                    quizQuestions: current.quizQuestions.map((entry) => entry.id === question.id ? { ...entry, answer: event.target.value } : entry),
                  }))} /></label>
                  <button className="timeline-delete-button" onClick={() => {
                    setContent((current) => ({ ...current, quizQuestions: current.quizQuestions.filter((entry) => entry.id !== question.id) }))
                    if (activeQuizId === question.id) setActiveQuizId(null)
                  }}><Trash2 size={12} /> Delete question</button>
                </details>)}
              </div>}
            </article>

            <article className="ritual-card date-planner-card">
              <div className="ritual-card-heading"><span className="ritual-icon"><CalendarDays size={17} /></span><div><h3>Date planner</h3><p>Turn a jar idea into a plan you can keep.</p></div></div>
              <form className="date-plan-form" onSubmit={addDatePlan}>
                <label className="ritual-field">Date<input aria-label="Planned date" type="date" value={datePlanDraft.date} onChange={(event) => setDatePlanDraft((current) => ({ ...current, date: event.target.value }))} required /></label>
                <label className="ritual-field">Plan idea<input aria-label="Planned date idea" list="date-idea-options" value={datePlanDraft.idea} maxLength={140} placeholder="Choose or write an idea…" onChange={(event) => setDatePlanDraft((current) => ({ ...current, idea: event.target.value }))} required /></label>
                <datalist id="date-idea-options">{content.dateIdeas.filter((idea) => idea.trim()).map((idea, index) => <option value={idea} key={`${index}-${idea}`} />)}</datalist>
                <label className="ritual-field">Notes<textarea aria-label="Date plan notes" value={datePlanDraft.notes} maxLength={500} placeholder="Time, place, or little details…" onChange={(event) => setDatePlanDraft((current) => ({ ...current, notes: event.target.value }))} /></label>
                <button className="button button-outline" type="submit" disabled={!datePlanDraft.date || !datePlanDraft.idea.trim()}><Plus size={13} /> Save plan</button>
              </form>
              {content.datePlans.length ? <div className="date-plan-list">
                {[...content.datePlans].sort((first, second) => Number(first.completed) - Number(second.completed) || first.date.localeCompare(second.date)).map((plan) => <article className={plan.completed ? 'date-plan-item completed' : 'date-plan-item'} key={plan.id}>
                  <div className="date-plan-heading"><label><input type="checkbox" checked={plan.completed} onChange={(event) => setContent((current) => ({
                    ...current,
                    datePlans: current.datePlans.map((entry) => entry.id === plan.id ? { ...entry, completed: event.target.checked } : entry),
                  }))} /><span>{new Date(`${plan.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span></label><button className="delete-button" aria-label={`Delete plan ${plan.idea}`} onClick={() => setContent((current) => ({ ...current, datePlans: current.datePlans.filter((entry) => entry.id !== plan.id) }))}><Trash2 size={13} /></button></div>
                  <strong>{plan.idea}</strong>{plan.notes && <p>{plan.notes}</p>}
                </article>)}
              </div> : <p className="ritual-empty">No dates planned yet.</p>}
            </article>

            <article className="ritual-card share-memory-card">
              <div className="ritual-card-heading"><span className="ritual-icon"><Share2 size={17} /></span><div><h3>Shareable memory card</h3><p>Make a download-ready image from one of your photos.</p></div></div>
              {photoItems.length ? <div className="card-photo-picker">
                {photoItems.map((item) => <button className={selectedMemoryCardId === item.id ? 'card-photo-choice selected' : 'card-photo-choice'} key={item.id} aria-pressed={selectedMemoryCardId === item.id} title={item.title} onClick={() => selectMemoryCardPhoto(item.id)}>
                  <img src={objectURLs[item.id]} alt={item.title} />
                </button>)}
              </div> : <p className="ritual-empty">Add a photo in Memories to create a card.</p>}
              <label className="ritual-field">Title<input value={memoryCardTitle} maxLength={70} onChange={(event) => { clearMemoryCardPreview(); setMemoryCardTitle(event.target.value) }} /></label>
              <label className="ritual-field">Caption<textarea value={memoryCardCaption} maxLength={180} placeholder="Add a few words to your card…" onChange={(event) => { clearMemoryCardPreview(); setMemoryCardCaption(event.target.value) }} /></label>
              <label className="ritual-field">Date<input aria-label="Memory card date" type="date" value={memoryCardDate} onChange={(event) => { clearMemoryCardPreview(); setMemoryCardDate(event.target.value) }} /></label>
              <button className="button button-primary" disabled={!memoryCardPhoto || memoryCardBusy} onClick={() => void generateMemoryCard()}>{memoryCardBusy ? <><span className="spinner" /> Creating…</> : <><Sparkles size={14} /> Create memory card</>}</button>
              {memoryCardURL && <div className="collage-result">
                <img src={memoryCardURL} alt={`${memoryCardTitle || 'Memory'} shareable card`} />
                <div><a className="button button-outline" href={memoryCardURL} download="our-little-universe-memory.png"><Download size={14} /> Download PNG</a><button className="button button-outline" onClick={() => void shareMemoryCard()}><Share2 size={14} /> Share / save</button></div>
              </div>}
              <p className="photo-map-privacy">The card is made on this device. Sharing opens your device’s share sheet only when you tap; otherwise the button downloads it.</p>
            </article>
          </div>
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

        <section className="section cloud-sync-section">
          <div className="cloud-sync-card">
            <div className="cloud-sync-heading"><span className="kicker">YOUR ENCRYPTED SNAPSHOT, ON YOUR DEVICES</span><h2>A little <em>cloud sync.</em></h2><p>Sign in on both phones and use the same encryption password. Automatic sync sends encrypted snapshots while the app is open; it does not merge simultaneous edits.</p></div>
            {cloudAuthenticated ? <div className="cloud-sync-controls">
              <div className="cloud-account"><span>Signed in as <strong>{cloudUsername}</strong></span><button className="button button-outline" disabled={cloudBusy} onClick={() => void signOutOfCloud()}>Sign out</button></div>
              <label className="cloud-password-label">Snapshot encryption password<input type="password" autoComplete="new-password" minLength={8} value={cloudEncryptionPassword} disabled={cloudBusy || automaticCloudSync} onChange={(event) => setCloudEncryptionPassword(event.target.value)} placeholder="Use the same password on both phones" /></label>
              <div className="cloud-actions">
                {!automaticCloudSync ? <>
                  <button className="button button-primary" disabled={cloudBusy || backupBusy || !contentLoaded || cloudEncryptionPassword.length < 8} onClick={() => void uploadCloudSnapshot('enable')}><Upload size={14} /> Sync this phone automatically</button>
                  <button className="button button-outline" disabled={cloudBusy || backupBusy || cloudEncryptionPassword.length < 8} onClick={() => void downloadCloudSnapshot('enable')}><Download size={14} /> Get cloud data and sync</button>
                  <button className="button button-outline" disabled={cloudBusy || backupBusy || !contentLoaded || cloudEncryptionPassword.length < 8} onClick={() => void uploadCloudSnapshot()}><Upload size={14} /> Upload once</button>
                  <button className="button button-outline" disabled={cloudBusy || backupBusy || cloudEncryptionPassword.length < 8} onClick={() => void downloadCloudSnapshot()}><Download size={14} /> Restore once</button>
                </> : <>
                  <button className="button button-primary" disabled>Automatic sync on for this session</button>
                  <button className="button button-outline" disabled={cloudBusy} onClick={pauseAutomaticCloudSync}>Pause automatic sync</button>
                </>}
                <button className="button button-outline" disabled={cloudBusy} onClick={() => void refreshCloudSnapshot()}>Refresh status</button>
              </div>
              {cloudSnapshot?.exists && cloudSnapshot.updatedAt && <p className="cloud-snapshot-meta">Last uploaded {new Date(cloudSnapshot.updatedAt).toLocaleString()} · {Math.ceil(cloudSnapshot.size / (1024 * 1024))} MB</p>}
            </div> : <form className="cloud-login-form" onSubmit={(event) => void signInToCloud(event)}>
              <label>Sync username<input autoComplete="username" required maxLength={100} value={cloudLoginDraft.username} onChange={(event) => setCloudLoginDraft((current) => ({ ...current, username: event.target.value }))} /></label>
              <label>Sync password<input type="password" autoComplete="current-password" required maxLength={1000} value={cloudLoginDraft.password} onChange={(event) => setCloudLoginDraft((current) => ({ ...current, password: event.target.value }))} /></label>
              <button className="button button-primary" disabled={cloudBusy} type="submit">{cloudBusy ? 'Signing in…' : 'Sign in to sync'}</button>
            </form>}
            <p className="cloud-status" aria-live="polite">{cloudBusy && <span className="spinner" />} {cloudStatus}</p>
            <p className="cloud-privacy"><LockKeyhole size={12} /> Your snapshot is encrypted on this device before upload; the server cannot read it. On the first phone choose “Sync this phone automatically”; on the other choose “Get cloud data and sync.” Automatic sync checks every 15 seconds and uploads edits at most once every 4 minutes while the app is open. It replaces a whole snapshot, does not merge; simultaneous edits pause sync to protect both copies. The encryption password is kept only in app memory and must be entered again after reopening.</p>
          </div>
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
          : !appInstalled && !nativeShell && <span className="install-hint">{import.meta.env.PROD ? 'Use your browser menu to install for offline use' : 'Offline install is available in the production build'}</span>}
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
