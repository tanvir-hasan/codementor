import "server-only";
import { z } from "zod";
import type { JudgeConfig } from "./client";
import { parseJudgeEndpoint } from "./endpoint.ts";

export function getJudgeConfig(): JudgeConfig | null {
  const ids = z.object({ c: z.coerce.number().int().positive(), cpp: z.coerce.number().int().positive() }).safeParse({ c: process.env.JUDGE0_C_LANGUAGE_ID, cpp: process.env.JUDGE0_CPP_LANGUAGE_ID });
  if (!process.env.JUDGE0_API_URL || !ids.success || ids.data.c === ids.data.cpp) return null;
  try {
    const url = parseJudgeEndpoint(process.env.JUDGE0_API_URL, process.env.NODE_ENV);
    if (!url) return null;
    const headers: Record<string, string> = {};
    if (process.env.JUDGE0_AUTH_TOKEN) headers["X-Auth-Token"] = process.env.JUDGE0_AUTH_TOKEN;
    if (process.env.RAPIDAPI_KEY || process.env.RAPIDAPI_HOST) {
      if (!process.env.RAPIDAPI_KEY || !process.env.RAPIDAPI_HOST) return null;
      headers["X-RapidAPI-Key"] = process.env.RAPIDAPI_KEY;
      headers["X-RapidAPI-Host"] = process.env.RAPIDAPI_HOST;
    }
    return { url, headers, languageIds: ids.data };
  } catch { return null; }
}
