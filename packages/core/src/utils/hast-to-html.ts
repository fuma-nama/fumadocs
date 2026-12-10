import type { ElementContent } from 'hast';

// `escapeTextForBrowser()` of React
const escapable = /["&'<>]/g;
const escapes: Record<string, string> = {
  '"': '&quot;',
  '&': '&amp;',
  "'": '&#x27;',
  '<': '&lt;',
  '>': '&gt;',
};
const styleError = 'Cannot parse `style` attribute';
const PROPERTY = 1;
const CUSTOM = 2;
const BRACKET = 4;
const VALUE = 8;
// ASCII character classes of `inline-style-parser` and `style-to-js`
const chars = Uint8Array.from({ length: 128 }, (_, code) => {
  const char = String.fromCharCode(code);
  return (
    (/[-#/*\\\w]/.test(char) ? PROPERTY : 0) |
    (/[-\w]/.test(char) ? CUSTOM : 0) |
    (/[0-9a-z_-]/.test(char) ? BRACKET : 0) |
    // where a value ends, or a string or `url()` starts
    (/[;}"'u]/.test(char) ? VALUE : 0)
  );
});

/** spans with class, style and `data-*` attributes, and text, as the HTML React renders; `undefined` for other content */
export function toHtml(
  nodes: ElementContent[],
  /** the `style` attributes it wrote, code repeats a few */
  styleAttributes: Map<string, string>,
): string | undefined {
  let html = '';
  for (const node of nodes) {
    if (node.type === 'text') {
      html += escape(node.value);
      continue;
    }
    if (node.type !== 'element' || node.tagName !== 'span') return;

    html += '<span';
    for (const name in node.properties) {
      const value = node.properties[name];
      if (value === null || value === undefined || Number.isNaN(value) || name === 'children')
        continue;
      if (name === 'style' && typeof value === 'string') {
        html += styleAttribute(value, styleAttributes);
        continue;
      }
      const attribute = name === 'className' ? 'class' : name;
      if (attribute !== 'class' && !attribute.startsWith('data-')) return;
      if (typeof value !== 'string' && typeof value !== 'number' && !Array.isArray(value)) return;
      html += ` ${attribute}="${escape(Array.isArray(value) ? value.join(' ').trim() : String(value))}"`;
    }

    const children = toHtml(node.children, styleAttributes);
    if (children === undefined) return;
    html += `>${children}</span>`;
  }
  return html;
}

/** the `style` attribute React writes for the parsed `input` */
function styleAttribute(input: string, styleAttributes: Map<string, string>): string {
  let attribute = styleAttributes.get(input);
  if (attribute !== undefined) return attribute;

  attribute = '';
  for (const [name, value] of Object.entries(parseStyle(input))) {
    const property = name.startsWith('--')
      ? name
      : name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`).replace(/^ms-/, '-ms-');
    attribute += `${attribute ? ';' : ' style="'}${escape(property)}:${escape(value)}`;
  }
  if (attribute) attribute += '"';
  styleAttributes.set(input, attribute);
  return attribute;
}

function escape(value: string): string {
  return value.replace(escapable, (char) => escapes[char]);
}

/**
 * Parse a `style` attribute like `style-to-js` with `reactCompat`, reading declarations the way `inline-style-parser` does.
 */
export function parseStyle(input: string): Record<string, string> {
  const style: Record<string, string> = {};
  let i = comments(input, skipSpace(input, 0));

  for (;;) {
    const start = i;
    // a name of `[-\w]` only has no comments, and is a custom property when it starts with `--`
    let plain = true;
    let code = input.charCodeAt(i);
    while (is(code, PROPERTY)) {
      if (!is(code, CUSTOM)) plain = false;
      code = input.charCodeAt(++i);
    }
    if (i === start) break;

    if (code === 91) {
      let end = i + 1;
      while (is(input.charCodeAt(end), BRACKET)) end++;
      if (end > i + 1 && input.charCodeAt(end) === 93) {
        i = end + 1;
        plain = false;
      }
    }
    const name = plain ? input.slice(start, i) : removeComments(input.slice(start, i));
    // a single comment may follow the name
    i = comment(input, skipSpace(input, i));
    if (input.charCodeAt(i) !== 58) throw new Error(styleError);

    const valueStart = skipSpace(input, i + 1);
    i = valueEnd(input, valueStart);
    const value = removeComments(input.slice(valueStart, i)).trim();
    if (value) style[styleName(name)] = value;

    while (input.charCodeAt(i) === 59 || isSpace(input.charCodeAt(i))) i++;
    i = comments(input, i);
  }

  return style;
}

/** where a value ends: at `;` or `}` outside of strings and `url()` */
function valueEnd(input: string, i: number): number {
  while (i < input.length) {
    const code = input.charCodeAt(i);
    if (!is(code, VALUE)) {
      i++;
    } else if (code === 59 || code === 125) {
      break;
    } else if (code === 117) {
      i = (input.startsWith('url(', i) && urlEnd(input, i + 4)) || i + 1;
    } else {
      i = quoteEnd(input, i, code) ?? i + 1;
    }
  }
  return i;
}

/** the end of a closed string, its escapes can be any character */
function quoteEnd(input: string, start: number, quote: number): number | undefined {
  for (let i = start + 1; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code === 92) i++;
    else if (code === quote) return i + 1;
  }
}

/** the end of `url()` from `start` after `url(`, its argument is a string or else any text without `)` */
function urlEnd(input: string, start: number): number | undefined {
  const code = input.charCodeAt(start);
  if (code === 34 || code === 39) {
    const end = quoteEnd(input, start, code);
    if (end !== undefined && input.charCodeAt(end) === 41) return end + 1;
  }
  const end = input.indexOf(')', start);
  if (end !== -1) return end + 1;
}

function comments(input: string, i: number): number {
  for (let next = comment(input, i); next !== i; next = comment(input, i)) i = next;
  return i;
}

function comment(input: string, i: number): number {
  if (input.charCodeAt(i) !== 47 || input.charCodeAt(i + 1) !== 42) return i;

  const end = input.indexOf('*/', i + 2);
  if (end === -1) throw new Error(styleError);
  return skipSpace(input, end + 2);
}

function removeComments(value: string): string {
  let out = '';
  let last = 0;
  for (let start = value.indexOf('/*'); start !== -1; start = value.indexOf('/*', last)) {
    const end = value.indexOf('*/', start + 2);
    if (end === -1) break;
    out += value.slice(last, start);
    last = end + 2;
  }
  return last === 0 ? value : out + value.slice(last);
}

/** like `hast-util-to-jsx-runtime`: custom properties are case-sensitive, the others are camel cased for React */
function styleName(name: string): string {
  if (name.startsWith('--')) return name;
  let lower = name.toLowerCase();
  // `-ms-` stays lowercase for React
  if (lower.startsWith('-ms-')) lower = lower.slice(1);
  return lower.includes('-')
    ? lower.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase())
    : lower;
}

function skipSpace(input: string, i: number): number {
  while (isSpace(input.charCodeAt(i))) i++;
  return i;
}

/** `\s` of regular expressions */
function isSpace(code: number): boolean {
  return (
    code === 32 ||
    (code >= 9 && code <= 13) ||
    (code > 127 && String.fromCharCode(code).trim() === '')
  );
}

function is(code: number, flag: number): boolean {
  return code < 128 && (chars[code] & flag) !== 0;
}
