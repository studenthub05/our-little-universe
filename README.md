<div align="center">

# Our Little Universe

### A little place for all the moments that matter.

A romantic, mobile-friendly memory site for Anii. Keep photos, videos, notes, songs, and shared memories together in one local-first app.

</div>

> [!IMPORTANT]
> Your memories stay in this browser on this device. They are not uploaded or synced, but local browser data is **not encrypted** and is not protected by an account or admin login.

## What you can do

| Keep memories | Make something together |
| --- | --- |
| Add photos, videos, and audio; organize albums, favourites, captions, and dates. | Turn selected photos and videos into an MP4 with music, captions, transitions, and title cards. |
| Search by title, caption, date, or album; filter by album or media type; sort by date, title, or favourites. | Build scrapbook pages with notes and photos, then print them or save as PDF. |
| Add timeline chapters and attach related photos or videos. Add yearly anniversary countdowns and revisit “On this day.” | Make a photo collage, keep a shared bucket list, and save a daily question with both answers. |
| Write letters, open-when notes, and a reveal-on-demand surprise. | Keep a date-idea jar and a local mood journal; scan photo GPS metadata locally when you choose. |
| Change between Space, Rose, Lavender, and Ocean color themes. Pin a featured memory to the home page. | Plan date ideas, play a custom couple quiz, and browse memories by date in the calendar. |
| Generate a year-in-review collage from local photos. | Create downloadable memory cards; sharing uses the device share sheet only after you choose it. |
| Record voice memories and keep a personal playlist. | Save or restore local backups. |

## Install and use offline

On a production deployment served over HTTPS (or on `localhost`), use your browser's **Install app** prompt or menu to add the site to your phone or desktop. The installed app caches its application shell so the site can reopen offline. Photos, videos, and audio are not part of the service-worker cache and are not synced; they remain in this browser's IndexedDB storage, which the browser may clear.

The service worker is enabled for production builds and previews, not the Vite development server. It caches the app shell and static assets only, never personal media or journal entries.

## Get started

**Requirements:** Node.js 20.19+ or 22.12+, and npm.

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

## Movie maker

Choose and reorder photos or videos, set the length and style, and select automatic orientation or a landscape, portrait, or square format. Images are fitted without cropping. Add intro and ending cards, transitions, captions, and a soundtrack selected from your files. The app renders an H.264/AAC MP4 locally; download it to play in VLC or another media player.

## Backups

- **ZIP backup:** Contains editable content and original media. It is not encrypted.
- **Encrypted backup:** A password-protected `.olu-backup` file using AES-GCM. Choose a password of at least 8 characters and keep it safe—there is no password recovery.
- **Restore:** Validates the selected backup and asks before replacing content and media in this browser. Backup files are limited to 512 MB.

## Privacy and limitations

Content and media are stored in IndexedDB for the current browser origin. Anyone with access to the same browser profile and site origin may be able to access them. Browser storage can be cleared; it does not sync across devices. Keep important backups somewhere private.

The photo map feature scans image GPS metadata only after you start a scan. Coordinates are displayed locally; opening a map link sends the selected coordinates to OpenStreetMap. Collages, year recaps, and memory cards are rendered on-device. Date ideas, plans, quiz questions, daily answers, bucket-list items, and mood notes are stored locally with the rest of the site content. A shareable card is only sent to a destination if you explicitly select one in your device’s share sheet.

The surprise message is hidden until revealed in the page UI, but it is **not password-protected**. This app does not include a backend, authenticated admin dashboard, cloud media storage, or server-enforced time capsules. A client-only password check would not secure private content.

Video styles are color treatments rather than full motion-graphics presets. Transitions are limited to crossfade and cut, music fades use a fixed two-second ramp, and render cancellation is not implemented. The relationship date is configured as `START_DATE` in `src/App.tsx`; the special-date description is editable and starts without an assumed meaning.

## License note

The video renderer uses `@ffmpeg/core`, distributed under GPL-2.0-or-later. Review its license obligations before redistributing this project.
