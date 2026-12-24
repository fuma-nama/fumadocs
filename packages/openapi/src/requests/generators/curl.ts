import { shellQuote } from 'shared-api/codegen';
import { formFields, inputToString } from '@/requests/string-utils';
import { resolveMediaType } from '@/requests/media/resolve-adapter';
import type { CodeUsageGenerator } from '@/requests/generators';

export const curl: CodeUsageGenerator = {
  label: 'cURL',
  lang: 'bash',
  generate(data, { mediaAdapters }) {
    const s: string[] = [];
    const method = data.method.toUpperCase();
    // `-X HEAD` still waits for the body that `Content-Length` announces
    s.push(`curl ${method === 'HEAD' ? '--head' : `-X ${method}`} ${shellQuote(data.url)}`);

    for (const header in data.header) {
      s.push(`-H ${shellQuote(`${header}: ${data.header[header].value}`)}`);
    }

    for (const k in data.cookie) {
      s.push(`--cookie ${shellQuote(`${k}=${data.cookie[k].value}`)}`);
    }

    const type = data.bodyMediaType && resolveMediaType(data.bodyMediaType, mediaAdapters);
    if (data.body && type === 'multipart/form-data') {
      for (const [key, value] of formFields(data.body)) {
        // `-F` uploads a file for `@`, but also reads one for `<`, unquotes `"` and cuts the value at `;`
        const flag = /^[<"]|^(?!@).*;/s.test(value) ? '--form-string' : '-F';
        s.push(`${flag} ${shellQuote(`${key}=${value}`)}`);
      }
    } else if (type && type !== 'multipart/form-data' && data.body !== undefined) {
      s.push(`-H 'Content-Type: ${data.bodyMediaType}'`);
      const body = inputToString(data.body, type);
      // `-d` reads a file for `@`
      s.push(`${body.startsWith('@') ? '--data-raw' : '-d'} ${shellQuote(body)}`);
    }

    return s.join(' \\\n  ');
  },
};
