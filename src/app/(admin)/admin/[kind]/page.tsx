import Link from "next/link";
import { notFound } from "next/navigation";
import { contentKind } from "@/features/admin/cms-contracts";
import { getCmsList } from "@/features/admin/cms-data";
import { adminFailure } from "@/features/admin/feedback";
export default async function ManagementPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { kind } = await params;
  if (!contentKind.safeParse(kind).success) notFound();
  let page: Awaited<ReturnType<typeof getCmsList>>;
  try { page = await getCmsList(kind, await searchParams); }
  catch (error) { return adminFailure(error); }
    const offset = page.input.offset ?? 0;
    const href = (next: number) => `/admin/${kind}?${new URLSearchParams({ search: page.input.search ?? "", state: page.input.state ?? "all", offset: String(next) })}`;
    return <div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs uppercase tracking-wide text-[#65716b]">Content Management</p><h1 className="mt-2 text-3xl font-semibold capitalize">{kind}</h1></div><Link href={`/admin/${kind}/new`} className="rounded-lg bg-[#244b36] px-5 py-3 text-sm font-semibold text-white">Create {kind === "subjects" ? "subject" : kind.slice(0, -1)}</Link></div><p className="text-sm">Draft, published and archived content. No hard deletion, execution or automatic grading.</p>
      <form className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-5"><label className="flex-1 text-sm">Title or slug<input name="search" defaultValue={page.input.search} maxLength={100} className="mt-1 min-h-11 w-full rounded-lg border px-3" /></label><label className="text-sm">Status<select name="state" defaultValue={page.input.state ?? "all"} className="mt-1 block min-h-11 rounded-lg border px-3"><option value="all">All</option><option value="draft">Unpublished</option><option value="published">Published</option><option value="archived">Archived</option></select></label><button className="min-h-11 rounded-lg border px-4 text-sm font-semibold">Apply filters</button></form>
      <p className="text-sm">{page.total} matching records · Up to 25 per page</p>{!page.rows.length ? <section className="rounded-xl border bg-white p-6"><h2 className="font-semibold">No matching content</h2><p className="mt-2 text-sm">Try different filters or create an unpublished record.</p></section> : <ul className="space-y-3">{page.rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-5"><div className="min-w-0"><h2 className="font-semibold">{row.title}</h2><p className="mt-2 break-all text-sm text-[#65716b]">{row.slug}{row.version ? ` · Version ${row.version}` : ""} · {row.archived_at ? "Archived" : row.published ? "Published" : "Unpublished"} · Revision {row.cms_revision}</p></div><Link className="inline-flex min-h-11 items-center text-sm font-semibold underline" href={`/admin/${kind}/${row.id}/edit`}>View / edit</Link></li>)}</ul>}
      <nav aria-label={`${kind} management pagination`} className="flex gap-6 text-sm font-semibold">{offset > 0 && <Link className="underline" href={href(Math.max(0, offset - 25))}>Previous page</Link>}{page.rows.length > 0 && offset + page.rows.length < page.total && <Link className="underline" href={href(offset + page.rows.length)}>Next page</Link>}</nav>
    </div>;
}
