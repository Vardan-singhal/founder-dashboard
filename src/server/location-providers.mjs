import { createSign } from 'node:crypto';

const oauth = 'https://oauth2.googleapis.com/token';
let access;

async function googleAccessToken() {
  if (access?.until > Date.now()) return access.token;
  const email = process.env.LOCATION_GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.LOCATION_GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!email || !key) throw new Error('Play Integrity credentials are unavailable.');
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const input = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({
    iss: email, scope: 'https://www.googleapis.com/auth/playintegrity', aud: oauth, iat: now, exp: now + 3000,
  });
  const assertion = input + '.' + createSign('RSA-SHA256').update(input).sign(key, 'base64url');
  const response = await fetch(oauth, { method: 'POST', body: new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion,
  }), signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Google OAuth failed.');
  const data = await response.json();
  if (!data.access_token) throw new Error('Google OAuth returned no access token.');
  access = { token: data.access_token, until: Date.now() + Math.max(0, data.expires_in - 60) * 1000 };
  return access.token;
}

export async function playIntegrity(token, hash, issuedAt, now = Date.now()) {
  const pkg = process.env.LOCATION_ANDROID_PACKAGE;
  const certificate = process.env.LOCATION_ANDROID_CERT_SHA256?.trim().replace(/=+$/, '');
  if (!pkg || !/^[a-zA-Z0-9_.]+$/.test(pkg) || !certificate || !token) return null;
  const authorization = await googleAccessToken();
  const response = await fetch('https://playintegrity.googleapis.com/v1/' + pkg + ':decodeIntegrityToken', {
    method: 'POST', headers: { Authorization: 'Bearer ' + authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify({ integrityToken: token }), signal: AbortSignal.timeout(8000),
  });
  if (response.status === 400) return false;
  if (!response.ok) return null;
  const { tokenPayloadExternal: data } = await response.json();
  const details = data?.requestDetails;
  const timestamp = Number(details?.timestampMillis);
  return details?.requestPackageName === pkg && details.requestHash === hash &&
    timestamp >= issuedAt - 5000 && timestamp <= now + 5000 && now - timestamp <= 65000 &&
    data.appIntegrity?.packageName === pkg && data.appIntegrity?.appRecognitionVerdict === 'PLAY_RECOGNIZED' &&
    data.appIntegrity?.certificateSha256Digest?.some((value) => value.replace(/=+$/, '') === certificate) &&
    data.deviceIntegrity?.deviceRecognitionVerdict?.includes('MEETS_DEVICE_INTEGRITY') &&
    data.accountDetails?.appLicensingVerdict === 'LICENSED';
}

// Replace this adapter to use a different SMS provider. Recipient selection stays on the server.
export async function sendVisitCode(to, code) {
  const sid = process.env.LOCATION_TWILIO_ACCOUNT_SID;
  const secret = process.env.LOCATION_TWILIO_AUTH_TOKEN;
  const sender = process.env.LOCATION_TWILIO_FROM;
  if (!sid || !/^AC[a-f0-9]{32}$/i.test(sid) || !secret || !sender) throw new Error('SMS provider is not configured.');
  const result = await fetch('https://api.twilio.com/2010-04-01/Accounts/' + sid + '/Messages.json', {
    method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(sid + ':' + secret).toString('base64') },
    body: new URLSearchParams({ From: sender, To: to, Body: 'Founder OS field visit verification code: ' + code + '. It expires in 5 minutes.' }),
    signal: AbortSignal.timeout(8000),
  });
  if (!result.ok) throw new Error('The SMS provider did not accept the message.');
}
