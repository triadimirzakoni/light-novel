# 20 — Kritik Editor

Sudut pandang: mutu naskah dan keamanan revisi otomatis. Usulan yang kusetujui tanpa catatan tidak ditulis.

## Tolak / ubah

**Developer #1, "hapus blok P73–P83 tanpa AI": tolak.** Blok itu tidak murni duplikat. Satu-satunya konfrontasi Julian–Sebastian ("If he dies, we're next", `ch6.txt:384`) ikut terhapus. Ganti dengan aturan **gabung**: pemeriksa melaporkan kalimat unik di blok, lalu penghapusan hanya terjadi setelah penulis melihat mode bandingkan. Selain itu, bahasa jangan dipetakan ke CONTINUITY/POV_LEAK. Pakai kategori `LANGUAGE` (editor #2a) supaya hitungan gerbang tidak tercampur.

**Developer #5, patch per paragraf: setuju, dengan tiga pagar.**
1. Setiap edit membawa 8 kata pertama paragraf aslinya. Bila tidak cocok dengan teks sekarang, seluruh patch ditolak. Ini mencegah kasus QA #5, yaitu nomor bergeser lalu paragraf yang benar terhapus.
2. AI tidak boleh `delete`. Penghapusan hanya lewat jalur gabung di atas.
3. Untuk catatan berlingkup chapter, edit pada paragraf di luar daftar ditolak. Pagar ini lebih kuat daripada rasio 35% di `text.ts:133`.

**Developer #5 (risiko) dan QA #2a, penggantian nama deterministik/mekanis: tolak.** Mengganti string "Kael" dengan label merusak posesif ("Kael's"), awal kalimat, dan dialog tempat nama memang diucapkan. Hasilnya juga jadi "the robed youth" ×16, kekakuan yang dikeluhkan pembaca di ch5. Nama harus diperbaiki lewat patch AI per paragraf dari daftar kemunculan, lalu dicek ulang. Batas QA "hanya sebelum nama diucapkan di dialog" tetap dipakai.

**Writer #5, "fix EVERY occurrence in the chapter": ubah.** Tanpa daftar paragraf, ini izin menulis ulang di mana saja dan gaya akan rata. Model hanya boleh menyentuh paragraf yang didaftar pemeriksa (editor #1).

**Writer #1, buku nama di memori: ubah.** Buku nama yang ditulis AI dan "never change" akan menularkan satu kesalahan ke 100 chapter. Status "sudah dikenal" diturunkan secara deterministik (nama diucapkan dalam kutip oleh tokoh lain). AI hanya mengusulkan label, dan penulis mengonfirmasinya di Final. Beat perkenalan (writer #1c, pembaca #3) adalah solusi utamanya; label hanya jembatan.

**Writer #3, "Do not re-describe… any injury": ubah.** Larangan ini justru menghapus rusuk Julian, padahal itu kesalahan kontinuitas terbesar ch6 (`ch1-5.txt:643` vs `ch6.txt:57–59`). Ganti dengan: "jangan deskripsikan ulang, tetapi akibatnya tetap terasa di tubuh dan tindakan."

**Writer #4: ubah.** Rule 23 memberi contoh frasa baru ("iron carriage with no place for horses") yang akan disalin persis, penyakit yang sama yang ia diagnosis. Daftar larangan yang panjang juga memancing frasa itu muncul. Simpan larangan pola, buang contoh frasa, dan biarkan hitungan n-gram pasca-Forge (editor #5) yang mengukurnya.

**QA #5c dan Designer #4, "Diterapkan ✓" setelah revisi sukses: ubah.** Di ch6 revisi "sukses" tetapi masalahnya tetap ada. Status `applied` hanya diberikan bila cek ulang deterministik lolos atau kutipan benar-benar hilang. Selain itu statusnya "Tersisa".

**Developer #4, menurunkan thinking dan memecah review per separuh: syarat.** Uji dulu di ch6 terhadap daftar acuanku (21 bocor, 6 kontinuitas). Bila recall turun, tolak. Kedua separuh tetap menerima chapter sebelumnya **utuh** (editor #4).

**Pembaca #2, "wajib ada perubahan keadaan": hanya untuk Review dan gerbang lunak, jangan revisi otomatis.** Menambah plot lewat revisi sama dengan AI menulis cerita tanpa penulis. Hal yang sama berlaku untuk batas catchphrase (pembaca #4): cukup info lunak.

## Gabungkan

- **Pemeriksa deterministik:** editor #1 + developer #1 + QA #1b/#2/#3 (`findIndonesian`, `expandLeakNotes` sebagai daftar paragraf, `sceneOverlap`) + chip designer #1/#5. Satu fungsi, satu set tes dari QA.
- **Catatan lingkup chapter:** editor #2 + writer #5 + QA #2a, dieksekusi dengan patch developer #5 berpagar.
- **Gerbang:** editor #3 + pembaca #1 + QA #1c (`publishProblems`). Gerbang keras untuk bahasa, nama, dan duplikat; maksimal 2 revisi AI.
- **Bahasa di hulu:** writer #2 + QA #1a/#1d + designer #5 (judul Inggris, tidak diganti otomatis).
- **Adegan menyambung:** writer #3 + QA #3b (2 paragraf terakhir sebagai titik mulai).
- **Tahan HP:** designer #2 + developer #3b + QA #5a. Pertahankan cek hash developer agar revisi tidak menimpa suntingan penulis.
