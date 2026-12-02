import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { scopeFromToken } from "@storylight/core";
import { tools } from "./tools";

const scope = await scopeFromToken(process.env.STORYLIGHT_API_TOKEN ?? "");

const server = new McpServer({
  name: "storylight",
  version: "0.0.0",
});

for (const tool of tools) {
  server.registerTool(
    tool.name,
    {
      title: tool.title,
      description: tool.description,
      inputSchema: tool.input.shape,
    },
    async (input) => {
      try {
        const result = (await tool.handler(scope, input as never)) as Record<string, unknown>;

        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
          structuredContent: result,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        return {
          content: [{ type: "text" as const, text: message }],
          isError: true,
        };
      }
    },
  );
}

await server.connect(new StdioServerTransport());
