import type { AccountInfo } from '../entities/AccountInfo.js';
import type { TikTokUsername } from '../value-objects/TikTokUsername.js';

export interface IAccountInfoProvider {
  getInfo(username: TikTokUsername): Promise<AccountInfo>;
}
