package main

import (
  "bytes"
  "encoding/json"
  "fmt"
  "io"
  "log"
  "net/http"
)

const query = `query Orders {
  orders {
    id
  }
}`

func main() {
  body, _ := json.Marshal(map[string]any{"query": query})
  req, err := http.NewRequest("POST", "https://api.example.com/graphql", bytes.NewReader(body))
  if err != nil {
    log.Fatalf("create GraphQL request: %v", err)
  }
  req.Header.Set("Content-Type", "application/json")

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
}