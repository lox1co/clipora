import { CaptionFormatter } from './application/services/CaptionFormatter.js';
import { StatsTracker } from './application/services/StatsTracker.js';
import { CheckNewPostsUseCase } from './application/use-cases/CheckNewPostsUseCase.js';
import { DownloadMediaUseCase } from './application/use-cases/DownloadMediaUseCase.js';
import { GetAccountInfoUseCase } from './application/use-cases/GetAccountInfoUseCase.js';
import { GetStatsUseCase } from './application/use-cases/GetStatsUseCase.js';
import { ManageSubscriptionUseCase } from './application/use-cases/ManageSubscriptionUseCase.js';
import { SendLatestPostsUseCase } from './application/use-cases/SendLatestPostsUseCase.js';
import { SubscribeToAccountUseCase } from './application/use-cases/SubscribeToAccountUseCase.js';
import type { Env } from './config/env.js';
import type { ILogger } from './domain/ports/ILogger.js';
import { CompositeDownloader } from './infrastructure/downloaders/CompositeDownloader.js';
import { GalleryDlDownloader } from './infrastructure/downloaders/GalleryDlDownloader.js';
import { splitArgs, type ToolOptions } from './infrastructure/downloaders/ToolOptions.js';
import { TikwmDownloader } from './infrastructure/downloaders/TikwmDownloader.js';
import { YtDlpDownloader } from './infrastructure/downloaders/YtDlpDownloader.js';
import { TempStorage } from './infrastructure/fs/TempStorage.js';
import { HealthServer } from './infrastructure/http/HealthServer.js';
import { FfmpegMediaOptimizer } from './infrastructure/media/FfmpegMediaOptimizer.js';
import { createPool, type Db } from './infrastructure/persistence/Database.js';
import { Migrator } from './infrastructure/persistence/Migrator.js';
import { MIGRATIONS } from './infrastructure/persistence/migrations.js';
import { PgAccountRepository } from './infrastructure/persistence/repositories/PgAccountRepository.js';
import { PgSentPostRepository } from './infrastructure/persistence/repositories/PgSentPostRepository.js';
import { PgSubscriptionRepository } from './infrastructure/persistence/repositories/PgSubscriptionRepository.js';
import { ProcessRunner } from './infrastructure/process/ProcessRunner.js';
import { ToolUpdater } from './infrastructure/process/ToolUpdater.js';
import { TaskQueue } from './infrastructure/queue/TaskQueue.js';
import { WatcherScheduler } from './infrastructure/scheduler/WatcherScheduler.js';
import { ChatTargetResolver } from './infrastructure/telegram/ChatTargetResolver.js';
import { CommandRegistry } from './infrastructure/telegram/CommandRegistry.js';
import { HelpCommand, IdCommand, StartCommand } from './infrastructure/telegram/commands/BasicCommands.js';
import { CheckNowCommand } from './infrastructure/telegram/commands/CheckNowCommand.js';
import { InfoCommand } from './infrastructure/telegram/commands/InfoCommand.js';
import { LatestCommand } from './infrastructure/telegram/commands/LatestCommand.js';
import { ListCommand } from './infrastructure/telegram/commands/ListCommand.js';
import {
  asDocumentVariant,
  MediaDownloadCommand,
  type MediaDownloadCommandConfig,
} from './infrastructure/telegram/commands/MediaDownloadCommand.js';
import { NewsCommand } from './infrastructure/telegram/commands/NewsCommand.js';
import { PauseCommand } from './infrastructure/telegram/commands/PauseCommand.js';
import { StatsCommand } from './infrastructure/telegram/commands/StatsCommand.js';
import { UnnewsCommand } from './infrastructure/telegram/commands/UnnewsCommand.js';
import { AuthMiddleware } from './infrastructure/telegram/middlewares/AuthMiddleware.js';
import { TelegramBot } from './infrastructure/telegram/TelegramBot.js';
import { TelegramNotifier } from './infrastructure/telegram/TelegramNotifier.js';
import { FallbackAccountInfoProvider } from './infrastructure/tiktok/FallbackAccountInfoProvider.js';
import { HttpUrlResolver } from './infrastructure/tiktok/HttpUrlResolver.js';
import { TikTokWebAccountInfoProvider } from './infrastructure/tiktok/TikTokWebAccountInfoProvider.js';
import { YtDlpAccountInfoProvider } from './infrastructure/tiktok/YtDlpAccountInfoProvider.js';
import { YtDlpProfileScanner } from './infrastructure/tiktok/YtDlpProfileScanner.js';

