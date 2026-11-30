import { DEFAULT_CONFIG } from "./defaultConfig.js";

export const VALID_ATTENDANCE = new Set(["Hadir", "Tidak Hadir", "Masih Belum Pasti"]);
export const ALLOWED_AUDIO_EXTS = new Set([".mp3", ".wav", ".ogg", ".m4a", ".aac"]);
export const ALLOWED_IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const CHUNK_BYTES = 384 * 1024;

let schemaReady = false;

export async function ensureSchema(db) {
  if (!db) {
    throw new Error("Binding database D1 (DB) belum dikonfigurasi di Cloudflare Pages.");
  }
  if (schemaReady) return;

  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS rsvps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        guest_name TEXT NOT NULL,
        guest_count INTEGER NOT NULL DEFAULT 1,
        attendance TEXT NOT NULL,
        message TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS wishes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sender_name TEXT NOT NULL,
        attendance TEXT NOT NULL DEFAULT 'Hadir',
        message TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS app_config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        json_data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS rate_limits (
        bucket TEXT NOT NULL,
        ip TEXT NOT NULL,
        hits_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (bucket, ip)
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS media_files (
        name TEXT PRIMARY KEY,
        content_type TEXT NOT NULL,
        total_bytes INTEGER NOT NULL,
        created_at TEXT NOT NULL
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS media_chunks (
        media_name TEXT NOT NULL,
        chunk_index INTEGER NOT NULL,
        data_b64 TEXT NOT NULL,
        PRIMARY KEY (media_name, chunk_index)
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )`
    ),
  ]);

  const now = new Date().toISOString();
  const cfgRow = await db.prepare("SELECT id FROM app_config WHERE id = 1").first();
  if (!cfgRow) {
    await db
      .prepare("INSERT OR IGNORE INTO app_config (id, json_data, updated_at) VALUES (1, ?, ?)")
      .bind(JSON.stringify(DEFAULT_CONFIG), now)
      .run();
  }

  const seedMeta = await db.prepare("SELECT value FROM app_meta WHERE key = 'wishes_seeded'").first();
  if (!seedMeta) {
    if (!cfgRow) {
      const wishCountRow = await db.prepare("SELECT COUNT(*) AS cnt FROM wishes").first();
      if (!wishCountRow || Number(wishCountRow.cnt) === 0) {
        await db.batch([
          db
            .prepare("INSERT INTO wishes (sender_name, attendance, message, created_at) VALUES (?, ?, ?, ?)")
            .bind(
              "Keluarga Besar [Contoh Ucapan]",
              "Hadir",
              "Selamat menempuh hidup baru. Semoga cinta kalian senantiasa bertumbuh dalam ketenangan, keberkahan, dan kebahagiaan selamanya.",
              now
            ),
          db
            .prepare("INSERT INTO wishes (sender_name, attendance, message, created_at) VALUES (?, ?, ?, ?)")
            .bind(
              "Sahabat Terdekat [Contoh Ucapan]",
              "Hadir",
              "Bahagia sekali melihat kalian melangkah ke pelaminan. Semoga menjadi keluarga yang harmonis dan selalu saling menguatkan.",
              now
            ),
        ]);
      }
    }
    await db
      .prepare("INSERT OR IGNORE INTO app_meta (key, value) VALUES ('wishes_seeded', '1')")
      .run();
  }

  schemaReady = true;
}

export function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function getConfig(db) {
  await ensureSchema(db);
  const row = await db.prepare("SELECT json_data FROM app_config WHERE id = 1").first();
  if (!row || !row.json_data) {
    return structuredClone(DEFAULT_CONFIG);
  }
  return JSON.parse(row.json_data);
}

export async function getPublicConfig(db) {
  const cfg = db ? await getConfig(db) : structuredClone(DEFAULT_CONFIG);
  const meta = Object.assign({}, cfg.meta || {});
  delete meta.adminPasscode;
  cfg.meta = meta;
  return cfg;
}

export async function saveConfig(db, newCfg) {
  await ensureSchema(db);
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO app_config (id, json_data, updated_at) VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET json_data = excluded.json_data, updated_at = excluded.updated_at`
    )
    .bind(JSON.stringify(newCfg), now)
    .run();
}

export async function getAdminPasscode(db, env) {
  const cfg = await getConfig(db);
  return String(cfg.meta?.adminPasscode || env?.ADMIN_PASSCODE || "admin123");
}

function timingSafeEqualStr(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(String(a || ""));
  const bb = enc.encode(String(b || ""));
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] || 0) ^ (bb[i] || 0);
  }
  return diff === 0;
}

export async function isAdminAuthorized(request, db, env, urlObj = null) {
  const expected = await getAdminPasscode(db, env);
  const hdr = request.headers.get("X-Admin-Key") || "";
  if (hdr && timingSafeEqualStr(hdr, expected)) return true;
  if (urlObj) {
    const qKey = urlObj.searchParams.get("key") || "";
    if (qKey && timingSafeEqualStr(qKey, expected)) return true;
  }
  return false;
}

export function getClientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Real-IP") ||
    (request.headers.get("X-Forwarded-For") || "").split(",")[0].trim() ||
    "unknown"
  );
}

