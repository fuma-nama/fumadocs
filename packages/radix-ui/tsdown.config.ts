import { defineConfig } from 'tsdown';
import { Scanner } from '@tailwindcss/oxide';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { x } from 'tinyexec';
import { packageTranslationsPlugin } from '../shared/compile-package-translations.ts';
import { vendorPlugin } from '../shared/vendor-plugin.ts';

export default defineConfig({
  format: 'esm',
  target: 'es2023',
  platform: 'browser',
  // rolldown inlines it on browser platform, leave it to the app's bundler
  define: {
    'process.env.NODE_ENV': 'process.env.NODE_ENV',
  },
  entry: [
    './src/*.{ts,tsx}',
    './src/{components,contexts,provider,tailwind,og}/**/*.{ts,tsx}',
    './src/layouts/*/index.tsx',
    './src/layouts/*/page/index.tsx',
    './src/layouts/**/slots/*',
    './src/layouts/home/{navbar,not-found}.tsx',
    './src/utils/use-*.{ts,tsx}',
    './src/legacy/*',
  ],
  fixedExtension: false,
  unbundle: true,
  ignoreWatch: ['src/.translations/**'],
  dts: {
    sourcemap: false,
  },
  css: {
    inject: true,
  },
  plugins: [packageTranslationsPlugin({ extraKeys: ['displayName'] }), vendorPlugin()],
  async onSuccess() {
    await compileInline();
    await x('tailwindcss', ['-i', 'css/style.css', '-o', './dist/style.css'], {
      nodeOptions: { stdio: 'inherit' },
    });
  },
  exports: {
    exclude: ['mdx.server', 'tailwind/typography'],
    customExports: {
      './style.css': './dist/style.css',
      './css/*': './css/*',
      './utils/get-sidebar-tabs': './dist/components/sidebar/tabs/index.js',
      './components/tabs.unstyled': './dist/components/ui/tabs.js',
      './mdx': {
        types: './dist/mdx.d.ts',
        node: './dist/mdx.server.js',
        import: './dist/mdx.js',
      },
    },
  },
});

async function compileInline() {
  await mkdir('css/generated', { recursive: true });
  const scanner = new Scanner({
    sources: [
      {
        base: path.resolve('src'),
        pattern: 'components/**/*.{ts,tsx}',
        negated: false,
      },
      {
        base: path.resolve('src'),
        pattern: 'layouts/shared/**/*.{ts,tsx}',
        negated: false,
      },
      {
        base: path.resolve('src'),
        pattern: '*.{ts,tsx}',
        negated: false,
      },
    ],
  });

  const commonNames = scanner.scan();
  await writeFile('css/generated/shared.css', namesToFile(commonNames));

  const layouts = ['flux', 'notebook', 'home', 'docs', 'glass'];
  const commonNameSet = new Set(commonNames);

  for (const layout of layouts) {
    const scanner = new Scanner({
      sources: [
        {
          base: path.resolve('src'),
          pattern: `layouts/${layout}/**/*.{ts,tsx}`,
          negated: false,
        },
      ],
    });

    await writeFile(
      `css/generated/${layout}.css`,
      namesToFile(scanner.scan().filter((name) => !commonNameSet.has(name))),
    );
  }

  console.log('generated CSS files');
}

function namesToFile(names: string[]) {
  return `@source inline(${JSON.stringify(names.join(' '))});`;
}
