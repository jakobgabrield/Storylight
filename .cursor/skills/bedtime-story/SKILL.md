---
name: bedtime-story
description: Generates an illustrated bedtime story for a child through the Story Light MCP. Use when the user asks for tonight's story, a bedtime story, a story for a child, scene images, or a story PDF.
---

# Bedtime story

The story tools live on the `storylight` MCP server. Do not invent a child, character, or lesson when the database has one.

## Steps

1. `list_children`, `list_characters`, and `list_lessons`.
2. `compose_brief` with the child, character ids, optional lesson, and the parent's notes for tonight.
3. Read the brief. If avoid topics or disliked patterns conflict with the request, say so and change the request before generating.
4. `generate_story` with that brief.
5. `generate_scene_image` for each scene, using the stored scene id. Then `generate_cover`.
6. `assemble_story`, then `export_pdf`.
7. Tell the parent the title, the PDF path, and the cost in cents.
8. When they react, `log_feedback` with a short note. Do not start the next story until that is saved.

## Writing a draft yourself

Use `save_story_draft` instead of `generate_story` when iterating on the prose without a model call. Still illustrate, assemble, and export after the draft is saved.

## Checks before you finish

- The last scene is sleepy and finished.
- The lesson is something the character does once.
- No avoid topic appears.
- Character details match the bible.
