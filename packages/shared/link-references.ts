type LinkTarget = { url: string } | { identifier: string };

export function linkReferences<T>() {
  const definitions = new Map<string, string>();
  const links: { target: LinkTarget; data: T }[] = [];

  return {
    definition({ identifier, url }: { identifier: string; url: string }) {
      if (!definitions.has(identifier)) definitions.set(identifier, url);
    },
    link(node: LinkTarget, data: T) {
      const target = 'url' in node ? { url: node.url } : { identifier: node.identifier };
      links.push({ target, data });
    },
    resolve<U>(format: (href: string, data: T) => U): U[] {
      const out: U[] = [];
      for (const { target, data } of links) {
        const href = 'url' in target ? target.url : definitions.get(target.identifier);
        if (href !== undefined) out.push(format(href, data));
      }
      return out;
    },
  };
}
