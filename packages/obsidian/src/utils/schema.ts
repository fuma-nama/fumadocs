import { z } from 'zod';

/**
 * Vault notes are often loosely structured, tolerate empty properties and
 * scalars like `title: 2024` instead of rejecting the page.
 */
const looseString = z.preprocess((value) => {
  if (value == null) return undefined;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return value;
}, z.string().optional());

export const frontmatterSchema = z
  .object({
    title: looseString,
    description: looseString,
    icon: looseString,
    full: z
      .boolean()
      .nullish()
      .transform((full) => full ?? undefined),
    aliases: z
      .union([z.string().transform((alias) => [alias]), z.array(z.string())])
      .nullish()
      .transform((aliases) => aliases ?? undefined),
    _openapi: z.record(z.string(), z.unknown()).optional(),
  })
  .loose();

export type Frontmatter = z.output<typeof frontmatterSchema>;
