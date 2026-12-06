import type { IAccountRepository, ISubscriptionRepository } from '../../domain/ports/repositories.js';
import type { StatsTracker } from '../services/StatsTracker.js';

export class GetStatsUseCase {
  constructor(
    private readonly accounts: IAccountRepository,
    private readonly subscriptions: ISubscriptionRepository,
    private readonly stats: StatsTracker,
  ) {}

  async execute() {
    const [accounts, subscriptions] = await Promise.all([this.accounts.count(), this.subscriptions.count()]);
    return { accounts, subscriptions, ...this.stats.snapshot() };
  }
}
