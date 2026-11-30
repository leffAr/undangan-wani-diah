import { VALID_ATTENDANCE, ensureSchema, isAdminAuthorized, jsonResponse } from "../../_lib/store.js";

export async function onRequestPatch({ params, request, env }) {
  try {
    if (!(await isAdminAuthorized(request, env.DB, env))) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const rsvpId = Number(params?.id);
    if (!Number.isInteger(rsvpId) || rsvpId <= 0) {
      return jsonResponse({ error: "Invalid request" }, 400);
    }

    let data;
    try {
      data = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid request" }, 400);
    }

    const fields = [];
    const values = [];
    if ("guest_name" in (data || {})) {
      const name = String(data.guest_name || "").trim().slice(0, 120);
      if (!name) return jsonResponse({ error: "Nama tamu kosong." }, 400);
      fields.push("guest_name = ?");
      values.push(name);
    }
    if ("guest_count" in (data || {})) {
      const cnt = Number(data.guest_count);
      if (!Number.isInteger(cnt) || cnt < 1 || cnt > 20) {
        return jsonResponse({ error: "Jumlah tamu 1-20." }, 400);
      }
      fields.push("guest_count = ?");
      values.push(cnt);
    }
    if ("attendance" in (data || {})) {
      const att = String(data.attendance || "").trim();
      if (!VALID_ATTENDANCE.has(att)) {
        return jsonResponse({ error: "Status kehadiran tidak valid." }, 400);
      }
      fields.push("attendance = ?");
      values.push(att);
    }
    if ("message" in (data || {})) {
      fields.push("message = ?");
      values.push(String(data.message || "").trim().slice(0, 1500));
    }

    if (!fields.length) {
      return jsonResponse({ error: "No fields to update" }, 400);
    }

    const now = new Date().toISOString();
    fields.push("updated_at = ?");
    values.push(now, rsvpId);

    await ensureSchema(env.DB);
    const res = await env.DB
      .prepare(`UPDATE rsvps SET ${fields.join(", ")} WHERE id = ?`)
      .bind(...values)
      .run();

    if (!res.meta || res.meta.changes === 0) {
      return jsonResponse({ error: "RSVP not found" }, 404);
    }
    return jsonResponse({ ok: true }, 200);
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal memperbarui RSVP." }, 500);
  }
}

export async function onRequestDelete({ params, request, env }) {
  try {
    if (!(await isAdminAuthorized(request, env.DB, env))) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const rsvpId = Number(params?.id);
    if (!Number.isInteger(rsvpId) || rsvpId <= 0) {
      return jsonResponse({ error: "Invalid ID" }, 400);
    }

    await ensureSchema(env.DB);
    const res = await env.DB.prepare("DELETE FROM rsvps WHERE id = ?").bind(rsvpId).run();
    if (!res.meta || res.meta.changes === 0) {
      return jsonResponse({ error: "Item not found" }, 404);
    }
    return jsonResponse({ ok: true }, 200);
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal menghapus RSVP." }, 500);
  }
}
