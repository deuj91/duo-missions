/* Music search that holds with many people.
   YouTube allows 100 real searches a day for the whole app, but 10,000 light reads (a channel's songs, a song's details).
   So a new question goes, in this order:
     1. while there is room (EASY), a real YouTube search, with our own catalogue after it: everything YouTube has;
     2. then the catalogue: the artist or the song found on Wikidata (free, no key) and the songs of the artist's own channel;
     3. Brave Search, if there is a key (BRAVE_KEY; paid beyond 1,000 a month, never above MUSIC_BRAVE_MONTH): YouTube's videos without YouTube's limit.
        Its answers are not kept (Brave's rule), only shown;
     4. the last real YouTube searches.
   The same question asked again by anyone within 30 days costs nothing.
   YouTube's rules: nothing is kept more than 30 days without being asked again (see refresh / purge). */

const DAY = 864e5;
export const SEARCH_MAX = 95, EASY = 70, UNIT_MAX = 9500, WARM_MAX = 5000, GROW_MAX = 7500, PER_USER = 30, SHOW = 50, ROOM = 150_000;
const KEEP_DAYS = 29, ARTIST_DAYS = 14;

/** lower case, no accents, words separated by one space, a space on each side (so « ' jul' » is the start of a word) */
export const norm = t => ` ${String(t || '').normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f]/g, '').toLowerCase().replace(/['’]/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const NOISE = new Set('de du des la le les l d the a of et and feat ft featuring clip officiel official video audio lyrics paroles musique music chanson chansons song songs son titre par by youtube ecouter mettre mets moi'.split(' '));
export const tokens = q => { const all = norm(q).trim().split(' ').filter(Boolean).slice(0, 8); const k = all.filter(t => !NOISE.has(t)); return k.length ? k : all; };
const words = q => norm(q).trim();
const seconds = iso => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };
const unesc = t => String(t || '').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const VID = /^[\w-]{11}$/, CHAN = /^UC[\w-]{22}$/;
/** YouTube counts its days at midnight in California */
export const ptDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const likeSafe = t => t.replace(/[\\%_]/g, m => `\\${m}`);

/* looked up quietly each day, a few seconds apart, so the first person to ask gets an instant answer */
const REGIONS = ['FR', 'BE', 'CH', 'CY', 'GR', 'GB', 'US', 'ES', 'MX', 'EG', 'MA', 'DZ', 'LB', 'SA'];
const SEEDS = `Aya Nakamura|Jul|Gims|Ninho|Damso|Gazo|Tiakola|PNL|SCH|Nekfeu|Booba|Orelsan|Stromae|Angèle|Dadju|Tayc|Slimane|Vitaa|Soprano|Kendji Girac|Clara Luciani|Louane|Zaho de Sagazan|Indila|Naps|Werenoi|Hamza|Niska|Lomepal|Vianney|Jean-Jacques Goldman|Céline Dion|Francis Cabrel|Johnny Hallyday|Mylène Farmer|Daft Punk|David Guetta|DJ Snake|Édith Piaf|Charles Aznavour|MC Solaar|IAM|Sexion d'Assaut|Black M|Maître Gims|Kaaris|Lacrim|Maes|Heuss l'Enfoiré|Wejdene|Lynda|Franglish|Joé Dwèt Filé|Theodora|The Weeknd|Drake|Taylor Swift|Billie Eilish|Ariana Grande|Bruno Mars|Rihanna|Beyoncé|Ed Sheeran|Adele|Dua Lipa|Post Malone|Travis Scott|Kendrick Lamar|Eminem|Coldplay|Justin Bieber|SZA|Lady Gaga|Sabrina Carpenter|Olivia Rodrigo|Imagine Dragons|Michael Jackson|Queen|ABBA|Chris Brown|Usher|Alicia Keys|Sam Smith|Harry Styles|Miley Cyrus|Katy Perry|Shakira|Bad Bunny|Karol G|J Balvin|Rosalía|Daddy Yankee|Maluma|Ozuna|Rauw Alejandro|Enrique Iglesias|Luis Fonsi|Burna Boy|Wizkid|Rema|Davido|Tyla|Ayra Starr|Calvin Harris|Avicii|Tiësto|Kygo|Marshmello|Bob Marley|Amr Diab|Nancy Ajram|Elissa|Fairuz|Saad Lamjarred|Cheb Khaled|Soolking|Tamer Hosny|Wegz|Marwan Pablo|Mohamed Ramadan|Umm Kulthum|Sherine|Hussain Al Jassmi|Balqees|Konstantinos Argiros|Helena Paparizou|Sakis Rouvas|Anna Vissi|Despina Vandi|Antonis Remos|Eleni Foureira|Natasa Theodoridou|Nikos Vertis|Eleftheria Arvanitaki|Snik|Light|BTS|Blackpink|Stray Kids`.split('|');

export function createMusic({ db, fetchImpl = globalThis.fetch, logger = console, onNearLimit = () => {} }) {
  const yt = () => (process.env.YOUTUBE_URL || 'https://www.googleapis.com/youtube/v3').replace(/\/$/, '');
  const wd = () => process.env.WIKIDATA_URL || 'https://www.wikidata.org/w/api.php';
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /** a network hiccup: one more try */
  const get = async (url, o = {}, ms = 8000) => {
    for (let i = 0; ; i++) try { return await fetchImpl(url, { ...o, signal: AbortSignal.timeout(ms) }); } catch (e) { if (i) throw e; await wait(600); }
  };

  /* ---------- the day's allowance, shared by every server on this database ---------- */
  async function spend(kind, n, max, day = ptDay()) {
    if (n > max) return 0;
    const [r] = await db.query(`INSERT INTO music_quota(day, kind, n) VALUES($1,$2,$3)
      ON CONFLICT (day, kind) DO UPDATE SET n = music_quota.n + $3 WHERE music_quota.n + $3 <= $4 RETURNING n`, [day, kind, n, max]);
    return r ? r.n : 0;
  }
  const usedUp = kind => db.query('INSERT INTO music_quota(day, kind, n) VALUES($1,$2,1000000) ON CONFLICT (day, kind) DO UPDATE SET n=1000000', [ptDay(), kind]);

  async function youtube(path, params, { kind = 'units', max = UNIT_MAX } = {}) {
    const key = process.env.YOUTUBE_KEY;
    if (!key) return null;
    const n = await spend(kind, 1, max);
    if (!n) return null;
    if (kind === 'search' && n === 80) onNearLimit(n);
    const r = await get(`${yt()}/${path}?${new URLSearchParams({ ...params, key })}`);
    const d = await r.json().catch(() => ({}));
    if (r.ok) return d;
    const why = d?.error?.errors?.[0]?.reason || '';
    if (/quota/i.test(why)) await usedUp(kind);
    if (r.status !== 404) logger.warn?.(`youtube ${path}: ${r.status} ${why || String(d?.error?.message || '').slice(0, 120)}`);
    return null;
  }

  async function wikidata(params) {
    const r = await get(`${wd()}?${new URLSearchParams({ format: 'json', ...params })}`, { headers: { 'user-agent': 'Balisou/1.0 (https://loove.onrender.com; recherche de musique)' } }, 5000);
    if (!r.ok) throw new Error(`wikidata ${r.status}`);
    return r.json();
  }

  /* ---------- our own catalogue ---------- */
  async function save(list, { names = '', music = false, keep = true } = {}) {
    const out = [];
    for (const x of list) {
      const s = seconds(x.contentDetails?.duration), id = x.id;
      if (!VID.test(id || '') || x.status?.embeddable === false || (x.status?.privacyStatus && x.status.privacyStatus !== 'public')) continue;
      if (x.contentDetails?.contentRating?.ytRating === 'ytAgeRestricted') continue; // YouTube refuses to play these elsewhere
      const allowed = x.contentDetails?.regionRestriction?.allowed;
      if (Array.isArray(allowed) && allowed.length < 40) continue;
      if (music && (s < 60 || s > 900)) continue; // on an artist's channel: no teaser, no two-hour concert
      const title = unesc(x.snippet?.title).slice(0, 200), channel = unesc(x.snippet?.channelTitle).slice(0, 120);
      if (!title) continue;
      out.push({ id, title, channel, channelId: x.snippet?.channelId, music: x.snippet?.categoryId === '10', norm: norm(`${title} ${channel.replace(/VEVO$/, '')} ${names}`).slice(0, 600), views: Number(x.statistics?.viewCount) || 0, seconds: s });
    }
    if (!out.length || !keep) return out;
    const uniq = [...new Map(out.map(t => [t.id, t])).values()];
    // an artist's other names found before are kept when the same song comes back from elsewhere
    await db.query(`INSERT INTO music_tracks(id, title, channel, norm, views, seconds)
      SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::bigint[], $6::int[])
      ON CONFLICT (id) DO UPDATE SET title=EXCLUDED.title, channel=EXCLUDED.channel, views=GREATEST(EXCLUDED.views, music_tracks.views), seconds=GREATEST(EXCLUDED.seconds, music_tracks.seconds), at=now(),
        norm=CASE WHEN length(EXCLUDED.norm) > length(music_tracks.norm) THEN EXCLUDED.norm ELSE music_tracks.norm END`,
    [uniq.map(t => t.id), uniq.map(t => t.title), uniq.map(t => t.channel), uniq.map(t => t.norm), uniq.map(t => t.views), uniq.map(t => t.seconds)]);
    return uniq;
  }
  /** what YouTube says of these videos, without keeping anything */
  async function look(ids) {
    const d = await youtube('videos', { part: 'snippet,contentDetails,status,statistics', id: ids.slice(0, 50).join(','), maxResults: 50 });
    return d ? save(d.items || [], { keep: false }) : [];
  }
  async function details(ids, opts = {}, max) {
    const out = [];
    for (let i = 0; i < ids.length; i += 50) {
      const d = await youtube('videos', { part: 'snippet,contentDetails,status,statistics', id: ids.slice(i, i + 50).join(','), maxResults: 50 }, { max });
      if (!d) break;
      out.push(...await save(d.items || [], opts));
    }
    return out;
  }
  async function local(q, limit = SHOW) {
    const t = tokens(q);
    if (!t.length) return [];
    return db.query('SELECT id, title, channel FROM music_tracks WHERE norm LIKE ALL($1) ORDER BY (norm LIKE $3) DESC, views DESC LIMIT $2', [t.map(x => `% ${likeSafe(x)}%`), limit, `% ${likeSafe(t.join(' '))} %`]);
  }

  /* ---------- an artist: who is it, and the songs of their own channel ---------- */
  async function entities(ids) {
    if (!ids.length) return [];
    const d = await wikidata({ action: 'wbgetentities', ids: ids.slice(0, 20).join('|'), props: 'labels|aliases|claims', languages: 'fr|en|es|el|ar|mul' });
    const val = (e, p) => (e.claims?.[p] || []).filter(c => c.rank !== 'deprecated').map(c => c.mainsnak?.datavalue?.value).filter(Boolean);
    return ids.map(id => d.entities?.[id]).filter(e => e && e.missing === undefined).map(e => ({
      id: e.id,
      names: [...new Set([...Object.values(e.labels || {}).map(l => l.value), ...Object.values(e.aliases || {}).flat().map(l => l.value)].map(words).filter(Boolean))],
      channels: val(e, 'P2397').filter(c => CHAN.test(c)), videos: val(e, 'P1651').filter(v => VID.test(v)),
      by: val(e, 'P175').map(v => v.id).filter(Boolean),
    }));
  }
  const wdSearch = async (q, filter) => ((await wikidata({ action: 'query', list: 'search', srsearch: `${q} ${filter}`, srlimit: 5 })).query?.search || []).map(x => x.title).filter(x => /^Q\d+$/.test(x));
  const ARTIST = 'haswbstatement:P2397 haswbstatement:P1902', SONG = 'haswbstatement:P175';
  const inside = (big, small) => ` ${big} `.includes(` ${small} `);

  async function artistsIn(q) {
    const [known] = await db.query("SELECT qid, names, channels, at FROM music_artists WHERE $1 LIKE '% ' || name || ' %' AND length(name) > 2 ORDER BY length(name) DESC LIMIT 1", [` ${q} `]);
    // (not enough when the word is also in a title: « ray of light » is not by Light)
    if (known && (known.names.includes(q) || (await local(q, 1)).length)) return { artists: [{ id: known.qid, names: known.names, channels: known.channels }], videos: [] };
    // the whole question is an artist
    const whole = (await entities(await wdSearch(q, ARTIST))).find(e => e.names.includes(q));
    if (whole) return { artists: [whole], videos: [] };
    // a song, with or without its artist
    const w = q.split(' ');
    const songs = (await entities(await wdSearch(q, SONG))).filter(e => e.names.some(n => n.length > 2 && inside(q, n)));
    if (songs.length) {
      const artists = (await entities([...new Set(songs.flatMap(s => s.by))])).filter(a => a.channels.length);
      if (artists.length) return { artists: artists.slice(0, 3), song: true, videos: songs.flatMap(s => s.videos).slice(0, 10) };
    }
    // « titre artiste » or « artiste titre »: the longest piece that is an artist
    if (w.length < 2 || w.length > 7) return { artists: [], videos: [] };
    for (const n of [3, 2, 1]) {
      if (n >= w.length) continue;
      const parts = [...new Set([w.slice(-n).join(' '), w.slice(0, n).join(' ')])].filter(p => p.length > 2 && !p.split(' ').every(t => NOISE.has(t)));
      const found = await Promise.all(parts.map(async p => (await entities(await wdSearch(p, ARTIST))).find(e => e.names.includes(p))));
      if (found.some(Boolean)) return { artists: found.filter(Boolean), videos: [] };
    }
    return { artists: [], videos: [] };
  }

  /** an artist Wikidata does not know: their channel's address is often simply their name */
  async function byHandle(q) {
    const h = q.replace(/ /g, '');
    if (!/^[a-z0-9]{3,24}$/.test(h)) return null;
    const plain = t => words(t).replace(/\b(officiel|official|music|musique|channel|tv|topic)\b|vevo\b/g, '').replace(/ /g, '');
    for (const forHandle of [h, `${h}officiel`, `${h}official`]) {
      const c = (await youtube('channels', { part: 'snippet', forHandle }))?.items?.[0];
      if (c && CHAN.test(c.id) && plain(c.snippet?.title) === h) return { id: `c:${c.id}`, names: [q], channels: [c.id] };
    }
    return null;
  }
  /** after a real search: the artists' channels it showed are read too, so their other songs are here for the next person */
  async function grow(list) {
    const n = new Map();
    for (const t of list) if (CHAN.test(t.channelId || '') && t.music) n.set(t.channelId, { name: t.channel, n: (n.get(t.channelId)?.n || 0) + 1 });
    const good = [...n].filter(([, c]) => c.n >= 3 || / - Topic$|VEVO$/.test(c.name)).sort((a, b) => b[1].n - a[1].n).slice(0, 3);
    for (const [id, c] of good) await loadArtist({ id: `c:${id}`, names: [words(c.name.replace(/ - Topic$|VEVO$/, ''))], channels: [id] }, GROW_MAX);
  }

  const loading = new Map(); // two people asking for the same artist: one reading
  function loadArtist(a, max) {
    if (!loading.has(a.id)) loading.set(a.id, readArtist(a, max).finally(() => loading.delete(a.id)));
    return loading.get(a.id);
  }
  async function readArtist(a, max = UNIT_MAX) {
    const [have] = await db.query('SELECT 1 FROM music_artists WHERE qid=$1 AND at > now() - make_interval(days => $2)', [a.id, ARTIST_DAYS]);
    if (have) return false;
    let n = 0;
    for (const ch of a.channels.slice(0, 2)) {
      const ids = [];
      // the channel's most played videos, and its latest ones
      for (const [list, pages] of [[`UULP${ch.slice(2)}`, 3], [`UU${ch.slice(2)}`, 2]]) {
        let page = '';
        for (let i = 0; i < pages; i++) {
          const d = await youtube('playlistItems', { part: 'contentDetails', playlistId: list, maxResults: 50, ...(page ? { pageToken: page } : {}) }, { max });
          ids.push(...(d?.items || []).map(x => x.contentDetails?.videoId).filter(v => VID.test(v || '')));
          page = d?.nextPageToken;
          if (!page) break;
        }
      }
      n += (await details([...new Set(ids)], { names: a.names.slice(0, 6).join(' '), music: true }, max)).length;
    }
    // nothing to play there: not read again before two weeks (a name that no question can contain);
    // not when the day's allowance stopped the reading half-way
    if (!n) { if (await spend('units', 0, max - 20)) await db.query("INSERT INTO music_artists(name, qid) VALUES($1,$2) ON CONFLICT (name) DO UPDATE SET at=now()", [`z:${a.id}`, a.id]); return false; }
    const main = a.id.startsWith('c:') ? [a.id] : a.names.filter(x => x.length > 2).slice(0, 12);
    for (const name of main) await db.query('INSERT INTO music_artists(name, qid, names, channels) VALUES($1,$2,$3,$4) ON CONFLICT (name) DO UPDATE SET qid=EXCLUDED.qid, names=EXCLUDED.names, channels=EXCLUDED.channels, at=now()', [name, a.id, a.names.slice(0, 12), a.channels.slice(0, 2)]);
    return true;
  }

  /* ---------- a question ---------- */
  const shape = r => ({ id: r.id, title: r.title, channel: r.channel, thumb: `https://i.ytimg.com/vi/${r.id}/mqdefault.jpg`, url: `https://www.youtube.com/watch?v=${r.id}` });
  const forAge = (rows, minor) => (minor ? rows.filter(r => !/\bexplicit\b/i.test(r.title)) : rows);
  const perUser = new Map();
  let perDay = '';
  const mayAsk = id => { const d = ptDay(); if (d !== perDay) { perUser.clear(); perDay = d; } return (perUser.get(id) || 0) < PER_USER; };

  async function remembered(k, more) {
    const [c] = await db.query(`SELECT ids, wide FROM music_queries WHERE k=$1 AND at > now() - make_interval(days => $2)`, [k, KEEP_DAYS]);
    if (!c || (more && !c.wide)) return null;
    const rows = await db.query('SELECT id, title, channel FROM music_tracks WHERE id = ANY($1)', [c.ids]);
    if (rows.length < Math.min(3, c.ids.length) || !rows.length) return null;
    const by = new Map(rows.map(r => [r.id, r]));
    return { rows: c.ids.map(i => by.get(i)).filter(Boolean), wide: c.wide };
  }
  const remember = (k, rows, wide) => (rows.length ? db.query('INSERT INTO music_queries(k, ids, wide) VALUES($1,$2,$3) ON CONFLICT (k) DO UPDATE SET ids=EXCLUDED.ids, wide=EXCLUDED.wide, at=now()', [k, rows.map(r => r.id), wide]) : null);

  async function realSearch(q, { minor, userId }) {
    if (!mayAsk(userId)) return null;
    const d = await youtube('search', { part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: 50, safeSearch: minor ? 'strict' : 'moderate', q }, { kind: 'search', max: SEARCH_MAX });
    if (!d) return null;
    perUser.set(userId, (perUser.get(userId) || 0) + 1);
    const items = (d.items || []).filter(x => VID.test(x.id?.videoId || '')).map(x => ({ id: x.id.videoId, snippet: x.snippet }));
    const full = items.length ? await details(items.map(x => x.id)) : [];
    const by = new Map((full.length ? full : await save(items)).map(t => [t.id, t]));
    const out = items.map(x => by.get(x.id)).filter(Boolean);
    grow(out).catch(e => logger.warn?.(`musique, chaînes: ${e.message}`));
    return out;
  }

  /** Brave's video search, kept to YouTube: the way past YouTube's 100 a day. Counted by month, with a ceiling. */
  const braveMem = new Map(); // ten minutes, so going back does not pay twice; never written to the database (Brave's rule)
  async function brave(q, minor) {
    const key = process.env.BRAVE_KEY;
    if (!key) return null;
    const k = `${minor}|${words(q)}`, had = braveMem.get(k);
    if (had && Date.now() - had.at < 6e5) return had.rows;
    if (!await spend('brave', 1, Number(process.env.MUSIC_BRAVE_MONTH) || 950, `${ptDay().slice(0, 7)}-00`)) return null;
    const r = await fetchImpl(`${process.env.BRAVE_URL || 'https://api.search.brave.com/res/v1/videos/search'}?${new URLSearchParams({ q: `site:youtube.com ${q}`, count: 50, country: 'ALL', safesearch: minor ? 'strict' : 'moderate' })}`,
      { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json', 'x-subscription-token': key } });
    if (!r.ok) { logger.warn?.(`brave: ${r.status}`); return null; }
    const d = await r.json();
    const ids = [...new Set((d.results || []).map(x => /^https:\/\/(?:www\.|m\.|music\.)?youtube\.com\/watch\?(?:[^#]*&)?v=([\w-]{11})(?![\w-])/.exec(x.url || '')?.[1]).filter(Boolean))];
    if (!ids.length) return [];
    const by = new Map((await look(ids)).map(t => [t.id, t]));
    const rows = ids.map(i => by.get(i)).filter(t => t && (t.seconds > 60 || t.music));
    if (braveMem.size > 300) braveMem.clear();
    braveMem.set(k, { at: Date.now(), rows });
    return rows;
  }
  const merge = (...lists) => { const seen = new Set(); return lists.flat().filter(t => !seen.has(t.id) && seen.add(t.id)).slice(0, SHOW); };
  const searchesToday = async () => (await db.query("SELECT n FROM music_quota WHERE day=$1 AND kind='search'", [ptDay()]))[0]?.n || 0;

  async function answer(q, { minor, userId, more }) {
    const w = words(q), k = `${minor ? 'm' : 'a'}:${w}`;
    const easy = await searchesToday() < EASY && mayAsk(userId);
    const old = await remembered(k, more || easy);
    if (old) return { rows: old.rows, how: 'déjà demandé', more: !old.wide };
    const real = async how => {
      const found = await realSearch(q, { minor, userId });
      if (!found) return null;
      const rows = merge(found, forAge(await local(w), minor));
      await remember(k, rows, true);
      return { rows, how, more: false };
    };
    if (easy) { const r = await real('vraie recherche'); if (r) return r; }
    if (!more) {
      let sure = false; // Wikidata knows this song: one title is enough
      try {
        const { artists, videos, song } = await artistsIn(w); sure = !!song;
        for (const a of artists) await loadArtist(a);
        if (videos.length) await details(videos, { names: artists.flatMap(a => a.names.slice(0, 4)).join(' ') });
        if (!artists.length && (await local(w, 3)).length < 3) { const a = await byHandle(w); if (a) await loadArtist(a); }
      } catch (e) { logger.warn?.(`musique, artiste: ${e.message}`); }
      const rows = forAge(await local(w), minor);
      if (rows.length >= 3 || (rows.length && (sure || tokens(w).length >= 2))) { await remember(k, rows, false); return { rows, how: 'catalogue', more: true }; }
    }
    const b = await brave(q, minor).catch(e => { logger.warn?.(`brave: ${e.message}`); return null; });
    if (b?.length) return { rows: merge(forAge(b, minor), forAge(await local(w), minor)), how: 'brave', more: false };
    return await real('dernières recherches') || { rows: forAge(await local(w), minor), how: 'limite', more: false, limit: true };
  }
  const asking = new Map();
  async function search(q, { minor = false, userId = '', more = false } = {}) {
    const key = `${minor}|${more}|${words(q)}`;
    if (!words(q)) return { available: true, results: [] };
    if (!asking.has(key)) asking.set(key, answer(q, { minor, userId, more }).finally(() => asking.delete(key)));
    const r = await asking.get(key);
    logger.log?.(`musique : ${r.how}, ${r.rows.length} titre(s)`); // never what was asked
    if (!r.rows.length && r.limit) return { available: false, results: [] }; // the app opens YouTube
    return { available: true, results: r.rows.map(shape), more: r.more, ...(r.limit && more ? { limit: true } : {}) };
  }

  /** the artists with a YouTube channel, best known first: the world, then the countries where Balisou speaks the language */
  const PLACES = ['', ...'Q142 Q31 Q39 Q229 Q41 Q30 Q145 Q29 Q96 Q414 Q739 Q79 Q822 Q1028 Q262 Q948 Q851 Q878 Q1008 Q1041 Q974 Q1033'.split(' ').flatMap(c => [`P27=${c}`, `P495=${c}`])];
  async function bestKnown(pause) {
    const lists = [];
    for (const p of PLACES) {
      try {
        const d = await wikidata({ action: 'query', list: 'search', srsearch: `${ARTIST}${p ? ` haswbstatement:${p}` : ''}`, srlimit: p ? 200 : 500, srsort: 'incoming_links_desc', srinfo: '', srprop: '' });
        lists.push((d.query?.search || []).map(x => x.title).filter(x => /^Q\d+$/.test(x)));
      } catch (e) { logger.warn?.(`musique, liste ${p}: ${e.message}`); }
      await wait(pause);
    }
    // the first of each list, then the second of each…
    const out = new Set();
    for (let i = 0; i < 500; i++) for (const l of lists) if (l[i]) out.add(l[i]);
    logger.log?.(`musique : ${out.size} artistes à connaître`);
    return [...out];
  }

  /* ---------- once a day: the charts, the best-known artists, and YouTube's 30-day rule ---------- */
  async function daily({ pause = 1500, seeds = SEEDS } = {}) {
    // the 30-day rule holds even without a key
    await db.query(`DELETE FROM music_queries WHERE at < now() - interval '30 days'`);
    await db.query("DELETE FROM music_artists WHERE name LIKE 'x:%'"); // 31/12: set aside by mistake when the allowance ran out
    await db.query('DELETE FROM music_quota WHERE day < $1', [ptDay(new Date(Date.now() - 40 * DAY))]);
    if (process.env.YOUTUBE_KEY && await spend('daily4', 1, 1)) {
      const oops = e => { logger.warn?.(`musique, lecture du jour: ${e.message}`); return null; }; // one failed reading does not stop the day
      const old = await db.query(`SELECT id FROM music_tracks WHERE at < now() - interval '20 days' ORDER BY at LIMIT 25000`);
      for (let i = 0; i < old.length; i += 50) await details(old.slice(i, i + 50).map(r => r.id), {}, WARM_MAX).catch(oops);
      for (const regionCode of REGIONS) {
        const d = await youtube('videos', { part: 'snippet,contentDetails,status,statistics', chart: 'mostPopular', videoCategoryId: 10, regionCode, maxResults: 50 }, { max: WARM_MAX }).catch(oops);
        if (d) await save(d.items || []);
      }
      let read = 0;
      for (const s of seeds) {
        try {
          const w = words(s);
          const [have] = await db.query('SELECT 1 FROM music_artists WHERE name=$1 AND at > now() - make_interval(days => $2)', [w, ARTIST_DAYS]);
          if (have) continue;
          const a = (await entities(await wdSearch(w, ARTIST))).find(e => e.names.includes(w));
          if (a && await loadArtist(a, WARM_MAX)) read++;
        } catch (e) { logger.warn?.(`musique, ${s}: ${e.message}`); }
        await wait(pause);
      }
      for (const [i, id] of (await bestKnown(Math.min(200, pause))).entries()) {
        if (i % 50 === 0 && (await db.query('SELECT count(*)::int AS n FROM music_tracks'))[0].n > ROOM) break;
        const [have] = await db.query('SELECT 1 FROM music_artists WHERE qid=$1 AND at > now() - make_interval(days => $2)', [id, KEEP_DAYS]);
        if (have) continue;
        if (!await spend('units', 0, WARM_MAX - 20)) break; // the rest tomorrow
        try { const [a] = await entities([id]); if (a?.channels.length && await loadArtist(a, WARM_MAX)) read++; } catch (e) { logger.warn?.(`musique, ${id}: ${e.message}`); }
        await wait(pause);
      }
      const [c] = await db.query('SELECT count(*)::int AS n FROM music_tracks');
      const q = await db.query('SELECT kind, n FROM music_quota WHERE day=$1', [ptDay()]);
      logger.log?.(`musique : catalogue de ${c.n} titres, ${read} artiste(s) lus, quotas ${q.map(x => `${x.kind} ${x.n}`).join(', ')}`);
    }
    await db.query(`DELETE FROM music_tracks WHERE at < now() - interval '30 days'`);
  }

  /* ---------- free music that may go on with the phone locked: Audius (Open Music License) ---------- */
  const au = () => (process.env.AUDIUS_URL || 'https://api.audius.co/v1').replace(/\/$/, '');
  const freeMem = new Map();
  const REWORK = /\b(remix|flip|bootleg|mashup|edit|cover|vs\.?|rework|mix ?tape|dj set)\b/i; // someone else's song: rights less clear
  async function free({ q = '', genre = '', minor = false }) {
    const k = q ? `q:${words(q)}` : `g:${genre}`;
    let hit = freeMem.get(k);
    if (!hit || Date.now() - hit.at > (q ? DAY : 6 * 36e5)) {
      const p = q ? { path: 'tracks/search', a: { query: q } } : { path: 'tracks/trending', a: { time: 'month', ...(genre ? { genre } : {}) } };
      const r = await fetchImpl(`${au()}/${p.path}?${new URLSearchParams({ ...p.a, limit: 60, app_name: 'BALISOU' })}`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) { if (hit) return pick(hit.list, minor); throw new Error(`audius ${r.status}`); }
      const d = await r.json();
      const list = (d.data || []).filter(t => /^[A-Za-z0-9]{3,16}$/.test(t.id || '') && t.is_streamable && !t.is_stream_gated && !t.is_unlisted && !t.is_delete && t.is_available !== false && !t.allowed_api_keys && t.duration >= 60 && t.duration <= 900 && !REWORK.test(t.title || ''))
        .map(t => ({ id: t.id, title: String(t.title).trim().slice(0, 140), artist: String(t.user?.name || '').slice(0, 80), cover: /^https:\/\//.test(t.artwork?.['480x480'] || '') ? t.artwork['480x480'] : null,
          seconds: t.duration, url: `https://audius.co${encodeURI(t.permalink || '')}`, stream: `${au()}/tracks/${t.id}/stream?app_name=BALISOU`, copy: String(t.copyright_line?.text || '').slice(0, 120) || null,
          x: /^explicit/i.test(t.parental_warning_type || '') || /\bexplicit\b/i.test(t.title || '') }));
      if (freeMem.size > 400) freeMem.clear();
      hit = { at: Date.now(), list }; freeMem.set(k, hit);
    }
    return pick(hit.list, minor);
  }
  const pick = (list, minor) => list.filter(t => !minor || !t.x).slice(0, 40).map(({ x, ...t }) => t);

  return { search, free, daily, _: { spend, local, save } };
}
export const FREE_GENRES = { top: '', love: 'R&B/Soul', chill: 'Lo-Fi', party: 'House', rap: 'Hip-Hop/Rap', pop: 'Pop', latin: 'Latin' };
