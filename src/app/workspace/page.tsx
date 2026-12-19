// src/app/workspace/page.tsx
// Peta cerita: arc -> sub-arc -> chapter.
import Link from "next/link";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth/server";
import { getStoryTree, getSubArcOptions } from "@/lib/story/queries";
import { logout } from "@/app/actions/auth";
import { AssignChapter, MoveChapterButtons, NewChapterButton, SeedButton } from "@/components/workspace/NavigatorButtons";
import { StepBadge } from "@/components/workspace/StepBadge";

export const metadata = {
  title: "Peta Cerita - Director's Forge",
};

const STATUS_LABEL = { PLANNED: "Rencana", IN_PROGRESS: "Sedang ditulis", DONE: "Selesai" } as const;

type Filter = "all" | "open" | "memory";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Semua" },
  { key: "open", label: "Belum final" },
  { key: "memory", label: "Perlu memori" },
];

export default async function WorkspacePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await isAuthenticated())) redirect("/login");
  const params = await searchParams;
  const query = (typeof params.q === "string" ? params.q : "").trim().toLowerCase();
  const filter: Filter = params.f === "open" || params.f === "memory" ? params.f : "all";
  const tree = await getStoryTree();

  if (!tree) {
    return (
      <main className="min-h-screen bg-zinc-950 p-6 text-zinc-300">
        <div className="mx-auto max-w-md space-y-3 pt-16 text-center">
          <h1 className="text-lg font-semibold text-emerald-500">Database masih kosong</h1>
          <p className="text-sm text-zinc-400">
            Isi lore awal dari master plan (dunia, tokoh, rahasia, arc, dan sub-arc Arc 1). Chapter lama ikut ditautkan, isinya
            tidak diubah.
          </p>
          <SeedButton />
        </div>
      </main>
    );
  }
  const subArcOptions = await getSubArcOptions(tree.project.id);

  type Ch = (typeof tree.arcs)[number]["subArcs"][number]["chapters"][number];
  const matches = (c: Ch) =>
    (!query || c.title.toLowerCase().includes(query)) &&
    (filter === "all" || (filter === "open" ? c.step !== "FINAL" : c.needsMemory));
  const filtering = Boolean(query) || filter !== "all";
  const all = tree.arcs.flatMap((a) => a.subArcs.flatMap((sa) => sa.chapters));
  // Chapter yang terakhir diubah: tempat melanjutkan menulis.
  const latest = [...all, ...tree.unassigned].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
  const stats = (chs: Ch[]) => ({
    finals: chs.filter((c) => c.step === "FINAL").length,
    total: chs.length,
    words: chs.reduce((n, c) => n + c.words, 0),
  });
  const words = (n: number) => `${n.toLocaleString("id-ID")} kata`;

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-200">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-800 bg-zinc-950/95 px-4 py-3 backdrop-blur sm:px-6">
        <div>
          <p className="text-xs uppercase tracking-widest text-zinc-500">Director&apos;s Forge</p>
          <h1 className="text-lg font-bold text-emerald-500">{tree.project.title}</h1>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <Link href="/lore" className="text-zinc-400 hover:text-emerald-400">
            Lore
          </Link>
          {/* Unduh semua chapter final; <a> biasa supaya browser menyimpan file. */}
          <a href="/api/export?format=txt" className="text-zinc-400 hover:text-emerald-400" title="Unduh semua chapter final (.txt)">
            Unduh naskah
          </a>
          <form action={logout}>
            <button className="text-zinc-500 hover:text-zinc-300">Keluar</button>
          </form>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 sm:px-6">
        {latest && (
          <Link
            href={`/workspace/chapter/${latest.id}`}
            prefetch={false}
            className="flex items-center gap-3 rounded-xl border border-emerald-900/70 bg-emerald-950/20 p-4 hover:bg-emerald-950/40"
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-wider text-emerald-500">Lanjutkan menulis</p>
              <p className="truncate font-semibold text-zinc-100">{latest.title}</p>
            </div>
            <StepBadge step={latest.step} />
            <span className="text-sm text-emerald-400">Buka →</span>
          </Link>
        )}

        <form className="flex flex-wrap items-center gap-2" role="search">
          <input
            name="q"
            defaultValue={query}
            placeholder="Cari judul chapter…"
            className="min-h-10 min-w-0 flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-3 text-sm outline-none focus:border-emerald-700"
            aria-label="Cari judul chapter"
          />
          {filter !== "all" && <input type="hidden" name="f" value={filter} />}
          <div className="flex gap-1">
            {FILTERS.map((f) => (
              <Link
                key={f.key}
                href={`/workspace?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(f.key !== "all" ? { f: f.key } : {}) })}`}
                className={`flex min-h-10 items-center rounded-full px-3 text-xs sm:min-h-8 ${
                  filter === f.key ? "bg-emerald-700 text-white" : "bg-zinc-900 text-zinc-400 hover:bg-zinc-800"
                }`}
              >
                {f.label}
              </Link>
            ))}
          </div>
        </form>
        {tree.unassigned.length > 0 && (
          <section className="rounded-xl border border-amber-900/60 bg-amber-950/20 p-4">
            <h2 className="mb-1 font-semibold text-amber-400">Chapter belum ditempatkan</h2>
            <p className="mb-3 text-sm text-zinc-400">
              Chapter lama ini belum masuk sub-arc mana pun. Tempatkan supaya AI tahu posisinya di cerita.
            </p>
            <ul className="space-y-2">
              {tree.unassigned.map((c) => (
                <li key={c.id} className="flex flex-col gap-2 rounded-lg bg-zinc-900 p-3 sm:flex-row sm:items-center">
                  <Link href={`/workspace/chapter/${c.id}`} prefetch={false} className="flex-1 font-medium hover:text-emerald-400">
                    {c.title} <StepBadge step={c.step} />
                  </Link>
                  <AssignChapter chapterId={c.id} options={subArcOptions} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {tree.arcs.map((arc) => (
          <details
            key={arc.id}
            open={filtering || arc.status === "IN_PROGRESS"}
            className="group rounded-xl border border-zinc-800 bg-zinc-900/60"
          >
            <summary className="flex cursor-pointer list-none items-start gap-3 p-4">
              <span className="mt-0.5 rounded bg-zinc-800 px-2 py-0.5 text-xs font-bold text-zinc-400">
                Arc {arc.order}
              </span>
              <div className="flex-1">
                <h2 className="font-semibold text-zinc-100">{arc.title}</h2>
                <p className="text-sm text-zinc-500">{arc.summary}</p>
              </div>
              <span className="flex flex-col items-end gap-1 text-xs text-zinc-500">
                {STATUS_LABEL[arc.status]}
                {(() => {
                  const st = stats(arc.subArcs.flatMap((sa) => sa.chapters));
                  return st.total ? (
                    <span className="text-zinc-400">
                      {st.finals}/{st.total} final · {words(st.words)}
                    </span>
                  ) : null;
                })()}
              </span>
            </summary>

            <div className="space-y-3 border-t border-zinc-800 p-4">
              {arc.subArcs.length === 0 && (
                <p className="text-sm text-zinc-500">
                  Arc ini belum dipecah menjadi sub-arc. Pecah dulu di halaman{" "}
                  <Link href="/lore" className="text-emerald-500 hover:underline">
                    Lore
                  </Link>
                  .
                </p>
              )}
              {arc.subArcs.map((sa) => (
                <div key={sa.id} className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-medium text-emerald-400">
                        {arc.order}.{sa.order} {sa.title}
                      </h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{sa.goal}</p>
                      {sa.chapters.length > 0 && (
                        <div className="mt-1.5 flex items-center gap-2 text-[11px] text-zinc-500">
                          <span className="h-1 w-24 overflow-hidden rounded-full bg-zinc-800">
                            <span
                              className="block h-full bg-emerald-600"
                              style={{ width: `${(stats(sa.chapters).finals / sa.chapters.length) * 100}%` }}
                            />
                          </span>
                          {stats(sa.chapters).finals}/{sa.chapters.length} final
                        </div>
                      )}
                    </div>
                    <NewChapterButton subArcId={sa.id} />
                  </div>
                  {sa.chapters.some(matches) && (
                    <ul className="mt-3 space-y-1">
                      {sa.chapters.map((c, i) => !matches(c) ? null : (
                        <li key={c.id} className="flex items-center gap-1">
                          <Link
                            href={`/workspace/chapter/${c.id}`}
                            prefetch={false}
                            className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-zinc-800"
                          >
                            <span className="truncate">{c.title}</span>
                            <span className="flex shrink-0 items-center gap-2">
                              {c.needsMemory && (
                                <span className="rounded bg-amber-950 px-1.5 py-0.5 text-[10px] text-amber-300">Perlu memori</span>
                              )}
                              {c.words > 0 && <span className="hidden text-[11px] text-zinc-500 sm:inline">{words(c.words)}</span>}
                              <StepBadge step={c.step} />
                            </span>
                          </Link>
                          {sa.chapters.length > 1 && !filtering && (
                            <MoveChapterButtons chapterId={c.id} first={i === 0} last={i === sa.chapters.length - 1} />
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </details>
        ))}
      </div>
    </main>
  );
}
