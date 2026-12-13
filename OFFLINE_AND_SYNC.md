# Offline and sync model

## Local-first

The single learner record lives under the versioned local storage key `grapro_unified_student_v16`. A Service Worker caches the app shell, styles, application code, course data, icons, privacy page and public config script. `/api/*` is deliberately excluded from caches.

## What works offline after the first HTTPS load

Lessons, foundation support, B2 modules, tests, vocabulary, reading, writing drafts, listening transcripts/TTS where supported, review scheduling, XP, badges, streaks, rewards, profile display from cached public fields, local reminders while the app is open, backup export/import.

## What needs internet

First Google sign-in, server re-validation of the Google session, account deletion, cloud backup/sync, cross-device sync, Web Push subscription creation/removal and server-scheduled reminders.

## Conflict safety

When a different Google `sub` is detected, the app first detaches the old device push endpoint, clears the previous cloud sync timestamp and asks for an explicit choice if local progress and the new account's cloud progress both exist. The previous local learning record is preserved; it is never silently uploaded to the new account. Offline sign-out records a local suppression flag so a remaining server cookie does not silently restore the profile on a later launch. Import/export ignores account identity and does not allow a backup file to impersonate a Google profile.

## Storage durability

The browser's persistent-storage API is requested. Resetting local learning progress preserves interface preferences and the active Google profile, but disables automatic cloud sync until the learner explicitly requests it; cloud backup remains unchanged. A browser may decline the request or clear site data. The Profile/Settings page reports whether persistent storage was granted. Learners should export backups periodically, especially before clearing browser data or changing devices.

## Standalone file vs installed PWA

The single-file `GRApro_FINAL.html` contains its style, course data, app logic and privacy text; it can be opened as a local file for offline learning and local progress on supported desktop browsers. `file://` does not provide a secure origin, so Google sign-in, Service Worker install, cloud sync and Web Push are unavailable there. For a full offline PWA experience, use the HTTPS deployment once while online, install/cache the app, then continue offline. The browser controls whether storage persistence is granted and may clear site data; export backups regularly.
