import { loadEnv } from './config/env.js';
import { Container } from './container.js';
import { PinoLogger } from './infrastructure/logging/PinoLogger.js';

async function main(): Promise<void> {
  const env = loadEnv();
  const logger = PinoLogger.create(env.LOG_LEVEL, env.NODE_ENV === 'development');
  const container = new Container(env, logger);

  let stopping = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (stopping) return;
    stopping = true;
    logger.info('Shutting down', { signal });
    await container.stop();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => logger.error('Unhandled rejection', { reason: String(reason) }));

  await container.start();
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
