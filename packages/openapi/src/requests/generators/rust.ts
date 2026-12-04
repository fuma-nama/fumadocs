import { cookieString, doubleQuote, indent, standardMethods } from '@/requests/string-utils';
import type { CodeUsageGenerator } from '@/requests/generators';
import { generateBodyExample } from '@/requests/media/adapter';
import { resolveMediaType } from '@/requests/media/resolve-adapter';

export const rust: CodeUsageGenerator = {
  label: 'Rust',
  lang: 'rust',
  generate(data, { mediaAdapters }) {
    const body = generateBodyExample(data, mediaAdapters, { lang: 'rust' });
    const multipart =
      data.bodyMediaType &&
      resolveMediaType(data.bodyMediaType, mediaAdapters) === 'multipart/form-data';
    const method = standardMethods.has(data.method)
      ? `Method::${data.method.toUpperCase()}`
      : `Method::from_bytes(b${doubleQuote(data.method.toUpperCase())}).unwrap()`;
    const request = [`.request(${method}, url)`];

    for (const k in data.header) {
      request.push(`.header(${doubleQuote(k)}, ${doubleQuote(data.header[k].value)})`);
    }

    const cookie = cookieString(data.cookie);
    if (cookie) request.push(`.header("Cookie", ${doubleQuote(cookie)})`);
    if (body && multipart) {
      request.push('.multipart(body)');
    } else if (body) {
      request.push(`.header("Content-Type", ${doubleQuote(data.bodyMediaType!)})`, '.body(body)');
    }
    request.push('.send()', '.await?', '.text()', '.await?;');

    // a text body is a single statement, its next lines are inside the string literal
    return `use reqwest::{Client, Method, Result};

#[tokio::main]
async fn main() -> Result<()> {
  let client = Client::new();

  let url = ${doubleQuote(data.url)};
${body ? `${multipart ? indent(body) : `  ${body}`}\n` : ''}
  let res = client
${indent(request.join('\n'), 2)}

  println!("{}", res);
  Ok(())
}`;
  },
};
