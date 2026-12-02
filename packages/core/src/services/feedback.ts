import { prisma } from "@storylight/database";
import type { Scope } from "../auth";

export async function researchPastStories(scope: Scope, childId: string) {
  const feedback = await prisma.feedback.findMany({
    where: { familyId: scope.familyId, childId },
    include: { story: true },
    orderBy: { createdAt: "desc" },
  });

  return {
    liked: feedback
      .filter((item) => item.kind === "LIKE" || item.kind === "SAVE")
      .map((item) => ({ title: item.story.title, note: item.note, kind: item.kind })),
    disliked: feedback
      .filter((item) => item.kind === "DISLIKE")
      .map((item) => ({ title: item.story.title, note: item.note })),
  };
}

export async function logFeedback(
  scope: Scope,
  input: { storyId: string; kind: "LIKE" | "DISLIKE" | "SAVE"; note?: string },
) {
  const story = await prisma.story.findFirst({
    where: { id: input.storyId, familyId: scope.familyId },
  });

  if (!story) {
    throw new Error("Story was not found in this family.");
  }

  const feedback = await prisma.feedback.create({
    data: {
      familyId: scope.familyId,
      storyId: story.id,
      childId: story.childId,
      kind: input.kind,
      note: input.note?.trim() || null,
    },
  });

  return { id: feedback.id, kind: feedback.kind, note: feedback.note };
}

export async function updateCharacterVersion(
  scope: Scope,
  input: { characterId: string; ageStage: string; outfit: string; heightNote: string },
) {
  const character = await prisma.character.findFirst({
    where: { id: input.characterId, familyId: scope.familyId },
    include: { versions: { where: { isCurrent: true }, take: 1 } },
  });
  const current = character?.versions[0];

  if (!character || !current) {
    throw new Error("Character was not found in this family.");
  }

  await prisma.characterVersion.updateMany({
    where: { characterId: character.id, isCurrent: true },
    data: { isCurrent: false },
  });

  const version = await prisma.characterVersion.create({
    data: {
      characterId: character.id,
      ageStage: input.ageStage,
      outfit: input.outfit,
      heightNote: input.heightNote,
      isCurrent: true,
      referenceAssetIds: current.referenceAssetIds,
    },
  });

  return {
    characterId: character.id,
    versionId: version.id,
    ageStage: version.ageStage,
    outfit: version.outfit,
    unchanged: {
      bibleText: character.bibleText,
      signatureColors: character.signatureColors,
      distinctiveMark: character.distinctiveMark,
    },
  };
}

export async function getMemories(scope: Scope, childId?: string) {
  const memories = await prisma.memory.findMany({
    where: {
      familyId: scope.familyId,
      ...(childId ? { OR: [{ childId }, { childId: null }] } : {}),
    },
    orderBy: { createdAt: "desc" },
  });

  return {
    memories: memories.map((memory) => ({
      id: memory.id,
      childId: memory.childId,
      text: memory.text,
    })),
  };
}

export async function addMemory(scope: Scope, input: { text: string; childId?: string }) {
  if (input.childId) {
    const child = await prisma.child.findFirst({
      where: { id: input.childId, familyId: scope.familyId },
    });

    if (!child) {
      throw new Error("Child was not found in this family.");
    }
  }

  const memory = await prisma.memory.create({
    data: {
      familyId: scope.familyId,
      childId: input.childId,
      text: input.text.trim(),
    },
  });

  return { id: memory.id, text: memory.text };
}
