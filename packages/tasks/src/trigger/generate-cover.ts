import { task } from "@trigger.dev/sdk";
import { generateCover, type Scope } from "@storylight/core";
import { rethrowTaskError } from "./errors";
import { requireScope } from "./scope";

export const generateCoverTask = task({
  id: "generate-cover",
  machine: "small-1x",
  maxDuration: 180,
  retry: { maxAttempts: 2 },
  queue: { name: "scene-images", concurrencyLimit: 2 },
  run: async (payload: { scope: Scope; storyId: string }) => {
    try {
      const scope = await requireScope(payload.scope);
      return await generateCover(scope, payload.storyId);
    } catch (error) {
      rethrowTaskError(error);
    }
  },
});
