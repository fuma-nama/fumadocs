/**
 * Run `fn`, which starts a process, on a copy of `process.env`.
 *
 * Turbopack compiles a file again when a variable its loader read changes. A new process gets every variable, which
 * counts as reading them all, and Next.js changes one on every build: its start time.
 */
export function withEnvCopy<T>(fn: () => T): T {
  const env = process.env;
  // descriptors, reading the values off `env` is what Turbopack tracks
  process.env = Object.create(Object.prototype, Object.getOwnPropertyDescriptors(env));
  try {
    return fn();
  } finally {
    process.env = env;
  }
}
