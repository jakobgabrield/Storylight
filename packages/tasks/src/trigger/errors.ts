import { AbortTaskRunError } from "@trigger.dev/sdk";
import { StoryBriefError } from "@storylight/core";

export function rethrowTaskError(error: unknown): never {
  if (error instanceof AbortTaskRunError) {
    throw error;
  }

  if (error instanceof StoryBriefError) {
    throw new AbortTaskRunError(error.message);
  }

  const message = error instanceof Error ? error.message : String(error);

  if (/content policy|safety system|moderation/i.test(message)) {
    throw new AbortTaskRunError(message);
  }

  throw error instanceof Error ? error : new Error(message);
}
