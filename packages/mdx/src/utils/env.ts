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

/**
 * A variable that the Next.js integration changes on every build.
 *
 * Turbopack keeps a failed compile like an output, also when the fix is not a change to a file it depends on, like a
 * file that an import was missing. A loader that fails reads the variable, to compile again in the next build.
 */
export const BuildEnv = 'FUMADOCS_MDX_BUILD';
