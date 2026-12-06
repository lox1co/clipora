import type { AccountInfo } from '../../domain/entities/AccountInfo.js';
import type { IAccountInfoProvider } from '../../domain/ports/IAccountInfoProvider.js';
import type { IUrlResolver } from '../../domain/ports/IUrlResolver.js';
import { MediaUrl } from '../../domain/value-objects/MediaUrl.js';
import { TikTokUsername } from '../../domain/value-objects/TikTokUsername.js';

export class GetAccountInfoUseCase {
  constructor(
    private readonly provider: IAccountInfoProvider,
    private readonly resolver: IUrlResolver,
  ) {}

  async execute(target: string): Promise<AccountInfo> {
    const username =
      TikTokUsername.tryParse(target) ??
      TikTokUsername.parse((await this.resolver.resolve(MediaUrl.parse(target))).value);
    return this.provider.getInfo(username);
  }
}
