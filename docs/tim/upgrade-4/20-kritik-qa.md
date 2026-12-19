# 20 — Kritik QA

Klaim kubuktikan dengan skrip kecil di scratchpad pada `docs/naskah/`. Kode `src/` hanya kubaca.

## Harus ditolak atau diubah

1. **Pemeriksa nama berbasis teks (developer #1.3, editor #1.2) salah arah.** Ch3 (`ch1-5.txt:321–421`) memakai Kael, Lyra, Sebastian, dan Elara di narasi prolog POV masing-masing.
   - Aturan developer ("belum ada di teks chapter sebelumnya") justru **meloloskan** Kael di ch6. Itu bug utamanya.
   - Aturan editor ("dikenal setelah diucapkan tokoh lain") memberi ±18 tanda palsu di ch3.
   - Ubah: dasarnya buku nama per POV (writer #1). Sampai lulus 0 tanda di ch1–5, ini hanya peringatan lunak, bukan gerbang keras.
2. **Judul lolos detektor bahasa.** Daftar ±20 kata fungsi dengan ambang ≥2 per paragraf memberi 0 tanda di ch1–5, dan di ch6 final hanya baris 121. Bagus. Tetapi "Dinding Besi dan Darah Hitam" cuma punya satu kata ("dan"). Usulanku sendiri, yang hanya mengecek teks dalam kutip, juga melewatkannya. Judul butuh jalur sendiri: field `chapterTitle` Inggris dan judul tidak diganti otomatis (designer #5).
3. **Detektor duplikat jangan diklaim menjamin "tidak ada adegan ganda".** Jaccard 3-gram ≥0,5 memberi 0 tanda di ch1–5. Tetapi ia juga tidak menangkap kalimat asesor ganda di ch2 (`:260`/`:266`) maupun bau gerbong (`ch6.txt:77`/`:111`). Yang tertangkap hanya blok salinan.
   - Tambah cek kalimat persis (≥8 kata).
   - Tolak "hapus blok tanpa AI" (developer #1.1): blok P67–83 memuat satu-satunya konfrontasi Sebastian (editor #5). Tawarkan, jangan jalankan otomatis.
4. **Writer #3 (beat digabung jadi adegan) berisiko regresi.** Resume dan `staleBeats` memakai indeks beat (`AutopilotPanel.tsx:86,116–146`). Untuk sekarang: tetap 1 beat = 1 forge, ditambah `[CONTINUE FROM]` dan `sceneOverlap` sebelum `onBeatForged` (`:131–146`). `previousProse` sudah tersedia di sana.
5. **Writer #5 ("fix every occurrence") bertabrakan dengan pengaman 35% paragraf berubah** (`text.ts:133–140`). Revisi yang sah bisa ditolak. Pakai daftar paragraf eksplisit (editor #2b).
6. **Tunda:**
   - `after()` + tabel `AiJob` (developer #3b): butuh izin skema, dan polling serta hash sulit dites unit.
   - `thinkingConfig` (developer #4): tidak bisa dites tanpa kuota. Catat `ms` dulu, baru ubah.
7. **Gerbang keras editor #3:** setuju hanya untuk bahasa. Nama dan duplikat cukup lunak dulu.

Kategori `LANGUAGE` aman. `ReviewCategory` hanya tipe TS (`types.ts:16`), bukan enum Prisma. Ia cukup ditambahkan juga ke skema `gemini-server.ts:363`.

## Harus digabung

- **Bahasa:** QA #1b, editor #1.1, developer #1.2, chip designer #1/#5, dan pembaca #1 menjadi satu `findIndonesian` di `src/lib/story/checks.ts`. Fungsi ini dipakai oleh Forge, kartu "Yang perlu kamu cek", dan `publishProblems`. Prompt writer #2 sama dengan QA #1a.
- **Error:** QA #4, developer #2, dan designer #3 menjadi satu `classifyAIError → {code, message, retry}`.
- **Status catatan:** QA #5c–d, designer #4, dan butir terakhir editor #3 menjadi `applied` di JSON review. Penanda basi dibandingkan dengan snapshot, bukan kutipan (`ChapterWorkspace.tsx:148–155`).
- **Nama:** writer #1, editor #1.2, QA #2, dan developer #1.3 menjadi satu buku nama yang dibaca Forge sekaligus pemeriksa.
- **Revisi tersebar:** editor #2b dan developer #5 menjadi patch per paragraf dengan daftar dari pemeriksa.

## Urutan paling aman

1. **Fixture test dulu:** ch1–5 harus 0 tanda, ch6 harus bertanda (bahasa baris 121, blok P67–83 versi sebelum revisi).
2. **Catatan `applied` + status basi.** Ini mencegah "hapus P67–P83" diterapkan dua kali pada nomor yang sudah bergeser, satu-satunya risiko merusak naskah.
3. `classifyAIError`, berisiko rendah.
4. Prompt bahasa, `chapterTitle`, dan `findIndonesian` sebagai gerbang keras.
5. `sceneOverlap` + `[CONTINUE FROM]`.
6. Kartu cek dengan tombol Lompat, dan Wake Lock.
7. Buku nama, lalu pemeriksa nama (lunak).
8. Larangan pola prosa (writer #4), satu per satu dan dibandingkan dengan membaca, karena regresi prosa tidak bisa dites unit.
9. Patch revisi, lalu terakhir job server.
