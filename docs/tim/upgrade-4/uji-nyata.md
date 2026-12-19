# Uji nyata: membuat Chapter 6 lewat web (19 Des 2026, produksi, setelah Upgrade 3)

Dijalankan di https://light-novel-six.vercel.app oleh Claude, lewat Chrome penulis. Hasil di `docs/naskah/ch6.txt`.

## Kronologi
1. **API key Gemini mati.** Semua fitur AI gagal < 1 detik. UI hanya bilang "Usulan AI gagal. Coba lagi." (suggest) dan "Gagal menghubungi The Forge. Cek koneksi atau API Key." (forge). Penyebab asli baru ketahuan dari log Vercel: `[403 Forbidden] Your API key was reported as leaked`. Penulis tidak punya cara melihat penyebab ini dari web. Key sudah diganti penulis.
2. **Rencana:** "Minta usulan AI" tanpa arahan → ±40 detik, 3 usulan. Semua usulan **berbahasa Indonesia** dan menulis nama tokoh dalam kurung, mis. "gadis bergaun beludru (Lyra)", "Si pemuda berjubah (Sebastian)", padahal di chapter 5 Julian belum tahu nama mereka. Dipilih usulan 1 (POV Julian, 6 beat → otomatis jadi 6 adegan "Dari usulan AI").
3. **Judul chapter otomatis diganti** jadi judul usulan berbahasa Indonesia: "Dinding Besi dan Darah Hitam" (novelnya berbahasa Inggris, chapter lain "Chapter 1: The Glitch", dst).
4. **Autopilot** (Forge 6 adegan → Review AI → 1x Revisi AI) total ±9 menit:
   - Forge 6 adegan: ±3,5 menit.
   - Review AI: ±4 menit tanpa tanda kemajuan selain "Review AI…".
   - Revisi AI: ±1,5 menit, "1x putaran, 3 catatan".
   - Selama itu tab harus tetap terbuka.
5. **Catatan Review AI** (4):
   - Kontinuitas, Penting: P67–P83 adalah **duplikat** P52–P66 (Forge menulis adegan masuk gerbong dua kali).
   - Bocor POV, Penting, P4: "Kael", "Shadeborn".
   - Bocor POV, Penting, P10: "Sebastian".
   - Gaya bahasa, Sedang, P60: **dialog berbahasa Indonesia** di prosa Inggris: "Lantai ini akan segera penuh dengan kotoran hitam itu, Hunter," … "Sebaiknya kau cepat." (Forge menyalin dialog dari beat usulan yang berbahasa Indonesia.)
6. **Hasil akhir setelah revisi** (2.328 kata, 91 paragraf):
   - Duplikat hilang.
   - Hanya P4 dan P10 yang dibetulkan. Teks masih memuat "Kael" 9×, "Sebastian" 6×, "Lyra" 2×, "Shadeborn" 7×.
   - **Dialog Indonesia masih ada**, karena catatan "Gaya bahasa/Sedang" tidak ikut revisi otomatis.
   - Banner merah: "Review AI menemukan 3 catatan berat … Periksa naskah dengan teliti".
7. **UI setelah Autopilot:**
   - Tab Review AI berlabel "Perlu diulang: isinya berubah".
   - Status di header "Direvisi AI", padahal tab aktif sudah Review Kamu.
   - Keempat catatan tetap tercentang ("4 dari 4 dipilih"), termasuk yang sudah diterapkan.

## Konteks naskah
- Chapter 1–5: ditulis penulis dengan bantuan AI (`docs/naskah/ch1-5.txt`). Chapter 5 sudah lewat aturan POV Upgrade 2, sehingga nama tokoh diganti "the robed youth", "the armored youth", "the hooded girl", "the girl in the velvet gown" sepanjang chapter.
- Chapter 6: dibuat penuh oleh sistem. Tidak diedit manusia.
