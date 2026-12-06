import {
  AccountNotFoundError,
  AccountPrivateError,
  type AppError,
  ExternalProcessError,
  ProfileUnavailableError,
} from '../../domain/errors/AppError.js';

const PRIVATE_RE = /account is private|this account is private|private account/i;
const NOT_FOUND_RE = /does(n't| not) exist|couldn't find this account|user not found|status code 10202|10221/i;
const UNAVAILABLE_RE = /unable to extract (secondary )?user id/i;

/** Traduce los errores de yt-dlp sobre perfiles de TikTok a errores de dominio. */
export function classifyProfileError(err: unknown, username: string): AppError | null {
  if (!(err instanceof ExternalProcessError)) return null;
  const { stderr } = err;
  if (PRIVATE_RE.test(stderr)) return new AccountPrivateError(username, { cause: err });
  if (NOT_FOUND_RE.test(stderr)) return new AccountNotFoundError(username, { cause: err });
  if (UNAVAILABLE_RE.test(stderr)) return new ProfileUnavailableError(username, { cause: err });
  return null;
}
