import { z } from "zod";

export const characterCardSchema = z.object({
  id: z.string(),
  name: z.string(),
  bibleText: z.string(),
  signatureColors: z.array(z.string()),
  distinctiveMark: z.string(),
  ageStage: z.string(),
  outfit: z.string(),
  heightNote: z.string(),
  referenceAssetIds: z.array(z.string()),
});

export const briefSchema = z.object({
  child: z.object({
    id: z.string(),
    name: z.string(),
    ageYears: z.number().int(),
    vocabLevel: z.string(),
    avoidTopics: z.array(z.string()),
    preferences: z.unknown(),
  }),
  vocabGuidance: z.object({
    maxSentenceWords: z.number().int(),
    newWordBudget: z.number().int(),
    rules: z.array(z.string()),
  }),
  characters: z.array(characterCardSchema).min(1),
  lesson: z
    .object({
      id: z.string(),
      title: z.string(),
      guidance: z.string(),
    })
    .nullable(),
  world: z
    .object({
      name: z.string(),
      description: z.string(),
    })
    .nullable(),
  parentNotes: z.string(),
  avoidPatterns: z.array(z.string()),
  likedPatterns: z.array(z.string()),
  recentStoryTitles: z.array(z.string()),
  memories: z.array(z.string()),
  knownVocab: z.array(z.string()),
  systemContext: z.string(),
});

export const storyDraftSchema = z.object({
  title: z.string().min(1),
  scenes: z
    .array(
      z.object({
        text: z.string().min(1),
        imagePrompt: z.string().min(1),
      }),
    )
    .min(3)
    .max(12),
  vocabWords: z.array(z.string()),
});

export type Brief = z.infer<typeof briefSchema>;
export type StoryDraft = z.infer<typeof storyDraftSchema>;
export type CharacterCard = z.infer<typeof characterCardSchema>;

export type TextResult = {
  draft: StoryDraft;
  model: string;
  costCents: number;
};

export type ImageRequest = {
  prompt: string;
  character: CharacterCard;
  referencePngs: Uint8Array[];
};

export type ImageResult = {
  png: Uint8Array;
  model: string;
  costCents: number;
};

export interface TextProvider {
  generate(brief: Brief): Promise<TextResult>;
}

export interface ImageProvider {
  generate(request: ImageRequest): Promise<ImageResult>;
}
