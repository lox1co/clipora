import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DownloadError } from '../src/domain/errors/AppError.js';
import { MediaUrl } from '../src/domain/value-objects/MediaUrl.js';
import { TikwmDownloader } from '../src/infrastructure/downloaders/TikwmDownloader.js';
import { TempStorage } from '../src/infrastructure/fs/TempStorage.js';
import { silentLogger } from './fakes/fakes.js';

const API = 'https://api.test/';
const req = { url: MediaUrl.parse('https://www.tiktok.com/@u/photo/1'), format: 'auto' as const };

function fakeFetch(apiBody: unknown, failing: string[] = []): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    if (url.startsWith(API)) return new Response(JSON.stringify(apiBody));
    if (failing.includes(url)) return new Response('nope', { status: 403 });
    return new Response(`bytes of ${url}`);
  }) as typeof fetch;
}

const storage = new TempStorage(path.join(os.tmpdir(), 'clipora-test'));
const make = (body: unknown, failing?: string[]) =>
  new TikwmDownloader(storage, { apiUrl: API, timeoutMs: 5000 }, silentLogger, fakeFetch(body, failing));

describe('TikwmDownloader', () => {
  it('uses the live photo MP4 when present and the still image otherwise, keeping order', async () => {
    const media = await make({
      code: 0,
      data: {
        title: 'hola',
        images: ['https://cdn/a.jpg', 'https://cdn/b.jpg', 'https://cdn/c.jpg'],
        live_images: ['https://cdn/a.mp4', '', 'https://cdn/c.mp4'],
        music: 'https://cdn/m.mp3',
        author: { nickname: 'Lore' },
      },
    }).download(req);
    try {
      expect(media.kind).toBe('images');
      expect(media.files.map((f) => path.basename(f))).toEqual(['slide_01.mp4', 'slide_02.jpg', 'slide_03.mp4']);
      expect(media.originals.map((f) => path.basename(f))).toEqual(['slide_01.jpg', 'slide_02.jpg', 'slide_03.jpg']);
      expect(media.audioFile).toMatch(/music\.mp3$/);
      expect(media.metadata).toMatchObject({ title: 'hola', author: 'Lore' });
    } finally {
      await media.dispose();
    }
  });

  it('falls back to the still image if the live video fails', async () => {
    const media = await make(
      { code: 0, data: { images: ['https://cdn/a.jpg'], live_images: ['https://cdn/a.mp4'] } },
      ['https://cdn/a.mp4'],
    ).download(req);
    expect(path.basename(media.primaryFile)).toBe('slide_01.jpg');
    await media.dispose();
  });

  it('rejects normal videos so the next strategy handles them', async () => {
    await expect(make({ code: 0, data: { images: [] } }).download(req)).rejects.toBeInstanceOf(DownloadError);
  });

  it('does not handle audio requests or non-TikTok urls', () => {
    const d = make({});
    expect(d.canHandle({ ...req, format: 'audio' })).toBe(false);
    expect(d.canHandle({ url: MediaUrl.parse('https://youtu.be/x'), format: 'auto' })).toBe(false);
  });
});
