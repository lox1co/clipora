import { describe, expect, it } from 'vitest';
import {
  AccountNotFoundError,
  AccountPrivateError,
  ExternalProcessError,
  ProfileUnavailableError,
} from '../src/domain/errors/AppError.js';
import { classifyProfileError } from '../src/infrastructure/tiktok/TikTokErrorClassifier.js';

const procError = (stderr: string) => new ExternalProcessError('yt-dlp', 1, stderr);

describe('classifyProfileError', () => {
  it('detects private accounts', () => {
    const err = classifyProfileError(
      procError("ERROR: [tiktok:user] x: This user's account is private. Log into an account that has access."),
      'x',
    );
    expect(err).toBeInstanceOf(AccountPrivateError);
    expect(err?.userMessage).toContain('privada');
  });

  it('detects missing accounts', () => {
    expect(classifyProfileError(procError("ERROR: Couldn't find this account"), 'x')).toBeInstanceOf(AccountNotFoundError);
  });

  it('maps the "secondary user ID" failure to an unavailable profile', () => {
    expect(classifyProfileError(procError('ERROR: [tiktok:user] x: Unable to extract secondary user ID.'), 'x')).toBeInstanceOf(
      ProfileUnavailableError,
    );
  });

  it('leaves unknown errors untouched', () => {
    expect(classifyProfileError(procError('ERROR: timeout'), 'x')).toBeNull();
    expect(classifyProfileError(new Error('boom'), 'x')).toBeNull();
  });
});
