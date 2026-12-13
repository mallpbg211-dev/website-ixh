export type GalleryDisplayMode = 'empty' | 'single' | 'grid' | 'marquee';

export function getGalleryDisplayMode(uniqueCount: number): GalleryDisplayMode {
  if (uniqueCount <= 0) return 'empty';
  if (uniqueCount === 1) return 'single';
  if (uniqueCount < 6) return 'grid';
  return 'marquee';
}

/**
 * Distributes unique gallery items into vertical marquee columns only when there
 * are at least 6 unique photos. Never repeats a tiny dataset across columns.
 */
export function buildMarqueeColumns<T>(items: T[], colCount: number): T[][] {
  const safeCols = Math.max(1, Math.min(4, Math.floor(colCount)));
  if (items.length < 6) {
    return items.length > 0 ? [items.slice()] : [];
  }
  const cols: T[][] = Array.from({ length: safeCols }, () => []);
  items.forEach((item, idx) => {
    cols[idx % safeCols].push(item);
  });
  return cols;
}
