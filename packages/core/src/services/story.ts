import { Prisma, prisma } from "@storylight/database";
import type { Scope } from "../auth";
import { StoryBriefError, reviewDraft } from "../checks";
import {
  briefSchema,
  imageProvider,
  storyDraftSchema,
  textProvider,
  type Brief,
  type CharacterCard,
} from "../providers";
import { readStorage, writeStorage } from "../storage";
import { characterCard, composeBrief, logJob } from "./context";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type PDFImage } from "pdf-lib";

export { StoryBriefError } from "../checks";

function illustrationPrompt(scenePrompt: string, character: CharacterCard) {
  return [
    scenePrompt,
    `${character.name}: ${character.bibleText}`,
    `Colors: ${character.signatureColors.join(", ")}.`,
    `Mark: ${character.distinctiveMark}.`,
    `Age: ${character.ageStage}. Outfit: ${character.outfit}. Height: ${character.heightNote}.`,
    "No text in the image.",
  ].join(" ");
}

async function requireStory(scope: Scope, storyId: string) {
  const story = await prisma.story.findFirst({
    where: { id: storyId, familyId: scope.familyId },
    include: { scenes: { orderBy: { position: "asc" } }, child: true },
  });

  if (!story) {
    throw new Error("Story was not found in this family.");
  }

  return story;
}

async function referencePngs(scope: Scope, brief: Brief) {
  const ids = brief.characters.flatMap((character) => character.referenceAssetIds);
  const pngs: Uint8Array[] = [];

  for (const id of ids) {
    const asset = await prisma.asset.findFirst({
      where: { id, familyId: scope.familyId, kind: "CHARACTER_REF" },
    });

    if (!asset) {
      throw new Error("A character reference asset is missing.");
    }

    pngs.push(await readStorage(asset.storageKey));
  }

  return pngs;
}

function storyView(story: {
  id: string;
  title: string | null;
  status: string;
  scenes: Array<{ id: string; position: number; text: string; imagePrompt: string; imageAssetId: string | null }>;
}) {
  return {
    id: story.id,
    title: story.title,
    status: story.status,
    scenes: story.scenes.map((scene) => ({
      id: scene.id,
      position: scene.position,
      text: scene.text,
      imagePrompt: scene.imagePrompt,
      imageAssetId: scene.imageAssetId,
    })),
  };
}

export async function generateStory(scope: Scope, briefInput: Brief) {
  const brief = briefSchema.parse(briefInput);
  const child = await prisma.child.findFirst({
    where: { id: brief.child.id, familyId: scope.familyId },
  });

  if (!child) {
    throw new Error("Brief child is outside this family.");
  }

  for (const character of brief.characters) {
    const owned = await prisma.character.findFirst({
      where: { id: character.id, familyId: scope.familyId },
    });

    if (!owned) {
      throw new Error("Brief character is outside this family.");
    }
  }

  const lesson = brief.lesson
    ? await prisma.lesson.findFirst({
        where: { id: brief.lesson.id, familyId: scope.familyId },
      })
    : null;
  const story = await prisma.story.create({
    data: {
      familyId: scope.familyId,
      childId: child.id,
      lessonId: lesson?.id,
      status: "GENERATING",
      promptJson: brief as Prisma.InputJsonValue,
    },
  });

  try {
    let result = await textProvider().generate(brief);
    await logJob(scope, {
      storyId: story.id,
      step: "story_text",
      model: result.model,
      costCents: result.costCents,
    });
    let problem = reviewDraft(result.draft, brief);

    if (problem) {
      const repair: Brief = {
        ...brief,
        parentNotes: [brief.parentNotes, `Rewrite. The previous draft failed because: ${problem}`]
          .filter(Boolean)
          .join("\n"),
      };
      result = await textProvider().generate(repair);
      await logJob(scope, {
        storyId: story.id,
        step: "story_text",
        model: result.model,
        costCents: result.costCents,
        meta: { rewrite: true },
      });
      problem = reviewDraft(result.draft, brief);
    }

    if (problem) {
      throw new StoryBriefError(problem);
    }

    await prisma.scene.createMany({
      data: result.draft.scenes.map((scene, index) => ({
        storyId: story.id,
        position: index + 1,
        text: scene.text,
        imagePrompt: scene.imagePrompt,
      })),
    });

    const known = new Set(brief.knownVocab.map((word) => word.toLowerCase()));
    const fresh = result.draft.vocabWords
      .map((word) => word.trim().toLowerCase())
      .filter((word) => word && !known.has(word))
      .slice(0, brief.vocabGuidance.newWordBudget);

    if (fresh.length > 0) {
      await prisma.vocabWord.createMany({
        data: fresh.map((word) => ({ childId: child.id, word, storyId: story.id })),
        skipDuplicates: true,
      });
    }

    await prisma.story.update({
      where: { id: story.id },
      data: { title: result.draft.title },
    });

    return getStory(scope, story.id);
  } catch (error) {
    await prisma.story.update({ where: { id: story.id }, data: { status: "FAILED" } });
    throw error;
  }
}

