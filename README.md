# Director's Forge

Meja kerja menulis light novel: draf kasar (Indonesia/Inggris) diubah AI (Gemini) menjadi prosa novel Inggris, dicek konsistensi lore-nya, lalu direvisi.

## Struktur cerita

```
Project (novel) -> Arc -> Sub-arc -> Chapter -> Beat (adegan)
```

- **Lore** (dunia, sistem kekuatan, tokoh, NPC, urutan rahasia) disimpan di database. Isi awalnya dari papan tulis master plan di Canva: `src/lib/story/seed-data.ts`.
- **Posisi cerita dihitung otomatis** dari chapter yang sudah `FINAL`: tahap kekuatan tiap tokoh dan rahasia yang sudah terbuka diambil dari `StateChange` di chapter-chapter sebelumnya. AI hanya diberi kekuatan dan rahasia yang memang sudah boleh muncul.
- **Memori chapter** (`ChapterMemory`): ringkasan dan fakta kontinuitas tiap chapter final, dipakai sebagai konteks chapter berikutnya.

## Environment

Salin `.env.example`. Variabel yang dibutuhkan:

| Nama | Isi |
|---|---|
| `DATABASE_URL` | URL Postgres |
| `GEMINI_API_KEY` | API key Gemini (server saja, **tanpa** `NEXT_PUBLIC_`) |
| `APP_PASSWORD` | password untuk masuk ke web |
| `AUTH_SECRET` | string acak minimal 16 karakter |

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
   npm run db:seed   # mengisi lore awal; aman diulang, tidak menimpa data yang sudah ada
   ```
3. Deploy seperti biasa.
