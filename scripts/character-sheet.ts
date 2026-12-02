import { prisma } from "@storylight/database";
import { generateCharacterSheet, scopeFromToken } from "@storylight/core";

const scope = await scopeFromToken(process.env.STORYLIGHT_API_TOKEN ?? "");
const character = await prisma.character.findFirst({
  where: { familyId: scope.familyId, figureId: "figure_lumen_01" },
});

if (!character) {
  throw new Error("Seed data is missing. Run bun run seed.");
}

const sheet = await generateCharacterSheet(scope, character.id);
console.log(`Character sheet ${sheet.assetId}`);
console.log(`Path ${sheet.path}`);

await prisma.$disconnect();
