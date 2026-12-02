import { Prisma, prisma } from "@storylight/database";
import type { Scope } from "../auth";
import { briefSchema, type Brief, type CharacterCard } from "../providers";
import { systemContextSummary } from "./system";

export function ageYears(birthDate: Date, now = new Date()) {
  let age = now.getUTCFullYear() - birthDate.getUTCFullYear();
  const month = now.getUTCMonth() - birthDate.getUTCMonth();

  if (month < 0 || (month === 0 && now.getUTCDate() < birthDate.getUTCDate())) {
    age -= 1;
  }

  return age;
}

export function vocabGuidance(age: number, level: string) {
  let maxSentenceWords = age <= 3 ? 8 : age <= 5 ? 12 : 16;
  let newWordBudget = age <= 3 ? 1 : age <= 5 ? 2 : 3;

  if (level === "emerging") {
    maxSentenceWords = Math.max(6, maxSentenceWords - 2);
    newWordBudget = Math.max(1, newWordBudget - 1);
  }

  if (level === "fluent") {
    maxSentenceWords += 2;
    newWordBudget += 1;
  }

  return {
    maxSentenceWords,
    newWordBudget,
    rules: [
      `Keep each sentence to about ${maxSentenceWords} words.`,
      `Introduce at most ${newWordBudget} new words, and repeat each new word in the same story.`,
      "Prefer words this child already knows.",
    ],
  };
}

async function requireChild(scope: Scope, childId: string) {
  const child = await prisma.child.findFirst({
    where: { id: childId, familyId: scope.familyId },
  });

  if (!child) {
    throw new Error("Child was not found in this family.");
  }

  return child;
}

export async function characterCard(
  scope: Scope,
  characterId: string,
): Promise<CharacterCard> {
  const character = await prisma.character.findFirst({
    where: { id: characterId, familyId: scope.familyId },
    include: { versions: { where: { isCurrent: true }, take: 1 } },
  });
  const version = character?.versions[0];

  if (!character || !version) {
    throw new Error("Character was not found, or it has no current version.");
  }

  return {
    id: character.id,
    name: character.name,
    bibleText: character.bibleText,
    signatureColors: character.signatureColors,
    distinctiveMark: character.distinctiveMark,
    ageStage: version.ageStage,
    outfit: version.outfit,
    heightNote: version.heightNote,
    referenceAssetIds: version.referenceAssetIds,
  };
}

export async function listChildren(scope: Scope) {
  const children = await prisma.child.findMany({
    where: { familyId: scope.familyId },
    orderBy: { name: "asc" },
  });

  return {
    children: children.map((child) => ({
      id: child.id,
      name: child.name,
      ageYears: ageYears(child.birthDate),
      vocabLevel: child.vocabLevel,
    })),
  };
}

export async function getChildContext(scope: Scope, childId: string) {
  const child = await requireChild(scope, childId);
  const [stories, vocab, feedback] = await Promise.all([
    prisma.story.findMany({
      where: { familyId: scope.familyId, childId },
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { feedback: true },
    }),
    prisma.vocabWord.findMany({ where: { childId }, orderBy: { word: "asc" } }),
    prisma.feedback.findMany({
      where: { familyId: scope.familyId, childId },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { story: true },
    }),
  ]);

  return {
    child: {
      id: child.id,
      name: child.name,
      ageYears: ageYears(child.birthDate),
      vocabLevel: child.vocabLevel,
      avoidTopics: child.avoidTopics,
      preferences: child.preferencesJson,
    },
    recentStories: stories.map((story) => ({
      id: story.id,
      title: story.title,
      status: story.status,
      feedback: story.feedback.map((item) => item.kind),
    })),
    vocabIntroduced: vocab.map((item) => item.word),
    feedback: feedback.map((item) => ({
      storyId: item.storyId,
      title: item.story.title,
      kind: item.kind,
      note: item.note,
    })),
  };
}

export async function listCharacters(scope: Scope) {
  const characters = await prisma.character.findMany({
    where: { familyId: scope.familyId },
    orderBy: { name: "asc" },
  });

  return {
    characters: characters.map((character) => ({
      id: character.id,
      name: character.name,
      figureId: character.figureId,
      distinctiveMark: character.distinctiveMark,
    })),
  };
}

