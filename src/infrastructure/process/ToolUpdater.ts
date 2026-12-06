import type { ILogger } from '../../domain/ports/ILogger.js';
import type { ProcessRunner } from './ProcessRunner.js';

/** Actualiza yt-dlp y gallery-dl al arrancar (TikTok cambia a menudo). */
export class ToolUpdater {
  constructor(
    private readonly runner: ProcessRunner,
    private readonly logger: ILogger,
    private readonly pipPath: string | undefined,
    private readonly ytDlpPath: string,
  ) {}

  async update(): Promise<void> {
    try {
      if (this.pipPath) {
        await this.runner.run(
          this.pipPath,
          ['install', '-U', '--no-cache-dir', '--disable-pip-version-check', 'yt-dlp[default,curl-cffi]', 'gallery-dl'],
          { timeoutMs: 180_000 },
        );
      } else {
        await this.runner.run(this.ytDlpPath, ['-U'], { timeoutMs: 120_000 });
      }
      const { stdout } = await this.runner.run(this.ytDlpPath, ['--version']);
      this.logger.info('Download tools updated', { ytDlp: stdout.trim() });
    } catch (err) {
      this.logger.warn('Could not update download tools (continuing)', { error: String(err) });
    }
  }
}
