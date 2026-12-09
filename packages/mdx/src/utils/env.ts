/**
 * Start a process in `fn`, which gets a copy of the environment.
 *
 * Turbopack compiles a file again when a variable that its loader read changes. Without this, the copy is a read of
 * every variable, and one of them changes on every build: the start time that Next.js sets.
 */
export function startProcess<T>(fn: () => T): T {
  const env = process.env;
  process.env = Object.create(Object.prototype, Object.getOwnPropertyDescriptors(env));
  try {
    return fn();
  } finally {
    process.env = env;
  }
}
