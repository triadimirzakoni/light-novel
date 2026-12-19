# 10 — Designer: setelah Autopilot, penulis tahu apa yang harus dicek

Fokus: penulis memakai HP (375 px). Sumber: `uji-nyata.md` + kode di `src/components/workspace/`. Belum diuji di browser; semua masih usulan.

Alur sekarang setelah Autopilot: banner merah generik → editor 2.328 kata tanpa penanda → penulis harus membuka tab Review AI (yang berlabel "perlu diulang") untuk tahu masalahnya, lalu mencari "Paragraf 60" sendiri dengan menggulir. Di HP itu ±10–15 menit membaca tanpa arah.

---

## 1. Kartu "Yang perlu kamu cek" + lompat ke paragraf (dampak terbesar)

**Masalah + bukti**
- Banner hanya berisi jumlah dan kalimat umum, tanpa daftar masalah (`AutopilotPanel.tsx:216-218`, tampil di `AuthorStep.tsx:46-56`).
- Log Autopilot, termasuk "catatan gaya disisakan untuk kamu", hilang karena panel tidak dirender lagi di tab Review Kamu (`ChapterWorkspace.tsx:464-465`, `480-486`; log di `AutopilotPanel.tsx:212`).
- Catatan PROSE/PACING tidak ikut revisi otomatis (`AutopilotPanel.tsx:204-205`, `types.ts:78`), jadi dialog Indonesia tetap ada tanpa ada yang memberi tahu letaknya.
- "Paragraf N" hanya teks, tidak bisa diklik (`ReviewStep.tsx:252`). Editor tidak punya nomor atau jangkar paragraf (`ProseEditor.tsx:454-459`).

**Solusi.** Kartu di atas editor Review Kamu, menggantikan banner merah:
```
┌ Yang perlu kamu cek (3) ─────────────────┐
│ ● Bahasa campur · P60          [Lompat]  │
│   "Lantai ini akan segera penuh…"        │
│   [Perbaiki dengan AI]  [Abaikan]        │
│ ● Bocor POV · "Sebastian" 6×   [Lompat]  │
│   P12, P18, P33 …                        │
│ ○ Diperbaiki AI: duplikat P67–83 ✓       │
│ ▸ 1 catatan gaya (opsional)              │
└──────────────────────────────────────────┘
```
- Sumbernya tiga: catatan yang tidak ikut revisi otomatis, catatan yang direvisi tetapi masih cocok dengan teks baru (kutipan masih ada), dan **cek cepat lokal tanpa AI** sesudah revisi: nama yang belum dikenal POV dan kalimat Indonesia di dalam tanda kutip (heuristik kata "yang/kau/akan/sebaiknya"). Sumber daftar nama ditentukan developer/lore-keeper.
- Tombol **Lompat** menggulir editor ke paragraf yang cocok dengan kutipannya (bukan nomornya, karena nomor bergeser setelah diedit), lalu menyorotnya selama 2 detik. Di HP muncul bar bawah: `‹  Masalah 1/3  ›   Selesai ✓`.
- **Perbaiki dengan AI** memakai `CommentPanel` dengan isi catatan itu, terbatas pada paragraf tersebut. "Batalkan" tetap tersedia.
- Bila semua sudah selesai: `Tidak ada yang tersisa. Lanjut ke Final →`.

**Efisiensi:** penulis langsung menuju 2–3 titik, tidak perlu membaca semuanya untuk berburu; perkiraan 10–15 menit jadi 2–4 menit. **Kualitas:** bahasa campur dan bocor nama tidak lolos tanpa terlihat; tujuan brief ("tahu persis kapan turun tangan") terpenuhi. **Risiko:** heuristik bahasa bisa salah tangkap (nama tempat, sihir), jadi beri tombol "Abaikan". Pencocokan kutipan bisa gagal setelah paragraf diedit berat; bila begitu, tampilkan "letak tidak ditemukan".

## 2. Autopilot tetap jalan dan terlihat di HP

**Masalah + bukti**
- Perlindungan hanya `beforeunload` (`ChapterWorkspace.tsx:191-199`). Saat layar mati atau browser masuk latar, browser HP membekukan JS dan stream fetch bisa putus. Autopilot tidak tahu dan tidak melanjutkan sendiri.
- Review AI berupa satu permintaan non-stream ±4 menit dengan tanda "Review AI…" saja (`AutopilotPanel.tsx:176-178`, `api-client.ts:49-68`).
- Semua tab dikunci selama berjalan (`ChapterWorkspace.tsx:401`), jadi penulis tidak bisa membaca adegan yang sudah selesai sambil menunggu.

**Solusi (bertahap, tanpa layanan baru)**
1. **Jaga layar menyala:** `navigator.wakeLock.request("screen")` selama Autopilot berjalan, dilepas saat selesai/gagal. Ada teks kecil: `Layar dijaga tetap menyala selama Autopilot.`
2. **Kemajuan yang jujur:** `Review AI · 1:42 berjalan · biasanya 3–5 menit`. Judul tab browser: `(Review 2/3) Chapter 6`. Saat selesai, judul berubah `✓ Siap dicek — Chapter 6` dan HP bergetar (`navigator.vibrate`, bila didukung).
3. **Lanjut setelah terputus:** tandai "run sedang berjalan" di `localStorage`. Saat halaman kembali terlihat (`visibilitychange`) atau dibuka ulang dan run tidak selesai:
   `Autopilot terputus di Review AI (layar mati?). Adegan 1–6 aman tersimpan. [Lanjutkan]`. Ini memakai jalur resume yang sudah ada (`AutopilotPanel.tsx:86-93`).
