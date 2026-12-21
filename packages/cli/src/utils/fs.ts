import fs from 'node:fs/promises';

export function ignoreMissing(error: NodeJS.ErrnoException) {
  // a file can have the name of a folder in the path
  if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  return null;
}

/** the content of a JSON file, `{}` when it's missing */
export async function readJson<T extends object>(file: string): Promise<Partial<T>> {
  const content = await fs.readFile(file, 'utf-8').catch(ignoreMissing);
  if (content === null) return {};
  try {
    return JSON.parse(content);
  } catch (cause) {
    throw new Error(`can't read ${file}: ${(cause as Error).message}`, { cause });
  }
}

export async function exists(pathLike: string): Promise<boolean> {
  try {
    await fs.access(pathLike);
    return true;
  } catch {
    return false;
  }
}
