import { frontmatter } from '@/content/md/frontmatter';
import { test, expect } from 'vitest';

test('parse frontmatter', () => {
  expect(frontmatter('---\ntitle: hello world\ndescription: I love Fumadocs\n---\nwow looks cool.'))
    .toMatchInlineSnapshot(`
      {
        "content": "wow looks cool.",
        "data": {
          "description": "I love Fumadocs",
          "title": "hello world",
        },
        "matter": "---
      title: hello world
      description: I love Fumadocs
      ---
      ",
      }
    `);

  expect(
    frontmatter(
      '---\r\ntitle: hello world\r\ndescription: I love Fumadocs\r\n---\r\nwow looks cool.',
    ),
  ).toMatchInlineSnapshot(`
      {
        "content": "wow looks cool.",
        "data": {
          "description": "I love Fumadocs",
          "title": "hello world",
        },
        "matter": "---
      title: hello world
      description: I love Fumadocs
      ---
      ",
      }
    `);

  expect(frontmatter('--- \ntitle: hello world\r\n---\r\nwow looks cool.')).toMatchInlineSnapshot(`
      {
        "content": "--- 
      title: hello world
      ---
      wow looks cool.",
        "data": {},
        "matter": "",
      }
    `);
});

test('parse frontmatter after a UTF-8 byte order mark', () => {
  const matter = '---\r\ntitle: Hello\r\n---\r\n';

  expect(frontmatter(`\uFEFF${matter}# Content`)).toEqual({
    matter,
    data: { title: 'Hello' },
    content: '# Content',
  });
});

test('parse an empty frontmatter', () => {
  expect(frontmatter('---\n---\n# Hello')).toEqual({
    matter: '---\n---\n',
    data: {},
    content: '# Hello',
  });

  // a thematic break later in the content is not the end of the frontmatter
  expect(frontmatter('---\r\n---\r\n# Hello\n\ntext\n\n---\n\nmore').content).toBe(
    '# Hello\n\ntext\n\n---\n\nmore',
  );
});