export async function checkRateLimit(db, bucket, ip, windowSec, maxHits, recordHit = true) {
  await ensureSchema(db);
  const nowSec = Math.floor(Date.now() / 1000);
  const cutoff = nowSec - windowSec;
  const row = await db
    .prepare("SELECT hits_json FROM rate_limits WHERE bucket = ? AND ip = ?")
    .bind(bucket, ip)
    .first();

  let hits = [];
  if (row && row.hits_json) {
    try {
      hits = JSON.parse(row.hits_json).filter((t) => Number(t) > cutoff);
    } catch {
      hits = [];
    }
  }

  if (hits.length >= maxHits) {
    await db
      .prepare(
        `INSERT INTO rate_limits (bucket, ip, hits_json, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(bucket, ip) DO UPDATE SET hits_json = excluded.hits_json, updated_at = excluded.updated_at`
      )
      .bind(bucket, ip, JSON.stringify(hits), nowSec)
      .run();
    return true;
  }

  if (recordHit) {
    hits.push(nowSec);
    await db
      .prepare(
        `INSERT INTO rate_limits (bucket, ip, hits_json, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(bucket, ip) DO UPDATE SET hits_json = excluded.hits_json, updated_at = excluded.updated_at`
      )
      .bind(bucket, ip, JSON.stringify(hits), nowSec)
      .run();
  }
  return false;
}

export async function clearRateLimit(db, bucket, ip) {
  await ensureSchema(db);
  await db.prepare("DELETE FROM rate_limits WHERE bucket = ? AND ip = ?").bind(bucket, ip).run();
}

export function sanitizeCsvCell(value) {
  const text = value === null || value === undefined ? "" : String(value);
  if (text && ["=", "+", "-", "@", "\t", "\r"].includes(text[0])) {
    return "'" + text;
  }
  return text;
}

export function hasValidMagic(ext, bytes) {
  if (!bytes || bytes.length < 4) return false;
  if (ext === ".jpg" || ext === ".jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (ext === ".png") {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (ext === ".webp") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    );
  }
  if (ext === ".wav") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45
    );
  }
  if (ext === ".ogg") {
    return bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53;
  }
  if (ext === ".mp3") {
    return (
      (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
      (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
    );
  }
  if (ext === ".m4a" || ext === ".aac") {
    return (
      (bytes.length >= 8 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) ||
      (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
      (bytes[0] === 0xff && (bytes[1] & 0xf0) === 0xf0)
    );
  }
  return false;
}

export function extToMime(ext) {
  switch (ext) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".mp3":
      return "audio/mpeg";
    case ".wav":
      return "audio/wav";
    case ".ogg":
      return "audio/ogg";
    case ".m4a":
      return "audio/mp4";
    case ".aac":
      return "audio/aac";
    default:
      return "application/octet-stream";
  }
}

export function bytesToBase64(bytes) {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export function base64ToBytes(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function saveUploadedMedia(db, prefix, rawFilename, allowedExts, formatErr, request) {
  const contentLength = Number(request.headers.get("Content-Length") || "0");
  if (contentLength > MAX_UPLOAD_BYTES) {
    return { error: jsonResponse({ error: "Ukuran file maksimal 10 MB untuk hosting cloud gratis." }, 400) };
  }

  const rawName = decodeURIComponent(request.headers.get("X-Filename") || rawFilename);
  const dotIdx = rawName.lastIndexOf(".");
  const ext = dotIdx >= 0 ? rawName.slice(dotIdx).toLowerCase() : "";
  if (!allowedExts.has(ext)) {
    return { error: jsonResponse({ error: formatErr }, 400) };
  }

  const buf = await request.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) {
    return { error: jsonResponse({ error: "Ukuran file harus antara 1 byte hingga 10 MB." }, 400) };
  }
  if (!hasValidMagic(ext, bytes)) {
    return { error: jsonResponse({ error: "Isi file tidak cocok dengan format yang diizinkan." }, 400) };
  }

  const stem = rawName.slice(0, dotIdx >= 0 ? dotIdx : rawName.length).replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "") || prefix;
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
  const mediaName = `${prefix}-${stem.slice(0, 40)}-${stamp}${ext}`;
  const mime = extToMime(ext);

  await ensureSchema(db);
  await db
    .prepare("INSERT OR REPLACE INTO media_files (name, content_type, total_bytes, created_at) VALUES (?, ?, ?, ?)")
    .bind(mediaName, mime, bytes.length, new Date().toISOString())
    .run();
  await db.prepare("DELETE FROM media_chunks WHERE media_name = ?").bind(mediaName).run();

  const stmts = [];
  let idx = 0;
  for (let off = 0; off < bytes.length; off += CHUNK_BYTES) {
    const slice = bytes.subarray(off, Math.min(off + CHUNK_BYTES, bytes.length));
    stmts.push(
      db
        .prepare("INSERT INTO media_chunks (media_name, chunk_index, data_b64) VALUES (?, ?, ?)")
        .bind(mediaName, idx++, bytesToBase64(slice))
    );
  }
  if (stmts.length) await db.batch(stmts);

  return { srcUrl: `/media/${mediaName}`, rawName };
}
