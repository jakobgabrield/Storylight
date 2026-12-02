import { defineConfig } from "@trigger.dev/sdk";
import { prismaExtension } from "@trigger.dev/build/extensions/prisma";

export default defineConfig({
  project: "proj_bpvemqbbxoigoeospqzz",
  dirs: ["./src/trigger"],
  runtime: "bun-1.4",
  maxDuration: 900,
  retries: {
    enabledInDev: false,
    default: {
      maxAttempts: 3,
      factor: 2,
      minTimeoutInMs: 1000,
      maxTimeoutInMs: 10000,
      randomize: true,
    },
  },
  build: {
    external: ["@prisma/client", ".prisma/client"],
    extensions: [
      prismaExtension({
        mode: "legacy",
        schema: "../database/prisma/schema.prisma",
        migrate: false,
      }),
    ],
  },
});
