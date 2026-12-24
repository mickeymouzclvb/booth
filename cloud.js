// =============================================
// BOOTH - CLOUD.JS
// Private Encrypted Cloud Vault (Supabase Auth + Private Storage)
// End-to-End AES-256-GCM encryption before anything leaves your device
// =============================================

import { SUPABASE_CONFIG } from './supabase-config.js?v=48';
import {
  encryptBytes,
  decryptBytes,
  encryptBlob,
  decryptToBlob,
  encryptText,
  decryptText
} from './crypto.js?v=48';

const STORAGE_KEY = 'booth.cloud';
const SESSION_KEY = 'booth.vault.session';
const PASS_KEY = 'booth.vault.pass';

function getStoredCloud() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function getCloudConfig() {
  const saved = getStoredCloud();
  const rawUrl = (saved.url || SUPABASE_CONFIG.url || '').trim();
  const url = rawUrl.replace(/\/+$/, '');
  const anonKey = (saved.anonKey || SUPABASE_CONFIG.anonKey || '').trim();
  const bucket = (saved.bucket || SUPABASE_CONFIG.bucket || 'booth-strips').trim();
  const albumCode = (saved.albumCode || SUPABASE_CONFIG.albumCode || 'our-booth').trim();

  return { url, anonKey, bucket, albumCode };
}

export function setCloudConfig(patch = {}) {
  try {
    const current = getStoredCloud();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...current, ...patch }));
  } catch {}
}

export function isCloudConfigured() {
  const c = getCloudConfig();
  return Boolean(c.url && c.anonKey);
}

// =====================================
// AUTH SESSION & VAULT PASSPHRASE
// =====================================

function readStoredValue(key) {
  try {
    return sessionStorage.getItem(key) || localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function writeStoredValue(key, value, remember = false) {
  try {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
    if (!value) return;
    if (remember) {
      localStorage.setItem(key, value);
    } else {
      sessionStorage.setItem(key, value);
    }
  } catch {}
}

function isRemembered() {
  try {
    return Boolean(localStorage.getItem(SESSION_KEY));
  } catch {
    return false;
  }
}

export function getSession() {
  try {
    const raw = readStoredValue(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s?.accessToken || !s?.user?.id) return null;
    return s;
  } catch {
    return null;
  }
}

function saveSession(data, remember = false) {
  const session = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiresAt: Date.now() + ((Number(data.expires_in) || 3600) * 1000),
    user: {
      id: data.user?.id || '',
      email: data.user?.email || ''
    }
  };
  writeStoredValue(SESSION_KEY, JSON.stringify(session), remember);
  return session;
}

export function getVaultPassphrase() {
  return readStoredValue(PASS_KEY);
}

export function setVaultPassphrase(passphrase, remember = isRemembered()) {
  writeStoredValue(PASS_KEY, String(passphrase || ''), remember);
}

export function hasVaultPassphrase() {
  return Boolean(getVaultPassphrase());
}

export function isSignedIn() {
  const s = getSession();
  return Boolean(s?.accessToken && s?.user?.id);
}

function safeSegment(str) {
  return encodeURIComponent(String(str || '').trim());
}

function encodeStoragePath(path) {
  return String(path || '')
    .split('/')
    .map(seg => encodeURIComponent(seg))
    .join('/');
}

async function parseError(res, fallback) {
  try {
    const json = await res.json();
    return json?.error_description || json?.msg || json?.message || json?.error || fallback;
  } catch {
    const txt = await res.text().catch(() => '');
    return txt || fallback;
  }
}

export async function signInWithPassword(email, password, passphrase = '', remember = false) {
  const c = getCloudConfig();
  if (!c.url || !c.anonKey) {
    throw new Error('Supabase configuration is missing.');
  }

  const res = await fetch(`${c.url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: c.anonKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      email: String(email || '').trim(),
      password: String(password || '')
    })
  });

  if (!res.ok) {
    const msg = await parseError(res, `Sign-in failed (${res.status})`);
    throw new Error(msg);
  }

  const data = await res.json();
  const session = saveSession(data, remember);
  setVaultPassphrase(String(passphrase || password || ''), remember);
  window.dispatchEvent(new CustomEvent('booth-vault-change'));
  return { ok: true, user: session.user };
}

export async function signUpCouple(email, password, passphrase = '', remember = false) {
  const c = getCloudConfig();
  if (!c.url || !c.anonKey) {
    throw new Error('Supabase configuration is missing.');
  }

  const res = await fetch(`${c.url}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      apikey: c.anonKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      email: String(email || '').trim(),
      password: String(password || '')
    })
  });

  if (!res.ok) {
    const msg = await parseError(res, `Account creation failed (${res.status})`);
    throw new Error(msg);
  }

  const data = await res.json();
  if (data?.access_token && data?.user?.id) {
    const session = saveSession(data, remember);
    setVaultPassphrase(String(passphrase || password || ''), remember);
    window.dispatchEvent(new CustomEvent('booth-vault-change'));
    return { ok: true, needsConfirm: false, user: session.user };
  }

  return { ok: true, needsConfirm: true };
}

