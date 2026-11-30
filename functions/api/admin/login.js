import {
  checkRateLimit,
  clearRateLimit,
  getAdminPasscode,
  getClientIp,
  jsonResponse,
} from "../../_lib/store.js";

function timingSafeEqualStr(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(String(a || ""));
  const bb = enc.encode(String(b || ""));
  const len = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < len; i++) {
    diff |= (ab[i] || 0) ^ (bb[i] || 0);
  }
  return diff === 0;
}

export async function onRequestPost({ request, env }) {
  try {
    const ip = getClientIp(request);
    if (await checkRateLimit(env.DB, "admin_login", ip, 300, 8, false)) {
      return jsonResponse(
        { error: "Terlalu banyak percobaan login gagal. Coba lagi dalam beberapa menit." },
        429
      );
    }

    let data;
    try {
      data = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    const passcode = String(data?.passcode || "");
    const expected = await getAdminPasscode(env.DB, env);
    if (passcode && timingSafeEqualStr(passcode, expected)) {
      await clearRateLimit(env.DB, "admin_login", ip);
      return jsonResponse({ ok: true }, 200);
    }

    await checkRateLimit(env.DB, "admin_login", ip, 300, 8, true);
    return jsonResponse({ error: "Kata sandi admin salah." }, 401);
  } catch (err) {
    return jsonResponse({ error: err.message || "Gagal login." }, 500);
  }
}
