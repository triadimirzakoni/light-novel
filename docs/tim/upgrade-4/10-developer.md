# 10 — Developer: arsitektur & keandalan (Upgrade 4)

Dasar: `uji-nyata.md`, `docs/naskah/ch6.txt`, kode `src/` (tidak diubah). `npm.cmd run check` lulus (tsc, eslint, 12 tes). Diurutkan dari dampak terbesar.

---

## 1. Pemeriksa deterministik pasca-Forge dan pasca-Revisi (S–M)

**Masalah.** Tiga dari empat ukuran berhasil (bahasa campur, bocor POV, adegan ganda) saat ini hanya dijaga oleh Review AI. Review AI menangkapnya, tetapi revisi tidak membereskan semuanya, dan tidak ada yang memeriksa ulang hasil revisi:
- Validasi Forge hanya mengecek `[ERROR:` dan minimal 30 kata (`src/lib/text.ts:71-83`). Validasi revisi hanya mengecek susut kata dan rasio paragraf berubah (`text.ts:104-144`).
- Catatan bahasa masuk kategori PROSE, yang tidak ikut revisi otomatis (`src/lib/story/types.ts:78`, `AutopilotPanel.tsx:204-205`). Akibatnya dialog Indonesia P60 tetap ada.
- Setelah revisi tidak ada pengecekan ulang, sehingga "Kael" 9× dan "Sebastian" 6× lolos ke hasil akhir.

**Bukti prototipe.** Saya menjalankan skrip Node di scratchpad, tanpa AI, pada `ch6.txt`:
- Kemiripan 3-gram kata ≥0,5 antar-paragraf menemukan blok ganda P73–P83 ≈ P60–P66 di versi sebelum revisi (6 pasangan, skor 0,52–1,00). Cocok persis hanya menangkap 2 pasangan, jadi pencocokan harus fuzzy.
- Hitungan kata fungsi Indonesia (`yang|dan|itu|akan|kau|sebaiknya|dengan|tidak…`) ≥2 per paragraf menandai P60 dan P73, termasuk di versi final. Tidak ada positif palsu di 91 paragraf.
- Nama tokoh dari lore (Kael, Sebastian, Lyra, Elara) dan istilah Shadeborn tidak muncul sama sekali di chapter 5. Di versi final semuanya muncul di narasi mulai P9–P15.

**Solusi.** Tambahkan fungsi murni `checkChapter(paragraphs, { names, terms, previousText })` di `src/lib/text.ts` atau di file baru `src/lib/story/checks.ts`:
1. **Duplikat:** shingle 3-gram dengan ambang 0,5. Bila ditemukan blok beruntun ≥3 paragraf, tawarkan "hapus blok P73–P83" sebagai perbaikan tanpa AI.
2. **Bahasa:** skor kata fungsi Indonesia per paragraf, khususnya di dalam tanda kutip.
3. **Nama/istilah belum diperkenalkan:** nama depan dari `ctx.characters` (mis. "KAEL STERLING" menjadi Kael) dan istilah dari lore. Tandai bila nama muncul di narasi, tetapi belum ada di teks chapter sebelumnya dan belum diucapkan di dialog sebelum paragraf itu. Nama tokoh POV adegan (baris `POV:`) dikecualikan.

Hasil pemeriksaan diubah jadi `ReviewNote` dengan severity high, digabung ke catatan Review AI, dan semuanya ikut revisi otomatis. Bahasa dipetakan ke CONTINUITY/POV_LEAK atau ke kategori baru yang ikut auto-revise. Pemeriksaan dijalankan lagi setelah revisi. Bila masih ada temuan, banner menyebut paragrafnya secara persis. Pemeriksaan yang sama dipasang juga di `publishProblems` (`text.ts:152`) sebagai pagar sebelum terbit.

- **Efisiensi:** biaya nol (berjalan di browser, kurang dari 10 ms). Duplikat bisa dibuang tanpa memanggil AI.
- **Kualitas:** langsung mengenai tiga ukuran berhasil, dan hasilnya bisa diverifikasi, tidak bergantung pada AI.
- **Risiko:** positif palsu nama (tokoh yang memang sudah berkenalan di luar teks, atau adegan dengan POV lain). Karena itu sifatnya peringatan plus catatan revisi, tidak pernah menghapus prosa diam-diam. Ambang perlu dites pada ch1–5 (seharusnya nyaris bersih).

