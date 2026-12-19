# 10 — Editor: menilai Review AI dan Revisi pada Chapter 6

Bahan: `docs/naskah/ch6.txt` (baris 1–184 = final, 186–228 = catatan review, 230–445 = sebelum revisi), ch5 di `docs/naskah/ch1-5.txt:579–750`.

## Hitungan sendiri: apa yang masih ada di versi final

| Masalah | Lokasi di final (`ch6.txt`) | Ditangkap Review? |
|---|---|---|
| Nama belum diperkenalkan: Kael | 19, 43, 83 (dalam dialog Julian: "Kael! Back off!"), 87, 91, 97, 99, 127, 169 | hanya P4 |
| Sebastian | 25, 47, 119, 121, 147, 149 | hanya P10 |
| Lyra / Elara | 31, 51 / 27, 47 | tidak |
| Istilah belum dipelajari: "Clarity" (tidak ada di ch1–5) | 107, 169 | tidak |
| "Shadeborn" di narasi sebelum Elara mengucapkannya | 27 | sebagian (P4) |
| Bahasa Indonesia | judul (1), dialog (121) | dialog saja, kategori "Gaya bahasa" |
| Kontinuitas dengan ch5 | lihat usulan 4 | tidak satu pun |
| Pengulangan di dalam chapter | lihat usulan 5 | hanya blok P67–P83 |

Ada sekitar 21 tempat bocor POV. Review menandai 2. Revisi membereskan tepat 2 itu.

---

## Usulan 1 — Pemeriksa deterministik sebelum dan sesudah Review AI (dampak terbesar)

**Masalah.** Tiga kelas masalah utama ch6 bisa dicek tanpa AI, tetapi saat ini hanya AI yang mengecek, dan hasilnya acak. Judul bahkan tidak ikut direview. Contoh: `ch6.txt:1` "Dinding Besi dan Darah Hitam", `ch6.txt:121` "Lantai ini akan segera penuh dengan kotoran hitam itu".

**Solusi.** Tambah fungsi murni (misalnya `src/lib/quality.ts`, dikerjakan developer) yang berjalan setelah Forge dan sesudah tiap revisi:
1. **Bahasa:** daftar ±60 kata fungsi Indonesia (yang, dan, ini, itu, akan, dengan, kau, sebaiknya, tidak, sudah). Paragraf atau judul dengan ≥2 kata dari daftar ditandai. Kalimat di `ch6.txt:121` kena 4 kata. Risiko salah tandai kecil karena prosa harus berbahasa Inggris.
2. **Nama & istilah:** ambil nama depan tokoh dari tabel Character, ditambah glosarium istilah dari Lore (Shadeborn, Clarity, Wraith, Echo Shard). Aturannya: istilah dianggap "dikenal POV" baru setelah muncul **di dalam tanda kutip yang diucapkan tokoh lain**, di chapter sebelumnya atau lebih awal di chapter ini. Semua kemunculan sebelum itu ditandai. Dengan aturan ini, `ch6.txt:27` tertandai (Elara baru menyebut "Shadeborn" di baris 29), Kael/Sebastian/Lyra/Elara/Clarity tertandai semua, dan baris 39 dan seterusnya untuk Shadeborn lolos.
3. **Duplikat:** Jaccard 5-gram kata antar-paragraf. Dua paragraf dengan kemiripan >0,5 ditandai, begitu juga blok berurutan ≥3 paragraf. Contoh: `ch6.txt:362` dan `:396` "Something much larger than the shadows on the ground had just noticed them." identik.

Hasilnya masuk ke Review sebagai catatan wajib (kategori dan nomor paragraf pasti), bukan tebakan model.

**Efisiensi.** Nol kuota, milidetik. Jatah 8 catatan review tidak terbuang untuk hal yang bisa dihitung.
**Kualitas.** Menangkap seluruh ~21 bocor dan kedua tempat bahasa campur di ch6 (belum diuji pada kode, tetapi dihitung manual pada teks).
**Risiko.** Nama yang diperkenalkan lewat narasi ("he called himself Kael") lolos dari aturan kutip. Karena itu penulis perlu tombol "tandai sudah dikenal" per nama per POV. Glosarium harus dirawat.

