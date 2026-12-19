# 10 — Writer: kenapa Chapter 6 jadi begitu, dan 5 usulan

Semua usulan **belum diuji**. Kode diserahkan ke `developer`.

---

## 1. Buku nama per POV + momen perkenalan (dampak terbesar)

**Masalah.** Sistem tidak tahu siapa yang sudah dikenal Julian. Pembaca tahu kelima nama dari ch3 (prolog multi-POV, mis. "Kael Sterling plummeted into a lightless, roaring grey", ch1-5.txt:351), Julian tidak. Akibatnya dua arah salah:
- ch5 menghindari nama dengan label yang terus berganti: "the youth in the ragged brown surplice" (ch1-5.txt:581), "the robed youth" (:593), "the silver-haired girl" (:587), "the girl in the black brocade gown" (:595), padahal :591 bilang *velvet*. Pembaca harus menebak siapa yang dimaksud. Inilah sumber rasa kaku, bukan karena tokohnya tanpa nama.
- ch6 membocorkan nama karena usulan menulis "gadis bergaun beludru (Lyra)" (uji-nyata.md langkah 2), lalu Forge menyalin: "Kael didn't flinch. The blond youth…" (ch6.txt:19). Hasil akhir masih memuat Kael 9×, Sebastian 6×.
- Tujuan sub-arc sendiri meminta "introduce themselves" (`src/lib/story/seed-data.ts:231`), tetapi tidak ada prompt yang menyuruh perkenalan terjadi. Tokoh bisa tanpa nama selamanya.

**Solusi.** (a) Memori chapter selalu mencatat buku nama. Tambahkan ke `MEMORY_SYSTEM_PROMPT` (prompts.ts:99–108):
```
Always include exactly one fact per POV character in this form:
"[PENGETAHUAN] Nama yang sudah didengar Julian: (none). Belum: si ksatria = Kael, si pendeta = Sebastian, si bisu = Lyra, gadis bertudung = Elara."
Keep each label short, fixed and in the POV's own vocabulary. Never change a label once used.
```
(b) Forge menerima peta label itu (tambahkan ke aturan 21, prompts.ts:33):
```
NAMES: Use the fixed label from the name ledger ("the knight", "the priest", "the mute girl", "the hooded girl") until the name is spoken aloud on the page. One label per character for the whole chapter; never rotate descriptions. After the first label in a paragraph, prefer "he"/"she".
```
(c) Usulan boleh, bahkan didorong, membuat momen perkenalan. Ganti prompts.ts:124:
```
Refer to unnamed characters by their ledger label only; never add the real name in brackets. If the sub-arc goal includes introductions, one beat must be the moment a name lands, forced by the scene and in that character's voice: the knight gives his full name like an oath mid-fight; the mute girl places her name inside the POV's head, formal and a little superior; the priest refuses, then someone else throws his name at him; the hooded girl gives only a first name, guarded. Mark it as: PERKENALAN: <label> = <Name>.
```
Contoh: *"Kael. Kael Sterling." He didn't take his eyes off the thing. "If I fall, someone should know it."*

**Efisiensi:** hilang 2 catatan "Penting" per chapter dan pencarian nama manual. Developer bisa menambah pemindai tanpa AI: nama di luar buku nama → tandai semua kemunculannya. **Kualitas:** pembaca tidak bingung siapa yang mana; perkenalan jadi adegan karakter. **Risiko:** buku nama salah bila memori salah; penulis mengonfirmasinya di langkah Final (konfirmasi fakta sudah ada).

## 2. Satu bahasa di output Forge (dialog dan judul)

**Masalah.** Prompt sendiri yang mengundang bahasa Indonesia. SUGGEST: "a short dialogue line… (Indonesian is fine; the author translates later)" (prompts.ts:130), padahal yang menerjemahkan adalah Forge. Header OUTLINE (gemini-server.ts:183) tidak menyebut bahasa sama sekali, jadi Forge menyalin dialog beat apa adanya: "Lantai ini akan segera penuh dengan kotoran hitam itu, Hunter," (ch6.txt:121). Judul usulan berbahasa Indonesia (prompts.ts:119) langsung menjadi judul chapter (ChapterWorkspace.tsx:320–322).

**Solusi.** SUGGEST, ganti kalimat dalam kurung di :130 menjadi:
```
…a short dialogue line in the character's voice, written in ENGLISH inside quotes (it goes into the prose almost as is). Beats stay in Indonesian; dialogue does not.
```
Tambahkan field `"chapterTitle"`: *"an English chapter title, 1–4 words, in the style of 'The Glitch', 'Standoff'"*. `applySuggestion` memakai field itu, bukan `title`. Tambahkan ke header OUTLINE dan DETAIL:
```
The outline may be in Indonesian. Every word you output, including dialogue, is English. Translate Indonesian dialogue; never copy it.
```
Developer: deteksi kata Indonesia umum (yang, akan, itu, kau, sebaiknya) di hasil Forge, lalu Forge ulang adegan itu sekali.

**Efisiensi:** catatan "Gaya bahasa" hilang, dan tidak ada lagi penerjemahan manual di HP. **Kualitas:** dialog usulan yang sudah berbahasa Inggris lebih setia pada suara tokoh. **Risiko:** penulis yang merencanakan dalam bahasa Indonesia melihat dialog Inggris di beat. Ini bisa diterima karena dialog adalah bahan prosa.

## 3. Adegan menyambung, bukan mulai ulang

