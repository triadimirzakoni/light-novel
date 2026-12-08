// src/app/workspace/chapter/[id]/page.tsx
import { notFound, redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth/server";
import { getChapterPageData } from "@/lib/story/queries";
import ChapterWorkspace from "@/components/workspace/ChapterWorkspace";

export const metadata = {
  title: "Chapter - Director's Forge",
};

export default async function ChapterPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthenticated())) redirect("/login");
  const { id } = await params;
  const t0 = Date.now();
  const data = await getChapterPageData(id);
  console.info(`[timing] getChapterPageData ${Date.now() - t0}ms`);
  if (!data) notFound();
  // key: muat ulang state editor bila data server berubah (mis. setelah difinalkan / dibuka lagi)
  return <ChapterWorkspace key={`${data.chapter.id}:${data.chapter.step}`} {...data} />;
}
