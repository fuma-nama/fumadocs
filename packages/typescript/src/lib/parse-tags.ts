import type { RawTag } from '@/lib/base';

export interface ParameterTag {
  name: string;
  description?: string;
}

export interface TypedTags {
  default?: string;
  params?: ParameterTag[];
  returns?: string;
}

/**
 * Parse tags, only returns recognized fields.
 */
export function parseTags(tags: RawTag[]): TypedTags {
  const typed: TypedTags = {};

  for (const { name: key, text } of tags) {
    if (key === 'default' || key === 'defaultValue') {
      typed.default = text;
      continue;
    }

    if (key === 'param') {
      // `name description` or `name - description`
      const [, name = '', description = ''] = /^\s*(\S*)\s*(?:-(?:\s+|$))?(.*)$/s.exec(text) ?? [];

      typed.params ??= [];
      typed.params.push({
        name,
        description: description.trim(),
      });
      continue;
    }

    if (key === 'returns') {
      typed.returns = text;
    }
  }

  return typed;
}
