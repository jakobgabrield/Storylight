import { prisma } from "@storylight/database";
import { composeBrief, generateStory, logFeedback, runTonight, scopeFromToken } from "@storylight/core";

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

const first = await runTonight(scope, {
  childId: child.id,
  characterIds: [character.id],
  lessonId: lesson.id,
  parentNotes: "Tomorrow is a school day, and Mira feels a little nervous.",
});

if (first.story.status !== "READY") {
  throw new Error(`Expected READY, got ${first.story.status}.`);
}

if (!first.pdf.path.endsWith(".pdf") || first.pdf.pages < 7) {
  throw new Error(`Unexpected PDF: ${first.pdf.pages} pages at ${first.pdf.path}`);
}

await logFeedback(scope, {
  storyId: first.story.id,
  kind: "DISLIKE",
  note: "too many boats",
});

const brief = await composeBrief(scope, {
  childId: child.id,
  characterIds: [character.id],
  lessonId: lesson.id,
});

if (!brief.avoidPatterns.some((pattern) => pattern.includes("too many boats"))) {
  throw new Error("The next brief did not pick up the dislike.");
}

const second = await generateStory(scope, brief);
const text = second.scenes.map((scene) => scene.text).join(" ");

if (/boats/i.test(text)) {
  throw new Error("The follow-up story still mentioned boats.");
}

if (/monsters|getting lost/i.test(text)) {
  throw new Error("The story used an avoid topic.");
}

console.log(`Story ${first.story.title}`);
console.log(`PDF ${first.pdf.path}`);
console.log(`Pages ${first.pdf.pages}`);
console.log(`Cost ${first.story.costCents} cents`);
console.log(`Follow-up avoided boats (${second.id}).`);

await prisma.$disconnect();
