import {
  VALID_ATTENDANCE,
  checkRateLimit,
  ensureSchema,
  getClientIp,
  jsonResponse,
} from "../../_lib/store.js";

export async function onRequestGet({ env }) {
  try {
    await ensureSchema(env.DB);
    const { results } = await env.DB
      .prepare("SELECT id, sender_name, attendance, message, created_at FROM wishes ORDER BY id DESC")
      .all();
    const items = results || [];
    const summary = {
      hadir: items.filter((i) => i.attendance === "Hadir").length,
      tidakHadir: items.filter((i) => i.attendance === "Tidak Hadir").length,
      belumPasti: items.filter((i) => i.attendance === "Masih Belum Pasti").length,
    };
    return jsonResponse({ items, summary }, 200);
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal memuat ucapan." }, 500);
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

    const sender_name = String(data?.sender_name || "").trim().slice(0, 120);
    const attendance = String(data?.attendance || "Hadir").trim() || "Hadir";
    const message = String(data?.message || "").trim().slice(0, 1500);

    if (!sender_name || !message) {
      return jsonResponse({ error: "Nama pengirim dan ucapan wajib diisi." }, 400);
    }
    if (!VALID_ATTENDANCE.has(attendance)) {
      return jsonResponse({ error: "Status konfirmasi kehadiran tidak valid." }, 400);
    }

    await ensureSchema(env.DB);
    const now = new Date().toISOString();

    const wRes = await env.DB
      .prepare("INSERT INTO wishes (sender_name, attendance, message, created_at) VALUES (?, ?, ?, ?)")
      .bind(sender_name, attendance, message, now)
      .run();

    const rRes = await env.DB
      .prepare(
        "INSERT INTO rsvps (guest_name, guest_count, attendance, message, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .bind(sender_name, 1, attendance, message, now, now)
      .run();

    return jsonResponse(
      {
        item: {
          id: wRes.meta?.last_row_id ?? null,
          rsvp_id: rRes.meta?.last_row_id ?? null,
          sender_name,
          attendance,
          message,
          created_at: now,
        },
      },
      201
    );
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal menyimpan ucapan." }, 500);
  }
}
