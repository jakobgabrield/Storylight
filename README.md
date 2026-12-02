# Story Light

Local proof of concept for an illustrated bedtime story. A Postgres database holds the family, child, characters, and stories. A stdio MCP server exposes the pipeline. With no OpenAI keys, mock providers still write a story, scene images, and a PDF.

This repo does not include a web app, accounts UI, payments, or hardware.

## Setup

```bash
cd ~/Desktop/storylight
bun install
docker compose up -d   # Postgres on localhost:5433
cp .env.example .env
bun run db:generate
bun run db:migrate
bun run seed
```

`bun run seed` writes `STORYLIGHT_API_TOKEN` into `.env` the first time and prints it once. Bun loads that file when the MCP server starts. Open this folder in Cursor so `.cursor/mcp.json` registers the server.

## Try the pipeline

```bash
bun run demo
```

That composes a brief for the seeded child, writes a story, makes images and a PDF under `storage/`, logs a dislike, and checks that the next brief and story avoid that pattern.

Generation from the MCP server runs on Trigger.dev. In another terminal:

```bash
bun run dev:trigger
```

That starts the local worker from `packages/tasks` (project `proj_bpvemqbbxoigoeospqzz`). Add `TRIGGER_SECRET_KEY` from that project's Development API keys before enqueueing a run. The worker uses this machine's Postgres and `storage/` directory.

`bun run character-sheet` writes Lumen's reference image from the bible, with no photo of a child.

To do the same from chat: "Make tonight's story for Mira about trying again." The bedtime-story skill follows `compose_brief`, then text, images, assembly, and PDF.

## Providers

Leave the OpenAI keys blank to stay on the mock providers. Set `OPENAI_TEXT_API_KEY` and `OPENAI_IMAGE_API_KEY` (or one `OPENAI_API_KEY`) to switch either side. Every text and image call writes a `GenerationJob` with `costCents`.

## Guardrails

Characters come from the written bible and reference images, not from photos of children. Voice profiles are schema only. Current-events context returns a fixed kid-safe line and never fetches headlines. The API token maps to one family, and every tool uses that family.
