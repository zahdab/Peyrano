const SESSION_COOKIE = 'peyrano_admin_session';
const USER_SESSION_COOKIE = 'peyrano_user_session';
const OAUTH_STATE_COOKIE = 'peyrano_oauth_state';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const USER_SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function randomHex(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

export async function hashPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: fromHex(saltHex),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return toHex(derived);
}

export async function timingSafeEqualHex(aHex: string, bHex: string): Promise<boolean> {
  if (aHex.length !== bHex.length) return false;
  const a = fromHex(aHex);
  const b = fromHex(bHex);
  // Constant-time XOR accumulator
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function timingSafeEqualStrings(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode('peyrano-compare-key'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const [sigA, sigB] = await Promise.all([
    crypto.subtle.sign('HMAC', key, enc.encode(a)),
    crypto.subtle.sign('HMAC', key, enc.encode(b)),
  ]);
  return timingSafeEqualHex(toHex(sigA), toHex(sigB));
}

async function signPayload(payload: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return toHex(sig);
}

export async function createSessionCookie(
  email: string,
  secret: string,
  isHttps: boolean,
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = btoa(JSON.stringify({ email, exp }));
  const sig = await signPayload(payload, secret);
  const token = `${payload}.${sig}`;
  const flags = [
    `${SESSION_COOKIE}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isHttps) flags.push('Secure');
  return flags.join('; ');
}

export function clearSessionCookie(isHttps: boolean): string {
  const flags = [`${SESSION_COOKIE}=`, 'HttpOnly', 'Path=/', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps) flags.push('Secure');
  return flags.join('; ');
}

export async function verifySessionFromRequest(
  request: Request,
  secret: string,
): Promise<{ email: string } | null> {
  const cookieHeader = request.headers.get('Cookie') || '';
  const match = cookieHeader
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return null;

  const token = match.slice(SESSION_COOKIE.length + 1);
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payload, providedSig] = parts;
  const expectedSig = await signPayload(payload, secret);
  const valid = await timingSafeEqualHex(providedSig, expectedSig);
  if (!valid) return null;

  try {
    const decoded = JSON.parse(atob(payload)) as { email?: string; exp?: number };
    if (!decoded.email || !decoded.exp) return null;
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return { email: decoded.email };
  } catch {
    return null;
  }
}

export async function createUserSessionCookie(
  user: { id: string; email: string; name: string },
  secret: string,
  isHttps: boolean,
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + USER_SESSION_TTL_SECONDS;
  const payload = btoa(
    unescape(encodeURIComponent(JSON.stringify({ id: user.id, email: user.email, name: user.name, exp }))),
  );
  const sig = await signPayload(payload, secret);
  const flags = [
    `${USER_SESSION_COOKIE}=${payload}.${sig}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${USER_SESSION_TTL_SECONDS}`,
  ];
  if (isHttps) flags.push('Secure');
  return flags.join('; ');
}

export function clearUserSessionCookie(isHttps: boolean): string {
  const flags = [`${USER_SESSION_COOKIE}=`, 'HttpOnly', 'Path=/', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps) flags.push('Secure');
  return flags.join('; ');
}

export async function verifyUserSessionFromRequest(
  request: Request,
  secret: string,
): Promise<{ id: string; email: string; name: string } | null> {
  const cookieHeader = request.headers.get('Cookie') || '';
  const match = cookieHeader
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${USER_SESSION_COOKIE}=`));
  if (!match) return null;

  const token = match.slice(USER_SESSION_COOKIE.length + 1);
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payload, providedSig] = parts;
  const expectedSig = await signPayload(payload, secret);
  if (!(await timingSafeEqualHex(providedSig, expectedSig))) return null;

  try {
    const decoded = JSON.parse(decodeURIComponent(escape(atob(payload)))) as {
      id?: string;
      email?: string;
      name?: string;
      exp?: number;
    };
    if (!decoded.id || !decoded.email || !decoded.exp) return null;
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return { id: decoded.id, email: decoded.email, name: decoded.name || '' };
  } catch {
    return null;
  }
}

export function createOAuthStateCookie(state: string, isHttps: boolean): string {
  const flags = [`${OAUTH_STATE_COOKIE}=${state}`, 'HttpOnly', 'Path=/', 'SameSite=Lax', 'Max-Age=600'];
  if (isHttps) flags.push('Secure');
  return flags.join('; ');
}

export function readOAuthStateCookie(request: Request): string | null {
  const cookieHeader = request.headers.get('Cookie') || '';
  const match = cookieHeader
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${OAUTH_STATE_COOKIE}=`));
  return match ? match.slice(OAUTH_STATE_COOKIE.length + 1) : null;
}

export function clearOAuthStateCookie(isHttps: boolean): string {
  const flags = [`${OAUTH_STATE_COOKIE}=`, 'HttpOnly', 'Path=/', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps) flags.push('Secure');
  return flags.join('; ');
}
