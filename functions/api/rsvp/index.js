import {
  VALID_ATTENDANCE,
  checkRateLimit,
  ensureSchema,
  getClientIp,
  isAdminAuthorized,
  jsonResponse,
} from "../../_lib/store.js";

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    if (!(await isAdminAuthorized(request, env.DB, env, url))) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    await ensureSchema(env.DB);
    const { results } = await env.DB
      .prepare(
        "SELECT id, guest_name, guest_count, attendance, message, created_at, updated_at FROM rsvps ORDER BY id DESC"
      )
      .all();
    const items = results || [];
    const stats = {
      totalResponses: items.length,
      attendingCount: items.filter((i) => i.attendance === "Hadir").length,
      attendingGuests: items
        .filter((i) => i.attendance === "Hadir")
        .reduce((acc, i) => acc + Number(i.guest_count || 1), 0),
      notAttendingCount: items.filter((i) => i.attendance === "Tidak Hadir").length,
      uncertainCount: items.filter((i) => i.attendance === "Masih Belum Pasti").length,
    };
    return jsonResponse({ items, stats }, 200);
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal memuat data RSVP." }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const ip = getClientIp(request);
    if (await checkRateLimit(env.DB, "public_write", ip, 60, 25, true)) {
      return jsonResponse(
        { error: "Terlalu banyak pengiriman dalam waktu singkat. Mohon tunggu sebentar." },
        429
      );
    }

    let data;
    try {
      data = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    const guest_name = String(data?.guest_name || "").trim().slice(0, 120);
    const attendance = String(data?.attendance || "").trim();
    const message = String(data?.message || "").trim().slice(0, 1500);
    const guest_count = Number(data?.guest_count ?? 1);

    if (!guest_name) {
      return jsonResponse({ error: "Nama tamu wajib diisi." }, 400);
    }
    if (!Number.isInteger(guest_count) || guest_count < 1 || guest_count > 20) {
      return jsonResponse({ error: "Jumlah tamu harus antara 1 sampai 20." }, 400);
    }
    if (!VALID_ATTENDANCE.has(attendance)) {
      return jsonResponse({ error: "Status konfirmasi kehadiran tidak valid." }, 400);
    }

    await ensureSchema(env.DB);
    const now = new Date().toISOString();
    const res = await env.DB
      .prepare(
        "INSERT INTO rsvps (guest_name, guest_count, attendance, message, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .bind(guest_name, guest_count, attendance, message, now, now)
      .run();

    return jsonResponse(
      {
        item: {
          id: res.meta?.last_row_id ?? null,
          guest_name,
          guest_count,
          attendance,
          message,
          created_at: now,
          updated_at: now,
        },
      },
      201
    );
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal menyimpan RSVP." }, 500);
  }
}