4. **Baca sambil menunggu:** tab Forge bisa dibuka dalam mode baca saja selama Review/Revisi berjalan.
5. Jangka panjang (perlu architect dan izin skema): jalankan Autopilot di server sebagai job, lalu web cukup menampilkan statusnya. Ini satu-satunya cara agar benar-benar jalan dengan layar mati.

**Efisiensi:** penulis tidak lagi menjaga tab 9 menit; waktu tunggu bisa dipakai membaca adegan awal. **Kualitas:** netral, mungkin naik karena adegan dibaca lebih awal. **Risiko:** Wake Lock menguras baterai, dan iOS < 16.4 tidak mendukungnya (fallback: teks "Jangan kunci layar"). Lanjut otomatis tidak boleh memanggil AI dua kali untuk langkah yang sudah tersimpan.

## 3. Error yang bisa ditindaklanjuti

**Masalah + bukti.** Semua kegagalan diringkas jadi "Cek koneksi" (`api-client.ts:31`, `gemini-server.ts:274,297,328`, `SuggestPanel.tsx:23`). Key yang diblokir karena bocor hanya terlihat di log Vercel (`uji-nyata.md` langkah 1).

**Solusi.** Server mengirim kode singkat (`KEY_INVALID`, `QUOTA`, `TIMEOUT`, `NETWORK`, `BLOCKED`). UI memetakannya ke pesan + tindakan:
```
✕ API key Gemini ditolak (dilaporkan bocor).
  Buat key baru di AI Studio, ganti GEMINI_API_KEY di Vercel, lalu redeploy.
  [Salin detail error]
```
- `QUOTA`: "Kuota Gemini habis. Coba lagi sekitar pukul 15.00 atau besok." + [Coba lagi]
- `TIMEOUT`: "AI terlalu lama menjawab (5 menit). Hasil sebelumnya aman." + [Coba lagi]
- Sebelum Autopilot mulai: cek kesehatan 1 detik; bila key mati, jangan mulai dan tampilkan pesan di atas.

**Efisiensi:** dari "buka log Vercel di laptop" menjadi satu kalimat di HP. **Kualitas:** tidak langsung. **Risiko:** pesan mentah jangan sampai memuat isi key atau prompt; tampilkan kodenya saja.

## 4. Stepper dan status yang tidak saling bertentangan

**Masalah + bukti**
- Tab Review AI ditandai "Perlu diulang" tepat setelah Revisi AI. Kondisi `!after(step, "AI_REVISED")` masih benar saat step = AI_REVISED (`ChapterWorkspace.tsx:155`, tooltip `403`). Revisi memang mengubah kutipan, jadi ini selalu terjadi.
- Catatan yang sudah diterapkan tetap tercentang ("4 dari 4 dipilih"), karena `selected` tidak pernah direset (`ReviewStep.tsx:220`, `241-246`).
- "Status: Direvisi AI" (`ChapterWorkspace.tsx:439`) bertentangan dengan tab aktif Review Kamu.

**Solusi**
- Tanda basi hanya muncul bila **penulis** mengubah teks sesudah review (bandingkan dengan snapshot AI_REVISED, bukan dengan kutipan). Label: `Teks berubah sejak review · Review ulang?`
- Setiap catatan mendapat status: `Diterapkan ✓` (abu-abu, tidak tercentang), `Tersisa`, `Diabaikan`. Ringkasannya: `2 diterapkan · 1 tersisa · 1 diabaikan`.
- Ganti baris status dengan satu kalimat posisi: `Kamu di: Review Kamu · AI sudah merevisi 1×`.

**Efisiensi:** tidak ada lagi klik ke tab yang salah atau review ulang 4 menit yang sia-sia. **Kualitas:** catatan yang sudah diterapkan tidak terkirim lagi ke revisi berikutnya. **Risiko:** perlu menyimpan status catatan (cukup di JSON review yang sudah ada; pastikan tidak perlu kolom baru).

## 5. Rencana: tidak ada keputusan diam-diam

**Masalah + bukti**
- Judul chapter diganti otomatis dengan judul usulan berbahasa Indonesia (`ChapterWorkspace.tsx:319-323`).
- Kartu usulan tidak memberi peringatan bahwa beat memuat nama yang belum dikenal POV atau dialog Indonesia, padahal beat itu disalin mentah ke adegan (`SuggestPanel.tsx:59-80`, `ChapterWorkspace.tsx:312-316`).

**Solusi**
- Judul jangan diganti otomatis. Setelah usulan dipakai, tampilkan chip: `Judul usulan: "Chapter 6: Iron Walls and Black Blood" [Pakai] [Biarkan]`, mengikuti format `Chapter N: …` seperti chapter lain.
- Kartu usulan diberi chip cek cepat (pengecek lokal yang sama dengan usulan 1): `⚠ Nama belum dikenal Julian: Lyra, Sebastian` · `⚠ Dialog bukan bahasa Inggris`. Tombolnya menjadi `Pakai & bersihkan` (AI menulis ulang beat) atau `Pakai apa adanya`.

**Efisiensi:** masalah dicegah sebelum Forge, bukan dibereskan setelah 9 menit. **Kualitas:** sumber bocor POV dan bahasa campur dihentikan di hulu. **Risiko:** satu tap tambahan; chip bisa salah tangkap seperti di usulan 1.
