import type { AccountInfo } from '../../domain/entities/AccountInfo.js';
import { AccountNotFoundError } from '../../domain/errors/AppError.js';
import type { IAccountInfoProvider } from '../../domain/ports/IAccountInfoProvider.js';
import type { TikTokUsername } from '../../domain/value-objects/TikTokUsername.js';
import type { ToolOptions } from '../downloaders/ToolOptions.js';
import type { ProcessRunner } from '../process/ProcessRunner.js';
import { classifyProfileError } from './TikTokErrorClassifier.js';

/** Respaldo: info parcial (nombre visible) a partir del primer video vía yt-dlp. */
export class YtDlpAccountInfoProvider implements IAccountInfoProvider {
  constructor(
    private readonly runner: ProcessRunner,
    private readonly options: ToolOptions,
  ) {}

  async getInfo(username: TikTokUsername): Promise<AccountInfo> {
    const args = ['-J', '--playlist-items', '1', '--no-warnings', '--skip-download'];
    if (this.options.cookiesPath) args.push('--cookies', this.options.cookiesPath);
    if (this.options.proxyUrl) args.push('--proxy', this.options.proxyUrl);
    args.push(...(this.options.extraArgs ?? []), '--', username.profileUrl);

    let stdout: string;
    try {
      ({ stdout } = await this.runner.run(this.options.binary, args, { timeoutMs: this.options.timeoutMs }));
    } catch (err) {
      throw classifyProfileError(err, username.value) ?? err;
    }
    const data = JSON.parse(stdout) as {
      entries?: Array<{ uploader?: string; channel?: string; channel_follower_count?: number }>;
    };
    const first = data.entries?.[0];
    if (!first) throw new AccountNotFoundError(username.value);
    return {
      username: username.value,
      nickname: first.channel ?? first.uploader ?? null,
      bio: null,
      verified: null,
      privateAccount: null,
      followers: first.channel_follower_count ?? null,
      following: null,
      likes: null,
      videoCount: null,
      avatarUrl: null,
      profileUrl: username.profileUrl,
    };
  }
}
