// Apple Push Notification service: notifications for the iPhone app, and the live trip on the lock screen
// (Live Activity). HTTP/2 + a signed token (ES256), no outside package.
// Turned on by APNS_KEY_P8 (the .p8 key's text), APNS_KEY_ID, APNS_TEAM_ID, APNS_BUNDLE_ID (com.balisou.app).
import http2 from 'node:http2';
import crypto from 'node:crypto';

const CATEGORY = { think: 'LOOVE_THINK', ask_home: 'LOOVE_HOME', mission_new: 'LOOVE_MISSION', mission_done: 'LOOVE_VALIDATE', message: 'LOOVE_MESSAGE' };

export function setupApns({ env = process.env, logger = console } = {}) {
  const keyText = (env.APNS_KEY_P8 || '').replace(/\\n/g, '\n').trim();
  const keyId = env.APNS_KEY_ID, teamId = env.APNS_TEAM_ID, bundle = env.APNS_BUNDLE_ID || 'com.balisou.app';
  if (!keyText || !keyId || !teamId) return null;
  let key;
  try { key = crypto.createPrivateKey(keyText); } catch (e) { logger.warn?.(`APNs : clé invalide (${e.message})`); return null; }
  const hostFor = sandbox => (sandbox ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com');

  // the provider token lives 1 hour at most; renewed every 50 min
  let tok = { at: 0, jwt: '' };
  const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  function token() {
    if (Date.now() - tok.at < 50 * 60_000) return tok.jwt;
    const head = b64({ alg: 'ES256', kid: keyId }), body = b64({ iss: teamId, iat: Math.floor(Date.now() / 1000) });
    const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    tok = { at: Date.now(), jwt: `${head}.${body}.${sig}` };
    return tok.jwt;
  }

  const sessions = {};
  function session(sandbox) {
    const h = hostFor(sandbox);
    const s = sessions[h];
    if (s && !s.closed && !s.destroyed) return s;
    const n = http2.connect(h);
    n.on('error', e => logger.warn?.(`APNs : ${e.message}`));
    n.on('goaway', () => n.close());
    n.setTimeout(10 * 60_000, () => n.close());
    sessions[h] = n;
    return n;
  }

  /** @returns {Promise<{status:number, reason?:string}>} */
  function send(deviceToken, payload, { sandbox = false, type = 'alert', topic = bundle, priority = 10, expiration = 0, collapse } = {}) {
    return new Promise(resolve => {
      let req;
      try {
        req = session(sandbox).request({
          ':method': 'POST', ':path': `/3/device/${deviceToken}`,
          authorization: `bearer ${token()}`, 'apns-topic': topic, 'apns-push-type': type,
          'apns-priority': String(priority), 'apns-expiration': String(expiration), ...(collapse ? { 'apns-collapse-id': collapse } : {}),
          'content-type': 'application/json',
        });
      } catch (e) { resolve({ status: 0, reason: e.message }); return; }
      let status = 0, data = '';
      req.setTimeout(10_000, () => { req.close(); resolve({ status: 0, reason: 'timeout' }); });
      req.on('response', h => { status = h[':status']; });
      req.on('data', c => { data += c; });
      req.on('end', () => { let reason; try { reason = JSON.parse(data || '{}').reason; } catch { /* empty */ } resolve({ status, reason }); });
      req.on('error', e => resolve({ status: 0, reason: e.message }));
      req.end(JSON.stringify(payload));
    });
  }

  /** A notification, the same as the web one (title, body, what to open). */
  const alert = (deviceToken, p, opts) => send(deviceToken, {
    aps: { alert: { title: p.title, body: p.body || '' }, sound: 'default', 'thread-id': p.kind || 'loove', 'mutable-content': 1,
      // the buttons under the notification (also on the Apple Watch): see ios/App/App/AppDelegate.swift
      ...(CATEGORY[p.kind] ? { category: CATEGORY[p.kind] } : {}) },
    kind: p.kind || null, id: p.id || null, conv: p.conv || null, place: p.place || null, by: p.by || null,
  }, { ...opts, collapse: p.kind === 'think' ? undefined : p.id ? String(p.id).slice(0, 64) : undefined });

  /** The trip on the lock screen / Dynamic Island: update or end it (iOS 16.1+). */
  const live = (activityToken, state, { end = false, sandbox = false, alertText } = {}) => send(activityToken, {
    aps: {
      timestamp: Math.floor(Date.now() / 1000), event: end ? 'end' : 'update', 'content-state': state,
      ...(end ? { 'dismissal-date': Math.floor(Date.now() / 1000) + 15 * 60 } : {}),
      ...(alertText ? { alert: { title: alertText.title, body: alertText.body } } : {}),
    },
  }, { sandbox, type: 'liveactivity', topic: `${bundle}.push-type.liveactivity`, priority: alertText || end ? 10 : 5 });

  const close = () => Object.values(sessions).forEach(s => { try { s.close(); } catch { /* closed */ } });
  return { alert, live, send, close, bundle };
}
