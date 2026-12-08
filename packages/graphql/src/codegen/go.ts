import { goString } from 'shared-api/codegen';
import type { CodeUsageGenerator } from '@/codegen';

export const go: CodeUsageGenerator = {
  label: 'Go',
  lang: 'go',
  generate({ url, query, variables, headers }) {
    let out = `package main

import (
  "bytes"
  "encoding/json"
  "fmt"
  "io"
  "log"
  "net/http"
)

const query = ${goString(query)}
`;
    if (variables) out += `\nconst variables = ${goString(JSON.stringify(variables, null, 2))}\n`;
    out += `
func main() {
  body, _ := json.Marshal(map[string]any{"query": query${variables ? ', "variables": json.RawMessage(variables)' : ''}})
  req, err := http.NewRequest("POST", ${JSON.stringify(url)}, bytes.NewReader(body))
  if err != nil {
    log.Fatalf("create GraphQL request: %v", err)
  }
  req.Header.Set("Content-Type", "application/json")
`;
    for (const name in headers) {
      out += `  req.Header.Set(${JSON.stringify(name)}, ${JSON.stringify(headers[name])})\n`;
    }

    return `${out}
  res, err := http.DefaultClient.Do(req)
  if err != nil {
    log.Fatalf("send GraphQL request: %v", err)
  }
  defer res.Body.Close()
  resBody, err := io.ReadAll(res.Body)
  if err != nil {
    log.Fatalf("read GraphQL response: %v", err)
  }

  fmt.Println(string(resBody))
}`;
  },
};