---

## 2. Pesan error Gemini yang bisa ditindaklanjuti (S)

**Masalah.**
- `aiErrorMessage` hanya mengenali error lore dan error sementara. Error lain, termasuk `403 … reported as leaked`, menjadi pesan umum (`src/lib/ai/gemini-server.ts:61-64`).
- Stream lebih parah: `toStream` selalu menampilkan `errorMessage` tetap ("Cek koneksi atau API Key"), bukan penyebabnya (`gemini-server.ts:169`, `:274`).
- Klien mengubah HTTP non-200 menjadi "Cek koneksi" (`src/lib/ai/api-client.ts:17`, `:31`). Bila Vercel memutus fungsi (504 HTML), `res.json()` gagal dan muncul lagi "Review AI gagal. Cek koneksi." (`api-client.ts:64-67`).
- `isTransientAIError` menganggap semua 429 sementara (`gemini-server.ts:69`). Kuota harian habis jadi dicoba ulang 2×/model di 2–3 model (`:115-130`), lalu penulis disuruh "tunggu 1–2 menit". Itu salah.

**Solusi.** Buat satu `classifyAIError(error) → { code, message, retry }` di `gemini-server.ts` dan pakai di `aiErrorMessage`, `toStream`, dan `run`:
- 403 leaked/PERMISSION_DENIED: "API key Gemini diblokir Google (dilaporkan bocor). Buat key baru di AI Studio, ganti `GEMINI_API_KEY` di Vercel, lalu Redeploy." Tidak dicoba ulang.
- 400 API_KEY_INVALID: key salah atau terpotong. 400 lainnya: "permintaan ditolak Gemini (input terlalu panjang/format)".
- 429 per-menit: tunggu ±1 menit. 429 kuota harian (`PerDay` di pesan): "kuota harian habis, reset ±15.00 WIB". Tidak dicoba ulang.
- Diblokir SAFETY atau respons kosong: sebutkan apa adanya.
- Sertakan kode pendek (mis. `[G403]`) di pesan supaya bisa dicocokkan dengan log Vercel.

Di klien, baca `res.text()` lalu coba parse JSON. Status 504/timeout diberi pesan "AI butuh lebih dari 5 menit, diputus server".

- **Efisiensi:** tidak ada lagi retry sia-sia (403/kuota harian sebelumnya bisa 4–6 panggilan). Penulis tidak perlu membuka log Vercel.
- **Kualitas:** tidak langsung, tetapi memenuhi ukuran "error bisa ditindaklanjuti".
- **Risiko:** pola teks error SDK bisa berubah. Pesan bawaan tetap jadi cadangan. Jangan pernah menampilkan key.

---

## 3. Autopilot tahan tab/HP tidur, biaya nol (M)

**Masalah.** Seluruh orkestrasi ada di browser (`AutopilotPanel.tsx:99-262`). Satu-satunya pengaman adalah `beforeunload` (`ChapterWorkspace.tsx:191-199`), yang tidak berlaku saat layar HP mati atau penulis pindah aplikasi. Stream Forge yang terputus juga menghentikan Gemini (`gemini-server.ts:156-178`), dan hasil Review/Revisi baru disimpan oleh klien (`onReviewed`/`onRevised`). Bila koneksi putus di tengah langkah, langkah itu hilang. Resume sudah ada, tetapi hanya per adegan Forge (`AutopilotPanel.tsx:86-93`, `:146`).

**Opsi.**
- **a. Wake Lock (S).** Panggil `navigator.wakeLock.request("screen")` selama Autopilot berjalan dan minta lagi pada `visibilitychange`. Didukung Chrome Android dan Safari iOS 16.4+ (belum diuji di HP penulis). Cara ini mencegah layar tidur, tetapi tidak menolong bila penulis pindah aplikasi.
- **b. Server menyimpan hasil tiap langkah (M, disarankan).** Route review/revise/forge menulis hasilnya sendiri ke DB, dijalankan dalam `after()` dari `next/server`. Fungsi ini tetap berjalan setelah respons selesai, dengan batas `maxDuration` route (dokumentasi `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`, bagian Duration). Route membalas `202 {jobId}`, dan klien melakukan polling. Saat tab kembali aktif, Autopilot membaca status dari DB lalu melanjutkan langkah berikutnya. Perlu tabel tambahan `AiJob` (hanya menambah, butuh izin penulis). Hasil revisi disimpan sebagai snapshot dan hanya diterapkan bila prosa belum diedit sejak job dimulai (cek hash), supaya teks penulis tidak tertimpa.
- **c. Rantai penuh di server (L, belum disarankan).** `after()` di tiap langkah memanggil langkah berikutnya lewat fetch ke route sendiri. Cara ini butuh secret internal baru di Vercel (perubahan Vercel, perlu izin), lebih rumit untuk auth, dan sulit dihentikan. Cron Hobby hanya 1×/hari, jadi tidak cocok.

