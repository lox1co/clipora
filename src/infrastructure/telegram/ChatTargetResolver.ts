import type { Api } from 'grammy';
import { InvalidInputError } from '../../domain/errors/AppError.js';

export interface ChatTarget {
  chatId: number;
  title: string;
}

const CHAT_REF_RE = /^(-?\d{5,}|@[A-Za-z][A-Za-z0-9_]{3,})$/;

/**
 * Permite apuntar los comandos a otro chat/canal: `/news usuario @micanal`.
 * Comprueba que el bot pueda publicar allí.
 */
export class ChatTargetResolver {
  constructor(private readonly api: Api) {}

  static looksLikeChatRef(token: string | undefined): boolean {
    return token !== undefined && CHAT_REF_RE.test(token);
  }

  async resolve(ref: string): Promise<ChatTarget> {
    let chat;
    try {
      chat = await this.api.getChat(/^-?\d+$/.test(ref) ? Number(ref) : ref);
    } catch {
      throw new InvalidInputError(`❌ No encuentro el chat ${ref}. Añádeme primero como administrador.`);
    }
    const me = await this.api.getMe();
    const member = await this.api.getChatMember(chat.id, me.id).catch(() => null);
    const canPost =
      member !== null &&
      (member.status === 'creator' ||
        (member.status === 'administrator' && (chat.type !== 'channel' || member.can_post_messages === true)) ||
        (member.status === 'member' && chat.type !== 'channel'));
    if (!canPost) {
      throw new InvalidInputError(`❌ No puedo publicar en ${ref}. Hazme administrador con permiso para publicar.`);
    }
    const title = 'title' in chat && chat.title ? chat.title : ref;
    return { chatId: chat.id, title };
  }
}
