import csv
import gzip
import hashlib
import hmac
import io
import json
import mimetypes
import os
import re
import sqlite3
import threading
import time
from collections import defaultdict
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

mimetypes.add_type("audio/mpeg", ".mp3")
mimetypes.add_type("audio/wav", ".wav")
mimetypes.add_type("audio/ogg", ".ogg")
mimetypes.add_type("audio/mp4", ".m4a")
mimetypes.add_type("audio/aac", ".aac")
mimetypes.add_type("image/webp", ".webp")

ALLOWED_AUDIO_EXTS = {".mp3", ".wav", ".ogg", ".m4a", ".aac"}
ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
DATA_DIR = BASE_DIR / "data"
CONFIG_PATH = DATA_DIR / "wedding-config.json"
DB_PATH = DATA_DIR / "wedding.db"

VALID_ATTENDANCE = {"Hadir", "Tidak Hadir", "Masih Belum Pasti"}

_CONFIG_LOCK = threading.RLock()
_CONFIG_CACHE: dict | None = None
_STATIC_CACHE_LOCK = threading.RLock()
_STATIC_CACHE: dict[str, tuple[int, str, bytes, bytes | None, str]] = {}

_RATE_LOCK = threading.Lock()
_LOGIN_FAILS: dict[str, list[float]] = defaultdict(list)
_PUBLIC_WRITES: dict[str, list[float]] = defaultdict(list)
LOGIN_WINDOW_SEC = 300.0
LOGIN_MAX_FAILS = 8
WRITE_WINDOW_SEC = 60.0
WRITE_MAX_REQS = 25

CSP_POLICY = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com data:; "
    "img-src 'self' data: https:; "
    "media-src 'self' https: data:; "
    "frame-src 'self' https://maps.google.com https://www.google.com; "
    "connect-src 'self'; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "frame-ancestors 'self'"
)


def _db_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=10.0)
    conn.execute("PRAGMA busy_timeout=10000")
    conn.execute("PRAGMA synchronous=NORMAL")
    return conn


def _sanitize_csv_cell(value: object) -> str:
    """Neutralize spreadsheet formula injection characters (=, +, -, @, tab, CR)."""
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


def _has_valid_magic(ext: str, raw: bytes) -> bool:
    """Verify binary file signature matches the declared image or audio extension."""
    if len(raw) < 4:
        return False
    if ext in {".jpg", ".jpeg"}:
        return raw.startswith(b"\xff\xd8\xff")
    if ext == ".png":
        return raw.startswith(b"\x89PNG\r\n\x1a\n")
    if ext == ".webp":
        return len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"
    if ext == ".wav":
        return len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WAVE"
    if ext == ".ogg":
        return raw.startswith(b"OggS")
    if ext == ".mp3":
        return raw.startswith(b"ID3") or (raw[0] == 0xFF and (raw[1] & 0xE0) == 0xE0)
    if ext in {".m4a", ".aac"}:
        return (len(raw) >= 8 and raw[4:8] == b"ftyp") or raw.startswith(b"ID3") or (
            raw[0] == 0xFF and (raw[1] & 0xF0) == 0xF0
        )
    return False


def ensure_db() -> None:
    """Create SQLite database tables with WAL mode and seed initial wishes once."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with _db_conn() as conn:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS rsvps (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                guest_name TEXT NOT NULL,
                guest_count INTEGER NOT NULL DEFAULT 1,
                attendance TEXT NOT NULL,
                message TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS wishes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sender_name TEXT NOT NULL,
                attendance TEXT NOT NULL DEFAULT 'Hadir',
                message TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        cols = [r[1] for r in conn.execute("PRAGMA table_info(wishes)").fetchall()]
        if "attendance" not in cols:
            conn.execute(
                "ALTER TABLE wishes ADD COLUMN attendance TEXT NOT NULL DEFAULT 'Hadir'"
            )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS app_meta (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """
        )
        seeded = conn.execute(
            "SELECT value FROM app_meta WHERE key = 'wishes_seeded'"
        ).fetchone()
        if not seeded:
            count = conn.execute("SELECT COUNT(*) FROM wishes").fetchone()[0]
            if count == 0:
                now = datetime.now(timezone.utc).isoformat()
                seed_wishes = [
                    (
                        "Keluarga Besar [Contoh Ucapan]",
                        "Hadir",
                        "Selamat menempuh hidup baru. Semoga cinta kalian senantiasa bertumbuh dalam ketenangan, keberkahan, dan kebahagiaan selamanya.",
                        now,
                    ),
                    (
                        "Sahabat Terdekat [Contoh Ucapan]",
                        "Hadir",
                        "Bahagia sekali melihat kalian melangkah ke pelaminan. Semoga menjadi keluarga yang harmonis dan selalu saling menguatkan.",
                        now,
                    ),
                ]
                conn.executemany(
                    "INSERT INTO wishes (sender_name, attendance, message, created_at) VALUES (?, ?, ?, ?)",
                    seed_wishes,
                )
            conn.execute(
                "INSERT OR IGNORE INTO app_meta (key, value) VALUES ('wishes_seeded', '1')"
            )
        conn.commit()


