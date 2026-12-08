import { csharpRawString } from 'shared-api/codegen';
import type { CodeUsageGenerator } from '@/codegen';

export const csharp: CodeUsageGenerator = {
  label: 'C#',
  lang: 'csharp',
  generate({ url, query, variables, headers }) {
    let out = `using System;
using System.Net.Http;
using System.Text;
using System.Text.Json.Nodes;

var query = ${csharpRawString(query)};

`;
    if (variables) {
      out += `var variables = JsonNode.Parse(${csharpRawString(JSON.stringify(variables, null, 2))});\n\n`;
    }
    // `JsonNode` serializes without reflection, which file-based apps disable
    out += `var body = new JsonObject { ["query"] = query${variables ? ', ["variables"] = variables' : ''} };

var client = new HttpClient();
`;
    let contentType: string | undefined;
    for (const name in headers) {
      if (name.toLowerCase() === 'content-type') {
        contentType = headers[name];
        continue;
      }
      out += `client.DefaultRequestHeaders.Add(${JSON.stringify(name)}, ${JSON.stringify(headers[name])});\n`;
    }

    out += `
var content = new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json");
`;
    if (contentType !== undefined) {
      out += `content.Headers.ContentType = System.Net.Http.Headers.MediaTypeHeaderValue.Parse(${JSON.stringify(contentType)});\n`;
    }

    return `${out}var response = await client.PostAsync(${JSON.stringify(url)}, content);
Console.WriteLine(await response.Content.ReadAsStringAsync());`;
  },
};
