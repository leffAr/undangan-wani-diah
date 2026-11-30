import { jsonResponse } from "./_lib/store.js";

export async function onRequestGet() {
  return jsonResponse({ ok: true }, 200);
}
