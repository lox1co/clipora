import { describe, expect, it } from 'vitest';
import { CaptionFormatter } from '../src/application/services/CaptionFormatter.js';
import { StatsTracker } from '../src/application/services/StatsTracker.js';
import { DownloadMediaUseCase } from '../src/application/use-cases/DownloadMediaUseCase.js';
import type { DownloadedMedia } from '../src/domain/entities/DownloadedMedia.js';
import type { INotifier, SendMediaOptions } from '../src/domain/ports/INotifier.js';
import { asDocumentVariant } from '../src/infrastructure/telegram/commands/MediaDownloadCommand.js';
import { FakeDownloader, passthroughOptimizer } from './fakes/fakes.js';

describe('asDocumentVariant', () => {
  it('appends "doc" to every name and marks the config', () => {
    const v = asDocumentVariant({ names: ['dl', 'tiktok'], description: 'Descarga.', format: 'auto', status: '…' });
    expect(v.names).toEqual(['dldoc', 'tiktokdoc']);
    expect(v.asDocument).toBe(true);
    expect(v.description).toBe('Descarga (como documento, calidad original).');
  });
});

describe('DownloadMediaUseCase', () => {
  it('forwards the document option to the notifier', async () => {
    const calls: Array<SendMediaOptions | undefined> = [];
    const notifier: INotifier = {
      sendMedia: async (_c: number, _m: DownloadedMedia, _cap?: string, o?: SendMediaOptions) => void calls.push(o),
      sendText: async () => undefined,
    };
    const useCase = new DownloadMediaUseCase(
      { resolve: async (u) => u }, new FakeDownloader(), passthroughOptimizer, notifier,
      new CaptionFormatter(), new StatsTracker(), 50e6,
    );
    await useCase.execute({ url: 'https://www.tiktok.com/@u/video/1', format: 'auto', chatId: 1, asDocument: true });
    await useCase.execute({ url: 'https://www.tiktok.com/@u/video/1', format: 'auto', chatId: 1 });
    expect(calls).toEqual([{ asDocument: true }, { asDocument: false }]);
  });
});
