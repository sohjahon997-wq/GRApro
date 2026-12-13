# Release file map

- `GRApro_FINAL.html` — self-contained local HTML build.
- `index.html` — installable PWA entry.
- `assets/` — app CSS and JavaScript.
- `data/` — source-mapped curriculum and assessment data.
- `icons/`, `manifest.webmanifest`, `sw.js` — PWA/offline shell and multi-size app icons.
- `server/` — Google identity verification, private profile, cloud progress, streak activity and push backend.
- `docker-compose.yml`, `server/Dockerfile`, `Caddyfile` — deployment stack.
- `.env.example` — production configuration template; placeholders only. `.gitignore` protects private environment files.
- `privacy.html`, `docs/` — privacy and operational docs.
- `qa/` — release validation, checksums and smoke-test reports.
- `RELEASE_NOTES.md` — changes in release 16.2.0.

## Learner profile and offline behavior

- Google Identity Services is the only account sign-in/profile-link method. The course can still be used locally without creating an account.
- The first Google verification requires internet and HTTPS. A previously loaded PWA or the standalone HTML can continue local learning offline.
- The local learner record is one schema-v16 store; the device-only last-cloud-owner marker is never exported or sent with cloud progress.
- Profile settings include display nickname, weekly goal, XP/level, streak calendar, achievements, supplementary streak rewards, reminder controls, export/import, cloud sync conflict resolution, cloud-profile deletion and local-data reset.
- Background push is optional and requires user permission, HTTPS, a service worker, Google-linked session, VAPID key pair and a server scheduler. Local reminders are best-effort while the app is open.