_CONFIG_CACHE_MTIME: int = -1


def load_config() -> dict:
    global _CONFIG_CACHE, _CONFIG_CACHE_MTIME
    with _CONFIG_LOCK:
        mtime = CONFIG_PATH.stat().st_mtime_ns
        if _CONFIG_CACHE is None or mtime != _CONFIG_CACHE_MTIME:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                _CONFIG_CACHE = json.load(f)
            _CONFIG_CACHE_MTIME = mtime
        return json.loads(json.dumps(_CONFIG_CACHE))


def save_config(new_config: dict) -> None:
    global _CONFIG_CACHE, _CONFIG_CACHE_MTIME
    with _CONFIG_LOCK:
        tmp_path = CONFIG_PATH.with_suffix(".json.tmp")
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(new_config, f, ensure_ascii=False, indent=2)
        os.replace(tmp_path, CONFIG_PATH)
        _CONFIG_CACHE = json.loads(json.dumps(new_config))
        _CONFIG_CACHE_MTIME = CONFIG_PATH.stat().st_mtime_ns


def get_public_config() -> dict:
    cfg = load_config()
    meta = dict(cfg.get("meta", {}))
    meta.pop("adminPasscode", None)
    cfg["meta"] = meta
    return cfg


def get_admin_passcode() -> str:
    cfg = load_config()
    return str(cfg.get("meta", {}).get("adminPasscode", "admin123"))


class WeddingHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 256


class WeddingHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "WeddingServer"
    sys_version = ""

    def log_message(self, format: str, *args) -> None:
        # Suppress verbose per-asset console printing under 100+ concurrent users
        return

    def _send_security_headers(self) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Content-Security-Policy", CSP_POLICY)

    def _client_ip(self) -> str:
        peer = self.client_address[0] if self.client_address else "unknown"
        if os.environ.get("TRUST_PROXY", "0") == "1":
            cf_ip = (self.headers.get("CF-Connecting-IP") or "").strip()
            if cf_ip:
                return cf_ip
            real_ip = (self.headers.get("X-Real-IP") or "").strip()
            if real_ip:
                return real_ip
            xff = (self.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
            if xff:
                return xff
        return peer

    def _is_rate_limited(self, store: dict[str, list[float]], window_sec: float, max_hits: int, record_hit: bool = True) -> bool:
        now = time.monotonic()
        ip = self._client_ip()
        cutoff = now - window_sec
        with _RATE_LOCK:
            recent = [t for t in store[ip] if t > cutoff]
            if len(recent) >= max_hits:
                store[ip] = recent
                return True
            if record_hit:
                recent.append(now)
            store[ip] = recent
        return False

    def _send_json(self, status: int, payload: dict | list) -> None:
        raw_body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        accept_enc = self.headers.get("Accept-Encoding", "").lower()
        body = gzip.compress(raw_body, compresslevel=5) if ("gzip" in accept_enc and len(raw_body) > 512) else raw_body
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        if body is not raw_body:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._send_security_headers()
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 2_000_000:
            raise ValueError("Invalid request body length.")
        raw = self.rfile.read(length).decode("utf-8")
        data = json.loads(raw)
        if not isinstance(data, dict):
            raise ValueError("JSON payload must be an object.")
        return data

    def _is_admin_authorized(self, query_params: dict | None = None) -> bool:
        expected = get_admin_passcode().encode("utf-8")
        header_key = (self.headers.get("X-Admin-Key") or "").encode("utf-8")
        if header_key and hmac.compare_digest(header_key, expected):
            return True
        if query_params:
            q_key = (query_params.get("key", [""])[0] or "").encode("utf-8")
            if q_key and hmac.compare_digest(q_key, expected):
                return True
        return False

    def _get_cached_static(self, target: Path) -> tuple[str, bytes, bytes | None, str]:
        stat = target.stat()
        key = str(target)
        with _STATIC_CACHE_LOCK:
            entry = _STATIC_CACHE.get(key)
            if entry and entry[0] == stat.st_mtime_ns:
                return entry[1], entry[2], entry[3], entry[4]

        mime, _ = mimetypes.guess_type(str(target))
        content_type = mime or "application/octet-stream"
        is_text = content_type.startswith("text/") or content_type in {
            "application/javascript",
            "application/json",
            "image/svg+xml",
        }
        if is_text:
            content_type = f"{content_type}; charset=utf-8"

        raw_bytes = target.read_bytes()
        gz_bytes = gzip.compress(raw_bytes, compresslevel=6) if (is_text and len(raw_bytes) > 512) else None
        etag = f'"{hashlib.md5(raw_bytes).hexdigest()[:16]}"'
        with _STATIC_CACHE_LOCK:
            if len(_STATIC_CACHE) > 256:
                _STATIC_CACHE.clear()
            _STATIC_CACHE[key] = (stat.st_mtime_ns, content_type, raw_bytes, gz_bytes, etag)
        return content_type, raw_bytes, gz_bytes, etag

    def _serve_static(self, rel_path: str) -> None:
        clean_path = unquote(rel_path).lstrip("/")
        if clean_path == "":
            clean_path = "index.html"
        elif clean_path == "admin":
            clean_path = "admin.html"

        if any(part.startswith(".") for part in Path(clean_path).parts):
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})
            return

        public_root = PUBLIC_DIR.resolve()
        target = (PUBLIC_DIR / clean_path).resolve()
        if not target.is_relative_to(public_root) or not target.is_file():
            self._send_json(HTTPStatus.NOT_FOUND, {"error": "File not found"})
            return

        content_type, raw_bytes, gz_bytes, etag = self._get_cached_static(target)
        cache_ctrl = "public, max-age=86400" if clean_path.startswith("assets/audio/") else "no-cache"

        if self.headers.get("If-None-Match") == etag:
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self.send_header("ETag", etag)
            self.send_header("Cache-Control", cache_ctrl)
            self._send_security_headers()
            self.end_headers()
            return

        range_hdr = self.headers.get("Range", "")
        if range_hdr.startswith("bytes=") and len(raw_bytes) > 0:
            spec = range_hdr[6:].split(",")[0].strip()
            parts = spec.split("-", 1)
            total = len(raw_bytes)
            try:
                start = int(parts[0]) if parts[0] else 0
                end = int(parts[1]) if parts[1] else total - 1
                end = min(end, total - 1)
                if 0 <= start <= end < total:
                    chunk = raw_bytes[start : end + 1]
                    self.send_response(HTTPStatus.PARTIAL_CONTENT)
                    self.send_header("Content-Type", content_type)
                    self.send_header("Content-Range", f"bytes {start}-{end}/{total}")
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Content-Length", str(len(chunk)))
                    self.send_header("ETag", etag)
                    self.send_header("Cache-Control", cache_ctrl)
                    self._send_security_headers()
                    self.end_headers()
                    self.wfile.write(chunk)
                    return
            except ValueError:
                pass

        accept_enc = self.headers.get("Accept-Encoding", "").lower()
        use_gz = gz_bytes is not None and "gzip" in accept_enc
        body = gz_bytes if use_gz else raw_bytes

        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        if use_gz:
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("ETag", etag)
        self.send_header("Cache-Control", cache_ctrl)
        self._send_security_headers()
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)

        if path == "/healthz":
            self._send_json(HTTPStatus.OK, {"ok": True})
            return

        if path == "/api/config":
            self._send_json(HTTPStatus.OK, get_public_config())
            return

        if path == "/api/admin/config":
            if not self._is_admin_authorized(query):
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Unauthorized"})
                return
            self._send_json(HTTPStatus.OK, load_config())
            return

        if path == "/api/wishes":
            with _db_conn() as conn:
                conn.row_factory = sqlite3.Row
                rows = conn.execute(
                    "SELECT id, sender_name, attendance, message, created_at FROM wishes ORDER BY id DESC"
                ).fetchall()
            items = [dict(r) for r in rows]
            summary = {
                "hadir": sum(1 for i in items if i["attendance"] == "Hadir"),
                "tidakHadir": sum(1 for i in items if i["attendance"] == "Tidak Hadir"),
                "belumPasti": sum(1 for i in items if i["attendance"] == "Masih Belum Pasti"),
            }
            self._send_json(HTTPStatus.OK, {"items": items, "summary": summary})
            return

        if path == "/api/rsvp":
            if not self._is_admin_authorized(query):
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Unauthorized"})
                return
            with _db_conn() as conn:
                conn.row_factory = sqlite3.Row
                rows = conn.execute(
                    "SELECT id, guest_name, guest_count, attendance, message, created_at, updated_at FROM rsvps ORDER BY id DESC"
                ).fetchall()
            items = [dict(r) for r in rows]
            stats = {
                "totalResponses": len(items),
                "attendingCount": sum(1 for i in items if i["attendance"] == "Hadir"),
                "attendingGuests": sum(
                    int(i["guest_count"]) for i in items if i["attendance"] == "Hadir"
                ),
                "notAttendingCount": sum(
                    1 for i in items if i["attendance"] == "Tidak Hadir"
                ),
                "uncertainCount": sum(
                    1 for i in items if i["attendance"] == "Masih Belum Pasti"
                ),
            }
            self._send_json(HTTPStatus.OK, {"items": items, "stats": stats})
            return

        if path == "/api/rsvp/export":
            if not self._is_admin_authorized(query):
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Unauthorized"})
                return
            with _db_conn() as conn:
                conn.row_factory = sqlite3.Row
                rows = conn.execute(
                    "SELECT id, guest_name, guest_count, attendance, message, created_at FROM rsvps ORDER BY id DESC"
                ).fetchall()

            buf = io.StringIO()
            writer = csv.writer(buf)
            writer.writerow(
                ["ID", "Nama Tamu", "Jumlah Tamu", "Konfirmasi Kehadiran", "Pesan", "Waktu Kirim"]
            )
            for r in rows:
                writer.writerow(
                    [
                        r["id"],
                        _sanitize_csv_cell(r["guest_name"]),
                        r["guest_count"],
                        _sanitize_csv_cell(r["attendance"]),
                        _sanitize_csv_cell(r["message"]),
                        _sanitize_csv_cell(r["created_at"]),
                    ]
                )
            csv_bytes = ("\ufeff" + buf.getvalue()).encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "text/csv; charset=utf-8")
            self.send_header("Content-Disposition", 'attachment; filename="rsvp-tamu.csv"')
            self.send_header("Content-Length", str(len(csv_bytes)))
            self.send_header("Cache-Control", "no-store")
            self._send_security_headers()
            self.end_headers()
            self.wfile.write(csv_bytes)
            return

        self._serve_static(path)

    def _save_binary_upload(
        self, allowed_exts: set[str], subdir: str, prefix: str, fallback_name: str, format_err: str
    ) -> str | None:
        """Validate and save raw binary upload without lossy re-compression."""
        if not self._is_admin_authorized():
            self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Unauthorized"})
            return None
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid Content-Length"})
            return None
        if length <= 0 or length > MAX_UPLOAD_BYTES:
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"error": "Ukuran file harus antara 1 byte hingga 20 MB."},
            )
            return None

        raw_name = unquote(self.headers.get("X-Filename", fallback_name))
        ext = Path(raw_name).suffix.lower()
        if ext not in allowed_exts:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": format_err})
            return None

        raw_bytes = self.rfile.read(length)
        if not _has_valid_magic(ext, raw_bytes):
            self._send_json(
                HTTPStatus.BAD_REQUEST,
                {"error": "Isi file tidak cocok dengan format yang diizinkan (potensi file tidak valid)."},
            )
            return None
        target_dir = PUBLIC_DIR / "assets" / subdir
        target_dir.mkdir(parents=True, exist_ok=True)
        safe_stem = re.sub(r"[^a-zA-Z0-9_-]+", "-", Path(raw_name).stem).strip("-") or prefix
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
        out_name = f"{prefix}-{safe_stem[:40]}-{stamp}{ext}"
        (target_dir / out_name).write_bytes(raw_bytes)
        return f"/assets/{subdir}/{out_name}"

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/admin/upload-music":
            src_url = self._save_binary_upload(
                ALLOWED_AUDIO_EXTS,
                "audio",
                "custom",
                "custom-music.mp3",
                "Format audio tidak didukung. Gunakan MP3, WAV, OGG, M4A, atau AAC.",
            )
            if not src_url:
                return
            raw_name = unquote(self.headers.get("X-Filename", "custom-music.mp3"))
            title = unquote(self.headers.get("X-Music-Title", "")).strip() or Path(raw_name).stem
            cfg = load_config()
            music = dict(cfg.get("music", {}))
            music["enabled"] = True
            music["autoplay"] = True
            music["title"] = title
            music["src"] = src_url
            if "volume" not in music:
                music["volume"] = 0.45
            cfg["music"] = music
            save_config(cfg)

            self._send_json(HTTPStatus.CREATED, {"ok": True, "music": music})
            return

        if path == "/api/admin/upload-image":
            src_url = self._save_binary_upload(
                ALLOWED_IMAGE_EXTS,
                "images",
                "hd",
                "photo.jpg",
                "Format gambar tidak didukung. Gunakan JPG, JPEG, PNG, atau WEBP.",
            )
            if not src_url:
                return
            slot = unquote(self.headers.get("X-Target-Slot", "")).strip()
            caption = unquote(self.headers.get("X-Image-Caption", "")).strip()
            orientation = unquote(self.headers.get("X-Image-Orientation", "portrait")).strip()
            if orientation not in {"portrait", "landscape", "square"}:
                orientation = "portrait"

            cfg = load_config()
            if slot == "cover":
                cfg.setdefault("couple", {})["coverPhoto"] = src_url
            elif slot == "closing":
                cfg.setdefault("couple", {})["closingPhoto"] = src_url
            elif slot == "ceremony":
                cfg.setdefault("venues", {}).setdefault("ceremony", {})["photo"] = src_url
            elif slot == "reception":
                cfg.setdefault("venues", {}).setdefault("reception", {})["photo"] = src_url
            elif slot == "receptionExtra":
                cfg.setdefault("receptionSpotlight", {})["extraPhoto"] = src_url
            elif slot == "galleryBanner":
                cfg.setdefault("gallery", {})["bannerPhoto"] = src_url
            elif slot == "wishesBanner":
                cfg.setdefault("rsvp", {})["bannerPhoto"] = src_url
            elif slot == "loveStoryBanner":
                cfg.setdefault("loveStory", {})["bannerPhoto"] = src_url
            elif slot == "galleryAdd":
                items = cfg.setdefault("gallery", {}).setdefault("items", [])
                items.append(
                    {
                        "src": src_url,
                        "alt": caption or "Foto Pernikahan HD",
                        "caption": caption or "Momen Bahagia",
                        "orientation": orientation,
                    }
                )
            elif slot.startswith("story_"):
                try:
                    idx = int(slot.split("_", 1)[1])
                    chapters = cfg.get("loveStory", {}).get("chapters", [])
                    if 0 <= idx < len(chapters):
                        chapters[idx]["photo"] = src_url
                except ValueError:
                    pass
            save_config(cfg)
            self._send_json(HTTPStatus.CREATED, {"ok": True, "src": src_url, "slot": slot})
            return

        try:
            data = self._read_json_body()
        except ValueError as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
            return
        except json.JSONDecodeError:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid JSON body"})
            return

        if path == "/api/admin/login":
            if self._is_rate_limited(_LOGIN_FAILS, LOGIN_WINDOW_SEC, LOGIN_MAX_FAILS, record_hit=False):
                self._send_json(
                    HTTPStatus.TOO_MANY_REQUESTS,
                    {"error": "Terlalu banyak percobaan login gagal. Coba lagi dalam beberapa menit."},
                )
                return
            passcode = str(data.get("passcode", ""))
            expected = get_admin_passcode().encode("utf-8")
            if passcode and hmac.compare_digest(passcode.encode("utf-8"), expected):
                with _RATE_LOCK:
                    _LOGIN_FAILS.pop(self._client_ip(), None)
                self._send_json(HTTPStatus.OK, {"ok": True})
            else:
                self._is_rate_limited(_LOGIN_FAILS, LOGIN_WINDOW_SEC, LOGIN_MAX_FAILS, record_hit=True)
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Kata sandi admin salah."})
            return

        if path == "/api/rsvp":
            if self._is_rate_limited(_PUBLIC_WRITES, WRITE_WINDOW_SEC, WRITE_MAX_REQS, record_hit=True):
                self._send_json(
                    HTTPStatus.TOO_MANY_REQUESTS,
                    {"error": "Terlalu banyak pengiriman dalam waktu singkat. Mohon tunggu sebentar."},
                )
                return
            guest_name = str(data.get("guest_name", "")).strip()[:120]
            attendance = str(data.get("attendance", "")).strip()
            message = str(data.get("message", "")).strip()[:1500]
            try:
                guest_count = int(data.get("guest_count", 1))
            except (TypeError, ValueError):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Jumlah tamu tidak valid."})
                return

            if not guest_name:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Nama tamu wajib diisi."})
                return
            if guest_count < 1 or guest_count > 20:
                self._send_json(
                    HTTPStatus.BAD_REQUEST, {"error": "Jumlah tamu harus antara 1 sampai 20."}
                )
                return
            if attendance not in VALID_ATTENDANCE:
                self._send_json(
                    HTTPStatus.BAD_REQUEST, {"error": "Status konfirmasi kehadiran tidak valid."}
                )
                return

            now = datetime.now(timezone.utc).isoformat()
            with _db_conn() as conn:
                cur = conn.execute(
                    """
                    INSERT INTO rsvps (guest_name, guest_count, attendance, message, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (guest_name, guest_count, attendance, message, now, now),
                )
                rsvp_id = cur.lastrowid
                conn.commit()

            self._send_json(
                HTTPStatus.CREATED,
                {
                    "item": {
                        "id": rsvp_id,
                        "guest_name": guest_name,
                        "guest_count": guest_count,
                        "attendance": attendance,
                        "message": message,
                        "created_at": now,
                        "updated_at": now,
                    }
                },
            )
            return

        if path == "/api/wishes":
            if self._is_rate_limited(_PUBLIC_WRITES, WRITE_WINDOW_SEC, WRITE_MAX_REQS, record_hit=True):
                self._send_json(
                    HTTPStatus.TOO_MANY_REQUESTS,
                    {"error": "Terlalu banyak pengiriman dalam waktu singkat. Mohon tunggu sebentar."},
                )
                return
            sender_name = str(data.get("sender_name", "")).strip()[:120]
            attendance = str(data.get("attendance", "Hadir")).strip() or "Hadir"
            message = str(data.get("message", "")).strip()[:1500]
            if not sender_name or not message:
                self._send_json(
                    HTTPStatus.BAD_REQUEST,
                    {"error": "Nama pengirim dan ucapan wajib diisi."},
                )
                return
            if attendance not in VALID_ATTENDANCE:
                self._send_json(
                    HTTPStatus.BAD_REQUEST,
                    {"error": "Status konfirmasi kehadiran tidak valid."},
                )
                return
            now = datetime.now(timezone.utc).isoformat()
            with _db_conn() as conn:
                cur = conn.execute(
                    "INSERT INTO wishes (sender_name, attendance, message, created_at) VALUES (?, ?, ?, ?)",
                    (sender_name, attendance, message, now),
                )
                wish_id = cur.lastrowid
                cur_rsvp = conn.execute(
                    """
                    INSERT INTO rsvps (guest_name, guest_count, attendance, message, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (sender_name, 1, attendance, message, now, now),
                )
                rsvp_id = cur_rsvp.lastrowid
                conn.commit()

            self._send_json(
                HTTPStatus.CREATED,
                {
                    "item": {
                        "id": wish_id,
                        "rsvp_id": rsvp_id,
                        "sender_name": sender_name,
                        "attendance": attendance,
                        "message": message,
                        "created_at": now,
                    }
                },
            )
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint not found"})

    def do_PUT(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/config":
            if not self._is_admin_authorized():
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Unauthorized"})
                return
            try:
                new_cfg = self._read_json_body()
            except (ValueError, json.JSONDecodeError) as exc:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return

            current = load_config()
            if "meta" not in new_cfg or not isinstance(new_cfg["meta"], dict):
                new_cfg["meta"] = current.get("meta", {})
            if not new_cfg["meta"].get("adminPasscode"):
                new_cfg["meta"]["adminPasscode"] = current.get("meta", {}).get(
                    "adminPasscode", "admin123"
                )
            save_config(new_cfg)
            self._send_json(HTTPStatus.OK, {"ok": True, "config": new_cfg})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint not found"})

    def do_PATCH(self) -> None:
        parsed = urlparse(self.path)
        parts = parsed.path.strip("/").split("/")
        if len(parts) == 3 and parts[0] == "api" and parts[1] == "rsvp":
            if not self._is_admin_authorized():
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Unauthorized"})
                return
            try:
                rsvp_id = int(parts[2])
                data = self._read_json_body()
            except (ValueError, json.JSONDecodeError):
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid request"})
                return

            fields = []
            values = []
            if "guest_name" in data:
                name = str(data["guest_name"]).strip()
                if not name:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Nama tamu kosong."})
                    return
                fields.append("guest_name = ?")
                values.append(name)
            if "guest_count" in data:
                try:
                    cnt = int(data["guest_count"])
                except (TypeError, ValueError):
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Jumlah tamu tidak valid."})
                    return
                if cnt < 1 or cnt > 20:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Jumlah tamu 1-20."})
                    return
                fields.append("guest_count = ?")
                values.append(cnt)
            if "attendance" in data:
                att = str(data["attendance"]).strip()
                if att not in VALID_ATTENDANCE:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Status kehadiran tidak valid."})
                    return
                fields.append("attendance = ?")
                values.append(att)
            if "message" in data:
                fields.append("message = ?")
                values.append(str(data["message"]).strip())

            if not fields:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "No fields to update"})
                return

            now = datetime.now(timezone.utc).isoformat()
            fields.append("updated_at = ?")
            values.append(now)
            values.append(rsvp_id)

            with _db_conn() as conn:
                cur = conn.execute(
                    f"UPDATE rsvps SET {', '.join(fields)} WHERE id = ?", values
                )
                conn.commit()
                if cur.rowcount == 0:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "RSVP not found"})
                    return
            self._send_json(HTTPStatus.OK, {"ok": True})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint not found"})

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        parts = parsed.path.strip("/").split("/")
        if len(parts) == 3 and parts[0] == "api" and parts[1] in {"rsvp", "wishes"}:
            if not self._is_admin_authorized():
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Unauthorized"})
                return
            try:
                item_id = int(parts[2])
            except ValueError:
                self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Invalid ID"})
                return
            table = "rsvps" if parts[1] == "rsvp" else "wishes"
            with _db_conn() as conn:
                cur = conn.execute(f"DELETE FROM {table} WHERE id = ?", (item_id,))
                conn.commit()
                if cur.rowcount == 0:
                    self._send_json(HTTPStatus.NOT_FOUND, {"error": "Item not found"})
                    return
            self._send_json(HTTPStatus.OK, {"ok": True})
            return

        self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint not found"})


def run_server(host: str = "127.0.0.1", port: int = 8080) -> None:
    ensure_db()
    server = WeddingHTTPServer((host, port), WeddingHandler)
    print(f"Elegant Blue Floral Wedding Invitation Server running at http://{host}:{port}")
    print(f"Admin Dashboard available at http://{host}:{port}/admin.html")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        server.server_close()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8080"))
    default_host = "0.0.0.0" if "PORT" in os.environ else "127.0.0.1"
    host = os.environ.get("HOST", default_host)
    run_server(host=host, port=port)
