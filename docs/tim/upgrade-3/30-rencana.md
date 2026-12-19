# Rencana Upgrade 3 (rapat 19 Des 2026)

Peserta: writer, editor, designer, developer. Dirangkum project manager (Claude).
Dasar: kode setelah commit `54359a2` (Upgrade 2 + perbaikannya sudah live).

Temuan yang sudah dicek langsung di kode:
- Riwayat versi (`ChapterVersion`) terus diisi tetapi tidak pernah ditampilkan; tidak ada tombol pulihkan.
- Tidak ada ekspor naskah sama sekali (hanya route `api/ai/*`).
- Memori dipotong ke 20 fakta (`gemini-server.ts:392`); fakta penting lama bisa tergeser selamanya.
- `finalizeChapter` menerima tahap tokoh apa pun, termasuk turun tahap (`story.ts:197`).
- Belum ada test otomatis.

Tidak ada tugas yang butuh perubahan skema database.

## Tugas berurutan

### 1. Riwayat versi & pulihkan (M) — developer
- Panel "Riwayat" di halaman chapter: daftar versi (langkah, waktu, jumlah kata), pratinjau, tombol Pulihkan.
- Pulihkan selalu menyimpan versi "sebelum dipulihkan" dulu.
- Versi otomatis sebelum AI menimpa prosa dan saat chapter final dibuka lagi.
- Batas 40 versi per chapter (yang tertua dihapus, versi FINAL tidak).
- Kriteria: setelah Forge lalu diedit, versi lama bisa dipulihkan persis.

### 2. Siap terbit di Webnovel (S–M) — writer + developer
- Tombol "Salin untuk Webnovel" di Final: teks polos, paragraf dipisah baris kosong, judul "Chapter N: Judul"; peringatan bila ada sisa "POV:", tag, atau `[[CHANGES]]`.
- Unduh seluruh naskah (chapter final, urut arc → sub-arc → urutan) sebagai .txt dan .md dari Peta Cerita.
- Target panjang chapter (bawaan 2.000–2.500 kata): Forge diberi target per adegan; jumlah kata per adegan dan total tampil di Forge; Final memberi tanda bila terlalu pendek/panjang.
- Kriteria: dari Final ke tempel di Webnovel < 1 menit tanpa bersih-bersih manual.

### 3. Memori seri panjang (M) — editor
- Tag `[PERMANEN]` untuk fakta yang tidak boleh hilang (cacat, utang besar, sumpah): tidak ikut jatah 20, selalu dibawa; tombol "Sematkan" per fakta di panel memori.
- Review konsisten: urutan dan batas (8 catatan, cerita dulu, gaya maks 3) dipaksa di kode; catatan yang kamu matikan dikirim ke review ulang sebagai "sudah ditolak penulis, jangan ulangi".
- Bug: Finalkan menolak penurunan tahap tokoh; edit memori dibatasi 30 fakta; peringatan saat membuka lagi chapter final yang sudah punya chapter final sesudahnya.
- Kriteria: fakta `[PERMANEN]` dari chapter 5 masih ada di chapter 60; review ulang tidak mengulang catatan yang sudah ditolak.

### 4. Peta Cerita lebih cepat (M) — designer
- Kartu "Lanjutkan menulis" (chapter terakhir yang diubah) di atas peta.
- Progres per arc/sub-arc: "5/12 final" dan total kata.
- Cari judul + filter: Semua / Belum final / Perlu memori; tanda "perlu memori" di daftar chapter.
- Tombol tambah chapter dan geser urutan lebih besar di HP.
- Kriteria: dari buka aplikasi ke chapter terakhir cukup 1 ketukan.

### 5. Lore & login di HP (S–M) — designer
- Isian lore yang belum disimpan tidak hilang saat pindah tab (atau ada penanda + peringatan sebelum keluar).
- Tombol Simpan menempel di bawah kartu; tombol naik/turun/hapus lebih besar.
- Login: tombol tampilkan password, `autoCapitalize="none"`.
- Kriteria: edit tokoh, pindah tab, kembali, isian masih ada.

### 6. Test dasar & catatan pemakaian Gemini (S–M) — developer
- `npm run check` (typecheck + lint + test) memakai `node:test` lewat `tsx` yang sudah terpasang, tanpa dependency baru.
- Test untuk teks (validator, pengaman revisi, pemisah POV), sesi login, dan normalisasi review/memori.
- Log jumlah token per panggilan AI di log Vercel.
- Kriteria: `npm run check` hijau; token per panggilan terlihat di log.

## Ditunda
- Rencana cliffhanger lintas chapter dan ritme sub-arc (writer 2): setelah target panjang berjalan.
- Memori gaya dari editanmu (writer 3): butuh tabel baru; tunggu ±10 chapter final.
- Mengambil chapter lama yang relevan untuk review (editor 2): setelah ±30 chapter.
- Gemini context caching (developer 3 tahap 2): ukur token dulu di tugas 6.
- Mode baca terpisah dan pintasan keyboard (designer 4).
- Batas percobaan login dan nomor urut simpan (developer 4).

## Keputusan dari user
1. Setujui tugas 1–6 dan urutannya.
2. Target panjang chapter bawaan 2.000–2.500 kata, atau angka lain?
