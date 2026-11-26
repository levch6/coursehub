import { statfs } from 'node:fs/promises';

/**
 * How full the disk under `path` is, as `df` counts it. Inside a container `/`
 * is the overlay on the server's own disk, so this is the server's disk.
 */
export async function diskUsedPercent(path = '/'): Promise<number | null> {
  try {
    const { blocks, bfree, bavail } = await statfs(path);
    const used = blocks - bfree;
    return used + bavail > 0 ? (used / (used + bavail)) * 100 : null;
  } catch {
    return null;
  }
}
