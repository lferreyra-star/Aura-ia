import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../errors.js";
import { logger } from "../logger.js";
import type { FileStorage } from "./types.js";

export class SupabaseFileStorage implements FileStorage {
  private readonly client: SupabaseClient;
  private readonly bucket: string;

  constructor(client: SupabaseClient, bucket: string) {
    this.client = client;
    this.bucket = bucket;
  }

  async save(relativePath: string, data: Buffer, contentType: string): Promise<void> {
    const { error } = await this.client.storage
      .from(this.bucket)
      .upload(relativePath, data, { contentType, upsert: true });
    if (error) {
      throw new AppError(500, "STORAGE_ERROR", "No se pudo guardar el archivo en Supabase Storage.", error.message);
    }
  }

  async read(relativePath: string): Promise<Buffer> {
    const { data, error } = await this.client.storage.from(this.bucket).download(relativePath);
    if (error || !data) {
      throw new AppError(404, "FILE_NOT_FOUND", "Archivo no encontrado en Supabase Storage.", error?.message);
    }
    return Buffer.from(await data.arrayBuffer());
  }

  async delete(relativePath: string): Promise<void> {
    const { error } = await this.client.storage.from(this.bucket).remove([relativePath]);
    if (error) {
      logger.warn("No se pudo eliminar el archivo de Storage", { error: error.message });
    }
  }
}
