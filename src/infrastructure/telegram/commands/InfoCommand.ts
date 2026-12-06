import type { Context } from 'grammy';
import type { GetAccountInfoUseCase } from '../../../application/use-cases/GetAccountInfoUseCase.js';
import type { ILogger } from '../../../domain/ports/ILogger.js';
import { esc, num } from '../format.js';
import { BaseCommand } from './Command.js';

export class InfoCommand extends BaseCommand {
  readonly names = ['info'];
  readonly description = 'Muestra información pública de una cuenta de TikTok.';
  override readonly usage = '<usuario|url>';
  override readonly heavy = true;

  constructor(private readonly getInfo: GetAccountInfoUseCase, logger: ILogger) {
    super(logger);
  }

  async execute(ctx: Context, args: string): Promise<void> {
    const [target] = this.splitArgs(args);
    if (!target) return this.replyUsage(ctx);

    await this.withStatus(ctx, `🔎 Consultando ${target}…`, async () => {
      const info = await this.getInfo.execute(target);
      const lines = [
        `👤 <b>${esc(info.nickname ?? info.username)}</b>${info.verified ? ' ✔️' : ''}${info.privateAccount ? ' 🔒' : ''}`,
        `🔗 <a href="${esc(info.profileUrl)}">@${esc(info.username)}</a>`,
        info.bio ? `\n📝 ${esc(info.bio)}` : '',
        '',
        `👥 Seguidores: <b>${num(info.followers)}</b>`,
        `➡️ Siguiendo: <b>${num(info.following)}</b>`,
        `❤️ Likes: <b>${num(info.likes)}</b>`,
        `🎬 Videos: <b>${num(info.videoCount)}</b>`,
      ].filter((l, i, arr) => !(l === '' && arr[i - 1] === ''));
      const text = lines.join('\n');

      if (info.avatarUrl) {
        await ctx.replyWithPhoto(info.avatarUrl, { caption: text, parse_mode: 'HTML' }).catch(() => this.replyHtml(ctx, text));
      } else {
        await this.replyHtml(ctx, text);
      }
    });
  }
}
