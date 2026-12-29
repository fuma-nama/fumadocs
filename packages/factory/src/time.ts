import { addAbortListener } from 'node:events';
import { reached } from './agent';

/** a signal for the end of a run. It also keeps Node.js open for a tool that waits for nothing. */
export function until(end: number): Disposable & { signal: AbortSignal } {
  const time = new AbortController();
  const timeout = setTimeout(
    () => time.abort(new Error(reached('minutes'))),
    Math.max(0, end - Date.now()),
  );
  return { signal: time.signal, [Symbol.dispose]: () => clearTimeout(timeout) };
}

/** also ends the wait for what ignores the signal, like a tool */
export function within<T>(signal: AbortSignal, work: PromiseLike<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    addAbortListener(signal, () => reject(signal.reason));
    work.then(resolve, reject);
  });
}
