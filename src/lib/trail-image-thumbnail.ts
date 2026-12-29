import 'server-only';
import sharp from 'sharp';

const TRAIL_THUMBNAIL_WIDTH = 480;
const TRAIL_THUMBNAIL_HEIGHT = 300;

export async function createTrailThumbnailUrl(imageUrl: string | null | undefined) {
  const source = String(imageUrl || '').trim();
  if (!source) return null;
  if (!/^data:image\/(?:png|jpe?g|webp);base64,/i.test(source)) return source;

  const base64 = source.slice(source.indexOf(',') + 1);
  try {
    const thumbnail = await sharp(Buffer.from(base64, 'base64'), { failOn: 'none' })
      .rotate()
      .resize({
        width: TRAIL_THUMBNAIL_WIDTH,
        height: TRAIL_THUMBNAIL_HEIGHT,
        fit: 'cover',
        withoutEnlargement: true,
      })
      .webp({ quality: 65, effort: 3 })
      .toBuffer();

    return `data:image/webp;base64,${thumbnail.toString('base64')}`;
  } catch {
    throw new Error('Could not generate a trail image preview. Please try another image.');
  }
}
