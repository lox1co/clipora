import { InvalidInputError } from '../errors/AppError.js';

const USERNAME_RE = /^[A-Za-z0-9._]{2,24}$/;
const PROFILE_IN_URL_RE = /tiktok\.com\/@([A-Za-z0-9._]{2,24})/i;

/** Value Object: nombre de usuario de TikTok normalizado (sin @, en minúsculas). */
export class TikTokUsername {
  private constructor(public readonly value: string) {}

  /**
   * Acepta: `user`, `@user`, `https://www.tiktok.com/@user`,
   * `https://www.tiktok.com/@user/video/123`.
   * Los enlaces cortos (vm.tiktok.com) deben resolverse antes (ver IUrlResolver).
   */
  static parse(input: string): TikTokUsername {
    const raw = input.trim();
    const fromUrl = PROFILE_IN_URL_RE.exec(raw);
    const candidate = fromUrl?.[1] ?? raw.replace(/^@/, '');
    if (!USERNAME_RE.test(candidate)) {
      throw new InvalidInputError(`❌ "${input}" no es un usuario o enlace de perfil de TikTok válido.`);
    }
    return new TikTokUsername(candidate.toLowerCase());
  }

  static tryParse(input: string): TikTokUsername | null {
    try {
      return TikTokUsername.parse(input);
    } catch {
      return null;
    }
  }

  get profileUrl(): string {
    return `https://www.tiktok.com/@${this.value}`;
  }

  get handle(): string {
    return `@${this.value}`;
  }

  equals(other: TikTokUsername): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}
