import { createServer, type Server } from 'node:http';
import type { ILogger } from '../../domain/ports/ILogger.js';

/** Endpoint /health para el healthcheck de Coolify/Docker. */
export class HealthServer {
  private server: Server | null = null;

  constructor(
    private readonly port: number,
    private readonly check: () => Promise<boolean>,
    private readonly logger: ILogger,
  ) {}

  start(): void {
    this.server = createServer((req, res) => {
      if (req.url !== '/health' && req.url !== '/') {
        res.writeHead(404).end();
        return;
      }
      this.check()
        .then((ok) => {
          res.writeHead(ok ? 200 : 503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ status: ok ? 'ok' : 'degraded', uptime: Math.floor(process.uptime()) }));
        })
        .catch(() => res.writeHead(503).end());
    });
    this.server.listen(this.port, () => this.logger.info('Health server listening', { port: this.port }));
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => (this.server ? this.server.close(() => resolve()) : resolve()));
  }
}
