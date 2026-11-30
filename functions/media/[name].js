import { base64ToBytes, ensureSchema } from "../_lib/store.js";

export async function onRequestGet({ params, request, env }) {
  const name = String(params?.name || "");
  if (!name) {
    return new Response("Not found", { status: 404 });
  }

  await ensureSchema(env.DB);
  const meta = await env.DB
    .prepare("SELECT content_type, total_bytes FROM media_files WHERE name = ?")
    .bind(name)
    .first();
  if (!meta) {
    return new Response("Not found", { status: 404 });
  }

  const { results } = await env.DB
    .prepare("SELECT data_b64 FROM media_chunks WHERE media_name = ? ORDER BY chunk_index ASC")
    .bind(name)
    .all();

  const parts = (results || []).map((r) => base64ToBytes(r.data_b64));
  const totalLen = parts.reduce((acc, p) => acc + p.length, 0);
  const full = new Uint8Array(totalLen);
  let offset = 0;
  for (const p of parts) {
    full.set(p, offset);
    offset += p.length;
  }

  const rangeHdr = request.headers.get("Range") || "";
  if (rangeHdr.startsWith("bytes=") && totalLen > 0) {
    const spec = rangeHdr.slice(6).split(",")[0].trim();
    const [sPart, ePart] = spec.split("-", 2);
    const start = sPart ? Number(sPart) : 0;
    const end = Math.min(ePart ? Number(ePart) : totalLen - 1, totalLen - 1);
    if (Number.isInteger(start) && Number.isInteger(end) && 0 <= start && start <= end && end < totalLen) {
      const slice = full.subarray(start, end + 1);
      return new Response(slice, {
        status: 206,
        headers: {
          "Content-Type": meta.content_type,
          "Content-Range": `bytes ${start}-${end}/${totalLen}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(slice.length),
          "Cache-Control": "public, max-age=86400",
        },
      });
    }
  }

  return new Response(full, {
    status: 200,
    headers: {
      "Content-Type": meta.content_type,
      "Accept-Ranges": "bytes",
      "Content-Length": String(totalLen),
      "Cache-Control": "public, max-age=86400",
    },
  });
}
