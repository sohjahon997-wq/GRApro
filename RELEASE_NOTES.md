# GRApro 16.2.0 release notes

- Fixed the production Docker image so the privacy page required by the Service Worker cache is present.
- Added GitHub-safe `.gitignore` rules for environment files, dependencies, generated output and local QA artifacts.
- Made the production `/api/health` endpoint verify the PostgreSQL connection.
- Validated that `PUBLIC_ORIGIN` is a real origin (not a URL path), `PUBLIC_HOST` matches it, and production includes a real Google Web Client ID plus operator privacy email.
- Privacy policy contact is injected from `PRIVACY_CONTACT_EMAIL`; no real contact or OAuth credential is invented or committed.
- Improved PWA metadata and supplied dedicated favicon and Apple touch icon sizes.
- Replaced text-only navigation glyphs with crisp inline SVG icons and improved Profile button accessibility.
- Added release setup and test instructions; the standalone HTML remains local/offline and intentionally does not embed an OAuth credential.

## External configuration still owned by the operator

A real Google OAuth client, public domain, DNS, HTTPS certificate, database password, session secret and privacy contact must be entered into the private `.env` file before public deployment. Live Google sign-in cannot be truthfully marked tested until that real OAuth client is configured on the deployed HTTPS origin.
