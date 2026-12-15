'use client';
import { DynamicCodeBlock } from 'fumadocs-ui/components/dynamic-codeblock';
import { useState } from 'react';
import catppuccinLatte from '@pierre/highlights/themes/catppuccin-latte';
import catppuccinMocha from '@pierre/highlights/themes/catppuccin-mocha';

const languages = ['js', 'ts', 'tsx', 'json', 'css', 'html', 'bash', 'python', 'rust', 'go'];

export default function Example() {
  const [lang, setLang] = useState('js');
  const [code, setCode] = useState('console.log("This is pre-rendered")');

  return (
    <div className="prose flex flex-col gap-4 rounded-lg bg-fd-background p-4">
      <div className="not-prose flex flex-col rounded-lg bg-fd-secondary text-fd-secondary-foreground">
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          className="w-fit bg-transparent px-4 py-2 text-sm focus-visible:outline-hidden"
        >
          {languages.map((lang) => (
            <option value={lang} key={lang} className="bg-fd-card text-fd-card-foreground">
              {lang}
            </option>
          ))}
        </select>
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="bg-transparent px-4 py-2 text-sm focus-visible:outline-hidden"
        />
      </div>
      <DynamicCodeBlock
        lang={lang}
        code={code}
        options={{
          themes: { light: catppuccinLatte, dark: catppuccinMocha },
        }}
      />
    </div>
  );
}
