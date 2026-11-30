import { ensureSchema, isAdminAuthorized, jsonResponse } from "../../_lib/store.js";

export async function onRequestDelete({ params, request, env }) {
  try {
    if (!(await isAdminAuthorized(request, env.DB, env))) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const itemId = Number(params?.id);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return jsonResponse({ error: "Invalid ID" }, 400);
    }

    await ensureSchema(env.DB);
    const res = await env.DB.prepare("DELETE FROM wishes WHERE id = ?").bind(itemId).run();
    if (!res.meta || res.meta.changes === 0) {
      return jsonResponse({ error: "Item not found" }, 404);
    }
    return jsonResponse({ ok: true }, 200);
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal menghapus ucapan." }, 500);
  }
}
