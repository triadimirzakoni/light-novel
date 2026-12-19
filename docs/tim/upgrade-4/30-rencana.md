# Rencana Upgrade 4: "dari naskah nyata"

Disusun dari usulan dan kritik 6 anggota (pembaca, qa, writer, editor, designer, developer; Opus high), berdasarkan chapter 6 yang dibuat sistem pada 19 Des 2026.

**Kesimpulan rapat:**
- Mesinnya jalan, tapi hasilnya belum layak terbit. Pembaca berbayar akan berhenti di ch6, karena:
  - ada dialog berbahasa Indonesia dan judulnya Indonesia;
  - nama tokoh bocor ±21× sementara Review hanya menangkap 2;
  - ada adegan ganda;
  - rusuk Julian yang retak hilang;
  - plot jalan di tempat.
- Sebagian besar masalah ini bisa dicegah di hulu (prompt usulan dan Forge) dan ditangkap tanpa AI (pemeriksa deterministik), dengan biaya Gemini justru turun.

Branch: `tim/upgrade-4`. Satu tugas satu commit. Setiap tugas harus lolos `npm run check`. Tidak ada perubahan skema database.

---

## Tugas 1 — Pengaman catatan, pesan error, dan Autopilot di HP (S–M) · pemeriksa: qa

Tugas ini didahulukan karena satu-satunya yang bisa merusak naskah. Catatan "hapus P67–P83" tetap tercentang, jadi bisa terkirim lagi ke nomor paragraf yang sudah bergeser.

- **Status catatan.** Catatan yang sudah diterapkan Revisi AI ditandai `applied` di JSON review yang sudah ada, lalu centangnya dilepas. Label "Perlu diulang" hanya muncul bila penulis sendiri yang mengubah teks. Saat ini ia salah muncul tepat setelah Revisi AI (`ChapterWorkspace.tsx:148-155`). Setelah Autopilot selesai, step pindah ke AUTHOR_REVIEW dan header ikut berubah.
- **`classifyAIError`.** Satu fungsi yang membedakan:
  - key ditolak atau bocor (403), dengan langkah: "buat key baru, ganti di Vercel, Redeploy";
  - kuota harian habis, yang tidak dicoba ulang;
  - Gemini penuh (429/503 sementara);
  - lore/DB tidak tersedia;
  - timeout atau jaringan.

  Fungsi ini dipakai di `aiErrorMessage`, `toStream`, dan `run`, dan pesannya sampai ke UI. Pesan "Cek koneksi" yang selalu sama diganti.
- **Log `ai_usage`.** Tambahkan durasi, model yang benar-benar dipakai (cadangan atau bukan), dan thinking token bila ada. Ini bahan untuk menyelidiki Review 4 menit; perubahan `thinkingConfig` ditunda sampai datanya ada.
- **Autopilot di HP.**
  - `navigator.wakeLock` selama Autopilot berjalan.
  - Timer per tahap: "Review AI · 1:42 · biasanya 2–4 menit".
  - Judul tab menunjukkan kemajuan.
  - Penanda `localStorage` supaya run yang terputus ditawarkan untuk dilanjutkan, lewat resume yang sudah ada.

**Selesai bila:**
- Ada unit test `classifyAIError` (403 leaked, 429 kuota harian dan 429 sementara, 503, error lore) dan test logika status basi/`applied`.
- Setelah Autopilot, tab Review AI tidak bertanda "Perlu diulang" dan tidak ada catatan yang tercentang ulang.

## Tugas 2 — Satu bahasa: Inggris (M) · pemeriksa: writer + qa

- **Prompt usulan** (`prompts.ts:119-130`):
  - Beat boleh berbahasa Indonesia, tapi dialog di dalam tanda kutip wajib berbahasa Inggris. Hapus "the author translates later".
  - Tambah field `chapterTitle` berbahasa Inggris.
  - Contoh deskripsi tokoh dalam bahasa Indonesia ("si prajurit…") dihapus.
- **Judul.** Diterapkan sebagai `Chapter N: <chapterTitle>` dengan tautan Ubah. Judul usulan berbahasa Indonesia tidak boleh lagi menggantikan judul (`ChapterWorkspace.tsx:319-323`).
- **Header Forge** OUTLINE/AI_SUGGESTED (`gemini-server.ts:182-189`): "Translate any non-English text from the outline; never copy it."
- **`findIndonesian`** di modul baru `src/lib/story/checks.ts`: menghitung ±20 kata fungsi, menandai paragraf dengan ≥2 kata fungsi, dan memeriksa judul secara terpisah.
  - Temuannya menjadi catatan kategori baru **LANGUAGE** dengan severity high, yang ikut revisi otomatis.
  - Detektor yang sama ditambahkan ke `publishProblems`.
