import { getConfig, getPublicConfig, isAdminAuthorized, jsonResponse, saveConfig } from "../_lib/store.js";

export async function onRequestGet({ env }) {
  try {
    const cfg = await getPublicConfig(env.DB);
    const res = jsonResponse(cfg, 200);
    if (!env.DB) {
      res.headers.set("X-Config-Source", "default-fallback");
    }
    return res;
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal memuat konfigurasi." }, 500);
  }
}

export async function onRequestPut({ request, env }) {
  try {
    if (!(await isAdminAuthorized(request, env.DB, env))) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    let newCfg;
    try {
      newCfg = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }
    if (!newCfg || typeof newCfg !== "object" || Array.isArray(newCfg)) {
      return jsonResponse({ error: "JSON payload must be an object." }, 400);
    }

    const current = await getConfig(env.DB);
    if (!newCfg.meta || typeof newCfg.meta !== "object") {
      newCfg.meta = current.meta || {};
    }
    if (!newCfg.meta.adminPasscode) {
      newCfg.meta.adminPasscode = current.meta?.adminPasscode || env?.ADMIN_PASSCODE || "admin123";
    }

    await saveConfig(env.DB, newCfg);
    return jsonResponse({ ok: true, config: newCfg }, 200);
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal menyimpan konfigurasi." }, 500);
  }
}
