# Rencana Upgrade 2 (rapat 19 Des 2026)

Peserta: writer, editor, designer, developer. Dirangkum project manager (Claude).
Dasar: kode setelah commit `fd2be4c` (tugas 1–5 sudah live).

Temuan yang sudah dicek langsung di kode sebelum masuk rencana:
- Memori chapter dibuat dengan konteks `qc` yang memuat LOCKED SECRETS (`gemini-server.ts:313`), lalu fakta memori dikirim ke Forge (`lore.ts` blok CONTINUITY FACTS). Jalur bocor rahasia.
- Fakta kontinuitas hanya diambil dari chapter final terakhir (`context.ts:130-134`); bila memorinya gagal, kontinuitas kosong.
- Tidak ada `maxDuration` di route AI mana pun.

## Tugas berurutan

### 1. Pengaman lore & memori (M) — editor
- Memori dibuat dengan konteks tanpa daftar rahasia terkunci, plus aturan "tulis hanya yang terjadi di halaman".
- Fakta kontinuitas diambil dari memori terakhir yang ADA; fakta bertag `[JANJI/KONFLIK]` dan `[PENGETAHUAN]` dari 3 memori terakhir ikut dibawa (tanpa duplikat).
- Peringatan di tab Final/Rencana bila chapter final sebelumnya tidak punya memori.
- Review, revisi, dan memori tidak lagi diam-diam memakai data seed saat database error; mereka gagal dengan pesan jelas.
- Kriteria: tidak ada fakta memori yang menyebut rahasia terkunci; kontinuitas tetap terisi walau satu memori gagal.

### 2. Forge sadar POV + pembuka & hook (M) — writer
- Blok aturan pengetahuan POV di Forge: narator hanya tahu yang dilihat/didengar/diberitahukan ke tokoh POV; tokoh yang belum dikenal disebut lewat penampilan; kekuatan dan istilah dunia hanya sebagai efek yang terlihat.
- Baris `POV: <nama>` di adegan dipakai sebagai tokoh POV adegan itu.
- Pembuka chapter mulai dari tindakan atau indra dalam 2 kalimat pertama; adegan terakhir berakhir pada pertanyaan atau ancaman konkret yang belum terjawab.
- Kriteria: catatan Review jenis "POV tahu nama X" turun.

### 3. Review lebih tajam, revisi tidak meratakan suara (M) — editor + writer
- Kategori baru `POV_LEAK`; catatan PROSE wajib mengutip kalimat asli dan memberi satu ganti konkret; maksimal 8 catatan.
- Potongan chapter sebelumnya untuk Review dinaikkan dari 2×2.500 jadi 2×8.000 karakter.
- Autopilot hanya merevisi catatan high + medium dari LORE/STAGE_LIMIT/OOC/SPOILER/CONTINUITY/POV_LEAK. Catatan PROSE/PACING dibiarkan untuk penulis.
- Pengaman diff per paragraf: bila revisi mengubah >35% paragraf padahal catatannya sedikit, beri peringatan.
- Kriteria: lebih sedikit paragraf berubah per revisi; penulis jarang membatalkan revisi.

### 4. Keandalan server (M) — developer
- `maxDuration` di route AI dan halaman chapter (untuk Finalkan yang membuat memori).
- Stream AI berhenti bila penulis menutup tab (`request.signal`), supaya token tidak terbuang.
- Finalkan aman dari klik ganda; `saveReview` tidak membuat versi ganda.
- Server menolak hapus/pindah chapter FINAL dan memindah chapter ke sub-arc proyek lain.
- Konteks Revisi dari komentar dipangkas dari 6×30.000 jadi 3×15.000 karakter.
- Kriteria: tidak ada 504; klik ganda Finalkan menghasilkan satu versi FINAL.

### 5. Efisiensi database (S–M) — developer
- Ambil prosa chapter sebelumnya hanya untuk chapter yang dipakai, bukan seluruh proyek.
- Konteks cerita dihitung sekali saat Finalkan (sekarang dua kali).
- (Butuh persetujuan) index `Chapter(projectId, step)` dan `Chapter(subArcId, order)`.

### 6. Stepper status & bar langkah berikutnya (M–L) — designer
- Tab memperlihatkan selesai / berikutnya / basi; tinggi tombol ramah jempol; baris "Berikutnya: …".
- Satu tombol utama yang berubah sesuai keadaan, menempel di bawah layar HP, termasuk "Lanjutkan otomatis dari sini".
- Review: "Pilih semua / Hanya Penting / Kosongkan"; "Lanjut ke Revisi" mati bila belum direview.
- Bug kecil: judul tersimpan dengan Enter dan ikut status simpan; tombol naik/turun/hapus adegan lebih besar dan berjarak.

## Ditunda
- Contoh dialog per tokoh (writer 3): bisa langsung ditulis penulis di kolom profil tokoh, tanpa kode.
- Daftar "siapa sudah kenal siapa" lintas 100 chapter (writer 4, editor 4B): setelah tugas 1 berjalan.
- Ringkasan cerita lama dipadatkan per arc (editor 5): saat sudah ±20 chapter final.
- Rahasia yang "direncanakan terbuka" di chapter ini (editor 4A): butuh kolom database baru.
- Rate limit route AI (developer 4): satu penulis, risiko rendah.

## Keputusan dari user
1. Setujui tugas 1–6 dan urutannya.
2. Index database (tugas 5) perlu `prisma db push` ke Supabase produksi. Boleh, atau lewati?
3. Autopilot berhenti merevisi catatan gaya (PROSE/PACING) dan menyerahkannya ke penulis. Setuju?