export async function getCharacter(scope: Scope, characterId: string) {
  return { character: await characterCard(scope, characterId) };
}

export async function resolveFigure(scope: Scope, figureId: string) {
  const character = await prisma.character.findFirst({
    where: { figureId, familyId: scope.familyId },
  });

  if (!character) {
    throw new Error("No character in this family uses that figure.");
  }

  return getCharacter(scope, character.id);
}

export async function listLessons(scope: Scope) {
  const lessons = await prisma.lesson.findMany({
    where: { familyId: scope.familyId },
    orderBy: { title: "asc" },
  });

  return {
    lessons: lessons.map((lesson) => ({
      id: lesson.id,
      title: lesson.title,
      guidance: lesson.guidance,
    })),
  };
}

export async function getVocabGuidance(scope: Scope, childId: string) {
  const child = await requireChild(scope, childId);

  return {
    childId: child.id,
    ageYears: ageYears(child.birthDate),
    vocabLevel: child.vocabLevel,
    ...vocabGuidance(ageYears(child.birthDate), child.vocabLevel),
  };
}

export async function composeBrief(
  scope: Scope,
  input: {
    childId: string;
    characterIds: string[];
    lessonId?: string;
    parentNotes?: string;
  },
): Promise<Brief> {
  const child = await requireChild(scope, childIdOrThrow(input.childId));
  const characters = await Promise.all(
    input.characterIds.map((characterId) => characterCard(scope, characterId)),
  );
  const lesson = input.lessonId
    ? await prisma.lesson.findFirst({
        where: { id: input.lessonId, familyId: scope.familyId },
      })
    : null;

  if (input.lessonId && !lesson) {
    throw new Error("Lesson was not found in this family.");
  }

  const [feedback, stories, memories, vocab, world] = await Promise.all([
    prisma.feedback.findMany({
      where: { familyId: scope.familyId, childId: child.id },
      include: { story: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.story.findMany({
      where: { familyId: scope.familyId, childId: child.id, status: "READY" },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.memory.findMany({
      where: {
        familyId: scope.familyId,
        OR: [{ childId: child.id }, { childId: null }],
      },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.vocabWord.findMany({ where: { childId: child.id } }),
    prisma.world.findFirst({ where: { familyId: scope.familyId }, orderBy: { name: "asc" } }),
  ]);

  const age = ageYears(child.birthDate);
  const brief = briefSchema.parse({
    child: {
      id: child.id,
      name: child.name,
      ageYears: age,
      vocabLevel: child.vocabLevel,
      avoidTopics: child.avoidTopics,
      preferences: child.preferencesJson,
    },
    vocabGuidance: vocabGuidance(age, child.vocabLevel),
    characters,
    lesson: lesson
      ? { id: lesson.id, title: lesson.title, guidance: lesson.guidance }
      : null,
    world: world ? { name: world.name, description: world.description } : null,
    parentNotes: input.parentNotes?.trim() ?? "",
    avoidPatterns: feedback
      .filter((item) => item.kind === "DISLIKE")
      .map((item) => item.note?.trim() || `Disliked "${item.story.title ?? "a story"}"`),
    likedPatterns: feedback
      .filter((item) => item.kind === "LIKE" || item.kind === "SAVE")
      .map((item) => item.note?.trim() || `Liked "${item.story.title ?? "a story"}"`),
    recentStoryTitles: stories.map((story) => story.title ?? "Untitled"),
    memories: memories.map((memory) => memory.text),
    knownVocab: vocab.map((item) => item.word),
    systemContext: await systemContextSummary(scope),
  });

  return brief;
}

function childIdOrThrow(childId: string) {
  if (!childId) {
    throw new Error("childId is required.");
  }

  return childId;
}

export async function logJob(
  scope: Scope,
  input: {
    storyId?: string;
    step: string;
    model: string;
    costCents: number;
    meta?: Prisma.InputJsonValue;
  },
) {
  return prisma.generationJob.create({
    data: {
      familyId: scope.familyId,
      storyId: input.storyId,
      step: input.step,
      model: input.model,
      costCents: input.costCents,
      metaJson: input.meta,
    },
  });
}
