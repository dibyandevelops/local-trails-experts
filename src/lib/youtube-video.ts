const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export function normalizeYouTubeVideoUrl(input: string): string | null {
  let value = String(input || '').trim();
  if (!value) return null;

  if (/<iframe\b/i.test(value)) {
    const src = value.match(/\bsrc\s*=\s*(["'])(.*?)\1/i)?.[2];
    if (!src) return null;
    value = src.trim();
  }

  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(value)) value = `https://${value}`;

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return null;

    const segments = url.pathname.split('/').filter(Boolean);
    const videoId = url.hostname.toLowerCase().endsWith('youtu.be')
      ? segments[0]
      : url.pathname === '/watch'
        ? url.searchParams.get('v')
        : ['embed', 'shorts', 'live'].includes(segments[0] || '')
          ? segments[1]
          : null;

    if (!videoId || !YOUTUBE_VIDEO_ID.test(videoId)) return null;
    return `https://www.youtube-nocookie.com/embed/${videoId}`;
  } catch {
    return null;
  }
}

export function isYouTubeVideoUrlValid(input: string): boolean {
  return !String(input || '').trim() || Boolean(normalizeYouTubeVideoUrl(input));
}
