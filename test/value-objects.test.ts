import { describe, expect, it } from 'vitest';
import { InvalidInputError } from '../src/domain/errors/AppError.js';
import { MediaUrl } from '../src/domain/value-objects/MediaUrl.js';
import { TikTokUsername } from '../src/domain/value-objects/TikTokUsername.js';

describe('TikTokUsername', () => {
  it.each([
    ['khaby.lame', 'khaby.lame'],
    ['@Khaby.Lame', 'khaby.lame'],
    ['https://www.tiktok.com/@khaby.lame', 'khaby.lame'],
    ['https://www.tiktok.com/@khaby.lame?lang=es', 'khaby.lame'],
    ['https://www.tiktok.com/@some_user/video/7350000000000000000', 'some_user'],
  ])('parses %s', (input, expected) => {
    expect(TikTokUsername.parse(input).value).toBe(expected);
  });

  it.each(['', 'a', 'has space', 'https://vm.tiktok.com/ZMabc/', 'x'.repeat(30)])('rejects %s', (input) => {
    expect(() => TikTokUsername.parse(input)).toThrow(InvalidInputError);
  });

  it('builds the profile url', () => {
    expect(TikTokUsername.parse('@abc').profileUrl).toBe('https://www.tiktok.com/@abc');
  });
});

describe('MediaUrl', () => {
  it('extracts the first url from text', () => {
    expect(MediaUrl.extractFrom('mira esto https://vm.tiktok.com/ZMabc/ jaja')?.value).toBe('https://vm.tiktok.com/ZMabc/');
    expect(MediaUrl.extractFrom('sin enlaces')).toBeNull();
  });

  it('detects platforms', () => {
    expect(MediaUrl.parse('https://vm.tiktok.com/ZMabc/').isTikTokShortLink).toBe(true);
    expect(MediaUrl.parse('https://www.tiktok.com/t/ZTabc/').isTikTokShortLink).toBe(true);
    expect(MediaUrl.parse('https://www.tiktok.com/@u/photo/123').isTikTokPhotoPost).toBe(true);
    expect(MediaUrl.parse('https://www.tiktok.com/@u/video/123').isTikTokPhotoPost).toBe(false);
    expect(MediaUrl.parse('https://youtu.be/dQw4w9WgXcQ').isYouTube).toBe(true);
    expect(MediaUrl.parse('https://music.youtube.com/watch?v=x').isYouTube).toBe(true);
    expect(MediaUrl.parse('https://notyoutube.com/x').isYouTube).toBe(false);
  });

  it('rejects non-http urls', () => {
    expect(() => MediaUrl.parse('ftp://x.com/a')).toThrow(InvalidInputError);
    expect(() => MediaUrl.parse('no es url')).toThrow(InvalidInputError);
  });
});
