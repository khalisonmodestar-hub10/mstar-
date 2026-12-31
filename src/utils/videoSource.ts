export type ParsedVideoSource =
  | {
      kind: 'youtube';
      src: string;
      title: string;
      videoId: string;
    }
  | {
      kind: 'direct';
      src: string;
      title: string;
    };

export type VideoParseResult =
  | { ok: true; source: ParsedVideoSource }
  | { ok: false; error: 'empty' | 'invalid' };

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const DIRECT_VIDEO_EXT_PATTERN = /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i;

function extractYouTubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');

  if (host === 'youtu.be') {
    const candidate = url.pathname.split('/').filter(Boolean)[0] || '';
    return YOUTUBE_ID_PATTERN.test(candidate) ? candidate : null;
  }

  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const vParam = url.searchParams.get('v') || '';
    if (YOUTUBE_ID_PATTERN.test(vParam)) return vParam;

    const segments = url.pathname.split('/').filter(Boolean);
    if (
      segments.length >= 2 &&
      (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live')
    ) {
      const candidate = segments[1];
      return YOUTUBE_ID_PATTERN.test(candidate) ? candidate : null;
    }
  }

  return null;
}

export function deriveTitleFromFilename(filename: string): string {
  const cleaned = filename
    .trim()
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || filename.trim() || 'Video';
}

function deriveTitleFromUrl(url: URL): string {
  const lastSegment = url.pathname.split('/').filter(Boolean).pop();
  if (lastSegment) {
    try {
      const decoded = decodeURIComponent(lastSegment);
      const nice = deriveTitleFromFilename(decoded);
      if (nice && nice.length > 0) return nice;
    } catch {
      return deriveTitleFromFilename(lastSegment);
    }
  }
  return url.hostname.replace(/^www\./, '');
}

export function parseVideoLink(raw: string): VideoParseResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'empty' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'invalid' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'invalid' };
  }

  const ytId = extractYouTubeId(parsed);
  if (ytId) {
    return {
      ok: true,
      source: {
        kind: 'youtube',
        videoId: ytId,
        src: `https://www.youtube.com/embed/${ytId}?rel=0&playsinline=1`,
        title: `YouTube · ${ytId}`,
      },
    };
  }

  if (DIRECT_VIDEO_EXT_PATTERN.test(parsed.pathname + parsed.search)) {
    return {
      ok: true,
      source: {
        kind: 'direct',
        src: parsed.toString(),
        title: deriveTitleFromUrl(parsed),
      },
    };
  }

  return { ok: false, error: 'invalid' };
}
