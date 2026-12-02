import type { Brief, StoryDraft } from "./providers";

const WORD_SLACK = 4;

export class StoryBriefError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoryBriefError";
  }
}

export function blockedWords(phrases: string[]) {
  const words = phrases.flatMap((phrase) =>
    phrase
      .toLowerCase()
      .split(/\s+/)
      .map((word) => word.replace(/[^a-z]/g, ""))
      .filter((word) => word.length > 3),
  );

  return [...new Set(words)];
}

export function findBlockedWord(text: string, phrases: string[]) {
  const haystack = text.toLowerCase();
  return blockedWords(phrases).find((word) => haystack.includes(word));
}

export function longSentence(text: string, maxWords: number) {
  const limit = maxWords + WORD_SLACK;
  const sentences = text
    .split(/[.!?]+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  return sentences.find((sentence) => sentence.split(/\s+/).filter(Boolean).length > limit);
}

export function reviewDraft(draft: StoryDraft, brief: Brief) {
  const phrases = [...brief.child.avoidTopics, ...brief.avoidPatterns];
  const text = draft.scenes.map((scene) => scene.text).join("\n");
  const blocked = findBlockedWord(text, phrases);

  if (blocked) {
    return `Story included something to avoid: ${blocked}`;
  }

  for (const scene of draft.scenes) {
    const sentence = longSentence(scene.text, brief.vocabGuidance.maxSentenceWords);

    if (sentence) {
      return `A sentence is too long: ${sentence}`;
    }
  }

  return null;
}
