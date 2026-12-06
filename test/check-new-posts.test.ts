import { beforeEach, describe, expect, it } from 'vitest';
import { CaptionFormatter } from '../src/application/services/CaptionFormatter.js';
import { StatsTracker } from '../src/application/services/StatsTracker.js';
import { CheckNewPostsUseCase } from '../src/application/use-cases/CheckNewPostsUseCase.js';
import { SubscribeToAccountUseCase } from '../src/application/use-cases/SubscribeToAccountUseCase.js';
import { ChatUnreachableError } from '../src/domain/errors/AppError.js';
import type { DownloadedMedia } from '../src/domain/entities/DownloadedMedia.js';
import {
  InMemoryAccountRepository,
  InMemorySentPostRepository,
  InMemorySubscriptionRepository,
} from './fakes/InMemoryRepositories.js';
import { FakeDownloader, FakeNotifier, FakeScanner, passthroughOptimizer, post, silentLogger } from './fakes/fakes.js';

const identityResolver = { resolve: async <T>(u: T) => u };

describe('Watchers', () => {
  let subs: InMemorySubscriptionRepository;
  let accounts: InMemoryAccountRepository;
  let sent: InMemorySentPostRepository;
  let scanner: FakeScanner;
  let downloader: FakeDownloader;
  let notifier: FakeNotifier;
  let subscribe: SubscribeToAccountUseCase;
  let check: CheckNewPostsUseCase;

  beforeEach(() => {
    subs = new InMemorySubscriptionRepository();
    accounts = new InMemoryAccountRepository(subs);
    sent = new InMemorySentPostRepository();
    scanner = new FakeScanner();
    downloader = new FakeDownloader();
    notifier = new FakeNotifier();
    subscribe = new SubscribeToAccountUseCase(accounts, subs, sent, scanner, identityResolver as never, 10);
    check = new CheckNewPostsUseCase(
      accounts, subs, sent, scanner, downloader, passthroughOptimizer, notifier, new CaptionFormatter(), new StatsTracker(), silentLogger,
      { scanDepth: 10, maxNewPerCheck: 2, pollIntervalMs: 60_000, maxUploadBytes: 50e6, keepSentPerAccount: 200 },
    );
  });

  const account = async () => (await accounts.findByUsername('user'))!;

  it('does not flood with existing posts on subscribe', async () => {
    scanner.posts = [post('3'), post('2'), post('1')];
    const res = await subscribe.execute({ target: '@user', chatId: 100, userId: 1 });
    expect(res).toMatchObject({ username: 'user', created: true, baselinePosts: 3 });
    expect(await check.execute(await account())).toBe(0);
    expect(notifier.media).toHaveLength(0);
  });

  it('sends new posts once to every subscribed chat, downloading once', async () => {
    scanner.posts = [post('1')];
    await subscribe.execute({ target: 'user', chatId: 100, userId: 1 });
    await subscribe.execute({ target: 'user', chatId: 200, userId: 1 });

    scanner.posts = [post('2'), post('1')];
    expect(await check.execute(await account())).toBe(1);
    expect(downloader.calls).toHaveLength(1);
    expect(notifier.media.map((m) => m.chatId).sort()).toEqual([100, 200]);
    expect(downloader.disposed).toBe(1);

    // Segunda revisión: nada nuevo.
    expect(await check.execute(await account())).toBe(0);
    expect(notifier.media).toHaveLength(2);
  });

  it('caps the number of posts per check and skips the oldest', async () => {
    scanner.posts = [];
    await subscribe.execute({ target: 'user', chatId: 100, userId: 1 });
    scanner.posts = [post('5'), post('4'), post('3'), post('2'), post('1')];
    expect(await check.execute(await account())).toBe(2);
    expect(downloader.calls.map((u) => u.split('/').pop())).toEqual(['4', '5']);
    expect(await check.execute(await account())).toBe(0);
  });

  it('does not deliver to paused subscriptions', async () => {
    scanner.posts = [post('1')];
    await subscribe.execute({ target: 'user', chatId: 100, userId: 1 });
    await subs.setPaused(100, (await account()).id, true);
    scanner.posts = [post('2'), post('1')];
    await check.execute(await account());
    expect(notifier.media).toHaveLength(0);
  });

  it('sends the link as text when download fails', async () => {
    scanner.posts = [post('1')];
    await subscribe.execute({ target: 'user', chatId: 100, userId: 1 });
    const failing = new CheckNewPostsUseCase(
      accounts, subs, sent, scanner, new FakeDownloader('x', 'fail'), passthroughOptimizer, notifier, new CaptionFormatter(),
      new StatsTracker(), silentLogger,
      { scanDepth: 10, maxNewPerCheck: 5, pollIntervalMs: 60_000, maxUploadBytes: 50e6, keepSentPerAccount: 200 },
    );
    scanner.posts = [post('2'), post('1')];
    expect(await failing.execute(await account())).toBe(1);
    expect(notifier.texts[0]?.text).toContain('/video/2');
  });

  it('records failures with backoff when the scan fails', async () => {
    scanner.posts = [post('1')];
    await subscribe.execute({ target: 'user', chatId: 100, userId: 1 });
    scanner.error = new Error('blocked');
    const before = Date.now();
    expect(await check.execute(await account())).toBe(0);
    const acc = await account();
    expect(acc.failureCount).toBe(1);
    expect(acc.lastError).toBe('blocked');
    expect(acc.nextCheckAt.getTime()).toBeGreaterThanOrEqual(before + 120_000);
  });

  it('removes subscriptions of unreachable chats', async () => {
    scanner.posts = [post('1')];
    await subscribe.execute({ target: 'user', chatId: 100, userId: 1 });
    await subscribe.execute({ target: 'user', chatId: 200, userId: 1 });
    notifier.sendMedia = async (chatId: number, _m: DownloadedMedia) => {
      if (chatId === 100) throw new ChatUnreachableError(100);
      notifier.media.push({ chatId });
    };
    scanner.posts = [post('2'), post('1')];
    await check.execute(await account());
    expect(subs.rows.map((s) => s.chatId)).toEqual([200]);
  });
});
