# 20 — Kritik Writer

Sudut pandang: mutu prosa dan kebebasan penulis. Semua belum diuji.

## Tolak / ubah

**1. Aturan "dikenal setelah diucapkan tokoh lain di dalam kutip" (editor #1) → ubah.** Aturan ini mematikan perkenalan yang paling hidup: Kael menyebut namanya sendiri, Lyra yang bisu menaruh namanya di kepala Julian (telepati, tanpa kutip), atau narasi "he called himself Kael". Sumber kebenaran harus **buku nama per POV** (writer #1). Nama baru masuk buku nama saat ada penanda `PERKENALAN`, saat penulis menekan "tandai sudah dikenal", atau saat nama pertama kali muncul di dialog, termasuk dialog tokoh itu sendiri. Aturan developer #1 ("belum ada di teks chapter sebelumnya") juga harus per POV. Ch3 memuat semua nama lewat POV masing-masing, jadi cek berbasis teks akan meloloskan bocor di POV Julian.

**2. Gerbang keras untuk nama dan duplikat (editor #3) → turunkan jadi gerbang lunak.** Gerbang keras hanya untuk bahasa non-Inggris (sejalan dengan pembaca #1). Nama dan duplikat cukup masuk kartu "Yang perlu kamu cek" (designer #1). Alasannya, penulis punya alasan sah yang tidak bisa dibaca mesin: gema motif, POV lain, perkenalan di luar halaman. Kalau Final dikunci tiap chapter, tombol "Saya sudah cek" akan ditekan tanpa dibaca. Tombol "Abaikan" harus berlaku untuk seluruh cerita, bukan per chapter.

**3. Penggantian nama → label secara deterministik atau massal (QA #2a, developer #5) → tolak.** Mengganti kata "Kael" dengan "the knight" di 9 tempat menghasilkan persis kekakuan ch5 ("the robed youth" ±16×): tata bahasa rusak dan pronomina hilang. Perbaikan nama harus lewat revisi AI dengan label tetap dari buku nama dan aturan "sesudah label pertama, pakai he/she". Lebih baik lagi, perkenalan dipindah lebih awal di beat. Pemindai boleh menunjuk lokasinya, tetapi tidak boleh menulis prosa.

**4. "Hapus blok P73–P83 tanpa AI" (developer #1) → tolak sebagai aksi otomatis.** Ikuti editor #5: gabungkan dan tampilkan kalimat unik sebelum menghapus. Blok itu memuat satu-satunya konfrontasi Julian dan Sebastian.

**5. Batas tic (pembaca #4) → ubah.** Batas ini dipakai sebagai aturan prompt Forge, bukan pemeriksa atas teks penulis. "Blasphemous" adalah tic ciptaan penulis. Batasnya ≤2 per chapter di momen yang berarti, bukan dihapus. Daftar larangan dibatasi pada pola yang terbukti berulang di ch6 (jagged, rasp, low-frequency, knuckles), supaya prompt tidak berubah jadi daftar larangan yang membuat prosa kaku.

**6. Perkenalan "di awal chapter" (pembaca #3) → ubah.** Waktunya ditentukan oleh adegan, bukan oleh posisi. Biarkan usulan menempatkan beat `PERKENALAN` di titik yang memaksanya terjadi, dan penulis bisa memindahkannya.

**7. Cek bahasa di beat usulan (designer #5) → batasi pada dialog dalam kutip.** Penulis berhak merencanakan dalam bahasa Indonesia. Beat tidak boleh ditandai, hanya dialognya.

**8. Pemeriksa tidak boleh menyentuh paragraf yang ditulis atau diedit penulis.** Pemeriksa hanya boleh memberi tanda. Ini berlaku untuk semua usulan revisi otomatis.

## Gabungkan

- **Satu pemeriksa** (`checks.ts`): editor #1 + developer #1 + QA #1b/#2b/#3a. Satu sumber nama (buku nama writer #1), satu tampilan (kartu designer #1).
- **Bahasa:** writer #2 + QA #1a/#1d + designer #5 (chip judul) + editor #2a (kategori LANGUAGE). Dialog usulan langsung ditulis dalam bahasa Inggris, judul memakai field terpisah.
- **Catatan berlingkup chapter:** writer #5 + editor #2b + QA #2a (hanya bagian daftar paragrafnya) + developer #5 (patch). Patch per paragraf saya dukung karena menjaga gaya di paragraf lain.
- **Adegan ganda:** pencegahan dulu (writer #3: beat dikelompokkan jadi adegan + `[CONTINUE FROM]`), baru QA #3 sebagai jaring. Ambangnya mengecualikan dialog pendek dan kalimat motif.
- **Kontinuitas:** editor #4 + pembaca #5. Fakta `[KONDISI]`/`[POSISI]` masuk prompt adegan Forge, bukan hanya Review.
- **Perubahan keadaan per chapter** (pembaca #2) masuk prompt SUGGEST: tiap usulan wajib menyebut apa yang berubah di akhir chapter.
