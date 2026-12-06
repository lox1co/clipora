import type { MediaPost } from '../../domain/entities/MediaPost.js';
import type { IProfileScanner } from '../../domain/ports/IProfileScanner.js';
import type { TikTokUsername } from '../../domain/value-objects/TikTokUsername.js';
import type { ToolOptions } from '../downloaders/ToolOptions.js';
import type { ProcessRunner } from '../process/ProcessRunner.js';
import { classifyProfileError } from './TikTokErrorClassifier.js';

interface FlatEntry {
  id?: string;
  url?: string;
  title?: string;
  description?: string;
  timestamp?: number;
}

/** Lista los últimos posts de un perfil usando `yt-dlp --flat-playlist`. */
export class YtDlpProfileScanner implements IProfileScanner {
  constructor(
    private readonly runner: ProcessRunner,
    private readonly options: ToolOptions,
  ) {}

  async listLatestPosts(username: TikTokUsername, limit: number): Promise<MediaPost[]> {
    const args = ['-J', '--flat-playlist', '--no-warnings', '--playlist-end', String(limit)];
    if (this.options.cookiesPath) args.push('--cookies', this.options.cookiesPath);
    if (this.options.proxyUrl) args.push('--proxy', this.options.proxyUrl);
    args.push(...(this.options.extraArgs ?? []), '--', username.profileUrl);

    let stdout: string;
    try {
      ({ stdout } = await this.runner.run(this.options.binary, args, { timeoutMs: this.options.timeoutMs }));
    } catch (err) {
      throw classifyProfileError(err, username.value) ?? err;
    }

    const data = JSON.parse(stdout) as { entries?: FlatEntry[] };
    return (data.entries ?? [])
      .filter((e): e is FlatEntry & { id: string } => typeof e.id === 'string' && e.id.length > 0)
      .slice(0, limit)
      .map((e) => ({
        id: e.id,
        url: e.url?.startsWith('http') ? e.url : `${username.profileUrl}/video/${e.id}`,
        title: e.description ?? e.title ?? null,
        timestamp: typeof e.timestamp === 'number' ? e.timestamp : null,
      }));
  }
}
