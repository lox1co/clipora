export interface TikTokAccountProps {
  id: number;
  username: string;
  initialized: boolean;
  lastCheckedAt: Date | null;
  nextCheckAt: Date;
  failureCount: number;
  lastError: string | null;
}

/** Entidad: cuenta de TikTok vigilada (una por username, compartida entre chats). */
export class TikTokAccount {
  constructor(private readonly props: TikTokAccountProps) {}

  get id(): number { return this.props.id; }
  get username(): string { return this.props.username; }
  /** true cuando ya se registró la "línea base" de posts existentes. */
  get initialized(): boolean { return this.props.initialized; }
  get lastCheckedAt(): Date | null { return this.props.lastCheckedAt; }
  get nextCheckAt(): Date { return this.props.nextCheckAt; }
  get failureCount(): number { return this.props.failureCount; }
  get lastError(): string | null { return this.props.lastError; }

  /** Backoff exponencial ante fallos consecutivos, con tope. */
  static computeBackoffMs(baseIntervalMs: number, failureCount: number, maxMs = 6 * 60 * 60 * 1000): number {
    const factor = 2 ** Math.min(failureCount, 10);
    return Math.min(baseIntervalMs * factor, maxMs);
  }
}
