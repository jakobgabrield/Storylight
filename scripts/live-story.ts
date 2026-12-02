import { existsSync } from "node:fs";
import { prisma } from "@storylight/database";
import { composeBrief, scopeFromToken } from "@storylight/core";
import { runGenerateStory, runGenerateStoryText } from "@storylight/tasks";

const scope = await scopeFromToken(process.env.STORYLIGHT_API_TOKEN ?? "");
const child = await prisma.child.findFirst({ where: { familyId: scope.familyId, name: "Mira" } });
const character = await prisma.character.findFirst({
  where: { familyId: scope.familyId, figureId: "figure_lumen_01" },
});
const lesson = await prisma.lesson.findFirst({
  where: { familyId: scope.familyId, title: "Trying again" },
});

if (!child || !character || !lesson) {
  throw new Error("Seed data is missing. Run bun run seed.");
}

const pdf = await runGenerateStory({
  scope,
  childId: child.id,
  characterIds: [character.id],
  lessonId: lesson.id,
  parentNotes: "Tomorrow is a quiet day at home.",
});

if (!pdf.path.endsWith(".pdf") || !existsSync(pdf.path) || pdf.pages < 7) {
  throw new Error(`Unexpected PDF: ${pdf.pages} pages at ${pdf.path}`);
}

await prisma.feedback.create({
  data: {
    familyId: scope.familyId,
    storyId: pdf.storyId,
    childId: child.id,
    kind: "DISLIKE",
    note: "too many drums",
  },
});

const brief = await composeBrief(scope, {
  childId: child.id,
  characterIds: [character.id],
  lessonId: lesson.id,
});

if (!brief.avoidPatterns.some((pattern) => pattern.includes("too many drums"))) {
  throw new Error("The next brief did not pick up the dislike.");
}

const followUp = await runGenerateStoryText(scope, brief);
const text = followUp.scenes.map((scene) => scene.text).join(" ");

if (/drums/i.test(text)) {
  throw new Error("The follow-up story still mentioned drums.");
}

console.log(`PDF ${pdf.path}`);
console.log(`Pages ${pdf.pages}`);
console.log(`Cost ${pdf.costCents} cents`);
console.log(`Follow-up avoided drums (${followUp.id}).`);

await prisma.$disconnect();
