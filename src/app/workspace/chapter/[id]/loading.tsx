// Tampil langsung saat membuka chapter, sementara data chapter dimuat dari database.
import { Loader2 } from "lucide-react";

export default function Loading() {
  return (
    <main className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-zinc-500">
      <Loader2 size={16} className="animate-spin" /> Membuka chapter…
    </main>
  );
}
