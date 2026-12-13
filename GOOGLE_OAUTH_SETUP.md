# Google OAuth deployment checklist

The normal PWA entry point is `index.html`. The learner opens **Profile** using the profile control in the application header or the Profile navigation item. Only then does `assets/app.js` load Google Identity Services from `https://accounts.google.com/gsi/client` and render Google's official sign-in button. This is deliberately lazy-loaded so offline lessons do not depend on Google.

## Google Cloud configuration

1. Choose the Google Cloud project that will own GRApro's OAuth configuration. Configure the OAuth consent screen and use the real operator/support email and the actual deployed application domain.
2. Create an OAuth client whose application type is **Web application**.
3. Add the exact site origin to **Authorized JavaScript origins**. Example: `https://learn.example.uz`. An origin consists only of scheme, hostname and optional port; do not add `/`, a page path or query string.
4. Copy the **Client ID** only. It must end with `.apps.googleusercontent.com`. No Google client secret is used by this browser sign-in flow. Never put a client secret into the app.
5. Add the client ID to the private deployment `.env` as `GOOGLE_CLIENT_ID`. The server exposes only this public client ID through `/config.js` and `/api/config`.

## Required environment

Copy `.env.example` to `.env` and configure:

- `PUBLIC_HOST`: hostname only; it must match the hostname of `PUBLIC_ORIGIN`.
- `PUBLIC_ORIGIN`: exact HTTPS origin.
- `PRIVACY_CONTACT_EMAIL`: a real address controlled by the operator.
- `GOOGLE_CLIENT_ID`: real Google Web Client ID.
- `POSTGRES_PASSWORD`: strong random database password.
- `SESSION_SECRET`: at least 64 hexadecimal characters; generate with `openssl rand -hex 32`.

Keep `.env` private. The `.gitignore` in this release excludes it. Never commit credentials, database passwords, the session secret or VAPID private key.

## Start and verify

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f app caddy
```

Open `https://PUBLIC_HOST/`, select **Profile**, and complete Google sign-in. The server verifies the credential signature, issuer, expiry, audience and verified email before creating the private GRApro profile. Refresh the page and confirm the session remains active. Then sign out and test a second Google account to verify account switching and cloud-progress isolation.

The app's `/api/health` endpoint returns success only when PostgreSQL responds to `SELECT 1`. The Docker image must include `privacy.html`; this is a required Service Worker pre-cache asset.

## Boundaries

A configured client ID, deployed domain, DNS and a real browser session are external operator resources. Static tests cannot prove a real Google login. Until the live flow is tested on the final HTTPS origin, report live OAuth as **not run**, not as passed. Google login is unavailable in the standalone `file://` HTML; use the HTTPS PWA/server deployment for account features.
