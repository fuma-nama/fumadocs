import { Scanner } from '@tailwindcss/oxide';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { defineConfig } from 'tsdown';
import { vendorPlugin } from '../shared/vendor-plugin.ts';

export default defineConfig({
  plugins: [vendorPlugin()],
  entry: [
    'src/index.ts',
    'src/source.ts',
    'src/renderer.tsx',
    'src/file.ts',
    'src/client.ts',
    'src/press.tsx',
  ],
  format: 'esm',
  target: 'es2023',
  // bundled icons have `'use client'` modules, which chunks with server components would lose
  unbundle: true,
  fixedExtension: false,
  dts: {
    sourcemap: false,
  },
  deps: {
    onlyBundle: ['lucide-react'],
  },
  async onSuccess() {
    await compileInline();
  },
});

async function compileInline() {
  await mkdir('css/generated', { recursive: true });
  const scanner = new Scanner({
    sources: [
      {
        base: path.resolve('src'),
        pattern: '**/*.{ts,tsx}',
        negated: false,
      },
    ],
  });
  await writeFile('css/generated/shared.css', namesToFile(scanner.scan()));

  console.log('generated CSS files');
}

function namesToFile(names: string[]) {
  return `@source inline(${JSON.stringify(names.join(' '))});`;
}
