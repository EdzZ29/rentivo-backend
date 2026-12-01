import type { AppConfig } from '../../config/app-config.js';

/** Public URL prefix under which files from MEDIA_ROOT are served. */
export const MEDIA_ROUTE = '/media';

/**
 * Absolute public URL for a stored media path, e.g. `demo/cars/toyota-vios.webp` →
 * `http://localhost:4000/media/demo/cars/toyota-vios.webp`. Web and mobile clients use it as-is.
 * Rejects absolute paths and `..` segments so a stored value can never point outside the folder.
 */
export function mediaUrl(
  path: string,
  config: Pick<AppConfig, 'media'>,
): string {
  const clean = path.replace(/\\/g, '/');
  if (
    clean.startsWith('/') ||
    /^[a-z]+:/i.test(clean) ||
    clean.split('/').some((segment) => segment === '..' || segment === '')
  ) {
    throw new Error(`Invalid media path: ${path}`);
  }
  const encoded = clean.split('/').map(encodeURIComponent).join('/');
  return `${config.media.publicBaseUrl}${MEDIA_ROUTE}/${encoded}`;
}
