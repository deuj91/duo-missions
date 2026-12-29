/* Music links that play inside Balisou: Spotify, Apple Music, Deezer and YouTube. A link becomes an official player
   (the service's own embed), loaded only when someone taps it. */
export const MUSIC_HOSTS = ['https://open.spotify.com', 'https://embed.music.apple.com', 'https://widget.deezer.com', 'https://www.youtube-nocookie.com'];

export function musicOf(text) {
  const s = String(text || '');
  let m = /https?:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(track|album|playlist|episode|show|artist)\/([A-Za-z0-9]{10,40})/.exec(s);
  if (m) return { service: 'spotify', name: 'Spotify', kind: m[1], url: m[0], embed: `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=loove`, h: m[1] === 'track' || m[1] === 'episode' ? 152 : 352 };
  m = /https?:\/\/music\.apple\.com\/([a-z]{2})\/(album|playlist|song|station)\/([^\s?#]+)(\?i=\d+)?/.exec(s);
  if (m) return { service: 'apple', name: 'Apple Music', kind: m[4] || m[2] === 'song' ? 'track' : m[2], url: m[0], embed: `https://embed.music.apple.com/${m[1]}/${m[2]}/${m[3]}${m[4] || ''}`, h: m[4] || m[2] === 'song' ? 175 : 450 };
  m = /https?:\/\/(?:www\.)?deezer\.com\/(?:[a-z]{2}\/)?(track|album|playlist)\/(\d{3,20})/.exec(s);
  if (m) return { service: 'deezer', name: 'Deezer', kind: m[1], url: m[0], embed: `https://widget.deezer.com/widget/dark/${m[1]}/${m[2]}`, h: m[1] === 'track' ? 150 : 300 };
  m = /https?:\/\/(?:(?:www|m|music)\.)?(?:youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(s);
  if (m) return { service: 'youtube', name: 'YouTube', kind: 'video', url: m[0], embed: `https://www.youtube-nocookie.com/embed/${m[1]}`, h: 200 };
  return null;
}
