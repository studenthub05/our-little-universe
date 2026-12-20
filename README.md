<div align="center">

# Our Little Universe

### A little place for all the moments that matter.

A romantic, mobile-friendly memory site for Anii. Keep photos, videos, notes, songs, and shared memories together in one local-first app.

</div>

> [!IMPORTANT]
> By default, memories stay on this device and are not uploaded. Optional cloud sync uploads only AES-GCM-encrypted snapshots; local device data itself is **not encrypted** or protected by an account. Cloud sync must be configured separately and explicitly enabled.

## What you can do

| Keep memories | Make something together |
| --- | --- |
| Add photos, videos, and audio; organize albums, favourites, captions, and dates. | Turn selected photos and videos into an MP4 with music, captions, transitions, and title cards. |
| Search by title, caption, date, or album; filter by album or media type; sort by date, title, or favourites. | Build scrapbook pages with notes and photos, then print them or make a cover-included photo-book PDF. |
| Add timeline chapters and attach related photos or videos. Add yearly anniversary countdowns and revisit “On this day.” | Make a photo collage, keep a shared bucket list, and save a daily question with both answers. |
| Write letters, open-when notes, and a reveal-on-demand surprise. | Keep a date-idea jar and a local mood journal; scan photo GPS metadata locally when you choose. |
| Change between Space, Rose, Lavender, and Ocean color themes. Pin a featured memory to the home page. | Plan date ideas, play a custom couple quiz, and browse memories by date in the calendar. |
| Generate a year-in-review collage from local photos. | Create downloadable memory cards; sharing uses the device share sheet only after you choose it. |
| Record voice notes and attach them to individual memories; keep a personal playlist. | Group quiz questions into packs and keep a local score history. |
| Enable anniversary and date-plan notifications for the day they occur. | Save or restore local backups. |

## Install and use offline

On a production deployment served over HTTPS (or on `localhost`), use your browser's **Install app** prompt or menu to add the site to your phone or desktop. The installed app caches its application shell so the site can reopen offline. Photos, videos, and audio are not part of the service-worker cache; they remain in this browser's IndexedDB storage, which the browser may clear. Cloud sync requires an internet connection.

The service worker is enabled for production builds and previews, not the Vite development server. It caches the app shell and static assets only, never personal media or journal entries.
Date notifications require browser permission and are delivered while the app is open. Reliable reminders while the app is closed require a separately configured push-notification server.

## Get started

**Requirements:** Node.js 22.12+ and npm.

```powershell
npm install
npm run dev
```

Open the local address printed by Vite and keep the development server running. The server's cross-origin isolation headers are required by the local FFmpeg WebAssembly video renderer.

### Production build

```powershell
npm run build
npm run preview
```

## Build native apps

The Android and iOS apps use Capacitor, and the Windows, macOS, and Linux apps use Tauri. Both package the same React interface and local-first features as the website.

### Android and iOS

Install Android Studio with its Android SDK and a compatible JDK to build Android. iOS builds require macOS and Xcode.

```powershell
npm run mobile:sync
npm run android:open
```

Open the generated project in Android Studio to run it on a device or create a signed APK/AAB. For a connected Android device or emulator, use `npm run android:run`. On macOS, use `npm run ios:open` to open Xcode or `npm run ios:run` to build and run on a simulator/device.

### Windows, macOS, and Linux

Install Rust and the platform's native build prerequisites (MSVC C++ build tools on Windows, Xcode command-line tools on macOS, or Tauri's WebKit/system packages on Linux). Then run:

```powershell
npm run desktop:dev
npm run desktop:build
```

Tauri development uses port 5174 so it can run alongside the website's Vite server on port 5173. Build release installers on each target operating system; cross-platform packaging and signing are not verified by a web build.

### Native cloud sync

Cloud sync works only after its API is deployed and configured. Native builds need the HTTPS API URL embedded during the frontend build, for example in PowerShell:

```powershell
$env:VITE_API_BASE_URL = 'https://your-api.example.com'
npm run mobile:sync
```

Set `APP_ALLOWED_ORIGINS` on the API deployment to include the app origins listed in `.env.example`. `VITE_API_BASE_URL` is public configuration, not a secret. Without it, local memories still work but native cloud sync is unavailable.

