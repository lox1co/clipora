import { describe, expect, it } from 'vitest';
import { DownloadError } from '../src/domain/errors/AppError.js';
import { MediaUrl } from '../src/domain/value-objects/MediaUrl.js';
import { CompositeDownloader } from '../src/infrastructure/downloaders/CompositeDownloader.js';
import { FakeDownloader, silentLogger } from './fakes/fakes.js';

const req = { url: MediaUrl.parse('https://www.tiktok.com/@u/video/1'), format: 'auto' as const };

describe('CompositeDownloader', () => {
  it('falls back to the next strategy on failure', async () => {
    const a = new FakeDownloader('a', 'fail');
    const b = new FakeDownloader('b', 'ok');
    const media = await new CompositeDownloader([a, b], silentLogger).download(req);
    expect(media.kind).toBe('video');
    expect(a.calls).toHaveLength(1);
    expect(b.calls).toHaveLength(1);
  });

  it('skips strategies that cannot handle the request', async () => {
    const a = new FakeDownloader('a', 'ok', false);
    const b = new FakeDownloader('b', 'ok');
    await new CompositeDownloader([a, b], silentLogger).download(req);
    expect(a.calls).toHaveLength(0);
  });

  it('throws DownloadError when all fail', async () => {
    const composite = new CompositeDownloader([new FakeDownloader('a', 'fail'), new FakeDownloader('b', 'fail')], silentLogger);
    await expect(composite.download(req)).rejects.toBeInstanceOf(DownloadError);
  });
});
