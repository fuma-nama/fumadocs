---
packages:
  fumadocs-core: patch
---

### Include code regions that contain named nested regions

- `<include>` no longer fails to find a `#region` when it holds nested regions with named `#endregion` markers and is closed by an unnamed `#endregion`.
