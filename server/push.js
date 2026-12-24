// Web Push: notifications on the lock screen (iPhone: app installed on the Home Screen, iOS 16.4+).
// VAPID keys come from the environment, or are generated once and kept in the database.
import { tr } from '../shared/tr-server.js';
import * as webpush from 'web-push';

// Only the browsers' own push services may be called (protects the server from being used to reach other hosts).
const PUSH_HOSTS = ['.googleapis.com', '.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];

export async function setupPush(db, { apns = null, subject = process.env.VAPID_SUBJECT || 'mailto:contact@duo-missions.app', allowHosts = process.env.PUSH_ALLOW_HOSTS, agent, logger = console } = {}) {
  let publicKey = process.env.VAPID_PUBLIC_KEY, privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) {
    const rows = await db.query("SELECT key, value FROM settings WHERE key IN ('vapid_public','vapid_private')");
    const kv = Object.fromEntries(rows.map(r => [r.key, r.value]));
    if (kv.vapid_public && kv.vapid_private) ({ vapid_public: publicKey, vapid_private: privateKey } = kv);
    else {
      ({ publicKey, privateKey } = webpush.generateVAPIDKeys());
      await db.query("INSERT INTO settings(key,value) VALUES('vapid_public',$1),('vapid_private',$2) ON CONFLICT (key) DO NOTHING", [publicKey, privateKey]);
      // another instance may have won the race: read back what is stored
      const again = await db.query("SELECT key, value FROM settings WHERE key IN ('vapid_public','vapid_private')");
      const k2 = Object.fromEntries(again.map(r => [r.key, r.value]));
      publicKey = k2.vapid_public; privateKey = k2.vapid_private;
    }
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);
  const extra = (allowHosts || '').split(',').map(s => s.trim()).filter(Boolean);

  function validEndpoint(endpoint) {
    let u;
    try { u = new URL(endpoint); } catch { return false; }
    if (u.protocol !== 'https:') return false;
    return extra.includes(u.hostname) || PUSH_HOSTS.some(h => u.hostname.endsWith(h));
  }

  async function sendTo(userId, payload0) {
    // in English for people whose phone isn't in French
    const [who] = await db.query('SELECT lang FROM users WHERE id=$1', [userId]).catch(() => []);
    const payload = who?.lang && who.lang !== 'fr' ? { ...payload0, title: tr(who.lang, payload0.title || ''), body: tr(who.lang, payload0.body || '') } : payload0;
    if (apns) { // the iPhone app
      const toks = await db.query('SELECT token, sandbox FROM native_push WHERE user_id=$1', [userId]).catch(() => []);
      await Promise.all(toks.map(async t => {
        const r = await apns.alert(t.token, payload, { sandbox: t.sandbox });
        if (r.status === 410 || r.reason === 'BadDeviceToken' || r.reason === 'Unregistered') await db.query('DELETE FROM native_push WHERE token=$1', [t.token]).catch(() => {});
        else if (r.status !== 200) logger.warn?.(`APNs ${r.status} ${r.reason || ''}`);
      }));
    }
    const subs = await db.query('SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id=$1', [userId]);
    await Promise.all(subs.map(async s => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 86400, urgency: 'high', timeout: 10_000, ...(agent ? { agent } : {}) });
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) await db.query('DELETE FROM push_subs WHERE endpoint=$1', [s.endpoint]).catch(() => {});
        else logger.warn?.(`push failed (${e.statusCode || e.code || e.message})`);
      }
    }));
  }

  return { publicKey, validEndpoint, sendTo, apns };
}
