import type { Context, MiddlewareFn } from 'grammy';

/** Comandos que cualquiera puede usar (para averiguar su ID y pedir acceso). */
const PUBLIC_COMMANDS = new Set(['start', 'id']);

/**
 * Lista blanca: pasa si el usuario está en ADMIN_IDS o el chat en ALLOWED_CHAT_IDS
 * (útil para canales, donde los mensajes no traen remitente).
 */
export class AuthMiddleware {
  constructor(
    private readonly adminIds: ReadonlySet<number>,
    private readonly allowedChatIds: ReadonlySet<number>,
  ) {}

  isAdmin(userId: number | undefined): boolean {
    return userId !== undefined && this.adminIds.has(userId);
  }

  isAuthorized(ctx: Context): boolean {
    return this.isAdmin(ctx.from?.id) || (ctx.chat !== undefined && this.allowedChatIds.has(ctx.chat.id));
  }

  middleware(): MiddlewareFn<Context> {
    return async (ctx, next) => {
      if (this.isAuthorized(ctx)) return next();

      const text = ctx.msg?.text ?? '';
      const command = /^\/([a-z_]+)/i.exec(text)?.[1]?.toLowerCase();
      if (command && PUBLIC_COMMANDS.has(command)) return next();

      // En privado avisamos; en grupos/canales ignoramos en silencio.
      if (ctx.chat?.type === 'private' && ctx.msg) {
        await ctx.reply(
          `🔒 No tienes acceso a este bot.\nTu ID es <code>${ctx.from?.id ?? '?'}</code>: pídele al administrador que lo añada a ADMIN_IDS.`,
          { parse_mode: 'HTML' },
        );
      }
    };
  }
}
