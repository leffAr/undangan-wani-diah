import {
  ALLOWED_AUDIO_EXTS,
  getConfig,
  isAdminAuthorized,
  jsonResponse,
  saveConfig,
  saveUploadedMedia,
} from "../../_lib/store.js";

export async function onRequestPost({ request, env }) {
  try {
    if (!(await isAdminAuthorized(request, env.DB, env))) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const saved = await saveUploadedMedia(
      env.DB,
      "custom",
      "custom-music.mp3",
      ALLOWED_AUDIO_EXTS,
      "Format audio tidak didukung. Gunakan MP3, WAV, OGG, M4A, atau AAC.",
      request
    );
    if (saved.error) return saved.error;

    const rawName = saved.rawName || "custom-music.mp3";
    const stem = rawName.replace(/\.[^.]+$/, "");
    const title = decodeURIComponent(request.headers.get("X-Music-Title") || "").trim() || stem;

    const cfg = await getConfig(env.DB);
    const music = Object.assign({}, cfg.music || {});
    music.enabled = true;
    music.autoplay = true;
    music.title = title;
    music.src = saved.srcUrl;
    if (typeof music.volume !== "number") music.volume = 0.6;
    cfg.music = music;

    await saveConfig(env.DB, cfg);
    return jsonResponse({ ok: true, music }, 201);
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal mengunggah musik." }, 500);
  }
}