export async function saveStoryDraft(
  scope: Scope,
  input: {
    childId: string;
    title: string;
    scenes: Array<{ text: string; imagePrompt: string }>;
    characterIds: string[];
    lessonId?: string;
    parentNotes?: string;
  },
) {
  const draft = storyDraftSchema.parse({
    title: input.title,
    scenes: input.scenes,
    vocabWords: [],
  });
  const brief = await composeBrief(scope, {
    childId: input.childId,
    characterIds: input.characterIds,
    lessonId: input.lessonId,
    parentNotes: input.parentNotes,
  });
  const problem = reviewDraft(draft, brief);

  if (problem) {
    throw new StoryBriefError(problem);
  }

  const story = await prisma.story.create({
    data: {
      familyId: scope.familyId,
      childId: input.childId,
      lessonId: brief.lesson?.id,
      title: draft.title,
      status: "GENERATING",
      promptJson: brief as Prisma.InputJsonValue,
      scenes: {
        create: draft.scenes.map((scene, index) => ({
          position: index + 1,
          text: scene.text,
          imagePrompt: scene.imagePrompt,
        })),
      },
    },
  });

  await logJob(scope, {
    storyId: story.id,
    step: "story_draft",
    model: "agent",
    costCents: 0,
  });

  return getStory(scope, story.id);
}

export async function generateSceneImage(scope: Scope, storyId: string, sceneId: string) {
  const story = await requireStory(scope, storyId);
  const scene = story.scenes.find((item) => item.id === sceneId);

  if (!scene) {
    throw new Error("Scene was not found on that story.");
  }

  const brief = briefSchema.parse(story.promptJson);
  const character = brief.characters[0];

  if (!character) {
    throw new Error("Story brief has no character.");
  }

  const refs = await referencePngs(scope, brief);
  const result = await imageProvider().generate({
    prompt: illustrationPrompt(scene.imagePrompt, character),
    character,
    referencePngs: refs,
  });
  const storageKey = `families/${scope.familyId}/stories/${story.id}/scenes/${scene.id}.png`;
  await writeStorage(storageKey, result.png);
  const asset = await prisma.asset.create({
    data: {
      familyId: scope.familyId,
      storyId: story.id,
      kind: "SCENE_IMAGE",
      storageKey,
      mimeType: "image/png",
    },
  });

  await prisma.scene.update({
    where: { id: scene.id },
    data: { imageAssetId: asset.id },
  });
  await logJob(scope, {
    storyId: story.id,
    step: "scene_image",
    model: result.model,
    costCents: result.costCents,
    meta: { sceneId: scene.id, referenceCount: refs.length },
  });

  return { storyId: story.id, sceneId: scene.id, assetId: asset.id, referenceCount: refs.length };
}

