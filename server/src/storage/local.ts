import fs from "node:fs/promises";
import path from "node:path";
import type { FileStorage } from "./types.js";

export class LocalFileStorage implements FileStorage {
  private readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  private resolve(relativePath: string): string {
    const target = path.resolve(this.root, relativePath);
    if (!target.startsWith(this.root)) {
      throw new Error("Ruta de almacenamiento no permitida.");
    }
    return target;
  }

  async save(relativePath: string, data: Buffer): Promise<void> {
    const target = this.resolve(relativePath);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, data);
  }

  async read(relativePath: string): Promise<Buffer> {
    return fs.readFile(this.resolve(relativePath));
  }

  async delete(relativePath: string): Promise<void> {
    try {
      await fs.unlink(this.resolve(relativePath));
    } catch {
      // El archivo puede no existir; el borrado es idempotente.
    }
  }
}