**Masalah.** Usulan memecah chapter menjadi 6 beat mikro, dan setiap beat menjadi satu panggilan Forge dengan perintah "Build a complete scene" (gemini-server.ts:183). Setiap panggilan membuka adegan baru dengan establishing shot. Buktinya:
- Regenerasi monster ditulis dua kali: "the last of the black smoke solidified into a jagged, obsidian hide" (ch6.txt:37), lalu "The oily black smoke had finished its work" (:41). Keduanya juga mengulang akhir ch5 (ch1-5.txt:699–705).
- Julian masuk gerbong lagi di :113 setelah sudah masuk di :77. Interior gerbong dideskripsikan dua kali (:77 dan :111).
- Sebelum revisi, P67–P83 adalah duplikat penuh.

Konteks sebelumnya hanya ditandai "DO NOT REWRITE" (gemini-server.ts:269). Tidak ada titik sambung yang tegas.

**Solusi.** (a) SUGGEST: *"3-6 beats, grouped into 2-3 scenes; a scene changes only when place or time jumps."* Forge berjalan per adegan, bukan per beat. (b) Untuk adegan ke-2 dan seterusnya, tambahkan ke `positionBlock`:
```
[CONTINUE FROM]: «<last sentence of the previous scene>»
Your first sentence happens right AFTER that sentence. Do not re-describe the place, the creature, any injury or any action already in the context. Nobody enters a place they are already in.
```
**Efisiensi:** Forge 3 panggilan, bukan 6 (Autopilot lebih singkat), dan Review tidak lagi memakai catatan untuk duplikat. **Kualitas:** ritme chapter mengalir. Rekap adalah tanda paling jelas tulisan AI bagi pembaca Webnovel. **Risiko:** adegan yang lebih panjang lebih mungkin melampaui target kata. Batas `[LENGTH]` tetap berlaku.

## 4. Buang contoh di prompt Forge yang ditiru mentah

**Masalah.** Gaya "AI" di ch6 sebagian besar berasal dari contoh di prompt kita sendiri:
- Aturan 18 (prompts.ts:30) memberi daftar "heart hammering… bile rising… knuckles turning bone-white". Di ch6 muncul knuckles-white 4×, heart hammering 2×, bile 2× (mis. ch6.txt:65, :101).
- Aturan 14 (:26) memberi contoh "I have exactly three seconds before it sees me". Hasilnya: "I have exactly five seconds before it realizes we're still breathing" (ch6.txt:35).
- Aturan 1 (:7) menulis "the rust smell of the cars". Larangan anakronisme hanya ada di prompt revisi (:62), tidak di Forge, sehingga muncul "cracked concrete" 4× dan "decaying foam" (:3, :63). Bandingkan dengan ch4 buatan penulis: "a vast, seamless expanse of porous black stone" (ch1-5.txt:438).
- Pola "didn't just X; it Y" muncul 3× (:79, :107, :165).
**Solusi.** Ganti contoh positif dengan larangan pola:
```
18. Show fear through ONE fresh, scene-specific physical detail (what the ribs, the hands, the breath do here). Banned stock tells: knuckles turning white, heart hammering, bile rising, teeth aching, felt in his marrow. Each at most once per chapter, ideally never.
14. Inner thoughts: short, cold, in the POV's own words. Never reuse wording from these instructions.
22. BANNED SHAPES: "X didn't just A; it B", "It wasn't A. It was B.", one-line aphorisms after action, stacked similes for the same person (one image per character per chapter). A signature word (e.g. "Blasphemous") at most twice per chapter.
23. POV VOCABULARY: the POV is medieval. Relics are described as he would see them ("porous black stone", "iron carriage with no place for horses"), never concrete, foam, paint colours by modern name, car, bus. Never name a power the POV has not named himself (no "Clarity").
```
Ubah "rust smell of the cars" menjadi "rust smell of the iron carriages".

**Efisiensi:** slot PROSE di Review terpakai untuk masalah nyata. **Kualitas:** dampak terbesar untuk "pembaca mau bayar"; klise berulang membuat pembaca berhenti. **Risiko:** larangan terlalu panjang membuat prosa kaku; batasi pada pola yang terbukti muncul.

## 5. Catatan pola diperbaiki di seluruh chapter

**Masalah.** Revisi otomatis hanya mengubah paragraf yang dikutip: "Fix ONLY the passages… explicitly mentioned" (prompts.ts:175). Review membuat satu catatan per paragraf (P4, P10), jadi 22 kemunculan nama lain tidak tersentuh. Dialog Indonesia diberi severity "Sedang" sehingga tidak ikut revisi otomatis (uji-nyata.md langkah 6).

**Solusi.** Tambahkan ke REVIEW (prompts.ts:84):
```
For POV_LEAK names/terms and for any non-English text, write ONE note for the whole chapter (paragraph null), list every paragraph it occurs in, and set severity high. Non-English text is always high.
```
Dan ke TARGETED_REVISION:
```
If a note describes a pattern (a name, a term, a language), fix EVERY occurrence in the chapter, not only the quoted one.
```
**Efisiensi:** satu putaran revisi cukup, tanpa perlu cek manual. **Kualitas:** konsisten dari awal sampai akhir. **Risiko:** revisi lebih luas sedikit lebih mungkin mengubah kalimat lain. Pemindai nama dari usulan 1 bisa memverifikasi hasilnya tanpa AI.
