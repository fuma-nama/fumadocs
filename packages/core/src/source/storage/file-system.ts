import { dirname } from '../path';

/**
 * In memory file system.
 */
export class FileSystem<File> {
  files: Map<string, File>;
  folders = new Map<string, string[]>();

  constructor(inherit?: FileSystem<File>) {
    this.files = new Map(inherit?.files);
    if (inherit) {
      for (const [k, v] of inherit.folders) {
        // copy: `write`/`makeDir` mutate these arrays, which must not leak into `inherit`
        this.folders.set(k, [...v]);
      }
    } else {
      this.folders.set('', []);
    }
  }

  read(path: string): File | undefined {
    return this.files.get(path);
  }

  /**
   * get the direct children of folder (in virtual file path)
   */
  readDir(path: string): string[] | undefined {
    return this.folders.get(path);
  }

  write(path: string, file: File): void {
    if (!this.files.has(path)) {
      const dir = dirname(path);
      this.makeDir(dir);
      this.readDir(dir)?.push(path);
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
    if (this.files.delete(path)) {
      this.unlink(path);
      return true;
    }

    if (recursive) {
      const folder = this.folders.get(path);
      if (!folder) return false;

      // copy: deleting a child removes it from the folder
      for (const child of [...folder]) {
        this.delete(child, true);
      }
      // the root folder always exists
      if (path !== '') {
        this.folders.delete(path);
        this.unlink(path);
      }
      return true;
    }

    return false;
  }

  /** remove a path from its parent folder */
  private unlink(path: string): void {
    const siblings = this.folders.get(dirname(path));
    const idx = siblings?.indexOf(path) ?? -1;
    if (idx !== -1) siblings!.splice(idx, 1);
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
        this.folders.set(curPath, []);
        this.folders.get(parentPath)!.push(curPath);
      }

      parentPath = curPath;
    }
  }
}
