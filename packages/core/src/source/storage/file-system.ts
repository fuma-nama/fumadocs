import { dirname } from '../path';

/**
 * In memory file system.
 */
export class FileSystem<File> {
  files: Map<string, File>;
  folders = new Map<string, Set<string>>();

  constructor(inherit?: FileSystem<File>) {
    this.files = new Map(inherit?.files);
    if (inherit) {
      for (const [k, v] of inherit.folders) {
        // copy: `write`/`makeDir`/`delete` mutate these sets, which must not leak into `inherit`
        this.folders.set(k, new Set(v));
      }
    } else {
      this.folders.set('', new Set());
    }
  }

  read(path: string): File | undefined {
    return this.files.get(path);
  }

  /**
   * get the direct children of folder (in virtual file path)
   */
  readDir(path: string): string[] | undefined {
    const children = this.folders.get(path);
    return children && Array.from(children);
  }

  write(path: string, file: File): void {
    if (!this.files.has(path)) {
      const dir = dirname(path);
      this.makeDir(dir);
      this.folders.get(dir)!.add(path);
    }

    this.files.set(path, file);
  }

  /**
   * Delete files at specified path.
   *
   * @param path - the target path.
   * @param [recursive=false] - if set to `true`, it will also delete directories.
   */
  delete(path: string, recursive = false): boolean {
    if (!this.files.delete(path)) {
      const children = recursive ? this.folders.get(path) : undefined;
      if (!children) return false;

      for (const child of children) this.delete(child, true);
      // the root always exists
      if (path !== '') this.folders.delete(path);
    }

    this.folders.get(dirname(path))?.delete(path);
    return true;
  }

  getFiles(): string[] {
    return Array.from(this.files.keys());
  }

  makeDir(path: string): void {
    if (this.folders.has(path)) return;
    const cur: string[] = [];
    let parentPath = '';

    for (const seg of path.split('/')) {
      cur.push(seg);
      const curPath = cur.join('/');

      if (!this.folders.has(curPath)) {
        this.folders.set(curPath, new Set());
        this.folders.get(parentPath)!.add(curPath);
      }

      parentPath = curPath;
    }
  }
}