export async function refreshSession() {
  const c = getCloudConfig();
  const current = getSession();
  if (!c.url || !c.anonKey || !current?.refreshToken) return null;

  try {
    const res = await fetch(`${c.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: c.anonKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ refresh_token: current.refreshToken })
    });

    if (!res.ok) {
      await signOutAndLock();
      return null;
    }

    const data = await res.json();
    const updated = saveSession(data, isRemembered());
    return updated;
  } catch {
    return current;
  }
}

export async function signOutAndLock() {
  const c = getCloudConfig();
  const current = getSession();
  if (c.url && c.anonKey && current?.accessToken) {
    try {
      await fetch(`${c.url}/auth/v1/logout`, {
        method: 'POST',
        headers: {
          apikey: c.anonKey,
          Authorization: `Bearer ${current.accessToken}`
        }
      });
    } catch {}
  }

  writeStoredValue(SESSION_KEY, '');
  writeStoredValue(PASS_KEY, '');
  window.dispatchEvent(new CustomEvent('booth-vault-change'));
}

async function getValidSession() {
  let s = getSession();
  if (!s) {
    throw new Error('Sign in to your Private Vault first.');
  }
  if (Date.now() > (s.expiresAt || 0) - 60000) {
    s = await refreshSession();
    if (!s) {
      throw new Error('Session expired. Please sign in again.');
    }
  }
  return s;
}

async function authedHeaders(extra = {}) {
  const c = getCloudConfig();
  const s = await getValidSession();
  return {
    headers: {
      apikey: c.anonKey,
      Authorization: `Bearer ${s.accessToken}`,
      ...extra
    },
    session: s,
    cfg: c
  };
}

// =====================================
// ENCRYPTED UPLOAD / FETCH / DELETE
// =====================================

export async function uploadStripToCloud(item) {
  if (!isCloudConfigured()) {
    throw new Error('Cloud Vault is not configured.');
  }
  if (!item?.blob) {
    throw new Error('No image blob to upload.');
  }

  const passphrase = getVaultPassphrase();
  if (!passphrase) {
    throw new Error('Enter your Vault passphrase / password to encrypt uploads.');
  }

  const { headers, session, cfg: c } = await authedHeaders();
  const album = c.albumCode || 'our-booth';
  const id = String(item.id || crypto.randomUUID());
  const storagePath = `${session.user.id}/${id}.enc`;

  // End-to-end encrypt the strip image BEFORE uploading
  const encryptedBlob = await encryptBlob(item.blob, passphrase);

  const upRes = await fetch(
    `${c.url}/storage/v1/object/${safeSegment(c.bucket)}/${encodeStoragePath(storagePath)}`,
    {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/octet-stream',
        'x-upsert': 'true'
      },
      body: encryptedBlob
    }
  );

  if (!upRes.ok) {
    const txt = await upRes.text().catch(() => '');
    throw new Error(`Encrypted upload failed (${upRes.status}): ${txt}`);
  }

  // Best-effort encrypted raw editData bundle so strips remain editable later
  if (item.editData?.shots?.length) {
    try {
      const editBytes = new TextEncoder().encode(JSON.stringify(item.editData));
      const encEdit = await encryptBytes(editBytes, passphrase);
      const editPath = `${session.user.id}/${id}.edit.enc`;
      await fetch(
        `${c.url}/storage/v1/object/${safeSegment(c.bucket)}/${encodeStoragePath(editPath)}`,
        {
          method: 'POST',
          headers: {
            ...headers,
            'Content-Type': 'application/octet-stream',
            'x-upsert': 'true'
          },
          body: new Blob([encEdit], { type: 'application/octet-stream' })
        }
      );
    } catch (e) {
      console.warn('BOOTH editData upload skipped:', e);
    }
  }

  // Encrypt caption & partner names too
  const encCaption = await encryptText(item.caption || '', passphrase);
  const encNames = Array.isArray(item.names) && item.names.length
    ? [await encryptText(JSON.stringify(item.names), passphrase)]
    : null;

  const row = {
    id,
    owner_id: session.user.id,
    album_code: album,
    kind: item.kind || 'solo',
    names: encNames,
    caption: encCaption,
    date: String(item.date || ''),
    ts: Number(item.ts) || Date.now(),
    encrypted: true,
    storage_path: storagePath,
    image_url: ''
  };

  const metaRes = await fetch(
    `${c.url}/rest/v1/memories?on_conflict=id`,
    {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(row)
    }
  );

  if (!metaRes.ok) {
    const txt = await metaRes.text().catch(() => '');
    throw new Error(`Metadata save failed (${metaRes.status}): ${txt}`);
  }

  return { encrypted: true, storagePath };
}

export async function fetchCloudMemories() {
  if (!isCloudConfigured() || !isSignedIn()) return [];

  const { headers, cfg: c } = await authedHeaders();
  const passphrase = getVaultPassphrase();

  const res = await fetch(
    `${c.url}/rest/v1/memories?album_code=eq.${safeSegment(c.albumCode)}&order=ts.desc`,
    { method: 'GET', headers }
  );

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Could not load encrypted memories (${res.status}): ${txt}`);
  }

  const rows = await res.json();
  if (!Array.isArray(rows)) return [];

  const items = await Promise.all(rows.map(async (r) => {
    let caption = r.caption || '';
    let names = Array.isArray(r.names) ? r.names : [];
    let blob = null;
    let locked = false;

    if (r.encrypted && passphrase) {
      try {
        caption = await decryptText(caption, passphrase);
        if (names.length === 1 && typeof names[0] === 'string' && names[0].startsWith('enc:')) {
          const decNames = await decryptText(names[0], passphrase);
          names = JSON.parse(decNames);
        }
      } catch {
        caption = '🔒 Encrypted (wrong passphrase)';
        names = [];
        locked = true;
      }

      if (!locked && r.storage_path) {
        try {
          const fileRes = await fetch(
            `${c.url}/storage/v1/object/authenticated/${safeSegment(c.bucket)}/${encodeStoragePath(r.storage_path)}`,
            { method: 'GET', headers }
          );
          if (fileRes.ok) {
            const buf = await fileRes.arrayBuffer();
            blob = await decryptToBlob(buf, passphrase, 'image/jpeg');
          } else {
            locked = true;
          }
        } catch {
          locked = true;
        }
      }
    } else if (r.encrypted && !passphrase) {
      caption = '🔒 Locked — enter passphrase';
      names = [];
      locked = true;
    }

    return {
      id: r.id,
      ts: Number(r.ts) || Date.now(),
      kind: r.kind || 'solo',
      names: Array.isArray(names) ? names : [],
      caption,
      date: r.date || '',
      blob,
      imageUrl: r.encrypted ? '' : (r.image_url || ''),
      storagePath: r.storage_path || '',
      encrypted: Boolean(r.encrypted),
      locked,
      source: 'cloud'
    };
  }));

  return items;
}

