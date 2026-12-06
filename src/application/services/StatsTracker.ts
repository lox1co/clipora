/** Contadores en memoria desde el último arranque. */
export class StatsTracker {
  private readonly startedAt = new Date();
  private counters = { downloadsOk: 0, downloadsFailed: 0, postsNotified: 0, scans: 0, scanErrors: 0 };

  increment(key: keyof StatsTracker['counters'], by = 1): void {
    this.counters[key] += by;
  }

  snapshot(): Readonly<StatsTracker['counters']> & { startedAt: Date; uptimeSec: number } {
    return {
      ...this.counters,
      startedAt: this.startedAt,
      uptimeSec: Math.floor((Date.now() - this.startedAt.getTime()) / 1000),
    };
  }
}
