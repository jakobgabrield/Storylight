import { task } from "@trigger.dev/sdk";
import { generateStory, type Brief, type Scope } from "@storylight/core";
import { rethrowTaskError } from "./errors";
import { requireScope } from "./scope";

export const generateStoryText = task({
  id: "generate-story-text",
  machine: "small-1x",
  maxDuration: 120,
  retry: { maxAttempts: 2 },
  run: async (payload: { scope: Scope; brief: Brief }) => {
    try {
      const scope = await requireScope(payload.scope);
      return await generateStory(scope, payload.brief);
    } catch (error) {
      rethrowTaskError(error);
    }
  },
});
