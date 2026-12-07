# Director's Forge

Meja kerja menulis light novel: rencana chapter (Indonesia/Inggris) diubah AI (Gemini) menjadi prosa novel Inggris, direview AI, direvisi, lalu kamu review dan finalkan.

## Struktur cerita

```
Project (novel) -> Arc -> Sub-arc -> Chapter -> Adegan (beat)
```

- **Halaman `/lore`** (master plan): arc dan sub-arc, lore dunia, tokoh (kemampuan per tahap), dan rahasia (urutannya = rencana kapan terbuka ke pembaca). Semua yang diubah di sini langsung dipakai AI di chapter berikutnya.
- **Arc Planner** (di `/lore`, tiap arc): AI mengusulkan sub-arc dari ringkasan dan rencana arc, arc sebelumnya, tokoh, dan urutan rahasia. Kamu pilih mana yang dipakai.
- **Posisi cerita dihitung otomatis** dari chapter yang sudah `FINAL`: tahap kekuatan tiap tokoh dan rahasia yang sudah terbuka diambil dari catatan Final chapter-chapter sebelumnya. AI penulis hanya diberi kekuatan dan informasi yang memang sudah boleh muncul.
- **Memori chapter**: saat chapter difinalkan, AI membuat ringkasan dan fakta kontinuitas. Bisa diedit atau dibuat ulang di tab Final. Chapter berikutnya membacanya.

## Alur satu chapter

1. **Rencana**: pecah chapter jadi adegan. Tiap adegan boleh *detail* (kata per kata), *garis besar*, atau *dari usulan AI* (tombol "Minta usulan AI" memberi 3 pilihan alur).
2. **Forge**: AI mengembangkan tiap adegan jadi prosa.
3. **Review AI**: catatan per paragraf (lore, batas tahap, karakter, spoiler, kontinuitas, tempo, gaya).
4. **Revisi AI**: AI merevisi berdasarkan catatan yang kamu pilih.
5. **Review kamu**: edit langsung.
6. **Final**: catat tahap yang naik, rahasia yang terbuka, dan catatan kontinuitas; memori chapter dibuat otomatis.

## Environment

Salin `.env.example`. Variabel yang dibutuhkan:

| Nama | Isi |
|---|---|
| `DATABASE_URL` | URL Postgres |
| `GEMINI_API_KEY` | API key Gemini (server saja, **tanpa** `NEXT_PUBLIC_`) |
| `APP_PASSWORD` | password untuk masuk ke web |
| `AUTH_SECRET` | string acak minimal 16 karakter |
| `AI_FAKE` | opsional, hanya lokal: `1` = AI tiruan untuk menguji tampilan tanpa kuota Gemini (tidak aktif di production) |

## Menjalankan lokal

```bash
npm install
npx prisma dev --name light-novel --detach   # Postgres lokal; salin URL-nya ke .env sebagai DATABASE_URL
npm run db:push
npm run db:seed
npm run dev
```

## Deploy (Vercel) setelah skema berubah

1. Isi environment variables di Vercel (lihat tabel di atas).
2. Dari laptop, dengan `DATABASE_URL` mengarah ke database production:
   ```bash
   npm run db:push   # menambah tabel/kolom baru; data lama tidak dihapus
   npm run db:seed   # mengisi lore awal sekali; bila proyek sudah punya arc, lore dilewati
   ```
3. Deploy seperti biasa.

Setelah seed pertama, lore diedit lewat `/lore`. Menjalankan seed lagi tidak menimpa atau menghidupkan lagi lore yang sudah kamu ubah atau hapus.
