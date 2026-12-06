import { spawn } from 'node:child_process';
import { ExternalProcessError } from '../../domain/errors/AppError.js';
import type { ILogger } from '../../domain/ports/ILogger.js';

export interface RunOptions {
  timeoutMs?: number;
  cwd?: string;
  /** Máximo de bytes de stdout a retener (evita consumir memoria sin límite). */
  maxStdoutBytes?: number;
}

export interface RunResult {
  stdout: string;
  stderr: string;
}

/** Ejecuta binarios externos (yt-dlp, gallery-dl, ffmpeg) sin shell, con timeout. */
export class ProcessRunner {
  constructor(private readonly logger: ILogger) {}

  run(command: string, args: readonly string[], options: RunOptions = {}): Promise<RunResult> {
    const { timeoutMs = 300_000, cwd, maxStdoutBytes = 64 * 1024 * 1024 } = options;
    this.logger.debug('exec', { command, args });

    return new Promise((resolve, reject) => {
      const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      const out: Buffer[] = [];
      let outBytes = 0;
      let stderr = '';
      let killedByTimeout = false;

      const timer = setTimeout(() => {
        killedByTimeout = true;
        child.kill('SIGKILL');
      }, timeoutMs);

      child.stdout.on('data', (chunk: Buffer) => {
        if (outBytes < maxStdoutBytes) {
          out.push(chunk);
          outBytes += chunk.length;
        }
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
        if (stderr.length > 32_000) stderr = stderr.slice(-16_000);
      });
      child.on('error', (err) => {
        clearTimeout(timer);
        reject(new ExternalProcessError(command, null, `${err.message}`));
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        const stdout = Buffer.concat(out).toString();
        if (killedByTimeout) {
          reject(new ExternalProcessError(command, code, `timeout after ${timeoutMs}ms`));
        } else if (code !== 0) {
          reject(new ExternalProcessError(command, code, stderr));
        } else {
          resolve({ stdout, stderr });
        }
      });
    });
  }
}
