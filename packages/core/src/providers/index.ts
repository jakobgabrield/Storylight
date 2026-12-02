import type { ImageProvider, TextProvider } from "./types";
import { MockImageProvider, MockTextProvider } from "./mock";
import { OpenAIImageProvider, OpenAITextProvider, usesOpenAIImages, usesOpenAIText } from "./openai";

export function textProvider(): TextProvider {
  return usesOpenAIText() ? new OpenAITextProvider() : new MockTextProvider();
}

export function imageProvider(): ImageProvider {
  return usesOpenAIImages() ? new OpenAIImageProvider() : new MockImageProvider();
}

export { briefSchema, storyDraftSchema } from "./types";
export type { Brief, StoryDraft, CharacterCard } from "./types";
