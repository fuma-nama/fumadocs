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

  // spaces after the closing `---` are allowed, as before
  expect(frontmatter('---\ntitle: hello\n---   \n# Hello')).toEqual({
    matter: '---\ntitle: hello\n---   \n',
    data: { title: 'hello' },
    content: '# Hello',
  });

  // `---` followed by text is not the end of an empty block
  expect(frontmatter('---\n---custom: value\n---\n# Hello')).toEqual({
    matter: '---\n---custom: value\n---\n',
    data: { '---custom': 'value' },
    content: '# Hello',
  });
});
