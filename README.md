# Elegant Blue Floral Wedding Invitation

Undangan pernikahan digital bergaya **editorial wedding stationery** dengan palet warna **Ivory (`#F7F4EB`)**, **Dusty Blue (`#7398B9`)**, **Navy Blue (`#183F70`)**, **Light Blue (`#B7D0E7`)**, dan **White (`#FFFFFF`)**, lengkap dengan efek kertas sobek (*torn paper*), ilustrasi bunga biru botani, jadwal bingkai oval, galeri lightbox, RSVP dengan database SQLite, ucapan doa (*Wedding Wishes*), amplop digital (*Wedding Gift*), QR Code interaktif, dan Panel Admin.

## Cara Menjalankan Website

Pastikan Python 3.10+ terpasang, lalu jalankan perintah berikut di direktori proyek:

```bash
python server.py
```

Setelah berjalan:
- **Undangan Utama**: `http://127.0.0.1:8080/`
- **Undangan Personal Tamu**: `http://127.0.0.1:8080/?guest=Nama+Tamu`
- **Panel Admin (RSVP, Ucapan & Edit Konten)**: `http://127.0.0.1:8080/admin.html` (kata sandi bawaan: `admin123`)

## Cara Mengganti Data Undangan

Seluruh data placeholder dapat diubah dengan dua cara:
1. **Melalui Panel Admin** (`/admin.html` → tab *Edit Data Undangan*), atau
2. **Mengedit langsung berkas** `data/wedding-config.json` (nama mempelai, nama orang tua, tanggal, jadwal acara, cerita cinta, entourage, wedding party, dress code, lokasi & tautan Google Maps, foto prewedding di `public/assets/images/`, nomor rekening, QR prefix, dan ucapan penutup).

## Struktur Berkas

- `server.py` — Backend Python (`http.server` + `sqlite3`) untuk menyajikan aplikasi web, API RSVP, API Wedding Wishes, ekspor CSV, dan pengelolaan konfigurasi.
- `data/wedding-config.json` — Pusat data undangan (seluruh placeholder siap edit).
- `data/wedding.db` — Database SQLite (otomatis dibuat saat server pertama kali dijalankan).
- `public/index.html` — Halaman utama undangan dengan seluruh 14 bagian lengkap.
- `public/admin.html` — Dashboard Admin untuk kelola RSVP, moderasi ucapan, buat link tamu personal, dan edit data undangan.
- `public/assets/` — Stylesheet, ilustrasi SVG botani & busana, generator QR Code lokal, skrip interaktif, dan foto prewedding/lokasi.
