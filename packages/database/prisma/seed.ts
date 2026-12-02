import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "@storylight/database";
import {
  hashToken,
  newApiToken,
  solidPng,
  writeStorage,
} from "@storylight/core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const envPath = resolve(root, ".env");
const examplePath = resolve(root, ".env.example");

function ensureEnv() {
  if (!existsSync(envPath)) {
    writeFileSync(envPath, readFileSync(examplePath));
  }

  const current = readFileSync(envPath, "utf8");
  const match = current.match(/^STORYLIGHT_API_TOKEN="?([^"\n]*)"?$/m);
  const existing = match?.[1]?.trim() ?? "";

  if (existing) {
    process.env.STORYLIGHT_API_TOKEN = existing;
    return { token: existing, created: false };
  }

  const token = newApiToken();
  const next = current.replace(
    /^STORYLIGHT_API_TOKEN=".*"$/m,
    `STORYLIGHT_API_TOKEN="${token}"`,
  );
  writeFileSync(envPath, next);
  process.env.STORYLIGHT_API_TOKEN = token;
  return { token, created: true };
}

const { token, created } = ensureEnv();

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    "postgresql://storylight:storylight@localhost:5433/storylight";
}

const user = await prisma.user.upsert({
  where: { email: "jakob@storylight.local" },
  update: { name: "Jakob" },
  create: { email: "jakob@storylight.local", name: "Jakob" },
});

const family =
  (await prisma.family.findFirst({ where: { userId: user.id } })) ??
  (await prisma.family.create({ data: { name: "Deutsch", userId: user.id } }));

await prisma.settings.upsert({
  where: { familyId: family.id },
  update: {},
  create: { familyId: family.id, enabledContextSources: [] },
});

const child =
  (await prisma.child.findFirst({
    where: { familyId: family.id, name: "Mira" },
  })) ??
  (await prisma.child.create({
    data: {
      familyId: family.id,
      name: "Sari",
      birthDate: new Date("2024-05-15T00:00:00.000Z"),
      vocabLevel: "early",
      avoidTopics: ["monsters", "getting lost"],
      preferencesJson: { favoriteAnimal: "dog", comfort: "her sleep sack" },
    },
  }));

await prisma.world.upsert({
  where: { id: "seed-world-harbor" },
  update: {},
  create: {
    id: "seed-world-harbor",
    familyId: family.id,
    name: "Harbor of Quiet Lights",
    description:
      "A still harbor at dusk, with small lamps along the dock and no storms.",
  },
});

const lesson =
  (await prisma.lesson.findFirst({
    where: { familyId: family.id, title: "Trying again" },
  })) ??
  (await prisma.lesson.create({
    data: {
      familyId: family.id,
      title: "Trying again",
      guidance:
        "Show one soft miss and one smaller second try. Do not explain the moral.",
    },
  }));

let character = await prisma.character.findUnique({
  where: { figureId: "figure_lumen_01" },
});

if (!character) {
  character = await prisma.character.create({
    data: {
      familyId: family.id,
      name: "Lumen",
      bibleText:
        "Lumen is a small river otter with round ears, a cream muzzle, and a calm face. Lumen does not wear glasses and has no scars.",
      signatureColors: ["warm gold", "river blue"],
      distinctiveMark: "a tiny lantern on a cord",
      figureId: "figure_lumen_01",
    },
  });
}

const tokenHash = hashToken(token);
await prisma.apiToken.upsert({
  where: { tokenHash },
  update: { familyId: family.id, userId: user.id },
  create: { tokenHash, familyId: family.id, userId: user.id, label: "local" },
});

const current = await prisma.characterVersion.findFirst({
  where: { characterId: character.id, isCurrent: true },
});

if (!current) {
  const storageKey = `families/${family.id}/characters/${character.id}/ref.png`;
  await writeStorage(storageKey, solidPng(256, 256, [212, 160, 62], 1));
  const asset = await prisma.asset.create({
    data: {
      familyId: family.id,
      kind: "CHARACTER_REF",
      storageKey,
      mimeType: "image/png",
    },
  });

  await prisma.characterVersion.create({
    data: {
      characterId: character.id,
      ageStage: "small",
      outfit: "a striped scarf",
      heightNote: "about a child's knee",
      isCurrent: true,
      referenceAssetIds: [asset.id],
    },
  });
}

const memory = await prisma.memory.findFirst({
  where: {
    familyId: family.id,
    text: "Mira likes stories that end with the light turned low.",
  },
});

if (!memory) {
  await prisma.memory.create({
    data: {
      familyId: family.id,
      childId: child.id,
      text: "Mira likes stories that end with the light turned low.",
    },
  });
}

console.log(`Family ${family.name}`);
console.log(`Child ${child.name} (${child.id})`);
console.log(`Character Lumen (${character.id})`);
console.log(`Lesson ${lesson.title} (${lesson.id})`);

if (created) {
  console.log(`STORYLIGHT_API_TOKEN=${token}`);
  console.log("Saved the token to .env. It is shown this once.");
} else {
  console.log("STORYLIGHT_API_TOKEN is already set in .env.");
}

await prisma.$disconnect();
