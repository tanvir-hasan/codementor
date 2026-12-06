import { z } from "zod";

export type JudgeConfig = { url: string; headers: Record<string, string>; languageIds: { c: number; cpp: number } };
export type ExecutionInput = { language: "c" | "cpp"; source_code: string; stdin: string; expected_stdout: string; cpu_time_limit: number; memory_limit: number };
export class JudgeUnavailable extends Error {
  constructor() { super("Execution provider unavailable; no verified result is available."); }
}
const responseSchema = z.object({
  status: z.object({ id: z.number().int().min(1).max(14) }),
  stdout: z.string().nullable().optional(), compile_output: z.string().nullable().optional(), stderr: z.string().nullable().optional(),
  time: z.union([z.string().max(32).regex(/^\d+(\.\d+)?$/), z.number().nonnegative()]).nullable().optional(),
  memory: z.number().int().nonnegative().nullable().optional(),
});

async function limitedJson(response: Response) {
  if (!response.ok || !response.body) throw new JudgeUnavailable();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 65536) { await reader.cancel(); throw new JudgeUnavailable(); }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}
function decode(value: string | null | undefined) {
  if (!value) return "";
  const clean = value.replace(/\s/g, "");
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(clean)) throw new JudgeUnavailable();
  return Buffer.from(clean, "base64").toString("utf8").slice(0, 8192);
}
export function normalizeJudgeResult(raw: unknown) {
  const data = responseSchema.parse(raw);
  const id = data.status.id;
  if (id <= 2) return { state: "pending" as const };
  if (id >= 13) throw new JudgeUnavailable();
  const result = id === 3 ? "accepted" : id === 4 ? "wrong_answer" : id === 5 ? "time_limit" : id === 6 ? "compile_error" : "runtime_error";
  return { state: "completed" as const, verdict: result, stdout: decode(data.stdout), compile_output: decode(data.compile_output || data.stderr), time: data.time == null ? null : Number(data.time), memory: data.memory ?? null };
}

export function createJudgeClient(config: JudgeConfig, transport: typeof fetch = fetch) {
  async function request(path: string, body?: unknown) {
    try {
      const response = await transport(config.url.replace(/\/$/, "") + path, {
        method: body ? "POST" : "GET", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
        headers: { ...config.headers, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return await limitedJson(response);
    } catch { throw new JudgeUnavailable(); }
  }
  return {
    async create(input: ExecutionInput) {
      const body = {
        language_id: config.languageIds[input.language],
        source_code: Buffer.from(input.source_code).toString("base64"), stdin: Buffer.from(input.stdin).toString("base64"), expected_output: Buffer.from(input.expected_stdout).toString("base64"),
        cpu_time_limit: Math.max(0.1, Math.min(input.cpu_time_limit, 2)), wall_time_limit: 5,
        memory_limit: Math.max(16384, Math.min(input.memory_limit, 131072)), stack_limit: 16384,
        max_file_size: 64, max_processes_and_or_threads: 8, number_of_runs: 1,
        compiler_options: input.language === "c" ? "-std=c11" : "-std=c++17",
        enable_network: false, redirect_stderr_to_stdout: false,
      };
      const data = z.object({ token: z.string().min(1).max(128).regex(/^[a-zA-Z0-9-]+$/) }).parse(await request("/submissions?base64_encoded=true&wait=false", body));
      return data.token;
    },
    async poll(token: string) {
      if (!/^[a-zA-Z0-9-]{1,128}$/.test(token)) throw new JudgeUnavailable();
      return normalizeJudgeResult(await request(`/submissions/${encodeURIComponent(token)}?base64_encoded=true&fields=status,stdout,compile_output,stderr,time,memory`));
    },
  };
}
