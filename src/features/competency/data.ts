import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../types/database.ts";

const topic = z.object({ id: z.uuid(), subject_id: z.uuid(), slug: z.string(), title: z.string(), position: z.number().int().positive() });
const exercise = z.object({ id: z.uuid(), subject_id: z.uuid(), primary_concept_id: z.uuid(), family_id: z.uuid(), version: z.number().int().positive(), slug: z.string(), title: z.string(), published: z.literal(true) });
export type Topic = z.infer<typeof topic>;
export type RelatedExercise = z.infer<typeof exercise>;
export type TopicCatalog = { topics: Topic[]; exercises: RelatedExercise[] };
type CatalogPage = { data: unknown[] | null; error: unknown; count: number | null };
const unavailable = "Programming topic coverage could not be loaded completely. Please try again.";

async function catalogRows(query: (from: number, to: number) => PromiseLike<CatalogPage>) {
  const rows: unknown[] = [];
  const ids = new Set<string>();
  let expected: number | undefined;
  for (;;) {
    const result = await query(rows.length, rows.length + 499);
    if (result.error || !result.data || result.count === null || !Number.isSafeInteger(result.count) || result.count < 0) throw new Error(unavailable);
    expected ??= result.count;
    if (result.count !== expected || rows.length + result.data.length > expected) throw new Error(unavailable);
    for (const row of result.data) {
      const { id } = z.object({ id: z.uuid() }).parse(row);
      if (ids.has(id)) throw new Error(unavailable);
      ids.add(id); rows.push(row);
    }
    if (rows.length === expected) return rows;
    if (!result.data.length) throw new Error(unavailable);
  }
}

// Published-parent visibility for concepts is enforced by existing RLS;
// concepts have no independent published flag. The model also scopes them to
// the published subjects returned by the authenticated curriculum query.
export async function retrieveTopicCatalog(client: SupabaseClient<Database>): Promise<TopicCatalog> {
  const [topics, exercises] = await Promise.all([
    catalogRows((from, to) => client.from("concepts").select("id,subject_id,slug,title,position", { count: "exact" }).order("id").range(from, to)),
    catalogRows((from, to) => client.from("exercises").select("id,subject_id,primary_concept_id,family_id,version,slug,title,published", { count: "exact" }).eq("published", true).order("id").range(from, to)),
  ]);
  return { topics: z.array(topic).parse(topics), exercises: z.array(exercise).parse(exercises) };
}
