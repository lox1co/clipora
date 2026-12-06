import type { AccountInfo } from '../../domain/entities/AccountInfo.js';
import { AccountNotFoundError } from '../../domain/errors/AppError.js';
import type { IAccountInfoProvider } from '../../domain/ports/IAccountInfoProvider.js';
import type { TikTokUsername } from '../../domain/value-objects/TikTokUsername.js';
import { BROWSER_HEADERS } from './http.js';

const DATA_RE = /<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/;

interface UserDetail {
  statusCode?: number;
  userInfo?: {
    user?: {
      uniqueId?: string;
      nickname?: string;
      signature?: string;
      verified?: boolean;
      privateAccount?: boolean;
      avatarLarger?: string;
    };
    stats?: { followerCount?: number; followingCount?: number; heartCount?: number; videoCount?: number };
  };
}

/** Lee la info pública del perfil desde el JSON embebido en la web de TikTok. */
export class TikTokWebAccountInfoProvider implements IAccountInfoProvider {
  constructor(private readonly timeoutMs = 15_000) {}

  async getInfo(username: TikTokUsername): Promise<AccountInfo> {
    const res = await fetch(username.profileUrl, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (res.status === 404) throw new AccountNotFoundError(username.value);
    if (!res.ok) throw new Error(`TikTok profile HTTP ${res.status}`);

    const match = DATA_RE.exec(await res.text());
    if (!match?.[1]) throw new Error('TikTok profile data not found in HTML');

    const root = JSON.parse(match[1]) as { __DEFAULT_SCOPE__?: Record<string, unknown> };
    const detail = root.__DEFAULT_SCOPE__?.['webapp.user-detail'] as UserDetail | undefined;
    const user = detail?.userInfo?.user;
    if (!detail || (detail.statusCode && detail.statusCode !== 0) || !user?.uniqueId) {
      throw new AccountNotFoundError(username.value);
    }
    const stats = detail.userInfo?.stats ?? {};
    return {
      username: user.uniqueId,
      nickname: user.nickname ?? null,
      bio: user.signature?.trim() || null,
      verified: user.verified ?? null,
      privateAccount: user.privateAccount ?? null,
      followers: stats.followerCount ?? null,
      following: stats.followingCount ?? null,
      likes: stats.heartCount ?? null,
      videoCount: stats.videoCount ?? null,
      avatarUrl: user.avatarLarger ?? null,
      profileUrl: `https://www.tiktok.com/@${user.uniqueId}`,
    };
  }
}