- **Gerbang keras.** Tombol Final terkunci selama masih ada teks non-Inggris di prosa atau judul, dan tidak ada tombol "saya sudah cek". Ini satu-satunya gerbang keras.

**Selesai bila:**
- Fixture test memakai potongan `docs/naskah`: ch1–5 menghasilkan **0 tanda**, sedangkan ch6 menandai baris "Lantai ini…" dan judul "Dinding Besi dan Darah Hitam".
- Fixture disalin ke `tests/fixtures/` hanya sebagai potongan pendek, karena repo publik.

## Tugas 3 — Adegan menyambung, kontinuitas, dan prosa anti-klise (M) · pemeriksa: editor + pembaca

- **Mencegah adegan ganda.**
  - Forge adegan ke-2 dan seterusnya mendapat blok `[CONTINUE FROM]` berisi 2 paragraf terakhir, dengan larangan menceritakan ulang yang sudah terjadi. Akibat fisik seperti luka atau lelah tetap harus terasa.
  - Garis besar adegan berikutnya tidak lagi dipotong di 300 karakter (`forgeSource.ts:178`).
  - Beat **tidak** digabung menjadi adegan, karena resume dan `staleBeats` memakai indeks beat.
- **`sceneOverlap`** di `checks.ts`: kemiripan 3-gram ≥0,5 antarblok, ditambah dialog yang identik.
  - Bila terdeteksi setelah Forge, adegan itu di-forge ulang **sekali**.
  - Bila masih ganda, tidak ada yang dihapus otomatis. Penulis diberi catatan berisi kalimat unik di blok itu, karena blok duplikat di ch6 memuat satu-satunya konfrontasi Julian–Sebastian.
- **Kontinuitas.**
  - Review menerima chapter sebelumnya **utuh**. Sekarang dipotong 8.000 karakter (30% awal, 70% akhir), sehingga bagian rusuk retak dan monster terbelah dua di ch5 ikut terbuang (`context.ts:284-287`).
  - Memori menulis fakta `[KONDISI]` (luka, senjata) dan `[POSISI]`, dan keduanya dikirim ke Forge.
- **Prompt usulan** wajib memuat baris `BERUBAH:`, yaitu apa yang berbeda di akhir chapter dibanding awalnya.
- **Prompt Forge anti-klise.**
  - Contoh yang ikut tersalin dibuang: "knuckles white", "heart hammering", "bile", "three seconds", "rust smell of the cars".
  - Tambah aturan kosakata POV abad pertengahan: tanpa "concrete" atau "foam".
  - "Blasphemous" maksimal 2× per chapter.
- **Penghitung frekuensi** di `checks.ts`: kata atau frasa yang muncul ≥4× per chapter, misalnya jagged, rasp, vibrat-, "like a". Hanya ditampilkan sebagai catatan gaya opsional, tidak pernah direvisi otomatis.

**Selesai bila:**
- `sceneOverlap` menandai blok duplikat di ch6 versi sebelum revisi, dan memberi 0 tanda di ch1–5.
- Uji nyata (lihat keputusan user no. 2): menghasilkan ulang ch6 tidak memunculkan adegan ganda, dan rusuk Julian disebut.

## Tugas 4 — Buku nama per POV (M) · pemeriksa: writer + editor

Pemeriksa berbasis teks gagal ke dua arah:
- Aturan "nama belum ada di chapter sebelumnya" meloloskan Kael di ch6, karena ch3 memakai semua nama lewat POV masing-masing.
- Aturan "dikenal setelah diucapkan tokoh lain" menghasilkan ±18 tanda palsu di ch3.

Jalan keluarnya adalah **buku nama**:
- Memori chapter menulis fakta `[PENGETAHUAN] <POV> tahu: Kael, …`. Status "dikenal" ditambah secara deterministik bila sebuah nama diucapkan di dialog atau diperkenalkan.
- Tiap tokoh punya **satu label tetap** sebelum namanya dikenal, misalnya "the knight". Label dikonfirmasi penulis di Lore dan dipakai paling banyak ±4×, setelah itu pakai he/she. Ini supaya tidak kaku seperti "the robed youth" ×16 di ch5.
- Usulan AI tidak boleh lagi menulis "(Nama)" untuk tokoh yang belum dikenal POV. Sebagai gantinya ada beat `PERKENALAN:` dengan suara khas tiap tokoh. Ini obat utamanya: begitu nama diucapkan di halaman, bocor POV hilang dengan sendirinya.
- **Pemeriksa nama** di `checks.ts` hanya memberi peringatan lunak, berupa satu catatan per nama untuk seluruh chapter, misalnya "Sebastian 6× · P12, P30, …".
  - Ada chip "Sudah dikenal" sekali tap, yang disimpan sebagai fakta `[PENGETAHUAN]` tanpa kolom baru.
  - Nama tidak pernah diganti otomatis secara deterministik.

