# @fumari/oxc-wasm

Parse JavaScript and TypeScript with [Oxc](https://oxc.rs) compiled to WebAssembly, one 0.88 MB file for every platform.

```ts
import { analyze, parse, stripTypes } from '@fumari/oxc-wasm';

// ESTree (TS-ESTree for TypeScript), with UTF-16 offsets
parse('const a: number = 1;', 'ts');

// the program and the symbols of its module scope, with the offsets of their value references
analyze('import { a } from "lib"; a();', 'ts');

// 'const a = 1;', comments and formatting kept as written
stripTypes('const a: number = 1;', 'ts');
```

Rebuild `oxc.wasm` with `pnpm build:wasm`, which needs [rustup](https://rustup.rs).
