import { mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';

export interface TempDir {
  path: string;
  /** Lista archivos (rutas absolutas) ordenados por nombre. */
  listFiles(): Promise<string[]>;
  dispose(): Promise<void>;
}

/** Crea directorios temporales aislados por descarga. */
export class TempStorage {
  constructor(private readonly baseDir: string) {}

  async init(): Promise<void> {
    await mkdir(this.baseDir, { recursive: true });
    // Limpia restos de ejecuciones anteriores (p. ej. tras un crash).
    for (const entry of await readdir(this.baseDir)) {
      await rm(path.join(this.baseDir, entry), { recursive: true, force: true });
    }
  }

  async create(prefix = 'dl-'): Promise<TempDir> {
    await mkdir(this.baseDir, { recursive: true });
    const dir = await mkdtemp(path.join(this.baseDir, prefix));
    return {
      path: dir,
      listFiles: () => listFilesRecursive(dir),
      dispose: () => rm(dir, { recursive: true, force: true }),
    };
  }
}

async function listFilesRecursive(dir: string): Promise<string[]> {
  const result: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...(await listFilesRecursive(full)));
    else if (entry.isFile()) result.push(full);
  }
  return result.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export async function fileSize(file: string): Promise<number> {
  return (await stat(file)).size;
}