export async function fetchEncryptedEditData(id) {
  if (!isCloudConfigured() || !isSignedIn() || !id) return null;
  const passphrase = getVaultPassphrase();
  if (!passphrase) return null;

  const { headers, session, cfg: c } = await authedHeaders();
  const editPath = `${session.user.id}/${id}.edit.enc`;
  const res = await fetch(
    `${c.url}/storage/v1/object/authenticated/${safeSegment(c.bucket)}/${encodeStoragePath(editPath)}`,
    { method: 'GET', headers }
  );

  if (!res.ok) return null;

  const buf = await res.arrayBuffer();
  const dec = await decryptBytes(buf, passphrase);
  const parsed = JSON.parse(new TextDecoder().decode(dec));
  return parsed?.shots?.length ? parsed : null;
}

export async function updateCloudMemoryMeta(item) {
  if (!isCloudConfigured() || !isSignedIn() || !item?.id) return false;
  const passphrase = getVaultPassphrase();
  if (!passphrase) {
    throw new Error('Enter your Vault passphrase / password to encrypt changes.');
  }

  const { headers, session, cfg: c } = await authedHeaders();
  const encCaption = await encryptText(item.caption || '', passphrase);
  const encNames = Array.isArray(item.names) && item.names.length
    ? [await encryptText(JSON.stringify(item.names), passphrase)]
    : null;

  const res = await fetch(
    `${c.url}/rest/v1/memories?id=eq.${safeSegment(item.id)}&owner_id=eq.${safeSegment(session.user.id)}`,
    {
      method: 'PATCH',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify({
        caption: encCaption,
        names: encNames,
        date: String(item.date || '')
      })
    }
  );

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Metadata update failed (${res.status}): ${txt}`);
  }

  return true;
}

export async function deleteCloudMemory(id, storagePath = '') {
  if (!isCloudConfigured() || !isSignedIn() || !id) return false;

  const { headers, session, cfg: c } = await authedHeaders();

  const res = await fetch(
    `${c.url}/rest/v1/memories?id=eq.${safeSegment(id)}&owner_id=eq.${safeSegment(session.user.id)}`,
    { method: 'DELETE', headers }
  );

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Cloud delete failed (${res.status}): ${txt}`);
  }

  try {
    const path = storagePath || `${session.user.id}/${id}.enc`;
    const editPath = `${session.user.id}/${id}.edit.enc`;
    await Promise.allSettled([
      fetch(
        `${c.url}/storage/v1/object/${safeSegment(c.bucket)}/${encodeStoragePath(path)}`,
        { method: 'DELETE', headers }
      ),
      fetch(
        `${c.url}/storage/v1/object/${safeSegment(c.bucket)}/${encodeStoragePath(editPath)}`,
        { method: 'DELETE', headers }
      )
    ]);
  } catch {}

  return true;
}

