import {
  storyDraftSchema,
  type Brief,
  type ImageRequest,
  type ImageProvider,
  type TextProvider,
} from "./types";
import { solidPng } from "../storage";

function limitWords(text: string, maxWords: number) {
  const words = text.split(/\s+/).filter(Boolean);

  if (words.length <= maxWords) {
    return text;
  }

  return `${words.slice(0, maxWords).join(" ")}.`;
}

function blocked(brief: Brief) {
  return [...brief.child.avoidTopics, ...brief.avoidPatterns]
    .map((item) => item.toLowerCase())
    .filter(Boolean);
}

function mentionsBlocked(text: string, patterns: string[]) {
  const haystack = text.toLowerCase();

  return patterns.some((pattern) =>
    pattern
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word.length > 3)
      .some((word) => haystack.includes(word)),
  );
}

function palette(colors: string[]): [number, number, number] {
  const joined = colors.join(" ").toLowerCase();

  if (joined.includes("gold")) {
    return [212, 160, 62];
  }

  if (joined.includes("blue")) {
    return [64, 112, 168];
  }

  return [120, 144, 112];
}

export class MockTextProvider implements TextProvider {
  async generate(brief: Brief) {
    const hero = brief.characters[0];

    if (!hero) {
      throw new Error("A story brief needs a character.");
    }

    const place = brief.world?.name ?? "a quiet room";
    const lesson = brief.lesson;
    const maxWords = brief.vocabGuidance.maxSentenceWords;
    const patterns = blocked(brief);
    const boats = mentionsBlocked("boats", patterns)
      ? `${hero.name} stayed on the path and did not wander.`
      : `${hero.name} waved once at the little boats.`;
    const nervous = brief.parentNotes.trim()
      ? `${brief.child.name} had a full day waiting, and that was all right.`
      : `${brief.child.name} listened and grew sleepy.`;

    const scenes = [
      {
        text: limitWords(
          `${hero.name} stood in ${place}. A ${hero.distinctiveMark} hung close. The colors were ${hero.signatureColors.join(" and ")}.`,
          maxWords,
        ),
      },
      {
        text: limitWords(
          `${hero.name} wore ${hero.outfit}. The word lantern meant the small light they carried.`,
          maxWords,
        ),
      },
      {
        text: limitWords(
          lesson
            ? `${hero.name} tried once, then tried a smaller step. That was ${lesson.title.toLowerCase()}.`
            : `${hero.name} tried once, then tried a smaller step.`,
          maxWords,
        ),
      },
      {
        text: limitWords(boats, maxWords),
      },
      {
        text: limitWords(nervous, maxWords),
      },
      {
        text: limitWords(
          `${hero.name} set the light down. ${brief.child.name} was warm and safe. The night stayed still.`,
          maxWords,
        ),
      },
    ].map((scene) => ({
      text: scene.text,
      imagePrompt: [
        "Soft children's book illustration, no text in the image.",
        `Same character on every page: ${hero.name}.`,
        hero.bibleText,
        `Signature colors: ${hero.signatureColors.join(", ")}.`,
        `Distinctive mark that must stay: ${hero.distinctiveMark}.`,
        `Age stage: ${hero.ageStage}. Outfit: ${hero.outfit}.`,
        `Scene: ${scene.text}`,
      ].join(" "),
    }));

    const known = new Set(brief.knownVocab.map((word) => word.toLowerCase()));
    const vocabWords = ["lantern", "harbor"]
      .filter((word) => !known.has(word))
      .slice(0, brief.vocabGuidance.newWordBudget);

    return {
      draft: storyDraftSchema.parse({
        title: `${hero.name} and the quiet light`,
        scenes,
        vocabWords,
      }),
      model: "mock-story",
      costCents: 0,
    };
  }
}

export class MockImageProvider implements ImageProvider {
  async generate(request: ImageRequest) {
    const color = palette(request.character.signatureColors);
    const mark = request.referencePngs.length + request.prompt.length;

    return {
      png: solidPng(256, 256, color, mark),
      model: "mock-image",
      costCents: 0,
    };
  }
}
