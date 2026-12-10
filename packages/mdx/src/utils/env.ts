/**
 * A copy of `process.env`, to start a process with.
 *
 * Turbopack compiles a file again when a variable its loader read changes. A new process gets every variable, which
 * counts as reading them all, and Next.js changes one on every build: its start time.
 */
export function copyEnv(): NodeJS.ProcessEnv {
  // descriptors, reading the values off `process.env` is what Turbopack tracks
  return Object.create(Object.prototype, Object.getOwnPropertyDescriptors(process.env));
}
