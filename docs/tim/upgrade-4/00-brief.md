# Brief: Upgrade 4, "dari naskah nyata"

**Tujuan:** sistem yang bisa menghasilkan chapter layak terbit di Webnovel dengan campur tangan penulis seminimal mungkin, dan penulis tahu persis kapan harus turun tangan.

**Bahan baru (pertama kalinya tim melihat hasil nyata):**
- `docs/naskah/ch1-5.txt`: naskah penulis.
- `docs/naskah/ch6.txt`: chapter buatan sistem, plus catatan review dan versi sebelum revisi.
- `docs/tim/upgrade-4/uji-nyata.md`: kronologi uji di produksi.

**Masalah yang sudah terlihat:**
- Bahasa campur (usulan, judul, dan dialog berbahasa Indonesia).
- Bocor POV lewat nama di usulan.
- Forge menulis adegan dua kali.
- Revisi otomatis tidak membereskan semua bocor dan bahasa.
- Error API tidak terbaca penulis.
- Autopilot 9 menit harus ditunggu dengan tab terbuka.
- Chapter 5 terasa kaku karena tokoh tanpa nama.

**Batasan:**
- Aturan `.agents/rules/tim.md` berlaku.
- Stack tetap: Next.js 16, Prisma/Supabase, Gemini; tidak ada layanan berbayar baru tanpa izin.
- Kualitas prosa prioritas utama, lalu efisiensi penulis (sering pakai HP).

**Ukuran berhasil:**
- Chapter berikutnya lewat Autopilot tanpa bahasa campur dan tanpa bocor POV.
- Tidak ada adegan ganda.
- Error punya pesan yang bisa ditindaklanjuti.
- Pembaca setia mau membayar chapter berikutnya.