- **Efisiensi:** penulis bisa menutup HP selama 9 menit. Tidak ada lagi Review 4 menit yang terbuang lalu diulang.
- **Kualitas:** netral.
- **Risiko:** tiap langkah tetap dibatasi ±300 s. Review sekarang ±240 s, sudah dekat batas (lihat #4). Polling menambah beberapa query DB.

---

## 4. Review 4 menit: ukur dulu, lalu pangkas (S)

**Masalah.** Konteks Review tidak besar: chapter ±2,8 ribu kata (±4 ribu token), maksimal 16 ribu karakter chapter sebelumnya (`gemini-server.ts:416-422`), lore mode qc (seed ±17 KB), dan system prompt. Totalnya kira-kira 12–15 ribu token, dan untuk Flash ini hitungan detik, bukan menit. Kemungkinan penyebabnya (belum dibuktikan):
1. Thinking bawaan `gemini-3.5-flash` tidak diatur (`:388-415`).
2. Retry tersembunyi yang bisa berlapis: `run` (2×/model + fallback, `:115-130`), `generateJson` saat JSON rusak (`:141-149`), dan Autopilot mengulang Review sekali lagi (`AutopilotPanel.tsx:178-183`). Dalam kasus terburuk itu 3 lapis × 4 menit.

`logUsage` tidak mencatat durasi, thoughts token, percobaan ke berapa, atau model fallback (`gemini-server.ts:81-92`). SDK 0.24.1 tidak punya tipe `thoughtsTokenCount`, tetapi field mentahnya kemungkinan ada (belum diuji). Jadi log `ai_usage` di Vercel belum bisa menjawab pertanyaan ini.

**Solusi.**
- Tambahkan `ms`, `attempt`, `fallback`, dan `thoughts` ke log.
- Coba `thinkingConfig` untuk review/suggest. SDK meneruskan `generationConfig` apa adanya (`node_modules/@google/generative-ai/dist/index.js:1377`), jadi cukup dengan cast. Dites dulu dengan izin kuota.
- Pada Autopilot, retry Review hanya bila `classifyAIError` menyatakan `retry`.
- Bila durasi mendekati 300 s, pecah review per separuh chapter.

- **Efisiensi:** perkiraan Review turun ke <1 menit. Ini perkiraan yang belum diuji.
- **Kualitas:** thinking yang lebih rendah bisa melemahkan deteksi POV. Pemeriksa #1 menutup celah itu. Bandingkan catatan sebelum dan sesudah pada ch6.
- **Risiko:** rendah, karena hanya konfigurasi.

---

## 5. Revisi terarah sebagai patch paragraf (M)

**Masalah.** Revisi dengan 3 catatan tetap menulis ulang seluruh chapter (`gemini-server.ts:290-296`), dengan output ±4 ribu token dan waktu ±1,5 menit. Pengaman "paragraf berubah >35%" baru ada setelah semuanya ditulis (`text.ts:133-140`).

**Solusi.** Untuk revisi dengan catatan, pakai `generateJson` dengan schema `{ edits: [{ paragraph, replacement | delete }] }`. Patch diterapkan di kode, sehingga paragraf yang tidak disentuh tetap persis sama, dan pemeriksa #1 dijalankan ulang. Revisi menyeluruh dan revisi komentar tetap memakai stream.

- **Efisiensi:** output token kira-kira 80–90% lebih sedikit, dan latensi ikut turun.
- **Kualitas:** gaya penulis di paragraf lain terjamin utuh. Perubahan per paragraf mudah ditampilkan di mode bandingkan.
- **Risiko:** catatan yang menyentuh banyak paragraf (mis. ganti nama 9×) menghasilkan banyak edit. Untuk nama, penggantian deterministik usulan #1 lebih tepat. Nomor paragraf harus berasal dari teks yang sama dengan yang direview.
