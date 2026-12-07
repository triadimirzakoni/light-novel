// src/lib/ai/lore.ts
// Sumber lore untuk AI. Disusun dari papan tulis master plan di Canva.
// Hanya dibaca di server (route handler AI), tidak dikirim ke browser.
//
// CARA PAKAI: saat cerita maju, ubah STORY_STATE di bawah.
// AI hanya diberi kekuatan sampai tahap yang aktif dan rahasia yang sudah dibuka,
// jadi kekuatan atau rahasia arc berikutnya tidak bocor ke bab awal.

// ============================================================
// 1. POSISI CERITA SAAT INI (ubah di sini)
// ============================================================

export const STAGES = ["Seeker", "Shallow", "Deep", "Abyssal", "Eternal"] as const;
export type Stage = (typeof STAGES)[number];

export const STORY_STATE = {
  /** Nomor arc yang sedang ditulis (lihat ARCS, mulai dari 1). */
  currentArc: 1,
  /** Tahap kekuatan para tokoh utama saat ini. */
  currentStage: "Seeker" as Stage,
  /** Berapa butir INFORMATION_REVEALS yang sudah diketahui pembaca/tokoh. */
  revealsUnlocked: 1,
};

// ============================================================
// 2. DUNIA
// ============================================================

const WORLD = `
=== WORLD (what is physically true) ===
- The setting is a medieval-level civilization built on top of the ruins of an "old world" that strongly resembles modern Earth (rusted cars, buses, steel cables, concrete). Characters do NOT have modern vocabulary: they see these relics as strange iron carriages, stone bones of a dead age, etc.
- Dreams are a second, real arena. In the dream, people can wield Resonance (superpowers). Some people can also use it in the waking world.
- Shadeborn: monsters that hunt in dream-spaces (and, later, leak into the waking world). Wraiths: flying shadow predators seen above the fog.
- Fragments: pockets of reality with their own will. A Fragment can pull people into a Trial (e.g. a "Will Fragment").
- Realms: Consensus Layer (stable waking world), The Veil (fog-filled shadow mirror full of Shadeborn), Echoes (pocket dimension / trial of a Fragment), The Gazebo (secret meeting place inside the dream), the Verdant Veil (hidden place within The Veil, home of the Hermit's School).
- Reality Correction: when ordinary people witness Resonance or monsters, the world tries to edit their memory to keep itself stable.

=== THE COST ===
- Resonance is paid with sanity and self. Overusing it, forcing one's will on reality, or acting against one's own nature makes the body start "Dissolving / Melting".
- Dissolving can be pulled back only barely (e.g. Elara anchoring someone's mind). It is always physical and horrifying: limbs blurring, edges of the body fraying like smoke, memory gaps.
- Loot: when a Shadeborn dies, its consciousness/trauma passes to the killer or leaves an Echo Shard.

=== GEOGRAPHY ===
- Solvaris Kingdom (royal family of Lyra; ruled by The Queen).
- Aurevia Republic.
- Isle of Calystria (the Island).
- Eryndral Expanse (wilderness); Talmyre region lies on its edge.
- Cities/regions: Valmyr, Caelbornne, Talmyre, Veythall, Drakensport, Lunecourt, Sanctalis, Cindralock, Aurevienne, Mirethos, Veydras, Tharion, Celyros, Dalmora, Zorvain, Kelthar, Osvaren, Falmyre, Ilyros Crest.
- Fragment of Self Reflection (a known location on the map).
`;

// ============================================================
// 3. SISTEM KEKUATAN
// ============================================================

const POWER_SYSTEM = `
=== PROGRESSION LADDER ===
1. Seeker — sub-paths: Scholar, Philosopher, Believer.
2. Dreambound — depths: Shallow -> Deep -> Abyssal -> Eternal.
3. Fragment-bound — 1% to 99%.
4. Awakened — 100%.
(Story stage labels used below: Seeker, Shallow, Deep, Abyssal, Eternal.)

=== RESONANCE CATEGORIES ===
- FORM SHAPERS: bend something physical, internal or external (body strengthening, telekinesis, "anything" creation, matter change).
- MIND WEAVERS: alter minds (mind diving, mind control, telepathy, mind manipulation).
- RULE BREAKERS: bend or defy natural law (rule creation, manipulating natural law).
- SPECIAL: combines categories or is something entirely new.

=== OTHER KNOWN RESONANCES (for NPCs / later arcs) ===
- Absolute Ruler: Laws (your law shapes the world), Edict (your edict is absolute).
- Cartographer of Souls: Puppeteer (control someone like a puppet), Illusionist (trick minds).
- The Burden-Bearer: Empathy (feel what others feel and make others feel it, physical or emotional), Observer (see anyone who is thinking about you, at any distance).
- The Thread Bender: Weave (manipulate probability), Seer (read threads of possibility to predict the most likely future).
`;

