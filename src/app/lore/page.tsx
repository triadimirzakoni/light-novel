// src/app/lore/page.tsx
// Master plan cerita: arc, sub-arc (dengan Arc Planner AI), lore dunia, tokoh, dan rahasia.
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth/server";
import { getLoreBoardData } from "@/lib/story/queries";
import { LoreBoard } from "@/components/lore/LoreBoard";

export const metadata = {
  title: "Lore - Director's Forge",
};

export default async function LorePage() {
  if (!(await isAuthenticated())) redirect("/login");
  const data = await getLoreBoardData();
  if (!data) {
    return (
      <main className="min-h-screen bg-zinc-950 p-6 text-zinc-300">
        <p>
          Database belum berisi proyek. Buka{" "}
          <a href="/workspace" className="text-emerald-400 underline">
            Peta cerita
          </a>{" "}
          lalu tekan &quot;Isi lore awal&quot;.
        </p>
      </main>
    );
  }
  return <LoreBoard data={data} />;
}
