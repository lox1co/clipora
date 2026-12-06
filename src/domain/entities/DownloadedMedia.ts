/** images = slideshow: fotos y/o videos cortos de fotos animadas (Live Photos). */
export type MediaKind = 'video' | 'images' | 'audio';

export interface MediaMetadata {
  title: string | null;
  author: string | null;
  sourceUrl: string;
  durationSec: number | null;
}

export interface DownloadedMediaProps {
  kind: MediaKind;
  /** Archivo(s) principales: 1 video, N slides (jpg/mp4) o 1 audio. */
  files: string[];
  /** Audio de acompañamiento (p. ej. la música de un slideshow). */
  audioFile?: string | null;
  /** Imágenes fijas en calidad original (slideshows), para enviarlas sin recompresión. */
  originals?: string[];
  metadata: MediaMetadata;
  /** Libera los archivos temporales. Idempotente. */
  dispose: () => Promise<void>;
}

/** Resultado de una descarga. El consumidor DEBE llamar a dispose(). */
export class DownloadedMedia implements AsyncDisposable {
  private disposed = false;

  constructor(private readonly props: DownloadedMediaProps) {
    if (props.files.length === 0) throw new Error('DownloadedMedia requires at least one file');
  }

  get kind(): MediaKind { return this.props.kind; }
  get files(): readonly string[] { return this.props.files; }
  get primaryFile(): string { return this.props.files[0]!; }
  get audioFile(): string | null { return this.props.audioFile ?? null; }
  get metadata(): MediaMetadata { return this.props.metadata; }
  get originals(): readonly string[] { return this.props.originals ?? []; }

  /** Crea una copia reemplazando archivos (p. ej. tras recomprimir) y conservando dispose. */
  withFiles(files: string[]): DownloadedMedia {
    return new DownloadedMedia({ ...this.props, files });
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    await this.props.dispose();
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.dispose();
  }
}
