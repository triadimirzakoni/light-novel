// src/app/api/export/route.ts
// Unduh seluruh chapter FINAL (urut arc -> sub-arc -> urutan) sebagai .txt atau .md.
import { isAuthenticated } from "@/lib/auth/server";
import { prisma } from "@/lib/db";
import { htmlToText } from "@/lib/text";

export async function GET(request: Request) {
  if (!(await isAuthenticated())) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const format = new URL(request.url).searchParams.get("format") === "md" ? "md" : "txt";
  const project = await prisma.project.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true, title: true } });
  if (!project) return Response.json({ error: "Proyek belum ada." }, { status: 404 });
  const chapters = await prisma.chapter.findMany({
    where: { projectId: project.id, step: "FINAL", subArcId: { not: null } },
    select: {
      title: true,
      proseContent: true,
      order: true,
      createdAt: true,
      subArc: { select: { order: true, title: true, arc: { select: { order: true, title: true } } } },
    },
  });
  chapters.sort(
    (a, b) =>
      a.subArc!.arc.order - b.subArc!.arc.order ||
      a.subArc!.order - b.subArc!.order ||
      a.order - b.order ||
      a.createdAt.getTime() - b.createdAt.getTime(),
  );
  let lastArc = "";
  const parts: string[] = [format === "md" ? `# ${project.title}` : project.title.toUpperCase()];
  for (const c of chapters) {
    const arc = `Arc ${c.subArc!.arc.order}: ${c.subArc!.arc.title}`;
    if (arc !== lastArc) {
      parts.push(format === "md" ? `## ${arc}` : `=== ${arc} ===`);
      lastArc = arc;
    }
    parts.push(format === "md" ? `### ${c.title}` : c.title, htmlToText(c.proseContent));
  }
  const name = `${project.title.replace(/[^\w\s-]/g, "").trim() || "naskah"}.${format}`;
  return new Response(parts.join("\n\n") + "\n", {
    headers: {
      "Content-Type": `${format === "md" ? "text/markdown" : "text/plain"}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
