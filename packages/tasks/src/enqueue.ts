import { runs, tasks } from "@trigger.dev/sdk";
import type { Brief, Scope } from "@storylight/core";
import type { exportPdf, generateCover, generateSceneImage, getStory } from "@storylight/core";
import type { exportStoryPdf } from "./trigger/export-story-pdf";
import type { generateCoverTask } from "./trigger/generate-cover";
import type { generateSceneImageTask } from "./trigger/generate-scene-image";
import type { generateStoryTask } from "./trigger/generate-story";
import type { generateStoryText } from "./trigger/generate-story-text";

const WAIT_MS = 15 * 60 * 1000;

type StoryResult = Awaited<ReturnType<typeof getStory>>;
type SceneResult = Awaited<ReturnType<typeof generateSceneImage>>;
type CoverResult = Awaited<ReturnType<typeof generateCover>>;
type PdfResult = Awaited<ReturnType<typeof exportPdf>>;

async function waitFor<T>(runId: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const run = await Promise.race([
      runs.poll(runId, { pollIntervalMs: 1000 }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              "Timed out waiting for the Trigger.dev run. Start it with bun run dev:trigger.",
            ),
          );
        }, WAIT_MS);
      }),
    ]);

    if (!run.isSuccess || run.output === undefined) {
      throw new Error(run.error?.message ?? `Run ${runId} ended ${run.status}.`);
    }

    return run.output as T;
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

export async function runGenerateStoryText(scope: Scope, brief: Brief) {
  const handle = await tasks.trigger<typeof generateStoryText>("generate-story-text", {
    scope,
    brief,
  });
  return waitFor<StoryResult>(handle.id);
}

export async function runGenerateSceneImage(scope: Scope, storyId: string, sceneId: string) {
  const handle = await tasks.trigger<typeof generateSceneImageTask>("generate-scene-image", {
    scope,
    storyId,
    sceneId,
  });
  return waitFor<SceneResult>(handle.id);
}

export async function runGenerateCover(scope: Scope, storyId: string) {
  const handle = await tasks.trigger<typeof generateCoverTask>("generate-cover", { scope, storyId });
  return waitFor<CoverResult>(handle.id);
}

export async function runExportStoryPdf(scope: Scope, storyId: string) {
  const handle = await tasks.trigger<typeof exportStoryPdf>("export-story-pdf", { scope, storyId });
  return waitFor<PdfResult>(handle.id);
}

export async function runGenerateStory(payload: {
  scope: Scope;
  childId: string;
  characterIds: string[];
  lessonId?: string;
  parentNotes?: string;
}) {
  const handle = await tasks.trigger<typeof generateStoryTask>("generate-story", payload);
  return waitFor<PdfResult>(handle.id);
}
