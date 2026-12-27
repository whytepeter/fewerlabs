/** The id in a YouTube address, or ''. The admin's editor (features/blog/editor/video.ts) reads the same addresses. */
export function youtubeId(address) {
  let url;
  try { url = new URL(address.trim()); } catch { return ''; }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const id = host === 'youtu.be' ? url.pathname.slice(1)
    : host === 'youtube.com' || host === 'youtube-nocookie.com' ? url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1] ?? '' : '';
  return /^[\w-]{11}$/.test(id) ? id : '';
}
