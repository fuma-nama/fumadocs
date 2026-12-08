---
packages:
  '@fumadocs/asyncapi': patch
---

### Correct AMQP virtual hosts in code samples

- JavaScript and Python examples connect to the virtual host specified by the channel binding when the server URL already has a path.
