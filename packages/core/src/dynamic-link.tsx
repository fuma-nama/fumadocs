'use client';

import { useMemo } from 'react';
import Link, { type LinkProps } from './link';
import { useParams } from '@/framework';

export type DynamicLinkProps = LinkProps;

/**
 * Extends the default `Link` component
 *
 * It supports dynamic hrefs, which means you can use `/[lang]/my-page` with `dynamicHrefs` enabled
 */

export function DynamicLink({ href, ref, ...props }: DynamicLinkProps) {
  const params = useParams();

  const url = useMemo(() => (href ? updateHref(href, params) : href), [params, href]);

  return <Link ref={ref} href={url} {...props} />;
}

export function updateHref(href: string, params: Record<string, string | string[]>) {
  const pathEnd = href.search(/[?#]/);

  return href.replace(/\[([^\]/]+)]\/?/g, (match, key: string, offset: number) => {
    const value = Object.hasOwn(params, key) ? params[key] : undefined;
    const text = Array.isArray(value) ? value.join('/') : value;
    // a missing param leaves the path, other brackets are literal (e.g. `?filter[name]=x`)
    if (!text) return pathEnd !== -1 && offset > pathEnd ? match : '';

    return match.endsWith('/') ? `${text}/` : text;
  });
}

export default DynamicLink;
