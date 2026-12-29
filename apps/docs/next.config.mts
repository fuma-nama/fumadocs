import createBundleAnalyzer from '@next/bundle-analyzer';
import { createMDX } from 'fumadocs-mdx/next';
import { createNextStory } from '@fumadocs/story/next';
import type { NextConfig } from 'next';
import { defaultFramework, frameworks } from './lib/framework.ts';
import { frameworkPages } from './lib/remark-framework-links.ts';
import { i18n } from './lib/i18n.ts';

const withAnalyzer = createBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

const config: NextConfig = {
  reactStrictMode: true,
  logging: {
    fetches: {
      fullUrl: true,
    },
  },
  allowedDevOrigins: ['192.168.52.84'],
  serverExternalPackages: ['ts-morph', 'typescript', 'shiki', '@takumi-rs/core'],
  // the landing page reads the theme presets when it re-renders
  outputFileTracingIncludes: {
    '/': ['./node_modules/fumadocs-ui/css/**/*.css'],
  },
  images: {
    // 50 for the showcase's screenshot thumbnails
    qualities: [50, 75],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
        port: '',
      },
    ],
  },
  async rewrites() {
    const { defaultLanguage, languages } = i18n;

    return {
      // the default language has no prefix, a routing rule instead of running the proxy on every request.
      // Paths with a dot are files without a locale.
      beforeFiles: [
        { source: '/', destination: `/${defaultLanguage}` },
        {
          source: `/:path((?!(?:${languages.join('|')})(?:/|$)|api/|_next/|og/|llms\\.mdx/|export/)[^.]+)`,
          destination: `/${defaultLanguage}/:path`,
        },
      ],
    };
  },
  async redirects() {
    const values = frameworks.map((item) => item.value).join('|');
    const pages = [...frameworkPages].join('|');

    return [
      { source: `/${i18n.defaultLanguage}`, destination: '/', permanent: false },
      { source: `/${i18n.defaultLanguage}/:path*`, destination: '/:path*', permanent: false },
      // the pages of each framework became one page per framework
      {
        source: `/docs/:page(manual-installation|internationalization)/:framework(${values})`,
        destination: '/docs/:framework/:page',
        permanent: true,
      },
      {
        source: '/docs/integrations/story/:page(next|vite)',
        destination: '/docs/integrations/story#installation',
        permanent: true,
      },
      {
        source: `/docs/:framework(${values})/integrations/:api(openapi|asyncapi)/generate-files`,
        destination: '/docs/:framework/integrations/:api/server#generating-pages',
        permanent: true,
      },
      // Factory Cloud has its own docs
      {
        source: '/docs/cli/factory/cloud',
        destination: 'https://factory.fumadocs.dev/docs',
        permanent: true,
      },
      {
        source: '/docs/cli/factory/api/:path*',
        destination: 'https://factory.fumadocs.dev/docs/api/:path*',
        permanent: true,
      },
      {
        source: '/docs/cli/factory/:path*',
        destination: '/docs/integrations/factory/:path*',
        permanent: true,
      },
      {
        source: `/docs/:path((?:${pages})(?:/.*)?)`,
        destination: `/docs/${defaultFramework}/:path`,
        permanent: false,
      },
      // Markdown versions, see `proxy.ts`
      {
        source: `/docs/:path((?:${pages})(?:/[^.]+)?\\.mdx?)`,
        destination: `/docs/${defaultFramework}/:path`,
        permanent: false,
      },
    ];
  },
};

const withStory = createNextStory();
const withMDX = createMDX();

export default withAnalyzer(withStory(withMDX(config)));