// ============================================================
// 4. TOKOH UTAMA
// ============================================================

type Character = {
  name: string;
  profile: string;
  resonance: string;
  abilities: Record<Stage, string>;
};

const CHARACTERS: Character[] = [
  {
    name: "JULIAN VANCE (main POV)",
    profile: `19, hunter from the Talmyre region at the edge of the Eryndral Expanse. Lost his parents at 15; lives alone by hunting.
- Goal: revenge on his parents' murderer; wants strength and control over his own fate.
- Hidden flaw: deep fear of losing the people he cares about, so he gets attached quickly despite his tough exterior.
- Personality: logical, cautious, rebellious, doubtful of everything. Blunt speech; scoffs or curses when frustrated.
- Look: 175 cm, lean, sharp jaw and nose, deep blue eyes under heavy lids, thin lips, messy black hair. Long-sleeved mid-thigh V-neck garment with black trim, wide studded leather belt with brass buckle, dark braies, turnshoes.`,
    resonance: "Bearer of Clarity (Special). Concept: Aware (no illusion or fakery can fool him) and Lucid (he can define his own power).",
    abilities: {
      Seeker: "Aware; Lucid; Hunter (high instinct, composure, sharp thinking, above-average strength).",
      Shallow: "+ Survivor (learns anything when desperate, body adapts fast, regenerates faster than normal).",
      Deep: "+ Dreamer (can manipulate physical things inside a dream to some extent).",
      Abyssal: "Dreamer improves (manipulates dream matter to a good extent).",
      Eternal: "(not yet planned)",
    },
  },
  {
    name: "ELARA MOONSONG",
    profile: `18, student of the Hermit's School in the Verdant Veil (hidden within The Veil). Both scholar and fighter.
- Goal: to kill her master, The Hermit (Moonsong) — and she cannot do it alone, which makes her feel powerless.
- Personality: brave and curious, but paranoid and distrustful of everyone; cynical, pessimistic. Speaks formally and constantly mentions her master. Refuses to reveal her power until forced.
- Look: 170 cm, long light-blond hair, diamond face, sky-blue almond eyes, plum lips. Gambeson, hosen, long leather boots, dark green hood with vine embroidery.`,
    resonance: "Warden of Memories (Mind Weaver). Concept: Librarian (dive into minds to read/alter/erase memories) and Recaller (bring an object from memory into physical form; if it is destroyed, the memory of it is lost).",
    abilities: {
      Seeker: "Librarian: READ memories only. Recaller: objects up to 50 cm, non-mythical.",
      Shallow: "Librarian: read or ALTER memories. Recaller: up to 5 m.",
      Deep: "Librarian: read, alter or ERASE memories. Recaller: up to 20 m.",
      Abyssal: "Recaller: up to 100 m (non-mythical).",
      Eternal: "(not yet planned)",
    },
  },
  {
    name: "LYRA SOLVARIS",
    profile: `16, third princess of Solvaris, raised inside the palace.
- Goal: prove she is a competent, worthy heir.
- Flaw: naive and feels superior to others; knows almost nothing outside palace politics.
- Personality: physically mute. Mature in politics, innocent about everything else. Optimistic, can be arrogant, yet surprisingly open-minded. Very formal.
- Speech: she NEVER speaks aloud; her voice is projected straight into listeners' minds.
- Look: 160 cm, ethereal, shiny silver hair, deep silver eyes, long lashes, oval face, small upturned nose. Black brocade gown with silver embroidery, black coronet and earpiece.`,
    resonance: "Voicewoven Herald (Mind Weaver). Concept: Vocal (everyone can hear her voice without her speaking) and Voicewoven (imitate any sound and inject it into a brain, e.g. a gunshot behind someone, a child crying, maddening noise).",
    abilities: {
      Seeker: "Vocal: range 100 m. Voicewoven: DORMANT (cannot use it).",
      Shallow: "Vocal: 1 km. Voicewoven (Discordance): confuse someone with chaotic voices.",
      Deep: "Vocal: 10 km. Voicewoven: inject any sound into a mind.",
      Abyssal: "Vocal: 100 km.",
      Eternal: "(not yet planned)",
    },
  },
  {
    name: "SEBASTIAN",
    profile: `19, orphan raised by the Halora Church, now living in Veythall. Master strategist.
- Goal: uncover the truth, whatever it is.
- Flaw: strong aversion to risk.
- Personality: calculating YET playful, cunning YET caring. Worldview: "don't care". Sarcastic, rude speech. Habitually answers with "Blasphemous." (ironic given his church upbringing). He talks — dry and cutting — he is NOT a silent type.
- Look: 173 cm, messy brown hair, sharp jaw, Roman nose, dark brown eyes. Brown surplice, barefoot, glass-shard pendant necklace.`,
    resonance: "Eternal Wanderer (Special). Concept: Aetherborne (comfortable in any environment, can fly and breathe underwater, but NOT immune: he does not feel fire's heat, yet his body still burns) and Wander (travel into non-physical places: dreams, minds).",
    abilities: {
      Seeker: "Aetherborne: fly, breathe underwater, not immune. Wander: into dreams; safe range 100 m, or up to 3 km to a person who knowingly accepted his mark. Target must be ASLEEP to be entered (if they wake, the link breaks).",
      Shallow: "Aetherborne: burns less than normal people. Wander: safe 3 km; marked target up to 90 km.",
      Deep: "Aetherborne: barely burns. Wander: safe 90 km; marked up to 300 km; can enter MINDS within 100 m.",
      Abyssal: "Aetherborne: can even enter a volcano (only natural ones, not someone's creation). Wander: mind range 1 km.",
      Eternal: "(not yet planned)",
    },
  },
  {
    name: "KAEL STERLING",
    profile: `20, orphan, knight in training under the Chancellor, based in Caelbornne.
- Goal: save the world.
- Flaw: reckless; charges into danger.
- Personality: idealistic, ambitious, optimistic, sincere and straightforward; normal speech.
- Look: 180 cm, bright messy blond hair, vivid green eyes, sharp jaw, crooked nose. Practical leather armor, boots, gloves, belt, sword.`,
    resonance: "Swordborne Vessel (Form Shaper). Concept: Swordbound (anything can become a sword, anything can become sharp) and Swordsoul (his soul is a sword; attacking his soul is like striking a blade).",
    abilities: {
      Seeker: "Swordbound: create a sword from any material he TOUCHES. Swordsoul: his swords can barely damage souls.",
      Shallow: "Swordbound: create swords from material without touching it. Swordsoul: his swords can damage souls.",
      Deep: "Swordbound: control up to 10 swords without touching them.",
      Abyssal: "Swordbound: control up to 100 swords.",
      Eternal: "(not yet planned)",
    },
  },
];

