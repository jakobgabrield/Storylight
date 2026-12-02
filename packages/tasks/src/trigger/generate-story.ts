import { AbortTaskRunError, idempotencyKeys, task } from "@trigger.dev/sdk";
import { composeBrief, type Scope } from "@storylight/core";
import { exportStoryPdf } from "./export-story-pdf";
import { rethrowTaskError } from "./errors";
import { generateCoverTask } from "./generate-cover";
import { generateSceneImageTask } from "./generate-scene-image";
import { generateStoryText } from "./generate-story-text";
import { requireScope } from "./scope";

function failedMessage(error: unknown) {
  return error instanceof Error ? error.message : "A generation step failed.";
}

export const generateStoryTask = task({
  id: "generate-story",
  machine: "small-1x",
  maxDuration: 900,
  retry: { maxAttempts: 1 },
  run: async (payload: {
    scope: Scope;
    childId: string;
    characterIds: string[];
    lessonId?: string;
    parentNotes?: string;
  }) => {
    try {
      const scope = await requireScope(payload.scope);
      const brief = await composeBrief(scope, {
        childId: payload.childId,
        characterIds: payload.characterIds,
        lessonId: payload.lessonId,
        parentNotes: payload.parentNotes,
      });
      const text = await generateStoryText.triggerAndWait({ scope, brief });

      if (!text.ok) {
        throw new AbortTaskRunError(failedMessage(text.error));
      }

      const items = [];

      for (const scene of text.output.scenes) {
        items.push({
          payload: { scope, storyId: text.output.id, sceneId: scene.id },
          options: {
            idempotencyKey: await idempotencyKeys.create(`scene-image:${scene.id}`, {
              scope: "global",
            }),
          },
        });
      }

      const images = await generateSceneImageTask.batchTriggerAndWait(items);
      const failedImage = images.runs.find((run) => !run.ok);

      if (failedImage) {
        throw new AbortTaskRunError(failedMessage(failedImage.error));
      }

      const cover = await generateCoverTask.triggerAndWait({
        scope,
        storyId: text.output.id,
      });

      if (!cover.ok) {
        throw new AbortTaskRunError(failedMessage(cover.error));
      }

      const pdf = await exportStoryPdf.triggerAndWait({
        scope,
        storyId: text.output.id,
      });

      if (!pdf.ok) {
        throw new AbortTaskRunError(failedMessage(pdf.error));
      }

      return pdf.output;
    } catch (error) {
      rethrowTaskError(error);
    }
  },
});
