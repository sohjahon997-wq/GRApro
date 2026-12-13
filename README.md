# GRApro 16.2 · Final Offline-First Release

**A single grammar-first learning journey from B1 foundations through B2 grammar to independent B2+ use.**

Release: **16.2.0**

## What is included

- One continuous learner roadmap and one local progress record.
- 18 foundation support checkpoints mapped to the 153 Oxford Practice Grammar unit index.
- 14 Destination B2 grammar/vocabulary modules.
- Diagnostic, guided practice, spaced review, writing/speaking evidence, XP, achievements and streak rewards.
- Private learner profile with Google Identity Services sign-in (Google account only; no GRApro password login).
- Local-first course/progress storage and an installable offline PWA shell.
- Optional Google-linked cloud backup and optional Web Push reminders.
- Server, PostgreSQL schema, Docker Compose and Caddy HTTPS deployment files.

## Quick local use (offline-capable)

1. Extract the ZIP to a normal folder. Do not open `index.html` from inside the ZIP preview.
2. Open `GRApro_FINAL.html` in a current desktop browser for a self-contained local lesson experience, or use the PWA method below for installable offline use.
3. In standalone `file://` mode, learning and local progress can work, but Service Worker installation, Google sign-in, cloud sync and background push are unavailable.

## Install the offline PWA

A Service Worker requires a secure context: HTTPS on a real domain, or `localhost` during development.

1. Deploy GRApro over HTTPS (the included Docker Compose + Caddy setup is the recommended route).
2. Open `https://YOUR_DOMAIN/` once while online. Wait for the page to load and the service worker to install/cache the lesson shell.
3. In the browser menu choose **Install app** / **Add to Home Screen**.
4. Reopen the installed app. The lesson shell, foundation/B2 content, reading, vocabulary, practice, progress, rewards and reviews are cached for offline use on that device.
5. In Settings, check the persistent-storage status and export a learning backup regularly.

The first online load is necessary to cache assets. The browser or user can still clear site data; persistent storage is requested but the browser decides whether to grant it. Local data is not encrypted by this front end, so use a private device/account and do not share a browser profile.

## Google account profile (production setup)

Google sign-in is intentionally the **only profile creation/sign-in method**. In the PWA, open **Profile** from the header avatar or navigation to display the Google sign-in button. The app requests only basic identity information (`openid`, `email`, `profile`); it does not ask for access to Gmail, Drive or Calendar. There is no password form or fake local Google button. Learning itself remains usable without a profile; Google is used for a private identity and optional cross-device cloud backup.

### Configure Google Identity Services

1. Create a **Web application OAuth client** in Google Cloud Console.
2. Add the exact deployed origin, for example `https://grapro.example.com`, under **Authorized JavaScript origins**.
3. Configure the consent screen, app name, support contact, authorized domain and a real privacy-policy URL for your deployment.
4. Put the OAuth **Client ID** into `.env` as `GOOGLE_CLIENT_ID`.
5. Do not put a Google client secret in browser code. This implementation receives the Google ID credential in the browser callback and verifies it on the server using Google's auth library.
6. The server validates the token audience/signature/issuer/expiry through the Google library, requires a verified email and identifies the account by Google's stable `sub` value. It stores the profile fields needed by GRApro, not the raw ID token or Google password.

Google sign-in requires internet and an HTTPS deployment (localhost works for development). A previously cached learner can continue offline; Google session re-validation, account deletion and cloud sync wait until the server is reachable.

## Production deployment with Docker + Caddy

Requirements: a Linux host with Docker Engine and Docker Compose v2; a domain whose DNS A/AAAA records point to the host; inbound ports 80 and 443 available.

1. Copy `.env.example` to `.env`.
2. Set `PUBLIC_HOST` (hostname only, e.g. `grapro.example.com`), `PUBLIC_ORIGIN` (`https://grapro.example.com`, origin only with no path), and `PRIVACY_CONTACT_EMAIL` (a real operator-controlled address). `PUBLIC_HOST` and the hostname in `PUBLIC_ORIGIN` must match exactly.
3. Generate secrets. Example:

   ```bash
   openssl rand -hex 24   # POSTGRES_PASSWORD
   openssl rand -hex 32   # SESSION_SECRET
   ```

4. Paste those values and your real Google Web OAuth Client ID into `.env`. `SESSION_SECRET` must be at least 64 hexadecimal characters; replace all `REPLACE_WITH`, `CHANGE_ME`, and example host values. The server intentionally refuses to start with placeholder database, session, or OAuth configuration.
5. Start the stack:

   ```bash
   docker compose up -d --build
   docker compose ps
   docker compose logs -f app caddy
   ```