export async function generateCover(scope: Scope, storyId: string) {
  const story = await requireStory(scope, storyId);
  const brief = briefSchema.parse(story.promptJson);
  const character = brief.characters[0];

  if (!character) {
    throw new Error("Story brief has no character.");
  }

  const refs = await referencePngs(scope, brief);
  const result = await imageProvider().generate({
    prompt: illustrationPrompt(`Cover for "${story.title ?? "Bedtime"}".`, character),
    character,
    referencePngs: refs,
  });
  const storageKey = `families/${scope.familyId}/stories/${story.id}/cover.png`;
  await writeStorage(storageKey, result.png);
  const asset = await prisma.asset.create({
    data: {
      familyId: scope.familyId,
      storyId: story.id,
      kind: "COVER",
      storageKey,
      mimeType: "image/png",
    },
  });

  await logJob(scope, {
    storyId: story.id,
    step: "cover",
    model: result.model,
    costCents: result.costCents,
    meta: { referenceCount: refs.length },
  });

  return { storyId: story.id, assetId: asset.id };
}

export async function generateCharacterSheet(scope: Scope, characterId: string) {
  const card = await characterCard(scope, characterId);
  const result = await imageProvider().generate({
    prompt: illustrationPrompt(
      "Character reference sheet, full body, plain soft background, one character only.",
      card,
    ),
    character: card,
    referencePngs: [],
  });
  const storageKey = `families/${scope.familyId}/characters/${card.id}/sheet.png`;
  const path = await writeStorage(storageKey, result.png);
  const asset = await prisma.asset.create({
    data: {
      familyId: scope.familyId,
      kind: "CHARACTER_REF",
      storageKey,
      mimeType: "image/png",
    },
  });
  const version = await prisma.characterVersion.findFirst({
    where: { characterId: card.id, isCurrent: true },
  });

  if (!version) {
    throw new Error("Character has no current version.");
  }

  await prisma.characterVersion.update({
    where: { id: version.id },
    data: { referenceAssetIds: [asset.id] },
  });
  await logJob(scope, {
    step: "character_sheet",
    model: result.model,
    costCents: result.costCents,
    meta: { characterId: card.id, assetId: asset.id },
  });

  return { characterId: card.id, assetId: asset.id, path };
}

export async function assembleStory(scope: Scope, storyId: string) {
  const story = await requireStory(scope, storyId);

  if (story.scenes.length === 0 || story.scenes.some((scene) => !scene.imageAssetId || !scene.text)) {
    throw new Error("Every scene needs text and an image before assembly.");
  }

  const assets = await prisma.asset.findMany({
    where: { storyId: story.id, familyId: scope.familyId },
  });
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const manifest = {
    storyId: story.id,
    title: story.title,
    scenes: story.scenes.map((scene) => ({
      position: scene.position,
      text: scene.text,
      imageKey: byId.get(scene.imageAssetId ?? "")?.storageKey ?? null,
    })),
  };
  const storageKey = `families/${scope.familyId}/stories/${story.id}/bundle.json`;
  await writeStorage(storageKey, Buffer.from(JSON.stringify(manifest, null, 2)));
  const asset = await prisma.asset.create({
    data: {
      familyId: scope.familyId,
      storyId: story.id,
      kind: "BUNDLE",
      storageKey,
      mimeType: "application/json",
    },
  });

  await prisma.story.update({ where: { id: story.id }, data: { status: "READY" } });

  return { storyId: story.id, status: "READY" as const, bundleAssetId: asset.id };
}

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const PAGE_MARGIN = 56;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;

