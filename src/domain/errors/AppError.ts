/**
 * Base de todos los errores de la aplicación.
 * `userMessage` es seguro de mostrar al usuario final (Telegram);
 * `message` puede contener detalles técnicos para los logs.
 */
export abstract class AppError extends Error {
  public abstract readonly code: string;

  protected constructor(
    message: string,
    public readonly userMessage: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class InvalidInputError extends AppError {
  public readonly code = 'INVALID_INPUT';
  constructor(userMessage: string) {
    super(userMessage, userMessage);
  }
}

export class DownloadError extends AppError {
  public readonly code = 'DOWNLOAD_FAILED';
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, '❌ No se pudo descargar el contenido. Puede ser privado, estar eliminado o bloqueado en la región del servidor.', options);
  }
}

export class AccountNotFoundError extends AppError {
  public readonly code = 'ACCOUNT_NOT_FOUND';
  constructor(public readonly username: string, options?: { cause?: unknown }) {
    super(`TikTok account not found: ${username}`, `❌ No encontré la cuenta @${username} (o es privada).`, options);
  }
}

export class FileTooLargeError extends AppError {
  public readonly code = 'FILE_TOO_LARGE';
  constructor(public readonly sizeBytes: number, public readonly limitBytes: number, public readonly sourceUrl: string) {
    const mb = (n: number): string => (n / 1024 / 1024).toFixed(1);
    super(
      `File too large: ${mb(sizeBytes)}MB > ${mb(limitBytes)}MB`,
      `⚠️ El archivo pesa ${mb(sizeBytes)} MB y supera el límite de ${mb(limitBytes)} MB de Telegram.\n🔗 ${sourceUrl}`,
    );
  }
}

export class ExternalProcessError extends Error {
  constructor(
    public readonly command: string,
    public readonly exitCode: number | null,
    public readonly stderr: string,
  ) {
    super(`${command} exited with code ${exitCode}: ${stderr.trim().split('\n').slice(-3).join(' | ')}`);
    this.name = 'ExternalProcessError';
  }
}

/** El bot ya no puede escribir en el chat (expulsado, bloqueado o chat inexistente). */
export class ChatUnreachableError extends AppError {
  public readonly code = 'CHAT_UNREACHABLE';
  constructor(public readonly chatId: number, options?: { cause?: unknown }) {
    super(`Chat ${chatId} is unreachable`, '❌ No puedo escribir en ese chat. ¿Me añadiste como administrador?', options);
  }
}

/** La cuenta es privada: solo se puede leer con cookies de una cuenta que la siga. */
export class AccountPrivateError extends AppError {
  public readonly code = 'ACCOUNT_PRIVATE';
  constructor(public readonly username: string, options?: { cause?: unknown }) {
    super(
      `TikTok account is private: ${username}`,
      `🔒 La cuenta @${username} es privada. Solo se puede leer configurando YTDLP_COOKIES_PATH con las cookies de una cuenta de TikTok que la siga.`,
      options,
    );
  }
}

/** TikTok no devolvió los datos del perfil (privada, inexistente o bloqueo temporal). */
export class ProfileUnavailableError extends AppError {
  public readonly code = 'PROFILE_UNAVAILABLE';
  constructor(public readonly username: string, options?: { cause?: unknown }) {
    super(
      `TikTok profile unavailable: ${username}`,
      `⚠️ TikTok no devolvió el perfil de @${username}. Suele pasar si la cuenta es privada, no existe o bloqueó temporalmente al servidor. Inténtalo más tarde o configura cookies (YTDLP_COOKIES_PATH).`,
      options,
    );
  }
}
