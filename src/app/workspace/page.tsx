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

export default async function WorkspacePage() {
  if (!(await isAuthenticated())) redirect("/login");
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
          <form action={logout}>
            <button className="text-zinc-500 hover:text-zinc-300">Keluar</button>
          </form>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 sm:px-6">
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
            open={arc.status === "IN_PROGRESS"}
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
              <span className="text-xs text-zinc-500">{STATUS_LABEL[arc.status]}</span>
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
                    </div>
                    <NewChapterButton subArcId={sa.id} />
                  </div>
                  {sa.chapters.length > 0 && (
                    <ul className="mt-3 space-y-1">
                      {sa.chapters.map((c, i) => (
                        <li key={c.id} className="flex items-center gap-1">
                          <Link
                            href={`/workspace/chapter/${c.id}`}
                            prefetch={false}
                            className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-zinc-800"
                          >
                            <span className="truncate">{c.title}</span>
                            <StepBadge step={c.step} />
                          </Link>
                          {sa.chapters.length > 1 && (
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
