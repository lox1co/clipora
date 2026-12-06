import { describe, expect, it } from 'vitest';
import { sortPostsOldestFirst } from '../src/domain/entities/MediaPost.js';
import { TikTokAccount } from '../src/domain/entities/TikTokAccount.js';
import { post } from './fakes/fakes.js';

describe('sortPostsOldestFirst', () => {
  it('orders by numeric id when no timestamp (ids larger than 2^53)', () => {
    const sorted = sortPostsOldestFirst([post('7350000000000000003'), post('7350000000000000001'), post('7350000000000000002')]);
    expect(sorted.map((p) => p.id)).toEqual(['7350000000000000001', '7350000000000000002', '7350000000000000003']);
  });
});

describe('TikTokAccount.computeBackoffMs', () => {
  it('grows exponentially and caps', () => {
    expect(TikTokAccount.computeBackoffMs(60_000, 1)).toBe(120_000);
    expect(TikTokAccount.computeBackoffMs(60_000, 3)).toBe(480_000);
    expect(TikTokAccount.computeBackoffMs(60_000, 20)).toBe(6 * 60 * 60 * 1000);
  });
});