function wrapLine(text: string, font: PDFFont, size: number, width: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;

    if (font.widthOfTextAtSize(next, size) > width && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines;
}

function paintPage(page: PDFPage) {
  page.drawRectangle({
    x: 0,
    y: 0,
    width: PAGE_WIDTH,
    height: PAGE_HEIGHT,
    color: rgb(1, 1, 1),
  });
}

function drawLines(
  page: PDFPage,
  lines: string[],
  font: PDFFont,
  size: number,
  top: number,
  color: ReturnType<typeof rgb>,
) {
  const leading = size + 6;
  lines.forEach((line, index) => {
    page.drawText(line, {
      x: PAGE_MARGIN,
      y: top - index * leading,
      size,
      font,
      color,
    });
  });

  return top - lines.length * leading;
}

function drawImageBelow(page: PDFPage, image: PDFImage, textBottom: number) {
  const gap = 24;
  const available = textBottom - gap - PAGE_MARGIN;
  const size = Math.min(CONTENT_WIDTH, Math.max(available, 0));
  const x = PAGE_MARGIN + (CONTENT_WIDTH - size) / 2;

  page.drawImage(image, { x, y: PAGE_MARGIN, width: size, height: size });
}

export async function exportPdf(scope: Scope, storyId: string) {
  const story = await requireStory(scope, storyId);

  if (story.status !== "READY") {
    throw new Error("Assemble the story before exporting a PDF.");
  }

  const cover = await prisma.asset.findFirst({
    where: { storyId: story.id, familyId: scope.familyId, kind: "COVER" },
    orderBy: { createdAt: "desc" },
  });

  if (!cover) {
    throw new Error("The story needs a cover image before it can be exported.");
  }

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const ink = rgb(0.12, 0.12, 0.16);
  const titlePage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  paintPage(titlePage);
  const titleBottom = drawLines(
    titlePage,
    wrapLine(story.title ?? "Tonight's story", font, 28, CONTENT_WIDTH),
    font,
    28,
    720,
    ink,
  );
  const dedicationBottom = drawLines(
    titlePage,
    [`For ${story.child.name}`],
    font,
    16,
    titleBottom - 16,
    rgb(0.25, 0.25, 0.3),
  );
  drawImageBelow(titlePage, await doc.embedPng(await readStorage(cover.storageKey)), dedicationBottom);

  for (const scene of story.scenes) {
    const asset = scene.imageAssetId
      ? await prisma.asset.findFirst({
          where: { id: scene.imageAssetId, familyId: scope.familyId },
        })
      : null;

    if (!asset) {
      throw new Error(`Scene ${scene.position} is missing an image.`);
    }

    const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    paintPage(page);
    const textBottom = drawLines(
      page,
      wrapLine(scene.text, font, 16, CONTENT_WIDTH),
      font,
      16,
      730,
      ink,
    );
    drawImageBelow(page, await doc.embedPng(await readStorage(asset.storageKey)), textBottom);
  }

  const bytes = await doc.save({ useObjectStreams: false });
  const storageKey = `families/${scope.familyId}/stories/${story.id}/story.pdf`;
  const abs = await writeStorage(storageKey, bytes);
  const asset = await prisma.asset.create({
    data: {
      familyId: scope.familyId,
      storyId: story.id,
      kind: "PDF",
      storageKey,
      mimeType: "application/pdf",
    },
  });

  await logJob(scope, {
    storyId: story.id,
    step: "export_pdf",
    model: "pdf-lib",
    costCents: 0,
  });

  const jobs = await prisma.generationJob.findMany({ where: { storyId: story.id } });
  const costCents = jobs.reduce((sum, job) => sum + job.costCents, 0);

  return { storyId: story.id, assetId: asset.id, path: abs, pages: doc.getPageCount(), costCents };
}

export async function getStory(scope: Scope, storyId: string) {
  const story = await requireStory(scope, storyId);
  const jobs = await prisma.generationJob.findMany({
    where: { storyId: story.id },
    orderBy: { createdAt: "asc" },
  });

  return {
    ...storyView(story),
    costCents: jobs.reduce((sum, job) => sum + job.costCents, 0),
    jobs: jobs.map((job) => ({
      step: job.step,
      model: job.model,
      costCents: job.costCents,
    })),
  };
}

export async function listStories(scope: Scope, childId?: string) {
  const stories = await prisma.story.findMany({
    where: { familyId: scope.familyId, childId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return {
    stories: stories.map((story) => ({
      id: story.id,
      title: story.title,
      status: story.status,
      childId: story.childId,
      createdAt: story.createdAt.toISOString(),
    })),
  };
}

export async function runTonight(
  scope: Scope,
  input: {
    childId: string;
    characterIds: string[];
    lessonId?: string;
    parentNotes?: string;
  },
) {
  const brief = await composeBrief(scope, input);
  const story = await generateStory(scope, brief);

  for (const scene of story.scenes) {
    await generateSceneImage(scope, story.id, scene.id);
  }

  await generateCover(scope, story.id);
  await assembleStory(scope, story.id);
  const pdf = await exportPdf(scope, story.id);

  return { brief, pdf, story: await getStory(scope, story.id) };
}
