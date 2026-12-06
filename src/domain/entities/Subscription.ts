export interface Subscription {
  id: number;
  chatId: number;
  accountId: number;
  username: string;
  paused: boolean;
  createdBy: number | null;
  createdAt: Date;
}
