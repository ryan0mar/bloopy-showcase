import fs from "node:fs/promises";
import path from "node:path";

/** Tom streng i .env (`CARD_IMAGE_DIR=`) er ikke «unset» for `??` — normaliser til undefined. */
function envDirOrUndefined(v: string | undefined): string | undefined {
  const t = v?.trim();
  return t ? t : undefined;
}

export interface CardImageStore {
  put(token: string, bytes: Buffer, contentType: string): Promise<string>;
  exists(token: string): Promise<boolean>;
  urlFor(token: string): string;
  /** Kjøres én gang ved server-oppstart — skriver en markør for å fange EACCES tidlig. */
  ensureWritable(): Promise<void>;
}

/**
 * LocalDiskStore writes images to CARD_IMAGE_DIR (default: <cwd>/public/cards/).
 * Content is immutable per token — safe to cache with long TTL.
 * Replace with R2Store / S3Store without touching call sites.
 */
export class LocalDiskStore implements CardImageStore {
  private readonly dir: string;
  private readonly publicPath: string;

  constructor(dir?: string, publicPath?: string) {
    const rawPublic = publicPath?.trim();
    this.dir = dir ? path.resolve(dir) : path.join(process.cwd(), "public", "cards");
    this.publicPath = rawPublic && rawPublic.length > 0 ? rawPublic.replace(/\/$/, "") || "/cards" : "/cards";
    if (!this.publicPath.startsWith("/")) this.publicPath = `/${this.publicPath}`;
  }

  async put(token: string, bytes: Buffer, contentType: string): Promise<string> {
    await fs.mkdir(this.dir, { recursive: true });
    const ext = contentType === "image/webp" ? "webp" : contentType === "image/jpeg" ? "jpg" : "png";
    const filename = `${token}.${ext}`;
    await fs.writeFile(path.join(this.dir, filename), bytes);
    return this.urlFor(token);
  }

  async exists(token: string): Promise<boolean> {
    for (const ext of ["webp", "jpg", "png"]) {
      try {
        await fs.access(path.join(this.dir, `${token}.${ext}`));
        return true;
      } catch {
        // continue
      }
    }
    return false;
  }

  urlFor(token: string): string {
    // Assumes webp — matches what gemini.ts produces
    return `${this.publicPath}/${token}.webp`;
  }

  async ensureWritable(): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
    const probe = path.join(this.dir, ".writable-probe");
    await fs.writeFile(probe, "ok");
    await fs.unlink(probe).catch(() => {});
  }
}

export const cardImageStore: CardImageStore = new LocalDiskStore(
  envDirOrUndefined(process.env.CARD_IMAGE_DIR),
  envDirOrUndefined(process.env.CARD_IMAGE_PUBLIC_PATH),
);
