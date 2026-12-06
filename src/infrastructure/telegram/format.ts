import { CaptionFormatter } from '../../application/services/CaptionFormatter.js';

export const esc = CaptionFormatter.escape;

const compact = new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 });
export const num = (n: number | null): string => (n === null ? '—' : compact.format(n));

export function duration(totalSec: number): string {
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  return [d && `${d}d`, h && `${h}h`, `${m}m`].filter(Boolean).join(' ');
}
