# 20 — Kritik Designer (sisi penulis di HP, 375 px)

Patokan: setelah Autopilot, penulis melihat **satu daftar** berisi apa yang harus dicek, lalu sekali tap untuk melompat ke tiap masalah. Semua usulan di bawah dinilai dengan patokan itu.

## Harus diubah atau ditolak

1. **Editor #3, gerbang keras dengan "Saya sudah cek" per butir: ubah.** Di HP, bila tiap butir harus dicentang, 21 tanda nama berarti 21 tap. Tombol Final yang terkunci dengan alasan di tooltip juga tidak terbaca, karena tooltip tidak muncul saat disentuh. Usulanku: gerbang keras hanya untuk **bahasa non-Inggris** (prototipe developer: 0 positif palsu di 91 paragraf). Nama dan duplikat cukup jadi gerbang lunak, dibuka satu tap per *nama*, bukan per kemunculan. Alasan terkunci ditulis di kartu, di atas tombol.
2. **Developer #1, "hapus blok P73–P83 tanpa AI": tolak versi hapus langsung.** Editor #5 membuktikan blok itu menyimpan satu-satunya konfrontasi Julian–Sebastian. Gantinya: mode bandingkan, dengan kalimat yang hanya ada di blok itu disorot, lalu tombol `Gabungkan` dan `Hapus blok`.
3. **QA #3a, Autopilot berhenti bila adegan tumpang tindih: ubah.** Penulis sedang tidak memegang HP. Kalau Autopilot berhenti di adegan 5, ia kembali ke pekerjaan yang setengah jadi. Lebih baik forge ulang sekali, lalu lanjut. Bila masih tumpang tindih, masalah itu masuk kartu "Yang perlu kamu cek".
4. **Developer #3b, hash check sebelum menerapkan revisi: tambah perilaku UI.** Bila revisi dibuang karena penulis sudah mengedit, jangan buang diam-diam. Tampilkan `Revisi AI siap, tapi kamu sudah mengedit. [Bandingkan] [Buang]`.
5. **Usulanku sendiri #5, "Pakai & bersihkan": cabut.** Bila prompt usulan sudah diperbaiki (Writer #1–2) dan nama dipindah ke baris terpisah (QA #2c), tombol itu hanya menambah tap. Untuk judul, pakai field `chapterTitle` berbahasa Inggris dari Writer #2 dan terapkan otomatis sebagai `Chapter N: …` dengan tautan kecil `Ubah`. Chip Pakai/Biarkan tidak perlu.
6. **Editor #5 (laporan n-gram) dan Pembaca #2 (wajib ada perubahan keadaan): jangan masukkan ke daftar utama.** Taruh di bawah `▸ catatan gaya (opsional)` dan batasi 3 baris. Bila tidak dibatasi, daftar 20 frasa akan menenggelamkan dua masalah yang benar-benar harus dicek.

## Harus digabung

- **Pemeriksa deterministik:** Developer #1, Editor #1, QA #1b/#2a/#3a, dan cek lokal di usulanku #1 adalah satu modul `checkChapter`. Keluarannya satu bentuk: `{jenis, kata, paragraf[], kutipan}`. Kartu "Yang perlu kamu cek" adalah satu-satunya tampilannya. Jangan ada banner, gerbang, dan peringatan yang terpisah.
- **Catatan berlingkup chapter:** Writer #5, Editor #2 (`scope: "chapter"`), dan QA #2a (`expandLeakNotes`) menjadi satu catatan per nama. Di kartu: `Sebastian 6× · diperkenalkan di P40`, lalu `‹ 1/6 ›` untuk melompat antar-kemunculan. Batas perkenalan dari QA #2 harus terlihat supaya penulis tahu kemunculan mana yang sah.
- **Buku nama:** Writer #1 ("konfirmasi di Final") dan Editor #1 ("tandai sudah dikenal") adalah satu kontrol, yaitu baris chip per POV: `Julian kenal: — · Belum: ksatria=Kael …`. Satu tap memindahkan nama ke "kenal". Jangan dijadikan daftar fakta panjang di Final.
- **Error:** Developer #2, QA #4, dan usulanku #3 menjadi satu `classifyAIError`. Teks pesan memakai versiku (kalimat + tindakan + tombol), kode `[G403]` ditulis kecil di bawahnya. Cek kesehatan dijalankan sebelum Autopilot mulai.
- **Status dan Autopilot di HP:** QA #5c/d, Developer #3a, dan usulanku #2 dan #4 menjadi satu tugas. Isinya Wake Lock, timer per tahap, `applied`, step pindah ke AUTHOR_REVIEW, dan tidak ada lagi label "Perlu diulang" palsu.
- **Revisi patch (Developer #5) + putaran tambahan (Editor #3):** tiap edit patch langsung menjadi baris `Diperbaiki AI ✓ P12` di kartu, sehingga penulis bisa melompat dan memeriksanya. Selama revisi ulang, kemajuan ditulis jujur: `Revisi ulang 2/2 · 3 butir`.
