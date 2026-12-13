import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { Pool } from 'pg';
import { OAuth2Client } from 'google-auth-library';
import webpush from 'web-push';
import cron from 'node-cron';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 3000);
const NODE_ENV = process.env.NODE_ENV || 'development';
const PUBLIC_ORIGIN = (process.env.PUBLIC_ORIGIN || `http://localhost:${PORT}`).replace(/\/$/, '');
const PUBLIC_HOST = process.env.PUBLIC_HOST || '';
const PRIVACY_CONTACT_EMAIL = process.env.PRIVACY_CONTACT_EMAIL || '';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const DATABASE_URL = process.env.DATABASE_URL || '';
const validGoogleWebClientId = /^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(GOOGLE_CLIENT_ID);
const isPlaceholder = value => /REPLACE_WITH|CHANGE_ME|YOUR_WEB|your-domain|example\.(com|org|net)/i.test(String(value || ''));
function validEmail(value) { return typeof value === 'string' && /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value) && !isPlaceholder(value) && !value.endsWith('.invalid'); }
function validOrigin(value) { try { const u = new URL(value); return u.origin === value && (u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(u.hostname))); } catch { return false; } }
function validVapidSubject(value) {
  if (typeof value !== 'string' || isPlaceholder(value)) return false;
  if (value.startsWith('mailto:')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.slice(7));
  if (value.startsWith('https://')) { try { const u=new URL(value); return Boolean(u.hostname && !isPlaceholder(u.hostname)); } catch { return false; } }
  return false;
}
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || '';
const pushKeysConfigured = Boolean(VAPID_PUBLIC_KEY) || Boolean(VAPID_PRIVATE_KEY);
if (Boolean(VAPID_PUBLIC_KEY) !== Boolean(VAPID_PRIVATE_KEY)) {
  console.error('Set both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY, or leave both empty.');
  process.exit(1);
}
if (pushKeysConfigured && !validVapidSubject(VAPID_SUBJECT)) {
  console.error('VAPID_SUBJECT must be a real operator contact URI (mailto: or https://) when push is configured.');
  process.exit(1);
}

if (!/^[a-f0-9]{64,}$/i.test(SESSION_SECRET)) {
  console.error('SESSION_SECRET must be a random hexadecimal secret of at least 64 characters (for example: openssl rand -hex 32).');
  process.exit(1);
}
if (!DATABASE_URL || isPlaceholder(DATABASE_URL)) {
  console.error('DATABASE_URL must point to a configured database; replace every example placeholder.');
  process.exit(1);
}
if (!validOrigin(PUBLIC_ORIGIN)) {
  console.error('PUBLIC_ORIGIN must be an origin only (scheme + host + optional port), without a path.');
  process.exit(1);
}
if (NODE_ENV === 'production') {
  let originHost = '';
  try { originHost = new URL(PUBLIC_ORIGIN).hostname; } catch {}
  if (!PUBLIC_ORIGIN.startsWith('https://') || isPlaceholder(PUBLIC_ORIGIN) || !validGoogleWebClientId || !PUBLIC_HOST || PUBLIC_HOST !== originHost || isPlaceholder(PUBLIC_HOST) || !validEmail(PRIVACY_CONTACT_EMAIL)) {
    console.error('Production requires a real HTTPS origin, matching PUBLIC_HOST, Google Web OAuth Client ID and operator privacy contact email.');
    process.exit(1);
  }
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 12, idleTimeoutMillis: 30_000 });
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID || undefined);
const PgSession = connectPgSimple(session);
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', NODE_ENV === 'production' ? 1 : false);

app.use(helmet({
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://accounts.google.com', 'https://apis.google.com', 'https://www.gstatic.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://accounts.google.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'", 'https://accounts.google.com', 'https://www.googleapis.com', 'https://www.gstatic.com'],
      frameSrc: ['https://accounts.google.com'],
      workerSrc: ["'self'", 'blob:'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"]
    }
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}));
app.use((_req,res,next)=>{res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), notifications=(self)');next();});
app.use(express.json({ limit: '8mb', strict: true }));
app.use(session({
  name: 'grapro.sid',
  store: new PgSession({ pool, tableName: 'grapro_sessions', createTableIfMissing: true, pruneSessionInterval: 15 * 60 }),
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/'
  }
}));

