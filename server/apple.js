// « Continuer avec Apple »: cut the link with the Apple account when someone deletes their Balisou account
// (Apple, TN3194). Needs the .p8 key with « Sign in with Apple » ticked: APPLE_KEY_P8 + APPLE_KEY_ID, or, when the same
// key also does the notifications, the APNS_… ones. Never throws: the account is deleted whatever Apple answers.
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

export async function appleRevoke(code, { env = process.env, fetchImpl = fetch, logger = console } = {}) {
  const keyText = (env.APPLE_KEY_P8 || env.APNS_KEY_P8 || '').replace(/\\n/g, '\n').trim();
  const kid = env.APPLE_KEY_P8 ? env.APPLE_KEY_ID : env.APNS_KEY_ID, team = env.APNS_TEAM_ID;
  const client = env.APNS_BUNDLE_ID || 'com.balisou.app';
  if (!keyText || !kid || !team) { logger.warn?.('Apple : lien non coupé (clé absente)'); return false; }
  try {
    const secret = jwt.sign({}, crypto.createPrivateKey(keyText), { algorithm: 'ES256', keyid: kid, issuer: team, subject: client, audience: 'https://appleid.apple.com', expiresIn: '5m' });
    const post = (path, form) => fetchImpl(`https://appleid.apple.com/auth/${path}`, { method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: client, client_secret: secret, ...form }).toString() });
    const t = await post('token', { grant_type: 'authorization_code', code });
    const d = await t.json().catch(() => ({}));
    if (!t.ok || !d.refresh_token) throw new Error(`jeton ${t.status} ${d.error || ''}`);
    const r = await post('revoke', { token: d.refresh_token, token_type_hint: 'refresh_token' });
    if (!r.ok) throw new Error(`coupure ${r.status}`);
    return true;
  } catch (e) { logger.warn?.(`Apple : lien non coupé (${e.message})`); return false; }
}
