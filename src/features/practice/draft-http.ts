// A JSON \uXXXX escape can occupy six bytes for one source byte. Reserve
// another KiB for the fixed draft fields and bounded serialization overhead.
// The decoded source still has its separate 32-KiB validation limit.
export const draftBodyLimit = 6 * 32768 + 1024;

export async function readDraftJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json") || !request.body) throw new Error("JSON required");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > draftBodyLimit) { await reader.cancel(); throw new Error("Draft request too large"); }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}