const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 180, standardHeaders: 'draft-7', legacyHeaders: false });
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false });
app.use('/api', apiLimiter);

function requireSameOrigin(req, res, next) {
  const origin = req.get('origin');
  const marker = req.get('x-grapro-request');
  if (origin !== PUBLIC_ORIGIN || marker !== '1') return res.status(403).json({ error: 'Request origin could not be verified.' });
  next();
}
function requireLoginCsrf(req, res, next) {
  const expected = req.session?.loginCsrfToken;
  const supplied = req.body?.csrfToken;
  if (typeof expected !== 'string' || typeof supplied !== 'string' || expected.length !== supplied.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(supplied))) {
    return res.status(403).json({ error: 'Secure login check failed. Please reload and try again.' });
  }
  delete req.session.loginCsrfToken;
  req.session.save(err => err ? next(err) : next());
}
function requireUser(req, res, next) {
  if (!req.session?.googleSub) return res.status(401).json({ error: 'Google sign-in is required.' });
  req.googleSub = req.session.googleSub;
  next();
}
function validTimeZone(value) {
  if (typeof value !== 'string' || value.length > 80) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }).format(); return true; } catch { return false; }
}
function localParts(timeZone, now = new Date()) {
  const dateParts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const timeParts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const take = (parts, type) => parts.find(x => x.type === type)?.value || '';
  return { date: `${take(dateParts,'year')}-${take(dateParts,'month')}-${take(dateParts,'day')}`, time: `${take(timeParts,'hour')}:${take(timeParts,'minute')}` };
}
function publicUser(row) {
  return {
    googleSub: row.google_sub,
    email: row.email,
    createdAt: row.created_at?.toISOString?.() || null,
    name: row.name,
    picture: row.picture,
    nickname: row.nickname || '',
    provider: 'Google',
    timezone: row.timezone,
    preferences: row.preferences || { notifications: { enabled: false, reminderTime: '19:00' } }
  };
}
async function destroySession(req) {
  await new Promise(resolve => req.session?.destroy(() => resolve()));
}
async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS grapro_users (
      google_sub TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      email_verified BOOLEAN NOT NULL DEFAULT FALSE,
      name TEXT NOT NULL DEFAULT '',
      picture TEXT NOT NULL DEFAULT '',
      nickname TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT 'UTC',
      preferences JSONB NOT NULL DEFAULT '{"notifications":{"enabled":false,"reminderTime":"19:00"}}'::jsonb,
      last_active_date DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS grapro_progress (
      google_sub TEXT PRIMARY KEY REFERENCES grapro_users(google_sub) ON DELETE CASCADE,
      progress JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS grapro_push_subscriptions (
      id BIGSERIAL PRIMARY KEY,
      google_sub TEXT NOT NULL REFERENCES grapro_users(google_sub) ON DELETE CASCADE,
      endpoint TEXT NOT NULL,
      subscription JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(google_sub, endpoint)
    );
    CREATE TABLE IF NOT EXISTS grapro_activity_days (
      google_sub TEXT NOT NULL REFERENCES grapro_users(google_sub) ON DELETE CASCADE,
      local_date DATE NOT NULL,
      timezone TEXT NOT NULL,
      event_keys TEXT[] NOT NULL,
      event_types TEXT[] NOT NULL,
      received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY(google_sub, local_date)
    );
    CREATE TABLE IF NOT EXISTS grapro_notification_log (
      google_sub TEXT NOT NULL REFERENCES grapro_users(google_sub) ON DELETE CASCADE,
      local_date DATE NOT NULL,
      sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY(google_sub, local_date)
    );
    CREATE INDEX IF NOT EXISTS grapro_push_user_idx ON grapro_push_subscriptions(google_sub);
    CREATE INDEX IF NOT EXISTS grapro_users_reminder_idx ON grapro_users(updated_at);
  `);
}

app.get('/api/csrf', (req, res, next) => {
  // A same-origin, session-bound one-time token protects the Google sign-in callback.
  req.session.loginCsrfToken = randomBytes(32).toString('hex');
  req.session.save(err => {
    if (err) return next(err);
    res.set('Cache-Control', 'no-store').json({ csrfToken: req.session.loginCsrfToken });
  });
});

app.get('/api/config', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({ googleClientId: GOOGLE_CLIENT_ID, vapidPublicKey: VAPID_PUBLIC_KEY });
});
app.get('/api/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok: true, database: 'ok', service: 'grapro-api', time: new Date().toISOString() }); }
  catch { res.status(503).json({ ok: false, database: 'unavailable', service: 'grapro-api' }); }
});

app.post('/api/auth/google', requireSameOrigin, loginLimiter, requireLoginCsrf, async (req, res, next) => {
  if (!GOOGLE_CLIENT_ID) return res.status(503).json({ error: 'Google sign-in is not configured on this deployment.' });
  const credential = req.body?.credential;
  if (typeof credential !== 'string' || credential.length > 12_000) return res.status(400).json({ error: 'Missing Google credential.' });
  let ticket;
  try {
    ticket = await googleClient.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
  } catch {
    return res.status(401).json({ error: 'Google credential could not be verified.' });
  }
  try {
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email || payload.email_verified !== true) return res.status(401).json({ error: 'Google account email is not verified.' });
    const email = String(payload.email).toLowerCase();
    const name = String(payload.name || email.split('@')[0]).slice(0, 120);
    const picture = typeof payload.picture === 'string' && payload.picture.startsWith('https://') ? payload.picture.slice(0, 2000) : '';
    const tz = validTimeZone(req.body?.timezone) ? req.body.timezone : 'UTC';
    const result = await pool.query(
      `INSERT INTO grapro_users(google_sub,email,email_verified,name,picture,timezone)
       VALUES($1,$2,TRUE,$3,$4,$5)
       ON CONFLICT(google_sub) DO UPDATE SET email=EXCLUDED.email,email_verified=TRUE,name=EXCLUDED.name,picture=EXCLUDED.picture,timezone=EXCLUDED.timezone,updated_at=NOW()
       RETURNING *`, [payload.sub, email, name, picture, tz]
    );
    await new Promise((resolve, reject) => req.session.regenerate(err => err ? reject(err) : resolve()));
    req.session.googleSub = payload.sub;
    req.session.save(err => {
      if (err) return next(err);
      res.set('Cache-Control', 'no-store').json({ user: publicUser(result.rows[0]) });
    });
  } catch (err) { next(err); }
});

app.get('/api/me', requireUser, async (req, res, next) => {
  try {
    const r = await pool.query('SELECT * FROM grapro_users WHERE google_sub=$1', [req.googleSub]);
    if (!r.rowCount) { await destroySession(req); return res.status(401).json({ error: 'Profile no longer exists.' }); }
    res.set('Cache-Control', 'no-store').json({ user: publicUser(r.rows[0]) });
  } catch (err) { next(err); }
});
app.post('/api/auth/logout', requireSameOrigin, requireUser, async (req, res, next) => {
  try {
    // Sign-out also disables remote reminders and removes this account's push endpoints.
    await pool.query(
      `UPDATE grapro_users
       SET preferences=jsonb_set(COALESCE(preferences,'{}'::jsonb),'{notifications,enabled}','false'::jsonb,true), updated_at=NOW()
       WHERE google_sub=$1`, [req.googleSub]
    );
    await pool.query('DELETE FROM grapro_push_subscriptions WHERE google_sub=$1', [req.googleSub]);
    await destroySession(req);
    res.clearCookie('grapro.sid', { path: '/', sameSite: 'lax', secure: NODE_ENV === 'production' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});
app.patch('/api/profile', requireSameOrigin, requireUser, async (req, res, next) => {
  try {
    const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname.trim().slice(0, 40) : '';
    const r = await pool.query('UPDATE grapro_users SET nickname=$2,updated_at=NOW() WHERE google_sub=$1 RETURNING nickname', [req.googleSub, nickname]);
    res.json({ nickname: r.rows[0]?.nickname || '' });
  } catch (err) { next(err); }
});
app.patch('/api/preferences', requireSameOrigin, requireUser, async (req, res, next) => {
  try {
    const timezone = validTimeZone(req.body?.timezone) ? req.body.timezone : null;
    const incoming = req.body?.notifications || {};
    const enabled = typeof incoming.enabled === 'boolean' ? incoming.enabled : false;
    const reminderTime = typeof incoming.reminderTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(incoming.reminderTime) ? incoming.reminderTime : '19:00';
    const patch = { notifications: { enabled, reminderTime } };
    await pool.query(
      `UPDATE grapro_users SET preferences=COALESCE(preferences,'{}'::jsonb)||$2::jsonb,timezone=COALESCE($3,timezone),updated_at=NOW() WHERE google_sub=$1`,
      [req.googleSub, JSON.stringify(patch), timezone]
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
});

app.get('/api/progress', requireUser, async (req, res, next) => {
  try {
    const r = await pool.query('SELECT progress,updated_at FROM grapro_progress WHERE google_sub=$1', [req.googleSub]);
    res.set('Cache-Control', 'no-store').json({ progress: r.rows[0]?.progress || null, updatedAt: r.rows[0]?.updated_at?.toISOString() || null });
  } catch (err) { next(err); }
});
app.put('/api/progress', requireSameOrigin, requireUser, async (req, res, next) => {
  try {
    const progress = req.body?.progress;
    if (!progress || typeof progress !== 'object' || Array.isArray(progress)) return res.status(400).json({ error: 'Invalid progress payload.' });
    const safe = { ...progress, profile: null, auth: {}, meta: { ...(progress.meta || {}), syncConflict: null } };
    const serialized = JSON.stringify(safe);
    if (Buffer.byteLength(serialized, 'utf8') > 7_500_000) return res.status(413).json({ error: 'Progress backup is too large.' });
    const r = await pool.query(
      `INSERT INTO grapro_progress(google_sub,progress,updated_at) VALUES($1,$2::jsonb,NOW())
       ON CONFLICT(google_sub) DO UPDATE SET progress=EXCLUDED.progress,updated_at=NOW() RETURNING updated_at`,
      [req.googleSub, serialized]
    );
    res.json({ updatedAt: r.rows[0].updated_at.toISOString() });
  } catch (err) { next(err); }
});

app.post('/api/activity/batch', requireSameOrigin, requireUser, async (req, res, next) => {
  try {
    const events = Array.isArray(req.body?.events) ? req.body.events.slice(0, 60) : [];
    let accepted = 0;
    for (const event of events) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(event?.date || '') || !validTimeZone(event?.timezone)) continue;
      const date = event.date;
      const eventKeys = Array.isArray(event.eventKeys) ? [...new Set(event.eventKeys.filter(x => typeof x === 'string' && x.length <= 160))] : [];
      const eventTypes = Array.isArray(event.eventTypes) ? event.eventTypes.filter(x => typeof x === 'string') : [];
      const allowed = new Set(['lesson','practice','vocab','reading','listening','writing','speaking','review']);
      const kinds = new Set(eventTypes.filter(x => allowed.has(x)));
      if (eventKeys.length < 3 || eventKeys.length !== eventTypes.length || kinds.size < 2 || !['practice','reading','review','writing','speaking'].some(x => kinds.has(x))) continue;
      const age = (Date.now() - Date.parse(`${date}T00:00:00Z`)) / 86400000;
      if (!Number.isFinite(age) || age < -1 || age > 45) continue;
      await pool.query(
        `INSERT INTO grapro_activity_days(google_sub,local_date,timezone,event_keys,event_types)
         VALUES($1,$2::date,$3,$4,$5)
         ON CONFLICT(google_sub,local_date) DO UPDATE SET timezone=EXCLUDED.timezone,event_keys=EXCLUDED.event_keys,event_types=EXCLUDED.event_types,received_at=NOW()`,
        [req.googleSub, date, event.timezone, eventKeys, eventTypes]
      );
      await pool.query('UPDATE grapro_users SET last_active_date=GREATEST(COALESCE(last_active_date,$2::date),$2::date),timezone=$3,updated_at=NOW() WHERE google_sub=$1', [req.googleSub, date, event.timezone]);
      accepted++;
    }
    res.json({ accepted });
  } catch (err) { next(err); }
});

app.post('/api/push/subscribe', requireSameOrigin, requireUser, async (req, res, next) => {
  try {
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return res.status(503).json({ error: 'Push notifications are not configured.' });
    const sub = req.body?.subscription;
    if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || typeof sub.keys?.p256dh !== 'string' || typeof sub.keys?.auth !== 'string') return res.status(400).json({ error: 'Invalid push subscription.' });
    await pool.query(
      `INSERT INTO grapro_push_subscriptions(google_sub,endpoint,subscription) VALUES($1,$2,$3::jsonb)
       ON CONFLICT(google_sub,endpoint) DO UPDATE SET subscription=EXCLUDED.subscription,created_at=NOW()`,
      [req.googleSub, sub.endpoint, JSON.stringify(sub)]
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
});
app.delete('/api/push/subscribe', requireSameOrigin, requireUser, async (req, res, next) => {
  try {
    const endpoint = req.body?.endpoint;
    if (typeof endpoint === 'string') await pool.query('DELETE FROM grapro_push_subscriptions WHERE google_sub=$1 AND endpoint=$2', [req.googleSub, endpoint]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

app.delete('/api/account', requireSameOrigin, requireUser, async (req, res, next) => {
  try {
    // Cascades remove profile, cloud progress, activity history, push endpoints and reminder logs.
    await pool.query('DELETE FROM grapro_users WHERE google_sub=$1', [req.googleSub]);
    // Invalidate every active device session for this Google identity, not only this browser.
    await pool.query("DELETE FROM grapro_sessions WHERE sess->>'googleSub'=$1", [req.googleSub]);
    await destroySession(req);
    res.clearCookie('grapro.sid', { path: '/', sameSite: 'lax', secure: NODE_ENV === 'production' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

function serveNoCache(file) {
  return (_req, res) => { res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(ROOT, file)); };
}
app.get('/', serveNoCache('index.html'));
app.get('/index.html', serveNoCache('index.html'));
app.get('/privacy.html', async (_req, res, next) => {
  try {
    const html = await readFile(path.join(ROOT, 'privacy.html'), 'utf8');
    const contact = validEmail(PRIVACY_CONTACT_EMAIL) ? PRIVACY_CONTACT_EMAIL : 'Operator contact not configured';
    res.set('Cache-Control', 'no-cache').type('html').send(html.replaceAll('Contact address is published by the service operator at deployment.', contact));
  } catch (err) { next(err); }
});
app.get('/GRApro_FINAL.html', serveNoCache('GRApro_FINAL.html'));
app.get('/config.js', (_req, res) => {
  res.type('application/javascript').set('Cache-Control', 'no-store').send(`window.GRAproConfig = { apiBaseUrl: '', googleClientId: ${JSON.stringify(GOOGLE_CLIENT_ID)}, vapidPublicKey: ${JSON.stringify(VAPID_PUBLIC_KEY)} };`);
});
app.get('/sw.js', (_req, res) => res.set({ 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' }).sendFile(path.join(ROOT, 'sw.js')));
app.get('/manifest.webmanifest', serveNoCache('manifest.webmanifest'));
for (const folder of ['assets', 'data', 'icons']) {
  app.use(`/${folder}`, express.static(path.join(ROOT, folder), { dotfiles: 'deny', index: false, fallthrough: true, maxAge: NODE_ENV === 'production' ? '1h' : 0 }));
}
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'API route not found.' });
  res.status(404).send('Not found');
});
app.use((err, _req, res, _next) => {
  console.error(err);
  if (res.headersSent) return;
  res.status(500).json({ error: 'GRApro server could not complete the request.' });
});

async function runReminderScheduler() {
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return;
  const users = await pool.query(`
    SELECT u.google_sub,u.timezone,u.preferences,
           COALESCE((p.progress->'streak'->>'current')::integer,0) AS current_streak,
           COALESCE(p.progress->'settings'->>'lang','en') AS language
    FROM grapro_users u
    LEFT JOIN grapro_progress p ON p.google_sub=u.google_sub
    WHERE COALESCE((u.preferences->'notifications'->>'enabled')::boolean,FALSE)=TRUE
      AND NOT EXISTS (
        SELECT 1 FROM grapro_activity_days d
        WHERE d.google_sub=u.google_sub
          AND d.local_date=(NOW() AT TIME ZONE u.timezone)::date
          AND d.timezone=u.timezone
      )
  `);
  for (const user of users.rows) {
    try {
      const timezone = validTimeZone(user.timezone) ? user.timezone : 'UTC';
      const local = localParts(timezone);
      const reminderTime = user.preferences?.notifications?.reminderTime || '19:00';
      if (local.time < reminderTime) continue;
      const subs = await pool.query('SELECT id,subscription FROM grapro_push_subscriptions WHERE google_sub=$1', [user.google_sub]);
      if (!subs.rowCount) continue;
      const logged = await pool.query('INSERT INTO grapro_notification_log(google_sub,local_date) VALUES($1,$2::date) ON CONFLICT DO NOTHING RETURNING google_sub', [user.google_sub, local.date]);
      if (!logged.rowCount) continue;
      const streak = Math.max(0, Number(user.current_streak) || 0);
      const uz = user.language === 'uz';
      const body = uz
        ? (streak ? `Sizning ${streak} kunlik o‘quv streakingiz bor. Bugungi qisqa grammar vazifasini bajaring.` : 'Bugungi qisqa grammar vazifalari tayyor. O‘zingizga qulay paytda boshlang.')
        : (streak ? `You have a ${streak}-day learning streak. Complete today's short grammar task to keep your rhythm.` : "Today's short grammar tasks are ready. Start whenever it suits you.");
      const payload = JSON.stringify({ title: 'GRApro · ' + (uz ? 'O‘quv ritmi' : 'Learning rhythm'), body, url: './index.html', tag: `grapro-reminder-${local.date}` });
      let delivered = 0;
      for (const sub of subs.rows) {
        try { await webpush.sendNotification(sub.subscription, payload); delivered++; }
        catch (err) { if (err.statusCode === 404 || err.statusCode === 410) await pool.query('DELETE FROM grapro_push_subscriptions WHERE id=$1', [sub.id]); else console.error('Push delivery failed:', err.statusCode || err.message); }
      }
      // If every endpoint failed, release today's claim. The scheduler will retry on a later minute.
      if (delivered === 0) await pool.query('DELETE FROM grapro_notification_log WHERE google_sub=$1 AND local_date=$2::date', [user.google_sub, local.date]);
    } catch (err) { console.error('Reminder scheduler row failed:', err.message); }
  }
}

async function main() {
  await initDatabase();
  if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  cron.schedule('* * * * *', () => runReminderScheduler().catch(err => console.error('Reminder scheduler failed:', err.message)));
  app.listen(PORT, () => console.log(`GRApro server ready at ${PUBLIC_ORIGIN}`));
}
main().catch(err => { console.error('Could not start GRApro:', err); process.exit(1); });
