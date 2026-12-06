export interface FileStorage {
  save(relativePath: string, data: Buffer, contentType: string): Promise<void>;
  read(relativePath: string): Promise<Buffer>;
  delete(relativePath: string): Promise<void>;
}
