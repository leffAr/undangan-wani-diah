import { ensureSchema, isAdminAuthorized, jsonResponse, sanitizeCsvCell } from "../../_lib/store.js";

function csvQuote(value) {
  const safe = sanitizeCsvCell(value);
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    if (!(await isAdminAuthorized(request, env.DB, env, url))) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    await ensureSchema(env.DB);
    const { results } = await env.DB
      .prepare("SELECT id, guest_name, guest_count, attendance, message, created_at FROM rsvps ORDER BY id DESC")
      .all();

    const lines = [
      ["ID", "Nama Tamu", "Jumlah Tamu", "Konfirmasi Kehadiran", "Pesan", "Waktu Kirim"]
        .map(csvQuote)
        .join(","),
    ];
    for (const r of results || []) {
      lines.push(
        [r.id, r.guest_name, r.guest_count, r.attendance, r.message, r.created_at]
          .map(csvQuote)
          .join(",")
      );
    }

    const csvBody = "\ufeff" + lines.join("\r\n") + "\r\n";
    return new Response(csvBody, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="rsvp-tamu.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal mengekspor CSV." }, 500);
  }
}