## Usulan 2 — Kontrak Review→Revisi untuk masalah yang tersebar di seluruh chapter

**Masalah.** Desain alurnya sendiri yang mencegah perbaikan menyeluruh:
- Review diminta mengutip "the exact offending sentence" dengan satu pengganti (`src/lib/ai/prompts.ts:85`) dan maksimal 8 catatan (`prompts.ts:84`). Akibatnya bocor nama di 21 tempat menjadi 2 catatan.
- Prompt revisi terarah berisi "Copy every paragraph that no note points to EXACTLY" (`src/lib/ai/gemini-server.ts:290`). Model **dilarang** membetulkan Kael di 8 paragraf lain.
- Revisi terarah tidak menerima PREVIOUS CHAPTERS (`gemini-server.ts:284–293`, berbeda dengan revisi komentar di `:318`), sehingga tidak bisa menilai siapa yang sudah dikenal.
- Bahasa campur masuk kategori PROSE ("Gaya bahasa", Sedang, `ch6.txt:219–220`). PROSE tidak ada di `AUTO_REVISE_CATEGORIES` (`src/lib/story/types.ts:78`), jadi disaring di `AutopilotPanel.tsx:204`.

**Solusi.** (a) Tambah kategori `LANGUAGE`, dan masukkan ke AUTO_REVISE dan HEAVY. (b) Tambah field `scope: "chapter"` dan `paragraphs: number[]` pada catatan. Untuk catatan berlingkup chapter, prompt revisi mengizinkan perubahan di **semua paragraf yang terdaftar**, dengan daftar kemunculan dari Usulan 1. (c) Revisi terarah juga menerima chapter sebelumnya, cukup bagian akhir ch sebelumnya.

**Efisiensi.** Satu putaran revisi membereskan semua kemunculan. Penulis tidak perlu memburu 19 nama satu per satu di HP.
**Kualitas.** Paragraf yang tidak terdaftar tetap disalin persis, jadi gaya tidak ikut rata.
**Risiko.** Mengganti nama dengan julukan bisa membuat prosa kaku. Ch5 sudah menunjukkan "the robed youth" berulang terasa kaku (brief). Ini masalah cerita, bukan masalah editor. Solusinya adegan perkenalan di beat (lihat usulan agen cerita), bukan julukan selamanya.

## Usulan 3 — Gerbang mutu terukur dan batas putaran

**Masalah.** Autopilot hanya merevisi 1x lalu selesai, tanpa pemeriksaan ulang (`AutopilotPanel.tsx:220–245`). `validateRevisionStream` hanya mengukur panjang dan rasio perubahan (`src/lib/text.ts:104–144`), bukan apakah masalahnya hilang. Chapter dengan dialog Indonesia tetap berstatus "Direvisi AI" dan bisa langsung di-Final.

**Solusi.**
- **Gerbang keras** (tombol Final terkunci, dengan alasan jelas): pemeriksa deterministik menemukan bahasa Indonesia >0, nama atau istilah belum dikenal >0, atau paragraf duplikat >0. Penulis boleh membuka kunci dengan "Saya sudah cek" per butir.
- **Gerbang lunak** (banner kuning, Final tetap boleh): masih ada catatan AI high di LORE, STAGE_LIMIT, CONTINUITY, atau OOC.
- **Putaran:** Forge → cek → Review → Revisi → cek ulang deterministik (gratis). Bila masih gagal: maksimal 1 revisi tambahan khusus butir yang gagal. Bila tetap gagal, berhenti dengan daftar "Perlu kamu lihat: P19 nama Kael …". Totalnya paling banyak 2 revisi AI. Review AI tidak diulang otomatis karena mahal (±4 menit).
- Catatan yang sudah diterapkan dan lolos cek ulang otomatis tidak tercentang lagi.

**Efisiensi.** Tambahan paling buruk ±1,5 menit. Penulis tahu persis kapan harus turun tangan.
**Kualitas.** Chapter seperti ch6 tidak mungkin lolos ke Final tanpa sadar.
**Risiko.** Gerbang yang terlalu sering salah tandai akan diabaikan penulis. Ambang perlu disetel di ch1–5 (harus 0 tanda pada naskah penulis, kecuali yang memang benar).