export async function testCloudConnection() {
  const c = getCloudConfig();
  if (!c.url || !c.anonKey) {
    return { ok: false, error: 'Supabase Project URL and Key are missing.' };
  }

  // If NOT signed in, verify anonymous access is properly BLOCKED!
  if (!isSignedIn()) {
    try {
      const res = await fetch(
        `${c.url}/rest/v1/memories?select=id&limit=1`,
        {
          method: 'GET',
          headers: {
            apikey: c.anonKey,
            Authorization: `Bearer ${c.anonKey}`
          }
        }
      );

      if (res.status === 401 || res.status === 403) {
        return {
          ok: true,
          locked: true,
          message: 'Server lockdown verified — public access is BLOCKED. Sign in to unlock your vault.'
        };
      }

      return {
        ok: false,
        error: `Warning: anonymous request returned HTTP ${res.status}. Re-run supabase-setup.sql.`
      };
    } catch (err) {
      return { ok: false, error: err?.message || 'Network error while reaching Supabase.' };
    }
  }

  try {
    const { headers } = await authedHeaders();
    const res = await fetch(
      `${c.url}/rest/v1/memories?album_code=eq.${safeSegment(c.albumCode)}&select=id&limit=100`,
      { method: 'GET', headers }
    );

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, error: `HTTP ${res.status}: ${txt}` };
    }

    const rows = await res.json();
    return {
      ok: true,
      locked: false,
      count: Array.isArray(rows) ? rows.length : 0
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error while reaching Supabase.' };
  }
}