Set the same public `VITE_API_BASE_URL` for the web build and every native build, and configure the API's private MongoDB and login credentials as described below. Each native app has its own local storage origin. Existing website/browser memories do not appear automatically in the installed app; export a backup in the browser and restore it from inside the app or select it as the first device for cloud sync.

## Movie maker

Choose and reorder photos or videos, set the length and style, and select automatic orientation or a landscape, portrait, or square format. Images are fitted without cropping. Add intro and ending cards, transitions, captions, and a soundtrack selected from your files. The app renders an H.264/AAC MP4 locally; download it to play in VLC or another media player.

## Backups

- **ZIP backup:** Contains editable content and original media. It is not encrypted.
- **Encrypted backup:** A password-protected `.olu-backup` file using AES-GCM. Choose a password of at least 8 characters and keep it safe—there is no password recovery.
- **Restore:** Validates the selected backup and asks before replacing content and media in this browser. Backup files are limited to 512 MB.

## Optional cloud sync

Cloud sync stores encrypted snapshots, not a live merge. The app encrypts the complete backup on-device before upload; the server stores only ciphertext and never receives the encryption password. You can upload/restore manually, or opt into automatic sync while the app is open. Automatic sync checks for changes every 15 seconds and uploads local edits at most once every four minutes. It replaces the whole snapshot; simultaneous edits on two devices pause automatic sync rather than overwrite either copy. Choose **Sync this phone automatically** on the phone with the data, then sign in on the other phone and choose **Get cloud data and sync**. Confirm the initial restore. Use the same encryption password on both devices; it remains in memory only and must be entered again after reopening the app.

The backend uses one configured shared sync account (there is no user registration). Use a separate, strong sync login password and an encryption password of at least 8 characters. The same encryption password is required on every device. Keep an independent backup because cloud sync stores only the latest snapshot.

### Configure cloud sync locally

Create a MongoDB database, then copy `.env.example` to `.env` and set `MONGODB_URI`, `SYNC_USERNAME`, `SYNC_PASSWORD` (at least 12 characters), and a random `SESSION_SECRET` (at least 32 bytes). Keep `.env` private; it is ignored by Git.

Run the API and Vite in separate terminals:

```powershell
npm run dev:api
npm run dev
```

The Vite development server proxies `/api` requests to the local API. If you have changed the server configuration, restart both processes. Without the API and its environment variables, the local-first app still works, but cloud sign-in is unavailable.

### Deploy with Render

The included `render.yaml` is a deployment blueprint. Create a MongoDB Atlas database, deploy the blueprint in Render, and enter the required values as private Render environment variables. Its build command explicitly includes devDependencies because `NODE_ENV=production` otherwise makes npm omit the Vite and TypeScript tools needed to build. Configure Atlas network access to allow the Render service's outbound IP addresses; do not expose the database to unrestricted network access. Serve the app over HTTPS and keep the database URI, sync login, and session secret out of source control.

## Privacy and limitations

Content and media are stored in IndexedDB for this app installation. Anyone with access to the same device profile may be able to access local data. Browser storage can be cleared. Cloud sync sends encrypted snapshots only after you enable it; the cloud account is shared and the service retains the latest snapshot. Protect the sync login and encryption password, and keep a separate backup.

The photo map feature scans image GPS metadata only after you start a scan. Coordinates are displayed locally; opening a map link sends the selected coordinates to OpenStreetMap. Collages, year recaps, and memory cards are rendered on-device. Date ideas, plans, quiz questions, daily answers, bucket-list items, and mood notes are stored locally with the rest of the site content. Capacitor mobile apps use native local notifications for scheduled reminders; browser reminders require permission and the app to be open. A shareable card is only sent to a destination if you explicitly select one in your device’s share sheet.

The surprise message is hidden until revealed in the page UI, but it is **not password-protected**. Cloud sync does not provide per-user accounts, merging of simultaneous edits, background syncing while the app is closed, cloud media browsing, or server-enforced time capsules. A client-only password check would not secure private content.

Video styles are color treatments rather than full motion-graphics presets. Transitions are limited to crossfade and cut, music fades use a fixed two-second ramp, and render cancellation is not implemented. The relationship date is configured as `START_DATE` in `src/App.tsx`; the special-date description is editable and starts without an assumed meaning.

## License note

The video renderer uses `@ffmpeg/core`, distributed under GPL-2.0-or-later. Review its license obligations before redistributing this project.