## Usulan 4 — Kontinuitas: Review dan Forge tidak melihat bagian tengah ch5

**Masalah.** Review AI tidak menemukan satu pun masalah kontinuitas. Yang terlewat:
- Rusuk retak: "Two ribs cracked—maybe fractured" (`ch1-5.txt:643`). Di ch6 Julian menerjang, menyentak, dan menyeret gadis itu tanpa rasa sakit sama sekali (`ch6.txt:57–59`).
- Ch5 sudah memecah monster jadi dua (`ch1-5.txt:655`), ditambah "At least three behind us" (`:733`). Ch6 menulis "A second silhouette began to manifest" (`ch6.txt:81`) seolah baru muncul.
- Regenerasi yang sudah ditunjukkan di `ch1-5.txt:699–705` ditampilkan ulang sebagai hal baru di `ch6.txt:9–13`, lalu sekali lagi di `:37–41`.
- Lantai jembatan: ch5 "wet stone", ch6 "cracked concrete" (`ch6.txt:3, 55, 77, 93`). "Concrete" juga kosakata modern di POV abad pertengahan.
- Senjata Kael: broadsword (`:19`) lalu greatsword (`:91`) di chapter yang sama.
- Suara Lyra pertama kali masuk ke kepala Julian (ch5: "mute, as she had been since they woke", `:595`), tetapi Julian hanya "ignored the mental intrusion" (`ch6.txt:155`). Ini OOC untuk Julian yang meragukan segalanya, dan momen besar terbuang.

**Penyebab.** Review hanya menerima 2 chapter × 8.000 karakter, dipotong 30% awal + 70% akhir (`gemini-server.ts:416`, `src/lib/story/context.ts:284–287`). Ch5 sekitar 12.000 karakter. Menurut hitunganku, kalimat rusuk (karakter ±4.700) dan pecahnya monster (±5.600) **jatuh di bagian yang dibuang**. Forge hanya membaca 3.000 karakter terakhir (`gemini-server.ts:269`). Belum dicek apakah memori ch5 di produksi punya fakta `[KONDISI]` rusuk Julian.

**Solusi.** (a) Kirim chapter tepat sebelumnya **utuh** ke Review (±3k token, murah). (b) Tambah langkah wajib di prompt Review: untuk setiap fakta `[KONDISI]` dan `[POSISI]`, periksa apakah chapter melanggarnya. (c) Usulan ini juga ditujukan ke developer: Forge menerima fakta `[KONDISI]` di prompt adegan.

**Efisiensi.** Sedikit token tambahan, tanpa langkah baru.
**Kualitas.** Cedera dan jumlah musuh adalah hal yang paling cepat merusak kepercayaan pembaca berbayar.
**Risiko.** Konteks lebih panjang bisa membuat review lebih lambat. Perlu diukur (belum diuji).

## Usulan 5 — Duplikat: gabungkan, jangan hapus; laporkan pengulangan frasa

**Masalah.** Review menyuruh "Hapus seluruh blok paragraf [P67] sampai [P83]" (`ch6.txt:195`). Padahal blok itu tidak murni duplikat: satu-satunya konfrontasi Julian dengan Sebastian ikut hilang, "If he dies, we're next," Julian spat (`ch6.txt:384`). Final masih berulang: bau gerbong dua kali (`:77`, `:111`), "rust biting" (`:127`, `:135`), "teeth" 4×, "porcelain" (`:31`, `:51`).

**Solusi.** Untuk duplikat, aturannya "gabungkan: simpan kalimat yang hanya ada di satu versi". Pemeriksa deterministik melaporkan kalimat unik di blok yang akan dihapus. Laporan n-gram (3–4 kata, ≥3× per chapter) hanya jadi info lunak, bukan revisi otomatis.

**Efisiensi.** Gratis (deterministik).
**Kualitas.** Tidak ada beat yang hilang diam-diam, dan pengulangan khas AI terlihat.
**Risiko.** Penggabungan bisa membuat paragraf janggal. Tetap tampilkan mode bandingkan.