export async function downloadUrl(url, filename = 'booth-strip.jpg') {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Fetch failed');
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

// =====================================
// SUPABASE REALTIME & ENCRYPTED ROOM SHOTS
// Works reliably across mobile networks & iOS Messenger
// =====================================

let rtClientPromise = null;
let rtClient = null;

export async function getRealtimeClient() {
  const c = getCloudConfig();
  const s = await getValidSession();
  if (!c.url || !c.anonKey) {
    throw new Error('Supabase configuration is missing.');
  }

  if (!rtClient) {
    if (!rtClientPromise) {
      rtClientPromise = (async () => {
        const mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
        const createClient = mod.createClient || mod.default?.createClient;
        if (typeof createClient !== 'function') {
          throw new Error('Could not initialize Supabase Realtime client.');
        }
        rtClient = createClient(c.url, c.anonKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false
          },
          realtime: {
            params: { eventsPerSecond: 12 }
          }
        });
        return rtClient;
      })().catch(err => {
        rtClientPromise = null;
        throw err;
      });
    }
    await rtClientPromise;
  }

  try {
    rtClient.realtime.setAuth(s.accessToken);
  } catch {}

  return { client: rtClient, session: s, cfg: c };
}

export async function uploadEncryptedRoomShot(roomCode, shotKey, blob, secret = '') {
  if (!blob) throw new Error('Shot blob is required.');
  const passphrase = String(secret || getVaultPassphrase() || '');
  if (!passphrase) {
    throw new Error('Missing encryption key for room shot.');
  }

  const { headers, session, cfg: c } = await authedHeaders();
  const safeRoom = String(roomCode || 'room').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const safeKey = String(shotKey || crypto.randomUUID()).replace(/[^a-zA-Z0-9_-]/g, '');
  const storagePath = `${session.user.id}/rooms/${safeRoom}/${safeKey}.enc`;

  const encBlob = await encryptBlob(blob, passphrase);

  const res = await fetch(
    `${c.url}/storage/v1/object/${safeSegment(c.bucket)}/${encodeStoragePath(storagePath)}`,
    {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/octet-stream',
        'x-upsert': 'true'
      },
      body: encBlob
    }
  );

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Room shot upload failed (${res.status}): ${txt}`);
  }

  return { storagePath };
}

export async function downloadEncryptedRoomShot(storagePath, secret = '') {
  if (!storagePath) throw new Error('Storage path required.');
  const passphrase = String(secret || getVaultPassphrase() || '');
  if (!passphrase) {
    throw new Error('Missing decryption key for room shot.');
  }

  const { headers, cfg: c } = await authedHeaders();
  const res = await fetch(
    `${c.url}/storage/v1/object/authenticated/${safeSegment(c.bucket)}/${encodeStoragePath(storagePath)}`,
    { method: 'GET', headers }
  );

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Room shot download failed (${res.status}): ${txt}`);
  }

  const buf = await res.arrayBuffer();
  return decryptToBlob(buf, passphrase, 'image/jpeg');
}

export async function deleteRoomShots(paths = []) {
  const valid = (Array.isArray(paths) ? paths : []).filter(Boolean);
  if (!valid.length || !isSignedIn()) return;

  try {
    const { headers, cfg: c } = await authedHeaders();
    await Promise.allSettled(
      valid.map(path =>
        fetch(
          `${c.url}/storage/v1/object/${safeSegment(c.bucket)}/${encodeStoragePath(path)}`,
          { method: 'DELETE', headers }
        )
      )
    );
  } catch {}
}
