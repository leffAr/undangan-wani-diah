import { getConfig, isAdminAuthorized, jsonResponse } from "../../_lib/store.js";

export async function onRequestGet({ request, env }) {
  try {
    const url = new URL(request.url);
    if (!(await isAdminAuthorized(request, env.DB, env, url))) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
    const cfg = await getConfig(env.DB);
    return jsonResponse(cfg, 200);
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal memuat konfigurasi admin." }, 500);
  }
}