const NPCS = `
=== KEY NPCs ===
- The Hermit (Moonsong): Elara's master, head of the Hermit's School. Elara wants him dead.
- The Saintess, Halia: figure of the Halora Church.
- The Queen of Solvaris: Lyra's mother/ruler.
- The Chancellor, Alder: Kael's mentor.
- A Faction Leader: heads the shady faction Julian gets entangled with.
`;

// ============================================================
// 5. ARC & PEMBUKAAN RAHASIA
// ============================================================

const ARCS: { title: string; summary: string; outline?: string }[] = [
  {
    title: "Sanctum of Remembrance",
    summary: "Four people are pulled into a trial by a Will Fragment; one went there by himself. Surviving it together makes them close. Ends with a Will Declaration.",
    outline: `Setting: a colossal bridge with no foundations, hanging from the sky by steel cables that vanish into thick fog above. Fog everywhere; ancient abandoned cars and buses scattered as if unused for millennia; black shapes flying above the fog. Below the bridge is only fog — dropped objects make no sound of landing. A bottomless abyss.
Beats:
1. The five wake up in the middle of the bridge. Introductions. They argue what to do and decide the only way is toward the end of the bridge.
2. Elara refuses to reveal her power; Sebastian stays quiet. Then danger: Shadeborn.
3. They barely survive the fight as rain pours. Afterwards Elara helps check everyone's powers.
4. They plan how to cross (fight to be planned).
5. At the end, the bridge is broken — collapsed downward, leaving steel cables swinging in the wind. Epic fight; they want to give up.
6. Julian has an idea: they jump and swing on the cables, evading Shadeborn.
7. Sebastian flies Lyra to the far side, tanking attacks from Wraiths and Shadeborn.
8. By the end Lyra has long been unconscious in the rain. Sebastian pushes his power until he nearly dissolves, but manages to Wander into the dream of Elara (who is being carried by Julian).
9. He nearly dissolves again because Lyra is NOT asleep (she woke in the waking world, adrenaline too high; she considers knocking herself out, doubts it would work, looks out the window and sees Wraiths roaming).
10. Elara, now awake, helps keep Sebastian barely from dissolving.
11. Sebastian regains the link and instantly travels to the other end, then collapses. Lyra and Sebastian are unconscious; Julian and Elara carry them while Kael holds off every attacking Wraith.
12. They reach the end and set foot on ground. Julian collapses. When he wakes, he is no longer on the bridge.`,
  },
  { title: "Revenge", summary: "Julian hunts his parents' murderer and gets entangled with a shady faction." },
  { title: "The Wilderness Exploration", summary: "Exploring the wilds (Eryndral Expanse)." },
  { title: "The Veil Exploration", summary: "Exploring The Veil." },
  { title: "Royal Conflict", summary: "Conflict around the Solvaris royal family." },
  { title: "Island", summary: "The Isle of Calystria." },
  { title: "Hermit Showdown", summary: "Confrontation with The Hermit." },
  { title: "Fragment Hunting", summary: "Hunting Fragments." },
  { title: "The Dreamer", summary: "Confronting the truth of The Dreamer." },
];

