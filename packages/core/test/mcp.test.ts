import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { registerSearchTool, registerSourceTools } from '@/mcp';

describe('fumadocs-core MCP tool registrations', () => {
  it('registers explicit read-only annotations and strict object schemas', () => {
    const registered: Array<{ name: string; config: Record<string, any> }> = [];
    const mockServer = {
      registerTool(name: string, config: Record<string, any>) {
        registered.push({ name, config });
      },
    } as any;

    registerSearchTool(mockServer, { search: async () => [] } as any);
    registerSourceTools(
      mockServer,
      { getPageByUrl: () => undefined } as any,
      { index: async () => '', page: async () => '', serve: async () => undefined } as any,
    );

    expect(registered.map((t) => t.name)).toEqual(['search', 'list_pages', 'get_page']);
    for (const tool of registered) {
      expect(tool.config.annotations).toEqual({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
      const jsonSchema = z.toJSONSchema(tool.config.inputSchema, { io: 'input' }) as Record<string, unknown>;
      expect(jsonSchema.type).toBe('object');
      expect(jsonSchema.additionalProperties).toBe(false);
    }
  });
});
