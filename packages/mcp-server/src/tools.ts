import { z } from "zod";
import {
  runExportStoryPdf,
  runGenerateCover,
  runGenerateSceneImage,
  runGenerateStory,
  runGenerateStoryText,
} from "@storylight/tasks";
import {
  addMemory,
  assembleStory,
  composeBrief,
  getCharacter,
  getChildContext,
  getCurrentEventsContext,
  getMemories,
  getSettings,
  getStory,
  getTodayContext,
  getVocabGuidance,
  getWeatherContext,
  listCharacters,
  listChildren,
  listLessons,
  listStories,
  logFeedback,
  researchPastStories,
  resolveFigure,
  saveStoryDraft,
  updateCharacterVersion,
  updateSettings,
  briefSchema,
  type Scope,
} from "@storylight/core";

type Tool = {
  name: string;
  title: string;
  description: string;
  input: z.ZodObject<z.ZodRawShape>;
  handler: (scope: Scope, input: never) => Promise<unknown>;
};

export const tools: Tool[] = [
  {
    name: "list_children",
    title: "List children",
    description: "List the children in this family.",
    input: z.object({}),
    handler: (scope) => listChildren(scope),
  },
  {
    name: "get_child_context",
    title: "Get child context",
    description: "Preferences, avoid topics, recent stories, vocab, and feedback for one child.",
    input: z.object({ childId: z.string() }),
    handler: (scope, input: { childId: string }) => getChildContext(scope, input.childId),
  },
  {
    name: "list_characters",
    title: "List characters",
    description: "List characters in this family.",
    input: z.object({}),
    handler: (scope) => listCharacters(scope),
  },
  {
    name: "get_character",
    title: "Get character",
    description: "Character bible, current age version, and reference asset ids.",
    input: z.object({ characterId: z.string() }),
    handler: (scope, input: { characterId: string }) => getCharacter(scope, input.characterId),
  },
  {
    name: "resolve_figure",
    title: "Resolve figure",
    description: "Resolve a figure id to the character in this family.",
    input: z.object({ figureId: z.string() }),
    handler: (scope, input: { figureId: string }) => resolveFigure(scope, input.figureId),
  },
  {
    name: "list_lessons",
    title: "List lessons",
    description: "List lessons a parent can ask a story to carry.",
    input: z.object({}),
    handler: (scope) => listLessons(scope),
  },
  {
    name: "get_vocab_guidance",
    title: "Get vocab guidance",
    description: "Sentence length and new-word budget for a child's age and vocab level.",
    input: z.object({ childId: z.string() }),
    handler: (scope, input: { childId: string }) => getVocabGuidance(scope, input.childId),
  },
  {
    name: "compose_brief",
    title: "Compose brief",
    description: "Build tonight's structured brief before any story text is generated.",
    input: z.object({
      childId: z.string(),
      characterIds: z.array(z.string()).min(1),
      lessonId: z.string().optional(),
      parentNotes: z.string().optional(),
    }),
    handler: async (scope, input) => ({ brief: await composeBrief(scope, input) }),
  },
  {
    name: "generate_story",
    title: "Generate story",
    description: "Turn a composed brief into story text and scenes. Call compose_brief first.",
    input: z.object({ brief: briefSchema }),
    handler: (scope, input: { brief: z.infer<typeof briefSchema> }) =>
      runGenerateStoryText(scope, input.brief),
  },
  {
    name: "generate_scene_image",
    title: "Generate scene image",
    description: "Illustrate one scene. Character bible and reference images are attached.",
    input: z.object({ storyId: z.string(), sceneId: z.string() }),
    handler: (scope, input: { storyId: string; sceneId: string }) =>
      runGenerateSceneImage(scope, input.storyId, input.sceneId),
  },
  {
    name: "generate_cover",
    title: "Generate cover",
    description: "Illustrate the story cover with the same character references.",
    input: z.object({ storyId: z.string() }),
    handler: (scope, input: { storyId: string }) => runGenerateCover(scope, input.storyId),
  },
  {
    name: "assemble_story",
    title: "Assemble story",
    description: "Check that every scene has text and an image, write the bundle, and mark the story ready.",
    input: z.object({ storyId: z.string() }),
    handler: (scope, input: { storyId: string }) => assembleStory(scope, input.storyId),
  },
  {
    name: "save_story_draft",
    title: "Save story draft",
    description: "Save a story written by the agent, without calling a text model.",
    input: z.object({
      childId: z.string(),
      characterIds: z.array(z.string()).min(1),
      title: z.string(),
      lessonId: z.string().optional(),
      parentNotes: z.string().optional(),
      scenes: z.array(z.object({ text: z.string(), imagePrompt: z.string() })).min(3).max(12),
    }),
    handler: (scope, input) => saveStoryDraft(scope, input),
  },
  {
    name: "export_pdf",
    title: "Export PDF",
    description: "Export an assembled story to a local PDF.",
    input: z.object({ storyId: z.string() }),
    handler: (scope, input: { storyId: string }) => runExportStoryPdf(scope, input.storyId),
  },
  {
    name: "run_tonight",
    title: "Run tonight",
    description: "Compose, write, illustrate, assemble, and export one story. Use the separate tools when you want to inspect each step.",
    input: z.object({
      childId: z.string(),
      characterIds: z.array(z.string()).min(1),
      lessonId: z.string().optional(),
      parentNotes: z.string().optional(),
    }),
    handler: (
      scope,
      input: {
        childId: string;
        characterIds: string[];
        lessonId?: string;
        parentNotes?: string;
      },
    ) => runGenerateStory({ scope, ...input }),
  },
  {
    name: "get_story",
    title: "Get story",
    description: "Read one story, its scenes, and generation cost.",
    input: z.object({ storyId: z.string() }),
    handler: (scope, input: { storyId: string }) => getStory(scope, input.storyId),
  },
  {
    name: "list_stories",
    title: "List stories",
    description: "List recent stories for this family.",
    input: z.object({ childId: z.string().optional() }),
    handler: (scope, input: { childId?: string }) => listStories(scope, input.childId),
  },
  {
    name: "research_past_stories",
    title: "Research past stories",
    description: "Summarize stories this child liked and disliked.",
    input: z.object({ childId: z.string() }),
    handler: (scope, input: { childId: string }) => researchPastStories(scope, input.childId),
  },
  {
    name: "log_feedback",
    title: "Log feedback",
    description: "Record a like, dislike, or save. The next brief includes it.",
    input: z.object({
      storyId: z.string(),
      kind: z.enum(["LIKE", "DISLIKE", "SAVE"]),
      note: z.string().optional(),
    }),
    handler: (scope, input) => logFeedback(scope, input),
  },
  {
    name: "update_character_version",
    title: "Update character version",
    description: "Age a character by changing stage, outfit, and height. Bible, colors, and distinctive mark stay put.",
    input: z.object({
      characterId: z.string(),
      ageStage: z.string(),
      outfit: z.string(),
      heightNote: z.string(),
    }),
    handler: (scope, input) => updateCharacterVersion(scope, input),
  },
  {
    name: "get_memories",
    title: "Get memories",
    description: "Read family memories, optionally for one child.",
    input: z.object({ childId: z.string().optional() }),
    handler: (scope, input: { childId?: string }) => getMemories(scope, input.childId),
  },
  {
    name: "add_memory",
    title: "Add memory",
    description: "Save a memory that later briefs can use.",
    input: z.object({ text: z.string().min(1), childId: z.string().optional() }),
    handler: (scope, input: { text: string; childId?: string }) => addMemory(scope, input),
  },
  {
    name: "get_settings",
    title: "Get settings",
    description: "Read which system-context sources are enabled.",
    input: z.object({}),
    handler: (scope) => getSettings(scope),
  },
  {
    name: "update_settings",
    title: "Update settings",
    description: "Turn weather or events context on or off, and set a home location.",
    input: z.object({
      enabledContextSources: z.array(z.enum(["weather", "events"])),
      locationLabel: z.string().optional(),
      latitude: z.number().optional(),
      longitude: z.number().optional(),
    }),
    handler: (scope, input) => updateSettings(scope, input),
  },
  {
    name: "get_weather_context",
    title: "Get weather context",
    description: "Kid-safe weather sentence when the family has weather enabled.",
    input: z.object({}),
    handler: (scope) => getWeatherContext(scope),
  },
  {
    name: "get_current_events_context",
    title: "Get current events context",
    description: "Kid-safe digest only. This never returns headlines.",
    input: z.object({}),
    handler: (scope) => getCurrentEventsContext(scope),
  },
  {
    name: "get_today_context",
    title: "Get today context",
    description: "Combine the context sources this family has enabled.",
    input: z.object({}),
    handler: (scope) => getTodayContext(scope),
  },
];
