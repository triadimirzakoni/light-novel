// src/lib/story/seed-data.ts
// Isi awal novel, disalin dari papan tulis master plan di Canva.
// Dipakai oleh prisma/seed.ts untuk mengisi database, dan sebagai cadangan
// bila database belum di-seed. Setelah di-seed, sumber utamanya adalah database.
import type { StageKey } from "./stages";

export type SeedLoreSection = { key: string; title: string; content: string };
export type SeedCharacter = {
  key: string;
  name: string;
  profile: string;
  resonance: string;
  startStage: StageKey;
  abilities: Record<StageKey, string>;
};
export type SeedSubArc = { title: string; goal: string };
export type SeedArc = { title: string; summary: string; outline?: string; subArcs: SeedSubArc[] };

export const NOVEL_SEED: {
  slug: string;
  title: string;
  loreSections: SeedLoreSection[];
  characters: SeedCharacter[];
  reveals: string[];
  arcs: SeedArc[];
} = {
  slug: "main",
  title: "Solvaris",

  loreSections: [
    {
      key: "world",
      title: "WORLD (what is physically true)",
      content: `- The setting is a medieval-level civilization built on top of the ruins of an "old world" that strongly resembles modern Earth (rusted cars, buses, steel cables, concrete). Characters do NOT have modern vocabulary: they see these relics as strange iron carriages, stone bones of a dead age, etc.
- Dreams are a second, real arena. In the dream, people can wield Resonance (superpowers). Some people can also use it in the waking world.
- Shadeborn: monsters that hunt in dream-spaces (and, later, leak into the waking world). Wraiths: flying shadow predators seen above the fog.
- Fragments: pockets of reality with their own will. A Fragment can pull people into a Trial (e.g. a "Will Fragment").
- Realms: Consensus Layer (stable waking world), The Veil (fog-filled shadow mirror full of Shadeborn), Echoes (pocket dimension / trial of a Fragment), The Gazebo (secret meeting place inside the dream), the Verdant Veil (hidden place within The Veil, home of the Hermit's School).
- Reality Correction: when ordinary people witness Resonance or monsters, the world tries to edit their memory to keep itself stable.`,
    },
    {
      key: "cost",
      title: "THE COST",
      content: `- Resonance is paid with sanity and self. Overusing it, forcing one's will on reality, or acting against one's own nature makes the body start "Dissolving / Melting".
- Dissolving can be pulled back only barely (e.g. Elara anchoring someone's mind). It is always physical and horrifying: limbs blurring, edges of the body fraying like smoke, memory gaps.
- Loot: when a Shadeborn dies, its consciousness/trauma passes to the killer or leaves an Echo Shard.`,
    },
    {
      key: "geography",
      title: "GEOGRAPHY",
      content: `- Solvaris Kingdom (royal family of Lyra; ruled by The Queen).
- Aurevia Republic.
- Isle of Calystria (the Island).
- Eryndral Expanse (wilderness); Talmyre region lies on its edge.
- Cities/regions: Valmyr, Caelbornne, Talmyre, Veythall, Drakensport, Lunecourt, Sanctalis, Cindralock, Aurevienne, Mirethos, Veydras, Tharion, Celyros, Dalmora, Zorvain, Kelthar, Osvaren, Falmyre, Ilyros Crest.
- Fragment of Self Reflection (a known location on the map).`,
    },
    {
      key: "power_system",
      title: "POWER SYSTEM",
      content: `Progression ladder:
1. Seeker — sub-paths: Scholar, Philosopher, Believer.
2. Dreambound — depths: Shallow -> Deep -> Abyssal -> Eternal.
3. Fragment-bound — 1% to 99%.
4. Awakened — 100%.
(Story stage labels used for characters: Seeker, Shallow, Deep, Abyssal, Eternal.)

Resonance categories:
- FORM SHAPERS: bend something physical, internal or external (body strengthening, telekinesis, "anything" creation, matter change).
- MIND WEAVERS: alter minds (mind diving, mind control, telepathy, mind manipulation).
- RULE BREAKERS: bend or defy natural law (rule creation, manipulating natural law).
- SPECIAL: combines categories or is something entirely new.`,
    },
    {
      key: "other_resonances",
      title: "OTHER KNOWN RESONANCES (NPCs / later arcs)",
      content: `- Absolute Ruler: Laws (your law shapes the world), Edict (your edict is absolute).
- Cartographer of Souls: Puppeteer (control someone like a puppet), Illusionist (trick minds).
- The Burden-Bearer: Empathy (feel what others feel and make others feel it, physical or emotional), Observer (see anyone who is thinking about you, at any distance).
- The Thread Bender: Weave (manipulate probability), Seer (read threads of possibility to predict the most likely future).`,
    },
    {
      key: "npcs",
      title: "KEY NPCs",
      content: `- The Hermit (Moonsong): Elara's master, head of the Hermit's School. Elara wants him dead.
- The Saintess, Halia: figure of the Halora Church.
- The Queen of Solvaris: Lyra's mother/ruler.
- The Chancellor, Alder: Kael's mentor.
- A Faction Leader: heads the shady faction Julian gets entangled with.`,
    },
  ],

  characters: [
    {
      key: "julian",
      name: "JULIAN VANCE (main POV)",
      profile: `19, hunter from the Talmyre region at the edge of the Eryndral Expanse. Lost his parents at 15; lives alone by hunting.
- Goal: revenge on his parents' murderer; wants strength and control over his own fate.
- Hidden flaw: deep fear of losing the people he cares about, so he gets attached quickly despite his tough exterior.
- Personality: logical, cautious, rebellious, doubtful of everything. Blunt speech; scoffs or curses when frustrated.
- Look: 175 cm, lean, sharp jaw and nose, deep blue eyes under heavy lids, thin lips, messy black hair. Long-sleeved mid-thigh V-neck garment with black trim, wide studded leather belt with brass buckle, dark braies, turnshoes.`,
      resonance:
        "Bearer of Clarity (Special). Concept: Aware (no illusion or fakery can fool him) and Lucid (he can define his own power).",
      startStage: "SEEKER",
      abilities: {
        SEEKER: "Aware; Lucid; Hunter (high instinct, composure, sharp thinking, above-average strength).",
        SHALLOW: "+ Survivor (learns anything when desperate, body adapts fast, regenerates faster than normal).",
        DEEP: "+ Dreamer (can manipulate physical things inside a dream to some extent).",
        ABYSSAL: "Dreamer improves (manipulates dream matter to a good extent).",
        ETERNAL: "",
      },
    },
    {
      key: "elara",
      name: "ELARA MOONSONG",
      profile: `18, student of the Hermit's School in the Verdant Veil (hidden within The Veil). Both scholar and fighter.
- Goal: to kill her master, The Hermit (Moonsong) — and she cannot do it alone, which makes her feel powerless.
- Personality: brave and curious, but paranoid and distrustful of everyone; cynical, pessimistic. Speaks formally and constantly mentions her master. Refuses to reveal her power until forced.
- Look: 170 cm, long light-blond hair, diamond face, sky-blue almond eyes, plum lips. Gambeson, hosen, long leather boots, dark green hood with vine embroidery.`,
      resonance:
        "Warden of Memories (Mind Weaver). Concept: Librarian (dive into minds to read/alter/erase memories) and Recaller (bring an object from memory into physical form; if it is destroyed, the memory of it is lost).",
      startStage: "SEEKER",
      abilities: {
        SEEKER: "Librarian: READ memories only. Recaller: objects up to 50 cm, non-mythical.",
        SHALLOW: "Librarian: read or ALTER memories. Recaller: up to 5 m.",
        DEEP: "Librarian: read, alter or ERASE memories. Recaller: up to 20 m.",
        ABYSSAL: "Recaller: up to 100 m (non-mythical).",
        ETERNAL: "",
      },
    },
    {
      key: "lyra",
      name: "LYRA SOLVARIS",
      profile: `16, third princess of Solvaris, raised inside the palace.
- Goal: prove she is a competent, worthy heir.
- Flaw: naive and feels superior to others; knows almost nothing outside palace politics.
- Personality: physically mute. Mature in politics, innocent about everything else. Optimistic, can be arrogant, yet surprisingly open-minded. Very formal.
- Speech: she NEVER speaks aloud; her voice is projected straight into listeners' minds.
- Look: 160 cm, ethereal, shiny silver hair, deep silver eyes, long lashes, oval face, small upturned nose. Black brocade gown with silver embroidery, black coronet and earpiece.`,
      resonance:
        "Voicewoven Herald (Mind Weaver). Concept: Vocal (everyone can hear her voice without her speaking) and Voicewoven (imitate any sound and inject it into a brain, e.g. a gunshot behind someone, a child crying, maddening noise).",
      startStage: "SEEKER",
      abilities: {
        SEEKER: "Vocal: range 100 m. Voicewoven: DORMANT (cannot use it).",
        SHALLOW: "Vocal: 1 km. Voicewoven (Discordance): confuse someone with chaotic voices.",
        DEEP: "Vocal: 10 km. Voicewoven: inject any sound into a mind.",
        ABYSSAL: "Vocal: 100 km.",
        ETERNAL: "",
      },
    },
    {
      key: "sebastian",
      name: "SEBASTIAN",
      profile: `19, orphan raised by the Halora Church, now living in Veythall. Master strategist.
- Goal: uncover the truth, whatever it is.
- Flaw: strong aversion to risk.
- Personality: calculating YET playful, cunning YET caring. Worldview: "don't care". Sarcastic, rude speech. Habitually answers with "Blasphemous." (ironic given his church upbringing). He talks — dry and cutting — he is NOT a silent type.
- Look: 173 cm, messy brown hair, sharp jaw, Roman nose, dark brown eyes. Brown surplice, barefoot, glass-shard pendant necklace.`,
      resonance:
        "Eternal Wanderer (Special). Concept: Aetherborne (comfortable in any environment, can fly and breathe underwater, but NOT immune: he does not feel fire's heat, yet his body still burns) and Wander (travel into non-physical places: dreams, minds).",
      startStage: "SEEKER",
      abilities: {
        SEEKER:
          "Aetherborne: fly, breathe underwater, not immune. Wander: into dreams; safe range 100 m, or up to 3 km to a person who knowingly accepted his mark. Target must be ASLEEP to be entered (if they wake, the link breaks).",
        SHALLOW: "Aetherborne: burns less than normal people. Wander: safe 3 km; marked target up to 90 km.",
        DEEP: "Aetherborne: barely burns. Wander: safe 90 km; marked up to 300 km; can enter MINDS within 100 m.",
        ABYSSAL:
          "Aetherborne: can even enter a volcano (only natural ones, not someone's creation). Wander: mind range 1 km.",
        ETERNAL: "",
      },
    },
    {
      key: "kael",
      name: "KAEL STERLING",
      profile: `20, orphan, knight in training under the Chancellor, based in Caelbornne.
- Goal: save the world.
- Flaw: reckless; charges into danger.
- Personality: idealistic, ambitious, optimistic, sincere and straightforward; normal speech.
- Look: 180 cm, bright messy blond hair, vivid green eyes, sharp jaw, crooked nose. Practical leather armor, boots, gloves, belt, sword.`,
      resonance:
        "Swordborne Vessel (Form Shaper). Concept: Swordbound (anything can become a sword, anything can become sharp) and Swordsoul (his soul is a sword; attacking his soul is like striking a blade).",
      startStage: "SEEKER",
      abilities: {
        SEEKER: "Swordbound: create a sword from any material he TOUCHES. Swordsoul: his swords can barely damage souls.",
        SHALLOW: "Swordbound: create swords from material without touching it. Swordsoul: his swords can damage souls.",
        DEEP: "Swordbound: control up to 10 swords without touching them.",
        ABYSSAL: "Swordbound: control up to 100 swords.",
        ETERNAL: "",
      },
    },
  ],

  reveals: [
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
  ],

  arcs: [
    {
      title: "Sanctum of Remembrance",
      summary:
        "Four people are pulled into a trial by a Will Fragment; one went there by himself. Surviving it together makes them close. Ends with a Will Declaration.",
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
      subArcs: [
        {
          title: "Terbangun di Jembatan",
          goal: "Beat 1. The five wake on the fog bridge, introduce themselves, argue, and agree the only way is toward the end. Establish dread, the bridge's wrongness, and each voice.",
        },
        {
          title: "Shadeborn Pertama",
          goal: "Beats 2-3. Elara hides her power, Sebastian deflects with sarcasm. First Shadeborn attack, barely survived in pouring rain. Afterwards Elara reluctantly helps check everyone's powers.",
        },
        {
          title: "Menyeberang",
          goal: "Beat 4. They plan and attempt the crossing (author still has to plan this fight). Powers are tested within Seeker limits.",
        },
        {
          title: "Jembatan Putus",
          goal: "Beats 5-7. The bridge ends in a collapse with swinging cables. Despair, then Julian's cable-swinging plan. Sebastian flies Lyra to the far side under Wraith and Shadeborn attacks.",
        },
        {
          title: "Antara Mimpi dan Bangun",
          goal: "Beats 8-10. Sebastian nearly dissolves, Wanders into Elara's dream, fails to reach Lyra because she is awake in the waking world. Lyra's panic in the real world; Elara anchors Sebastian.",
        },
        {
          title: "Ujung Jembatan",
          goal: "Beats 11-12 and the Will Declaration. Sebastian reconnects and reaches the end, Kael holds off the Wraiths, they set foot on ground, Julian collapses and wakes somewhere else.",
        },
      ],
    },
    { title: "Revenge", summary: "Julian hunts his parents' murderer and gets entangled with a shady faction.", subArcs: [] },
    { title: "The Wilderness Exploration", summary: "Exploring the wilds (Eryndral Expanse).", subArcs: [] },
    { title: "The Veil Exploration", summary: "Exploring The Veil.", subArcs: [] },
    { title: "Royal Conflict", summary: "Conflict around the Solvaris royal family.", subArcs: [] },
    { title: "Island", summary: "The Isle of Calystria.", subArcs: [] },
    { title: "Hermit Showdown", summary: "Confrontation with The Hermit.", subArcs: [] },
    { title: "Fragment Hunting", summary: "Hunting Fragments.", subArcs: [] },
    { title: "The Dreamer", summary: "Confronting the truth of The Dreamer.", subArcs: [] },
  ],
};
