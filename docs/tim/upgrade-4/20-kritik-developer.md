# 20 — Kritik Developer (Upgrade 4)

Dasar: keenam `10-*.md` + cek kode. Fakta yang dipakai: `maxDuration = 300` di keempat route AI (`src/app/api/ai/*/route.ts`), review disimpan sebagai JSON di `ChapterVersion` step AI_REVIEWED (`src/app/actions/story.ts:240-252`), fakta memori berupa `Json` di `ChapterMemory.facts` (`prisma/schema.prisma:199`), dan tag `[PENGETAHUAN]` sudah ada (`prompts.ts:103`).

## Ditolak / diubah

1. **Autopilot sebagai job server dengan tabel `AiJob`** (Dev #3b/#3c, Designer #2.5, QA #5): **ubah.** Tabel baru butuh izin skema, dan rantai di server butuh secret internal (perubahan Vercel). Cron Hobby cuma 1×/hari. Gantinya: route review/revise menyimpan hasilnya sendiri ke **tabel yang sudah ada** (`ChapterVersion`, `Beat.forged`) di dalam `after()`. Saat tab aktif lagi, klien membaca DB dan melanjutkan dengan jalur resume. Tidak ada perubahan skema. Ini belum diuji untuk stream Forge yang dibatalkan klien.
2. **"Pakai & bersihkan" lewat AI** (Designer #5): **tolak bagian AI-nya.** Fitur ini menambah satu panggilan Gemini per usulan. Perbaikan prompt SUGGEST (Writer #1c, #2) ditambah pemindahan "(Nama)" secara deterministik (QA #2c) sudah menutup sumber masalahnya tanpa biaya. Chip peringatan tetap dipakai.
3. **Cek kesehatan sebelum Autopilot** (Designer #3): **tolak.** Setiap mulai jadi ada tambahan request ke kuota. Dengan `classifyAIError`, 403 dan kuota harian sudah gagal cepat di panggilan pertama tanpa retry.
4. **Forge ulang bila ada bahasa Indonesia** (QA #1b, Writer #2): **ubah.** Satu kalimat tidak sebanding dengan menulis ulang satu adegan (±35 detik). Cukup jadikan catatan LANGUAGE high yang diperbaiki oleh revisi patch (Dev #5). Forge ulang hanya untuk tumpang tindih adegan (QA #3), maksimal 1×.
5. **Aturan "nama dikenal"** (Dev #1): **aturanku sendiri salah.** "Sudah diucapkan di dialog" meloloskan "Kael! Back off!" yang diteriakkan Julian. Pakai aturan Editor #1: nama baru dianggap dikenal bila **diucapkan tokoh lain**, atau tercatat di buku nama `[PENGETAHUAN]` (Writer #1a). Tombol "tandai sudah dikenal" (Editor #1) disimpan sebagai fakta `[PENGETAHUAN]`, jadi tanpa kolom baru.
6. **Gerbang keras Final** (Editor #3, Pembaca #1): **setuju dengan syarat.** Status "Saya sudah cek/Abaikan" disimpan di JSON review yang sudah ada. Ambang wajib 0 tanda palsu pada ch1–5 sebelum gerbang dikunci.
7. **Uji `thinkingConfig`** (Dev #4) dan semua uji AI nyata butuh **izin kuota** dari user. Urutannya: log durasi dulu, baru pangkas. Menambah konteks Review (Editor #4a, ch sebelumnya utuh, ±3k token) baru dilakukan setelah angka durasi ada.

## Digabung

- **A. Pemeriksa deterministik** = Dev #1 + Editor #1 + Editor #5 + QA #1b/#1c + QA #2a/#2b + Designer #1 (sumber "cek cepat"). Satu modul `src/lib/story/checks.ts`, dipakai pasca-Forge, pasca-revisi, di kartu usulan, dan di `publishProblems`.
- **B. Kontrak Review→Revisi** = Dev #5 (patch paragraf) + Editor #2 + Writer #5 + QA #2a. Catatan berlingkup chapter dengan `paragraphs[]` dari modul A, kategori `LANGUAGE` masuk auto-revise. Patch JSON membuat "semua kemunculan" aman, karena paragraf lain tidak bisa ikut berubah.
- **C. Nama & bahasa di hulu** = Writer #1, #2 + Pembaca #3 + QA #1a/#1d/#2c + Designer #5 (chip judul). Judul Inggris dari field `chapterTitle`, ditawarkan lewat chip dan tidak diganti diam-diam.
- **D. Adegan menyambung** = Writer #3 + QA #3 + Pembaca #2.
- **E. Prompt anti-klise** = Writer #4 + Pembaca #4 + laporan n-gram Editor #5 (info lunak).
- **F. Kontinuitas** = Editor #4 + Pembaca #5. Fakta `[KONDISI]`/`[POSISI]` masuk ke prompt Forge dan Review.
- **G. Error** = Dev #2 + Designer #3 + QA #4.
- **H. Autopilot di HP** = Dev #3a + Designer #2.1–2.4 + QA #5a/#5b + poin 1 di atas.
- **I. Status catatan & stepper** = Designer #4 + QA #5c/#5d. Ini mencegah "hapus P67–P83" diterapkan dua kali.

## Ukuran semua usulan

| Usulan | Ukuran | Grup | Catatan |
|---|---|---|---|
| Dev 1 pemeriksa deterministik | M | A | aturan nama diganti (poin 5) |
| Dev 2 pesan error | S | G | |
| Dev 3a Wake Lock | S | H | |
| Dev 3b simpan hasil di server | M | H | tanpa `AiJob` (poin 1) |
| Dev 3c rantai di server | L | — | ditolak |
| Dev 4 ukur & pangkas Review | S | — | thinking butuh izin kuota |
| Dev 5 revisi patch | M | B | |
| Writer 1 buku nama + perkenalan | M | C | prompt S; menyalurkan ke Forge M |
| Writer 2 satu bahasa + `chapterTitle` | S | C | tanpa forge ulang |
| Writer 3 per adegan + CONTINUE FROM | M | D | 1 Beat = 1 adegan, skema tetap |
| Writer 4 buang contoh prompt | S | E | |
| Writer 5 catatan pola | S | B | |
| Editor 1 pemeriksa + glosarium | M | A | |
| Editor 2 scope chapter, LANGUAGE, ch sebelumnya | M | B | |
| Editor 3 gerbang + batas putaran | M | A/B | maks. 1 revisi tambahan |
| Editor 4 kontinuitas | S | F | ukur durasi dulu |
| Editor 5 gabung duplikat, n-gram | S | A | |
| Designer 1 kartu + Lompat | M–L | A | jangkar paragraf di `ProseEditor` |
| Designer 2.1–2.4 Autopilot HP | M | H | |
| Designer 2.5 job server | L | — | diganti poin 1 |
| Designer 3 error | S | G | tanpa cek kesehatan |
| Designer 4 stepper/status catatan | S | I | |
| Designer 5 judul chip, chip usulan | S | C | AI "bersihkan" ditolak |
| QA 1 bahasa | S | A/C | |
| QA 2 bocor nama | M | A/B/C | |
| QA 3 tumpang tindih adegan | M | D | forge ulang ≤1× |
| QA 4 `classifyAIError` | S | G | |
| QA 5 Autopilot rapuh + status | S | H/I | |
| Pembaca 1 nol bahasa campur | S | A | = gerbang Editor 3 |
| Pembaca 2 satu beat sekali, cerita maju | S | D | prompt SUGGEST |
| Pembaca 3 perkenalan nama | — | C | = Writer 1 |
| Pembaca 4 batasi catchphrase | S | E | |
| Pembaca 5 kartu keadaan | S | F | = Editor 4 |

**Biaya Gemini bersih:** berkurang. Forge jadi 3 panggilan (sebelumnya 6), revisi patch memotong output ±80%, dan 403/kuota tidak lagi dicoba ulang. Tambahannya: maksimal 1 forge ulang untuk tumpang tindih dan 1 revisi tambahan. **Skema:** tidak ada perubahan bila poin 1 dan 5 diterima.