6. Open `https://PUBLIC_HOST/`. Caddy obtains/renews TLS certificates automatically when DNS and ports are correct.
7. Set `PRIVACY_CONTACT_EMAIL` in `.env` to an operator-controlled address. The server renders it into `privacy.html`; production startup refuses a placeholder or invalid contact. Review the privacy wording for the actual operator/retention arrangement and add the live policy URL to the Google consent screen.

The PostgreSQL port is not exposed publicly. The app is reachable only through Caddy. Keep `.env` private and backed up securely; do not add it to source control or the ZIP.

### Optional push notifications while the app is closed

Push is optional. Local reminders only run while GRApro is open. To enable background Web Push:

1. Generate VAPID keys in a trusted environment with `npx web-push generate-vapid-keys` (from the server package context, after installing dependencies).
2. Add the public key to `VAPID_PUBLIC_KEY` and the private key to `VAPID_PRIVATE_KEY` in `.env`. Keep the private key server-only.
3. Set `VAPID_SUBJECT` to a real operator contact URI, e.g. `mailto:your-real-contact@your-domain`. Placeholder contacts are rejected if push keys are configured.
4. Rebuild/restart: `docker compose up -d --build`.
5. In GRApro Profile, the learner explicitly enables reminders and grants browser notification permission.

For closed-app delivery, the learner needs a supported browser/device, HTTPS, an installed/active service worker, permission, a Google profile, working VAPID config and a reachable server scheduler. Delivery depends on browser/OS policies and network availability; do not promise that a notification always arrives at an exact minute. Reminders are sent at most once per user's selected local day/time, and the server skips a day already recorded as active.

## Profile, progress, rewards and streak

- Profile is private and tied to a verified Google `sub`; no public leaderboard is enabled.
- GRApro display nickname is optional and is not a separate login credential.
- XP is capped at **45 per local day**. GRApro levels are engagement levels, not CEFR grades.
- A streak day requires at least 3 unique learning actions across at least 2 activity types, including at least one substantive practice/reading/review/writing/speaking action. Ticking daily checkboxes alone does not count.
- Streak rewards unlock supplementary resources at 3, 7, 14 and 30 days. They do not lock core lessons and are not lost when a streak breaks.
- If a Google account changes on a device, GRApro detaches the previous device push endpoint, resets the previous cloud baseline and asks the learner to resolve local-vs-cloud progress explicitly; it does not silently upload one account's progress to another account. Signing out while offline suppresses automatic session restoration on the next launch; signing in again is an explicit action.
- Learning backup export excludes Google profile identity, session state and push subscription details. Import preserves the current device's Google identity and notification preferences.
- Deleting the Google profile deletes server-side account data and linked subscriptions. Local learning progress remains until separately reset on that device.

## Data and security notes

- The browser keeps learning state locally; PWA assets are cached by the Service Worker. API responses (Google profile, cloud progress, session state) are never cached by the Service Worker.
- Server sessions use HttpOnly, SameSite=Lax cookies; Secure cookies in production; PostgreSQL session storage; same-origin write checks; one-time login CSRF token; API/login rate limits.
- Google credentials are verified server-side. The browser stores public profile fields only; no Google password or ID token is written to localStorage.
- Backups contain educational progress and user-entered writing, so store exported JSON files privately.
- HTTPS is mandatory for real Google sign-in, Service Workers and Web Push.

## Rebuild the release artifacts

With Python 3.10+ available, run `python tools/build_release.py` from the extracted project folder. By default, it writes the self-contained `GRApro_FINAL.html`, ZIP, and SHA-256 file to `dist/`. To choose another output folder, set `GRAPRO_OUTPUT_DIR` before running the script. It refreshes the release manifest and checksums, and never packages a private `.env` file or `node_modules`.

## Development / manual server run

```bash
cd server
cp .env.example .env
npm install
npm start
```

For this direct development mode, run PostgreSQL locally and set `DATABASE_URL`, `SESSION_SECRET`, `PUBLIC_ORIGIN` and `GOOGLE_CLIENT_ID` in `server/.env`. For production use the root `.env` + Docker Compose + Caddy deployment described above.

## Content/source note

GRApro uses the two supplied books as source-mapped curriculum references: *Oxford Practice Grammar* (153 unit index and 25 test checkpoints) and *Destination B2* (14 grammar units, 14 vocabulary units, reviews and progress-test structure). The digital explanations, examples and exercises are original GRApro adaptations; protected book pages/exercise sets are not reproduced verbatim.

## Validation boundaries

