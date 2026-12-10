import type { PatternScanner, RegexEngine } from 'shiki';
import { createShikiFactory } from '.';

interface Search {
  scanner: PatternScanner;
  content: string;
  start: number;
  options: number;
  match: ReturnType<PatternScanner['findNextMatchSync']>;
}

/**
 * Shiki tokenizes a code block once per theme, with the same searches: the ones of a pass answer the next pass over
 * the code.
 */
function replaySearches(engine: RegexEngine): RegexEngine {
  let tape: Search[] = [];
  /** the search to replay next, `-1` while recording */
  let cursor = -1;
  function reset() {
    tape = [];
    cursor = -1;
  }

  return {
    createString: (s) => engine.createString(s),
    createScanner(patterns) {
      const scanner = engine.createScanner(patterns);
      const find = scanner.findNextMatchSync.bind(scanner);

      scanner.findNextMatchSync = (string, start, options) => {
        const content = typeof string === 'string' ? string : string.content;
        // while recording, the first search again starts another pass
        const next = tape.at(Math.max(cursor, 0));
        if (
          next?.scanner === scanner &&
          next.start === start &&
          next.options === options &&
          next.content === content
        ) {
          cursor = Math.max(cursor, 0) + 1;
          return next.match;
        }

        if (cursor !== -1) reset();
        // the passes over a code block run in one call
        if (tape.length === 0) queueMicrotask(reset);
        const match = find(string, start, options);
        tape.push({ scanner, content, start, options, match });
        return match;
      };
      return scanner;
    },
  };
}

export const defaultShikiFactory = createShikiFactory({
  async init(options) {
    const { createHighlighter, createJavaScriptRegexEngine } = await import('shiki');

    return createHighlighter({
      langs: [],
      themes: [],
      langAlias: options?.langAlias,
      engine: replaySearches(createJavaScriptRegexEngine()),
    });
  },
});

/** factory using the WASM powered Regex engine */
export const wasmShikiFactory = createShikiFactory({
  async init(options) {
    const { createHighlighter, createOnigurumaEngine } = await import('shiki');

    return createHighlighter({
      langs: [],
      themes: [],
      langAlias: options?.langAlias,
      engine: replaySearches(await createOnigurumaEngine(import('shiki/wasm'))),
    });
  },
});
