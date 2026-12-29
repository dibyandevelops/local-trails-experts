import { NextResponse } from 'next/server';
import { getPublicRideNotePreviews } from '@/lib/data/public-ride-notes';
import { createTrailThumbnailUrl } from '@/lib/trail-image-thumbnail';

export const revalidate = 60;

export async function GET() {
  try {
    const previews = await getPublicRideNotePreviews(4);
    const notes = await Promise.all(previews.map(async (note) => {
      let coverImageUrl: string | null = null;
      try {
        coverImageUrl = await createTrailThumbnailUrl(note.cover_image_url);
      } catch {
        // Keep the preview readable even if one stored cover is invalid.
      }
      return { ...note, cover_image_url: coverImageUrl };
    }));

    return NextResponse.json(
      { notes },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } }
    );
  } catch (error) {
    console.error('Error fetching ride note previews:', error);
    return NextResponse.json({ error: 'Failed to load featured ride notes.' }, { status: 500 });
  }
}
