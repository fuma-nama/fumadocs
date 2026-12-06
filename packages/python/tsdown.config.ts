import { defineConfig } from 'tsdown';
import { vendorPlugin } from '../shared/vendor-plugin.ts';

export default defineConfig({
  plugins: [vendorPlugin()],
  entry: ['./src/index.ts', './src/components/index.tsx'],
  format: 'esm',
  unbundle: true,
  dts: {
    sourcemap: false,
  },
  fixedExtension: false,
  target: 'es2023',
  deps: {
    onlyBundle: ['lucide-react'],
  },
});
