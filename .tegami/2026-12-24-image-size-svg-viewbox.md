---
packages:
  '@fumari/image-size': patch
---

### Read SVG `viewBox` values with any separator

- An SVG sized only by a `viewBox` like `0,0,100,50`, or with several spaces or line breaks between the values, now reports its size instead of none.
