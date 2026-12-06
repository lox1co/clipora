/** Post (video o slideshow) listado desde un perfil de TikTok. */
export interface MediaPost {
  id: string;
  url: string;
  title: string | null;
  /** Epoch en segundos si el extractor lo proporciona. */
  timestamp: number | null;
}

/** Ordena de más antiguo a más reciente (los IDs de TikTok son crecientes en el tiempo). */
export function sortPostsOldestFirst(posts: readonly MediaPost[]): MediaPost[] {
  return [...posts].sort((a, b) => {
    if (a.timestamp !== null && b.timestamp !== null && a.timestamp !== b.timestamp) {
      return a.timestamp - b.timestamp;
    }
    const ia = BigInt(/^\d+$/.test(a.id) ? a.id : '0');
    const ib = BigInt(/^\d+$/.test(b.id) ? b.id : '0');
    return ia < ib ? -1 : ia > ib ? 1 : 0;
  });
}