**Selesai bila:** ch1–5 menghasilkan 0 tanda bila buku nama diisi sesuai naskah, dan ch6 menandai Kael, Sebastian, Lyra, Elara, Shadeborn, dan Clarity.

## Tugas 5 — Kartu "Yang perlu kamu cek" dan revisi patch berpagar (M–L) · pemeriksa: designer + editor + qa

- **Kartu di Review Kamu** menggantikan banner merah. Isinya:
  - hasil `checks.ts`;
  - catatan AI yang tidak ikut revisi otomatis;
  - catatan yang sudah direvisi tapi kutipannya masih ada.

  Tiap item punya tombol **[Lompat]** ke paragraf, [Perbaiki dengan AI], dan [Abaikan]. Di HP ada bar bawah "‹ 1/3 ›". Status "Diterapkan ✓" hanya diberikan bila pemeriksaan ulang lolos.
- **Revisi patch.** Revisi terarah mengembalikan JSON `{edits:[{paragraph, anchor, replacement}]}`, lalu kode yang menerapkannya. Pagarnya:
  - `anchor` berisi 8 kata pertama paragraf asli. Bila ada yang tidak cocok, seluruh patch ditolak.
  - AI tidak boleh menghapus paragraf.
  - Untuk catatan yang berlaku seluruh chapter (LANGUAGE, nama), edit di luar daftar paragraf dari pemeriksa ditolak.

  Keuntungannya: output token turun besar (perkiraan ±80%, belum diukur), dan paragraf yang tidak disentuh tetap utuh.
- **Setelah revisi** `checks.ts` dijalankan ulang. Bila masih gagal, ada **maksimal 1 revisi tambahan** khusus untuk butir yang gagal, jadi total paling banyak 2 Revisi AI. Bila tetap gagal, Autopilot berhenti dan menampilkan kartu.

**Selesai bila:**
- Ada unit test penerapan patch: anchor cocok, anchor tidak cocok, dan percobaan hapus.
- Uji nyata: ch6 yang dibuat ulang sampai di Review Kamu tanpa bahasa campur, dengan sisa masalah yang terdaftar dan bisa dilompati.

---

## Ditolak atau ditunda

| Usulan | Keputusan | Alasan |
|---|---|---|
| Hapus blok duplikat otomatis tanpa AI (dev) | Ditolak | Blok ch6 memuat satu-satunya konfrontasi Julian–Sebastian |
| Ganti nama → label secara deterministik (qa/dev) | Ditolak | Merusak posesif dan dialog, dan hasilnya kaku seperti ch5 |
| Revisi "fix every occurrence" bebas (writer) | Diubah | Hanya untuk paragraf yang didaftar pemeriksa (tugas 5) |
| Gabung beat jadi 2–3 adegan (writer) | Ditunda | Resume dan `staleBeats` memakai indeks beat; `[CONTINUE FROM]` dicoba dulu |
| Autopilot di server (`after()`, tabel `AiJob`) | Ditunda | Butuh tabel baru (izin skema), sulit dites, dan cron Hobby hanya 1×/hari |
| Cek kesehatan Gemini sebelum Autopilot; "Pakai & bersihkan" lewat AI | Ditolak | Menambah panggilan Gemini; `classifyAIError` dan perbaikan prompt sudah cukup |
| Forge ulang karena bahasa Indonesia | Diubah | Diganti catatan LANGUAGE dan revisi patch; forge ulang hanya untuk adegan ganda |
| `thinkingConfig` untuk mempercepat Review | Ditunda | Tunggu data durasi (tugas 1); hanya dipakai bila temuan kontinuitas ch6 tidak turun |
| Gerbang keras untuk nama dan duplikat | Ditolak | Di HP bisa jadi 21 tap; cukup peringatan lunak di kartu |

## Keputusan yang perlu dari kamu

1. **Gerbang keras hanya untuk bahasa non-Inggris.** Tim sepakat begitu. Nama dan duplikat cukup peringatan.
2. **Izin uji nyata dengan kuota Gemini.** Tugas 3 dan 5 perlu menghasilkan ulang ch6 sekitar 2–3 kali untuk membuktikan hasilnya (±9 menit dan beberapa puluh ribu token per kali).
3. **Nasib Chapter 6 yang sekarang:** dibiarkan sebagai pembanding, lalu dibuat ulang dengan sistem baru setelah Upgrade 4.
4. **Label tetap tiap tokoh** (tugas 4) akan diusulkan AI, lalu kamu konfirmasi sekali di Lore.
5. **Asal kebocoran API key** perlu kamu cek sendiri, misalnya pernah ditempel di chat, screenshot, atau repo lain. Kodenya bersih: key tidak pernah ada di riwayat GitHub.