/**
 * Composition root: el ÚNICO lugar que conoce las implementaciones concretas.
 * El resto del código depende de abstracciones (DIP).
 */
export class Container {
  readonly db: Db;
  readonly bot: TelegramBot;
  readonly scheduler: WatcherScheduler;
  readonly health: HealthServer;
  readonly queue: TaskQueue;
  private readonly migrator: Migrator;
  private readonly storage: TempStorage;
  private readonly updater: ToolUpdater;

  constructor(private readonly env: Env, private readonly logger: ILogger) {
    const maxUploadBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
    const timeoutMs = env.DOWNLOAD_TIMEOUT_SEC * 1000;
    const pollIntervalMs = env.POLL_INTERVAL_MIN * 60_000;

    // --- Infraestructura base
    this.db = createPool(env.DATABASE_URL);
    this.migrator = new Migrator(this.db, MIGRATIONS, logger);
    this.storage = new TempStorage(env.TEMP_DIR);
    const runner = new ProcessRunner(logger.child({ module: 'process' }));
    this.updater = new ToolUpdater(runner, logger, env.PIP_PATH, env.YTDLP_PATH);
    this.queue = new TaskQueue(env.DOWNLOAD_CONCURRENCY, logger);

    const ytdlpOpts: ToolOptions = {
      binary: env.YTDLP_PATH,
      cookiesPath: env.YTDLP_COOKIES_PATH,
      proxyUrl: env.PROXY_URL,
      timeoutMs,
      extraArgs: splitArgs(env.YTDLP_EXTRA_ARGS),
    };

    // --- Repositorios
    const accounts = new PgAccountRepository(this.db);
    const subscriptions = new PgSubscriptionRepository(this.db);
    const sentPosts = new PgSentPostRepository(this.db);

    // --- Adaptadores
    // Orden: yt-dlp (videos) → tikwm (slideshows con Live Photos) → gallery-dl (respaldo de fotos).
    const downloader = new CompositeDownloader(
      [
        new YtDlpDownloader(runner, this.storage, { ...ytdlpOpts, ffmpegPath: env.FFMPEG_PATH, preferredMaxMb: env.MAX_UPLOAD_MB }),
        ...(env.TIKWM_API_URL.trim()
          ? [new TikwmDownloader(this.storage, { apiUrl: env.TIKWM_API_URL.trim(), timeoutMs: 60_000 }, logger.child({ module: 'tikwm' }))]
          : []),
        new GalleryDlDownloader(runner, this.storage, { ...ytdlpOpts, binary: env.GALLERYDL_PATH }),
      ],
      logger.child({ module: 'downloader' }),
    );
    const optimizer = new FfmpegMediaOptimizer(
      runner,
      { ffmpegPath: env.FFMPEG_PATH, ffprobePath: env.FFPROBE_PATH, timeoutMs: timeoutMs * 2 },
      logger,
    );
    const scanner = new YtDlpProfileScanner(runner, { ...ytdlpOpts, timeoutMs: 120_000 });
    const resolver = new HttpUrlResolver();
    const infoProvider = new FallbackAccountInfoProvider(
      [new TikTokWebAccountInfoProvider(), new YtDlpAccountInfoProvider(runner, { ...ytdlpOpts, timeoutMs: 120_000 })],
      logger,
    );

    const auth = new AuthMiddleware(new Set(env.ADMIN_IDS), new Set(env.ALLOWED_CHAT_IDS));
    const registry = new CommandRegistry(this.queue, logger);

    // El bot se crea antes que el notifier porque este usa su API.
    this.bot = new TelegramBot(env.BOT_TOKEN, env.TELEGRAM_API_ROOT, { auth, registry, queue: this.queue, logger });
    const api = this.bot.bot.api;
    const notifier = new TelegramNotifier(api, env.SLIDESHOW_ORIGINALS);
    const targets = new ChatTargetResolver(api);

    // --- Casos de uso
    const stats = new StatsTracker();
    const captions = new CaptionFormatter();
    const downloadMedia = new DownloadMediaUseCase(resolver, downloader, optimizer, notifier, captions, stats, maxUploadBytes);
    const subscribe = new SubscribeToAccountUseCase(accounts, subscriptions, sentPosts, scanner, resolver, env.SCAN_DEPTH);
    const manage = new ManageSubscriptionUseCase(accounts, subscriptions);
    const checkNewPosts = new CheckNewPostsUseCase(
      accounts, subscriptions, sentPosts, scanner, downloader, optimizer, notifier, captions, stats,
      logger.child({ module: 'watcher' }),
      {
        scanDepth: env.SCAN_DEPTH,
        maxNewPerCheck: env.MAX_NEW_PER_CHECK,
        pollIntervalMs,
        maxUploadBytes,
        keepSentPerAccount: Math.max(200, env.SCAN_DEPTH * 10),
      },
    );
    const getInfo = new GetAccountInfoUseCase(infoProvider, resolver);
    const latest = new SendLatestPostsUseCase(scanner, downloadMedia, env.LATEST_MAX);
    const getStats = new GetStatsUseCase(accounts, subscriptions, stats);

    this.scheduler = new WatcherScheduler(accounts, checkNewPosts, logger.child({ module: 'scheduler' }), {
      tickMs: 30_000,
      concurrency: env.WATCH_CONCURRENCY,
      batchSize: 50,
    });

    // --- Comandos de Telegram
    // Comandos de descarga: cada uno tiene su variante "...doc" que envía como documento.
    const downloadConfigs: MediaDownloadCommandConfig[] = [
      { names: ['dl', 'tiktok'], description: 'Descarga un video o fotos (TikTok y más).', format: 'auto', status: '⏳ Descargando…' },
      { names: ['mp3'], description: 'Extrae el audio en MP3 (YouTube, TikTok, …).', format: 'audio', status: '🎵 Extrayendo audio…' },
      {
        names: ['audio'],
        description: 'Descarga solo el sonido de un TikTok.',
        format: 'audio',
        status: '🎵 Extrayendo sonido…',
        accepts: (u) => u.isTikTok,
        rejectMessage: '❌ /audio es para enlaces de TikTok. Para otros sitios usa /mp3.',
      },
      {
        names: ['yt'],
        description: 'Descarga un video de YouTube.',
        format: 'video',
        status: '⏳ Descargando de YouTube…',
        accepts: (u) => u.isYouTube,
        rejectMessage: '❌ Eso no es un enlace de YouTube.',
      },
    ];
    const downloadCommands = downloadConfigs.flatMap((config) => [
      new MediaDownloadCommand(downloadMedia, config, logger),
      new MediaDownloadCommand(downloadMedia, asDocumentVariant(config), logger),
    ]);
    this.bot.useLinkHandler(downloadCommands[0]!);
    const help = new HelpCommand(() => registry.list(), logger);
    registry.add(
      new StartCommand(auth, help, logger),
      help,
      ...downloadCommands,
      new NewsCommand(subscribe, targets, env.POLL_INTERVAL_MIN, logger),
      new UnnewsCommand(manage, targets, logger),
      new ListCommand(manage, targets, logger),
      new PauseCommand(manage, true, logger),
      new PauseCommand(manage, false, logger),
      new CheckNowCommand(this.scheduler, logger),
      new InfoCommand(getInfo, logger),
      new LatestCommand(latest, false, logger),
      new LatestCommand(latest, true, logger),
      new StatsCommand(getStats, this.queue, logger),
      new IdCommand(logger),
    );

    this.health = new HealthServer(
      env.PORT,
      async () => {
        try {
          await this.db.query('SELECT 1');
          return true;
        } catch {
          return false;
        }
      },
      logger,
    );
  }

  async start(): Promise<void> {
    this.health.start();
    await this.migrator.migrate();
    await this.storage.init();
    if (this.env.YTDLP_AUTO_UPDATE) await this.updater.update();
    await this.bot.start();
    this.scheduler.start();
  }

  async stop(): Promise<void> {
    await this.bot.stop().catch(() => undefined);
    await this.scheduler.stop();
    await this.queue.drain(20_000);
    await this.health.stop();
    await this.db.end();
  }
}
