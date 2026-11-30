import { onRequestGet as healthzGet } from "../functions/healthz.js";
import { onRequestGet as configGet, onRequestPut as configPut } from "../functions/api/config.js";
import { onRequestPost as adminLoginPost } from "../functions/api/admin/login.js";
import { onRequestGet as adminConfigGet } from "../functions/api/admin/config.js";
import { onRequestPost as uploadImagePost } from "../functions/api/admin/upload-image.js";
import { onRequestPost as uploadMusicPost } from "../functions/api/admin/upload-music.js";
import { onRequestGet as mediaGet } from "../functions/media/[name].js";
import { onRequestGet as wishesGet, onRequestPost as wishesPost } from "../functions/api/wishes/index.js";
import { onRequestDelete as wishDelete } from "../functions/api/wishes/[id].js";
import { onRequestGet as rsvpGet, onRequestPost as rsvpPost } from "../functions/api/rsvp/index.js";
import { onRequestGet as rsvpExportGet } from "../functions/api/rsvp/export.js";
import { onRequestPatch as rsvpPatch, onRequestDelete as rsvpDelete } from "../functions/api/rsvp/[id].js";

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; media-src 'self' https: data:; frame-src 'self' https://maps.google.com https://www.google.com; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
};

function withSecurityHeaders(response) {
  const res = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!res.headers.has(k)) {
      res.headers.set(k, v);
    }
  }
  return res;
}

async function routeApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const baseCtx = { request, env, ctx };

  if (path === "/healthz" && method === "GET") {
    return healthzGet(baseCtx);
  }
  if (path === "/api/config") {
    if (method === "GET") return configGet(baseCtx);
    if (method === "PUT") return configPut(baseCtx);
  }
  if (path === "/api/admin/login" && method === "POST") {
    return adminLoginPost(baseCtx);
  }
  if (path === "/api/admin/config" && method === "GET") {
    return adminConfigGet(baseCtx);
  }
  if (path === "/api/admin/upload-image" && method === "POST") {
    return uploadImagePost(baseCtx);
  }
  if (path === "/api/admin/upload-music" && method === "POST") {
    return uploadMusicPost(baseCtx);
  }
  if (path === "/api/wishes") {
    if (method === "GET") return wishesGet(baseCtx);
    if (method === "POST") return wishesPost(baseCtx);
  }
  if (path === "/api/rsvp") {
    if (method === "GET") return rsvpGet(baseCtx);
    if (method === "POST") return rsvpPost(baseCtx);
  }
  if (path === "/api/rsvp/export" && method === "GET") {
    return rsvpExportGet(baseCtx);
  }

  const wishMatch = path.match(/^\/api\/wishes\/(\d+)$/);
  if (wishMatch && method === "DELETE") {
    return wishDelete({ ...baseCtx, params: { id: wishMatch[1] } });
  }

  const rsvpMatch = path.match(/^\/api\/rsvp\/(\d+)$/);
  if (rsvpMatch) {
    if (method === "PATCH") return rsvpPatch({ ...baseCtx, params: { id: rsvpMatch[1] } });
    if (method === "DELETE") return rsvpDelete({ ...baseCtx, params: { id: rsvpMatch[1] } });
  }

  const mediaMatch = path.match(/^\/media\/([^/]+)$/);
  if (mediaMatch && method === "GET") {
    return mediaGet({ ...baseCtx, params: { name: decodeURIComponent(mediaMatch[1]) } });
  }

  if (path.startsWith("/api/") || path.startsWith("/media/")) {
    return new Response(JSON.stringify({ error: "Endpoint not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env, ctx) {
    const res = await routeApi(request, env, ctx);
    return withSecurityHeaders(res);
  },
};
