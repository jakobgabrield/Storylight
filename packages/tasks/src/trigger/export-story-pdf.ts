import { task } from "@trigger.dev/sdk";
import { assembleStory, exportPdf, type Scope } from "@storylight/core";
import { rethrowTaskError } from "./errors";
import { requireScope } from "./scope";

export const exportStoryPdf = task({
  id: "export-story-pdf",
  machine: "small-1x",
  maxDuration: 60,
  retry: { maxAttempts: 2 },
  run: async (payload: { scope: Scope; storyId: string }) => {
    try {
      const scope = await requireScope(payload.scope);
      await assembleStory(scope, payload.storyId);
      return await exportPdf(scope, payload.storyId);
    } catch (error) {
      rethrowTaskError(error);
    }
  },
});