/** Urutan informasi yang dibuka ke pembaca (dari papan tulis "INFORMATION REVEAL"). */
const INFORMATION_REVEALS = [
  "Superpowers exist, and you can use them inside dreams.",
  "They can use their powers in the real world too. Are they special? No — it turns out some other people can also use powers in the real world.",
  "The master says this is because the dream world and the real world are starting to integrate — which is why Shadeborn now appear in the real world.",
  "The characters' true backgrounds and goals.",
  "The characters' true names.",
  "The ruins of the old world are similar to Earth.",
  "This world has been a dream from the start.",
  "Fragments exist.",
  "Halora (the church) is actually a Fragment.",
  "The Island is actually a Fragment.",
  "The factions' real goal.",
  "It is just another layer of dream.",
  "They almost wake up The Dreamer, but he falls asleep again.",
];

// ============================================================
// 6. PERAKIT KONTEKS
// ============================================================

export type LoreMode = "prose" | "qc" | "revision";

function characterBlock(c: Character, stage: Stage): string {
  const idx = STAGES.indexOf(stage);
  const unlocked = STAGES.slice(0, idx + 1).map((s) => `  - [${s}] ${c.abilities[s]}`);
  const locked = STAGES.slice(idx + 1).filter((s) => !c.abilities[s].startsWith("(not yet"));
  return [
    `--- ${c.name} ---`,
    c.profile,
    `- Resonance: ${c.resonance}`,
    `- Abilities AVAILABLE NOW (cumulative up to ${stage}):`,
    ...unlocked,
    locked.length
      ? `- NOT AVAILABLE YET (stages ${locked.join(", ")}): anything beyond the list above.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Menyusun konteks lore untuk AI sesuai STORY_STATE.
 * - prose: tanpa daftar rahasia terkunci (supaya tidak bocor ke teks).
 * - qc / revision: ikut daftar rahasia terkunci agar bisa menandai kebocoran.
 */
export function buildLoreContext(mode: LoreMode): string {
  const { currentArc, currentStage, revealsUnlocked } = STORY_STATE;
  const arc = ARCS[currentArc - 1];
  const known = INFORMATION_REVEALS.slice(0, revealsUnlocked);
  const locked = INFORMATION_REVEALS.slice(revealsUnlocked);

  const parts = [
    `=== CURRENT STORY POSITION ===
- Arc ${currentArc}: ${arc.title} — ${arc.summary}
- Main cast power stage: ${currentStage}
- Upcoming arcs (do NOT pull their events forward): ${ARCS.slice(currentArc).map((a) => a.title).join(" -> ") || "none"}`,
    arc.outline ? `=== CURRENT ARC OUTLINE (author's plan) ===\n${arc.outline}` : "",
    WORLD,
    POWER_SYSTEM,
    `=== MAIN CHARACTERS ===\n${CHARACTERS.map((c) => characterBlock(c, currentStage)).join("\n\n")}`,
    NPCS,
    `=== INFORMATION ALREADY REVEALED (may be stated or referenced) ===\n${known.map((r) => `- ${r}`).join("\n") || "- (nothing yet)"}`,
  ];

  if (mode !== "prose" && locked.length) {
    parts.push(
      `=== LOCKED SECRETS (author-only; flag ANY statement or heavy hint of these as a spoiler) ===\n${locked.map((r) => `- ${r}`).join("\n")}`,
    );
  } else if (locked.length) {
    parts.push(
      "=== MYSTERY RULE ===\nThere are deeper truths about the nature of this world that the reader must NOT learn yet. Never explain what the world, the Fragments, the Church or The Dreamer really are. Only describe what the characters physically experience.",
    );
  }

  return parts.filter(Boolean).join("\n");
}
