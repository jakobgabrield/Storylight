import { task } from "@trigger.dev/sdk";
import { generateSceneImage, type Scope } from "@storylight/core";
import { rethrowTaskError } from "./errors";
import { requireScope } from "./scope";

export const generateSceneImageTask = task({
  id: "generate-scene-image",
  machine: "small-1x",
  maxDuration: 180,
  retry: { maxAttempts: 2 },
  queue: { name: "scene-images", concurrencyLimit: 2 },
  run: async (payload: { scope: Scope; storyId: string; sceneId: string }) => {
    try {
      const scope = await requireScope(payload.scope);
      return await generateSceneImage(scope, payload.storyId, payload.sceneId);
    } catch (error) {
      rethrowTaskError(error);
    }
  },
});