Static syntax, source/content integrity, unified-state runtime logic, bilingual render paths and ZIP integrity are checked in the release QA report. Full browser end-to-end navigation was blocked by this execution environment, so it is not claimed as passed. This container cannot create the owner’s Google OAuth client, verify a real end-user Google account, deploy a public domain, provision DNS/TLS, or send a real push to a real device. The backend is provided as deployable source, but live Google/database/push integration must be configured by the operator and tested on the actual HTTPS host before public launch. Independent grammar expert review and a real-student pilot are also required before describing the learning outcome as validated.


## Release 16.1 historical notes

- One schema-v16 learner record with migration from the previous v15 record; the single B1 → B2 → B2+ journey is retained. The signed-out device keeps a local-only prior cloud-owner marker to prevent data from one Google account being silently assigned to another; it is stripped from backups and cloud progress payloads.
- Google sign-in stays optional for local learning and mandatory for creating/linking a private cloud profile. It uses only the basic identity claims needed to identify the learner.
- Sign-out and account switching are explicit; a device-local last-cloud-owner marker survives sign-out, is excluded from backups/cloud payloads, and prevents another Google identity from silently inheriting progress.
- Daily streak evidence is based on meaningful unique activity, with supplementary rewards at 3/7/14/30 days. XP is capped at 45 per learner-local day.
- A standalone HTML includes its own privacy page; the installable PWA caches the lesson shell after the first HTTPS load.
- Public deployment blocker: set a real `PRIVACY_CONTACT_EMAIL`, configure a real Google Web OAuth Client ID and domain, set strong secrets, deploy HTTPS/PostgreSQL, and configure VAPID only if background push is desired.


## 16.2.0 release verification

- `index.html` is the installable PWA entry point. Open **Profile** from the top-right profile icon or navigation to reach the Google account section. The Google Identity Services script is lazy-loaded only when the learner opens Profile; this keeps the initial/offline lesson path independent of Google.
- The server serves a public runtime `config.js` and `/api/config` containing only the Google Web Client ID and VAPID public key. Never commit a real `.env`, Google client secret, database password, session secret or VAPID private key.
- Docker copies `privacy.html` into the image because it is a mandatory Service Worker pre-cache item. The `/api/health` route checks PostgreSQL as well as the Node process.
- Production startup validates HTTPS origin format, matching `PUBLIC_HOST`, a Web OAuth Client ID and a real privacy contact email.
- Navigation icons are inline SVGs; the PWA has 32px favicon, 180px Apple touch icon, 192px and 512px application icons.

### Google OAuth setup checklist

1. In Google Cloud Console, create or select a project and configure the OAuth consent screen. Use the actual application name and a support email controlled by the operator.
2. Create an OAuth Client ID of type **Web application**. Under **Authorized JavaScript origins**, add the exact `PUBLIC_ORIGIN` (for example `https://learn.yourdomain.uz`). Do not add a path or trailing slash.
3. Copy only the client ID ending in `.apps.googleusercontent.com` into the private `.env` as `GOOGLE_CLIENT_ID`. Do not put a client secret in `index.html`, `config.js`, JavaScript, GitHub or the ZIP.
4. Point the domain DNS to the deployment host and allow inbound ports 80 and 443. Caddy obtains HTTPS automatically after DNS resolves.
5. Set a strong `POSTGRES_PASSWORD`, `SESSION_SECRET` generated with `openssl rand -hex 32`, and a real `PRIVACY_CONTACT_EMAIL`. Keep `.env` outside source control.
6. Start the stack with `docker compose up -d --build`, then check `docker compose ps`, `docker compose logs -f app caddy` and `https://YOUR_HOST/api/health`. A healthy response includes `database: "ok"`.
7. Open the HTTPS site, choose **Profile**, and complete a real Google sign-in. Confirm the email/name appears, refresh and confirm `/api/me` keeps the session, sign out, sign in with a second test account, and confirm cloud data does not cross accounts.

### Local developer checks

```bash
python qa/audit-release.py
node qa/runtime-logic-test.js
node --check assets/app.js
node --check server/index.js
cd server && npm install && npm run check
```

`npm install --package-lock-only` requires access to the npm registry. All direct server dependencies are pinned to exact versions in `server/package.json`; create and commit `server/package-lock.json` from a network-enabled developer machine before relying on `npm ci` in CI. A lock file is intentionally not fabricated when the registry is unavailable.

See [`docs/GOOGLE_OAUTH_SETUP.md`](docs/GOOGLE_OAUTH_SETUP.md) for the step-by-step Google Console and production verification procedure.

## Repository licensing

No open-source license is included in this bundle. Hosting the repository on GitHub does not by itself grant others permission to reuse or redistribute it. Choose and add a license only if the project owner intends to grant those rights.
