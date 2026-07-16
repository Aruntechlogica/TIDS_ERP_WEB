// Passwordless sign-in with Windows Hello (face / fingerprint) via WebAuthn.
//
// The biometric never leaves the device: Windows Hello matches the face or
// fingerprint locally and hands the browser a signature. Only public-key data
// is exchanged with the server.
//
// NOTE: browsers only expose this API over HTTPS (or localhost).
import { API_BASE, getToken } from './auth';

export interface Credential {
  id: string;
  deviceName: string | null;
  type: string | null;
  createdAt: string | null;
  lastUsedAt: string | null;
}

/** True when the browser/device can do platform biometrics at all. */
export function isWebAuthnSupported(): boolean {
  return typeof window !== 'undefined' &&
    !!window.PublicKeyCredential &&
    !!navigator.credentials;
}

/** True when this device actually has Windows Hello (or equivalent) available. */
export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (!isWebAuthnSupported()) return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch { return false; }
}

/** WebAuthn requires a secure context — surfaced so the UI can explain why. */
export const isSecureContextOk = () =>
  typeof window !== 'undefined' && window.isSecureContext;

/**
 * Turns the browser's terse WebAuthn errors into something a user can act on.
 * Returns null when the user simply cancelled — that isn't worth an error.
 */
export function friendlyWebAuthnError(e: unknown): string | null {
  const err = e as { name?: string; message?: string };
  const name = err?.name ?? '';
  const msg = err?.message ?? '';

  // The server tells us the account has nothing enrolled yet.
  if (msg.includes('NO_CREDENTIALS')) {
    return 'This account has no face or fingerprint set up yet. Sign in with your password, then add it under My Profile.';
  }

  switch (name) {
    case 'NotAllowedError':
      // Covers both "user cancelled" and "timed out" — treat as cancelled.
      return null;
    case 'InvalidStateError':
      return 'This device is already set up for your account.';
    case 'NotSupportedError':
      return 'This device doesn’t support face or fingerprint sign-in.';
    case 'SecurityError':
      return 'Face sign-in needs a secure (https) connection. Please use your password for now.';
    case 'AbortError':
      return null;
    default:
      return msg || 'Face or fingerprint sign-in didn’t work. Please use your password.';
  }
}

/** Why biometric sign-in isn't usable right now, or null when it is. */
export async function biometricUnavailableReason(): Promise<string | null> {
  if (!isWebAuthnSupported())
    return 'This browser doesn’t support face or fingerprint sign-in. Please use your password.';
  if (!isSecureContextOk())
    return 'Face sign-in needs a secure (https) connection. Please use your password for now.';
  if (!(await isPlatformAuthenticatorAvailable()))
    return 'No fingerprint reader or face camera was found on this device. Please use your password.';
  return null;
}

async function api<T>(path: string, body?: unknown, auth = true): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) headers.Authorization = `Bearer ${getToken()}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'include',          // the challenge lives in a session cookie
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `Request failed (${res.status})`);
  }
  return res.json();
}

// ── base64url <-> ArrayBuffer ──
const b64ToBuf = (s: string): ArrayBuffer => {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const bin = atob(b64 + pad);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
};

const bufToB64 = (buf: ArrayBuffer): string => {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

// ── Enrol this device ──────────────────────────────────────────────
export async function enrolDevice(deviceName: string): Promise<void> {
  const options: any = await api('/api/webauthn/register/begin', {});

  options.challenge = b64ToBuf(options.challenge);
  options.user.id = b64ToBuf(options.user.id);
  options.excludeCredentials = (options.excludeCredentials ?? []).map((c: any) => ({
    ...c, id: b64ToBuf(c.id),
  }));

  const cred = await navigator.credentials.create({ publicKey: options }) as PublicKeyCredential | null;
  if (!cred) throw new Error('Enrolment was cancelled.');

  const res = cred.response as AuthenticatorAttestationResponse;
  await api('/api/webauthn/register/complete', {
    deviceName,
    attestation: {
      id: cred.id,
      rawId: bufToB64(cred.rawId),
      type: cred.type,
      extensions: cred.getClientExtensionResults(),
      response: {
        attestationObject: bufToB64(res.attestationObject),
        clientDataJson: bufToB64(res.clientDataJSON),
      },
    },
  });
}

export const fetchCredentials = () => api<Credential[]>('/api/webauthn/credentials');

export async function removeCredential(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/webauthn/credentials/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!res.ok) throw new Error(await res.text().catch(() => 'Could not remove device'));
}

// ── Sign in with face / fingerprint ────────────────────────────────
export async function signInWithBiometrics(userId?: string): Promise<string> {
  const options: any = await api('/api/webauthn/login/begin', { userId }, false);

  options.challenge = b64ToBuf(options.challenge);
  options.allowCredentials = (options.allowCredentials ?? []).map((c: any) => ({
    ...c, id: b64ToBuf(c.id),
  }));

  const cred = await navigator.credentials.get({ publicKey: options }) as PublicKeyCredential | null;
  if (!cred) throw new Error('Sign-in was cancelled.');

  const res = cred.response as AuthenticatorAssertionResponse;
  const { token } = await api<{ token: string }>('/api/webauthn/login/complete', {
    assertion: {
      id: cred.id,
      rawId: bufToB64(cred.rawId),
      type: cred.type,
      extensions: cred.getClientExtensionResults(),
      response: {
        authenticatorData: bufToB64(res.authenticatorData),
        clientDataJson: bufToB64(res.clientDataJSON),
        signature: bufToB64(res.signature),
        userHandle: res.userHandle ? bufToB64(res.userHandle) : null,
      },
    },
  }, false);

  return token;
}
