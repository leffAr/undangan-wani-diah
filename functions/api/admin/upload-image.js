import {
  ALLOWED_IMAGE_EXTS,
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
      "hd",
      "photo.jpg",
      ALLOWED_IMAGE_EXTS,
      "Format gambar tidak didukung. Gunakan JPG, JPEG, PNG, atau WEBP.",
      request
    );
    if (saved.error) return saved.error;

    const srcUrl = saved.srcUrl;
    const slot = decodeURIComponent(request.headers.get("X-Target-Slot") || "").trim();
    const caption = decodeURIComponent(request.headers.get("X-Image-Caption") || "").trim();
    let orientation = decodeURIComponent(request.headers.get("X-Image-Orientation") || "portrait").trim();
    if (!["portrait", "landscape", "square"].includes(orientation)) {
      orientation = "portrait";
    }

    const cfg = await getConfig(env.DB);
    if (slot === "cover") {
      cfg.couple = cfg.couple || {};
      cfg.couple.coverPhoto = srcUrl;
    } else if (slot === "closing") {
      cfg.couple = cfg.couple || {};
      cfg.couple.closingPhoto = srcUrl;
    } else if (slot === "ceremony") {
      cfg.venues = cfg.venues || {};
      cfg.venues.ceremony = cfg.venues.ceremony || {};
      cfg.venues.ceremony.photo = srcUrl;
    } else if (slot === "reception") {
      cfg.venues = cfg.venues || {};
      cfg.venues.reception = cfg.venues.reception || {};
      cfg.venues.reception.photo = srcUrl;
    } else if (slot === "receptionExtra") {
      cfg.receptionSpotlight = cfg.receptionSpotlight || {};
      cfg.receptionSpotlight.extraPhoto = srcUrl;
    } else if (slot === "galleryBanner") {
      cfg.gallery = cfg.gallery || {};
      cfg.gallery.bannerPhoto = srcUrl;
    } else if (slot === "wishesBanner") {
      cfg.rsvp = cfg.rsvp || {};
      cfg.rsvp.bannerPhoto = srcUrl;
    } else if (slot === "loveStoryBanner") {
      cfg.loveStory = cfg.loveStory || {};
      cfg.loveStory.bannerPhoto = srcUrl;
    } else if (slot === "galleryAdd") {
      cfg.gallery = cfg.gallery || {};
      cfg.gallery.items = cfg.gallery.items || [];
      cfg.gallery.items.push({
        src: srcUrl,
        alt: caption || "Foto Pernikahan HD",
        caption: caption || "Momen Bahagia",
        orientation,
      });
    } else if (slot.startsWith("story_")) {
      const idx = Number(slot.split("_", 2)[1]);
      const chapters = cfg.loveStory?.chapters || [];
      if (Number.isInteger(idx) && idx >= 0 && idx < chapters.length) {
        chapters[idx].photo = srcUrl;
      }
    }

    await saveConfig(env.DB, cfg);
    return jsonResponse({ ok: true, src: srcUrl, slot }, 201);
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal mengunggah foto." }, 500);
  }
}
