// src/app/workspace/chapter/[id]/page.tsx
import { notFound, redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth/server";
import { getChapterPageData } from "@/lib/story/queries";
import ChapterWorkspace from "@/components/workspace/ChapterWorkspace";

// Server action Finalkan membuat memori lewat Gemini; beri waktu cukup.
export const maxDuration = 300;

export const metadata = {
  title: "Chapter - Director's Forge",
};

export default async function ChapterPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthenticated())) redirect("/login");
  const { id } = await params;
  const data = await getChapterPageData(id);
  if (!data) notFound();
  // key: muat ulang state editor bila data server berubah (mis. setelah difinalkan / dibuka lagi)
  return <ChapterWorkspace key={`${data.chapter.id}:${data.chapter.step}`} {...data} />;
}
