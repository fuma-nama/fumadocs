package main

import (
  "bytes"
  "encoding/json"
  "fmt"
  "io"
  "log"
  "net/http"
)

const query = `query Customer($id: ID!) {
  customer(id: $id) {
    id
    name
    contact {
      email
      phone
    }
    orders {
      id
      status
      createdAt
      total
      customer {
        id
        name
      }
    }
  }
}`

const variables = `{
  "id": "1"
}`

func main() {
  body, _ := json.Marshal(map[string]any{"query": query, "variables": json.RawMessage(variables)})
  req, err := http.NewRequest("POST", "https://api.example.com/graphql", bytes.NewReader(body))
  if err != nil {
    log.Fatalf("create GraphQL request: %v", err)
  }
  req.Header.Set("Content-Type", "application/json")
  req.Header.Set("Authorization", "Bearer <token>")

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