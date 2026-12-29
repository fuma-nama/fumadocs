/** characters that a tool returns */
export const maxOutput = 30_000;

/** text or JSON data as the agent gets it, with at most `room` characters */
export function textOf(data: unknown, room = maxOutput): string {
  let text = typeof data === 'string' ? data : (JSON.stringify(data ?? undefined) ?? '');
  const left = text.length - room;
  if (left > 0) text = `${text.slice(0, room)}\n[${left} characters left out]`;
  return text.toWellFormed() || '(nothing)';
}
