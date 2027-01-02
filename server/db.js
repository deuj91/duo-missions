// Database adapter.
// Production: real PostgreSQL through DATABASE_URL (Neon, Supabase, Render…).
// Local / tests: PGlite, an embedded PostgreSQL, so no install is needed.
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS couples (
  id          TEXT PRIMARY KEY,
  code        TEXT UNIQUE NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,
  email       TEXT UNIQUE NOT NULL,
  name        TEXT NOT NULL,
  pass_hash   TEXT NOT NULL,
  couple_id   TEXT REFERENCES couples(id) ON DELETE SET NULL,
  slot        TEXT CHECK (slot IN ('A','B')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS users_couple ON users(couple_id);
CREATE TABLE IF NOT EXISTS missions (
  id            TEXT PRIMARY KEY,
  couple_id     TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  from_user     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  category      TEXT NOT NULL,
  points        INTEGER NOT NULL,
  lat           DOUBLE PRECISION NOT NULL,
  lng           DOUBLE PRECISION NOT NULL,
  address       TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','validated')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  done_at       TIMESTAMPTZ,
  validated_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS missions_couple ON missions(couple_id);
CREATE TABLE IF NOT EXISTS rewards (
  id          TEXT PRIMARY KEY,
  couple_id   TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  offered_by  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  cost        INTEGER NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rewards_couple ON rewards(couple_id);
CREATE TABLE IF NOT EXISTS purchases (
  id          TEXT PRIMARY KEY,
  couple_id   TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  reward_id   TEXT REFERENCES rewards(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  cost        INTEGER NOT NULL,
  buyer       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seller      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS purchases_couple ON purchases(couple_id);

-- V3 (safe to run on an existing V2 database)
ALTER TABLE users    ADD COLUMN IF NOT EXISTS avatar_id   TEXT;
ALTER TABLE couples  ADD COLUMN IF NOT EXISTS goal_title  TEXT;
ALTER TABLE couples  ADD COLUMN IF NOT EXISTS goal_target INTEGER;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS due_at      TIMESTAMPTZ;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS reminded    BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS proof_id    TEXT;
-- V4: live location, shared only when the person turns it on
ALTER TABLE users    ADD COLUMN IF NOT EXISTS share_loc   BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users    ADD COLUMN IF NOT EXISTS loc_lat     DOUBLE PRECISION;
ALTER TABLE users    ADD COLUMN IF NOT EXISTS loc_lng     DOUBLE PRECISION;
ALTER TABLE users    ADD COLUMN IF NOT EXISTS loc_acc     REAL;
ALTER TABLE users    ADD COLUMN IF NOT EXISTS loc_heading REAL;
ALTER TABLE users    ADD COLUMN IF NOT EXISTS loc_at      TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS images (
  id          TEXT PRIMARY KEY,
  owner       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id   TEXT REFERENCES couples(id) ON DELETE CASCADE,
  mime        TEXT NOT NULL,
  data        BYTEA NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint    TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh      TEXT NOT NULL,
  auth        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs(user_id);
CREATE TABLE IF NOT EXISTS settings (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

-- V5: shared money pot ("cagnotte"), amounts in euro cents
ALTER TABLE users    ADD COLUMN IF NOT EXISTS pay_revolut  TEXT;
ALTER TABLE users    ADD COLUMN IF NOT EXISTS pay_paypal   TEXT;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS budget_cents INTEGER;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS spent_cents  INTEGER;
CREATE TABLE IF NOT EXISTS wallet_tx (
  id            TEXT PRIMARY KEY,
  couple_id     TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  owner         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  by_user       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL CHECK (kind IN ('credit','spend','withdraw')),
  amount_cents  INTEGER NOT NULL CHECK (amount_cents > 0),
  note          TEXT NOT NULL DEFAULT '',
  mission_id    TEXT REFERENCES missions(id) ON DELETE SET NULL,
  proof_id      TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wallet_tx_couple ON wallet_tx(couple_id, created_at);
CREATE INDEX IF NOT EXISTS wallet_tx_owner ON wallet_tx(owner);
-- V5.1: real-money transfers wait for the person receiving the money to confirm it arrived
ALTER TABLE wallet_tx ADD COLUMN IF NOT EXISTS status     TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','refused','cancelled'));
ALTER TABLE wallet_tx ADD COLUMN IF NOT EXISTS sent_at    TIMESTAMPTZ;
ALTER TABLE wallet_tx ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ;

-- V6: a mission can be cancelled by either of the two; points (1 per mission) instead of $; weekly recap
ALTER TABLE missions DROP CONSTRAINT IF EXISTS missions_status_check;
ALTER TABLE missions ADD CONSTRAINT missions_status_check CHECK (status IN ('open','done','validated','cancelled'));
ALTER TABLE missions ADD COLUMN IF NOT EXISTS cancelled_by TEXT;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE users    ADD COLUMN IF NOT EXISTS tz TEXT;

-- V7: recurring missions, auto-validation on arrival, reactions, dates
ALTER TABLE missions ADD COLUMN IF NOT EXISTS recur     TEXT CHECK (recur IN ('daily','weekly'));
ALTER TABLE missions ADD COLUMN IF NOT EXISTS series_id TEXT;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS auto_done BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS auto_at   TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS reactions (
  mission_id  TEXT NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji       TEXT,
  note        TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (mission_id, user_id)
);
CREATE TABLE IF NOT EXISTS dates (
  id          TEXT PRIMARY KEY,
  couple_id   TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  from_user   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place_name  TEXT NOT NULL,
  place_type  TEXT NOT NULL DEFAULT '',
  lat         DOUBLE PRECISION NOT NULL,
  lng         DOUBLE PRECISION NOT NULL,
  at          TIMESTAMPTZ NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled')),
  reminded    BOOLEAN NOT NULL DEFAULT false,
  decided_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dates_couple ON dates(couple_id, at);

-- V8: mood of the day (one per person and day, can be changed), and the "mission du cœur" it sent
CREATE TABLE IF NOT EXISTS moods (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id   TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  day         TEXT NOT NULL,
  mood        TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  mission_id  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day)
);
ALTER TABLE missions ADD COLUMN IF NOT EXISTS from_mood TEXT;

-- V9: "stayed 5 min at a bar" alerts to the partner (each person chooses), tone from the reader's gender
ALTER TABLE users ADD COLUMN IF NOT EXISTS gender       TEXT CHECK (gender IN ('f','m'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS place_alerts BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS dwell_lat    DOUBLE PRECISION;
ALTER TABLE users ADD COLUMN IF NOT EXISTS dwell_lng    DOUBLE PRECISION;
ALTER TABLE users ADD COLUMN IF NOT EXISTS dwell_since  TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS dwell_done   BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS place_alerts (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  couple_id   TEXT NOT NULL REFERENCES couples(id) ON DELETE CASCADE,
  place_key   TEXT NOT NULL,
  place_name  TEXT NOT NULL,
  kind        TEXT NOT NULL,
  lat         DOUBLE PRECISION NOT NULL,
  lng         DOUBLE PRECISION NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS place_alerts_user ON place_alerts(user_id, created_at);
-- V10: last time each person had the app open ("vu il y a 3 min")
ALTER TABLE users ADD COLUMN IF NOT EXISTS seen_at TIMESTAMPTZ;
-- V11: services ("je passe au café, je t'en prends un ?")
CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL,
  from_user TEXT NOT NULL,
  to_user TEXT NOT NULL,
  what TEXT NOT NULL,
  note TEXT,
  place_name TEXT,
  place_type TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','cancelled','bought')),
  reply TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  bought_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS offers_couple ON offers(couple_id, created_at);
ALTER TABLE offers ADD COLUMN IF NOT EXISTS menu TEXT; -- what the place serves, to choose
-- V12: chat between the two
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  couple_id TEXT NOT NULL,
  from_user TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS messages_couple ON messages(couple_id, created_at);
-- V13: friends, circles of friends, one chat per conversation
ALTER TABLE users ADD COLUMN IF NOT EXISTS invite_code TEXT UNIQUE;
CREATE TABLE IF NOT EXISTS friendships (
  user_a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_a, user_b),
  CHECK (user_a < user_b)
);
CREATE INDEX IF NOT EXISTS friendships_b ON friendships(user_b);
CREATE TABLE IF NOT EXISTS circles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  emoji TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS circle_members (
  circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_read_at TIMESTAMPTZ,
  PRIMARY KEY (circle_id, user_id)
);
CREATE INDEX IF NOT EXISTS circle_members_user ON circle_members(user_id);
ALTER TABLE messages ADD COLUMN IF NOT EXISTS conv TEXT;
ALTER TABLE messages ALTER COLUMN couple_id DROP NOT NULL;
UPDATE messages SET conv = 'couple:' || couple_id WHERE conv IS NULL;
CREATE INDEX IF NOT EXISTS messages_conv ON messages(conv, created_at);
-- V14: mood toward each person, mood matches, activities for a person or a circle
CREATE TABLE IF NOT EXISTS feelings (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target TEXT NOT NULL DEFAULT '',
  day TEXT NOT NULL,
  mood TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, target, day)
);
CREATE TABLE IF NOT EXISTS mood_matches (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  user_a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mood TEXT NOT NULL,
  relation TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (day, user_a, user_b)
);
CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  by_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_kind TEXT NOT NULL CHECK (target_kind IN ('user','circle')),
  target_id TEXT NOT NULL,
  title TEXT NOT NULL,
  emoji TEXT,
  note TEXT NOT NULL DEFAULT '',
  place_name TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  at TIMESTAMPTZ,
  match_id TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activities_target ON activities(target_id, created_at);
CREATE INDEX IF NOT EXISTS activities_by ON activities(by_user, created_at);
CREATE TABLE IF NOT EXISTS activity_rsvps (
  activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answer TEXT NOT NULL CHECK (answer IN ('yes','no')),
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (activity_id, user_id)
);
-- V15: password reset, sessions, blocks & reports, photos and voice in chat, reactions, memories
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_v INT NOT NULL DEFAULT 0; -- +1 at each password change: older sessions end
CREATE TABLE IF NOT EXISTS password_resets (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS blocks (
  blocker TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker, blocked)
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter TEXT REFERENCES users(id) ON DELETE SET NULL,
  reported TEXT,
  message_id TEXT,
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE images ADD COLUMN IF NOT EXISTS conv TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS media_id TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS media_kind TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS media_secs INT;
CREATE TABLE IF NOT EXISTS message_reactions (
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);
CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  by_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  image_id TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  mission_id TEXT,
  activity_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS memories_scope ON memories(scope, created_at);
-- V16: banned from a circle, my own names for my contacts
CREATE TABLE IF NOT EXISTS circle_bans (
  circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  by_user TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (circle_id, user_id)
);
CREATE TABLE IF NOT EXISTS nicknames (
  owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner, target)
);
-- V17: friend requests (people you may know, contacts found)
CREATE TABLE IF NOT EXISTS friend_requests (
  from_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (from_user, to_user)
);
CREATE INDEX IF NOT EXISTS friend_requests_to ON friend_requests(to_user);
-- V18: trips ("je rentre"), shared lists, polls, the couple's colour
ALTER TABLE users ADD COLUMN IF NOT EXISTS home_lat DOUBLE PRECISION;
ALTER TABLE users ADD COLUMN IF NOT EXISTS home_lng DOUBLE PRECISION;
ALTER TABLE couples ADD COLUMN IF NOT EXISTS accent TEXT;
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dest_name TEXT NOT NULL,
  dest_lat DOUBLE PRECISION NOT NULL,
  dest_lng DOUBLE PRECISION NOT NULL,
  mode TEXT NOT NULL DEFAULT 'car',
  watchers TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','arrived','cancelled')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  eta_at TIMESTAMPTZ,
  dist_m INT,
  speed DOUBLE PRECISION,
  last_lat DOUBLE PRECISION,
  last_lng DOUBLE PRECISION,
  last_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS trips_user ON trips(user_id, started_at);
CREATE TABLE IF NOT EXISTS list_items (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  text TEXT NOT NULL,
  by_user TEXT REFERENCES users(id) ON DELETE SET NULL,
  done_by TEXT,
  done_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS list_items_scope ON list_items(scope, created_at);
CREATE TABLE IF NOT EXISTS polls (
  id TEXT PRIMARY KEY,
  circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  by_user TEXT REFERENCES users(id) ON DELETE SET NULL,
  question TEXT NOT NULL,
  options TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  winner INT,
  activity_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS polls_circle ON polls(circle_id, created_at);
CREATE TABLE IF NOT EXISTS poll_votes (
  poll_id TEXT NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice INT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id)
);
-- V19: honest trips (arrival only by GPS, lost signal, expiry), chat wallpapers
ALTER TABLE trips ADD COLUMN IF NOT EXISTS warned_at TIMESTAMPTZ;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS last_acc REAL;
ALTER TABLE trips DROP CONSTRAINT IF EXISTS trips_status_check;
ALTER TABLE trips ADD CONSTRAINT trips_status_check CHECK (status IN ('active','arrived','cancelled','expired'));
ALTER TABLE images ADD COLUMN IF NOT EXISTS kind TEXT;
CREATE TABLE IF NOT EXISTS chat_walls (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  conv TEXT NOT NULL,
  wall TEXT NOT NULL,
  dim INT NOT NULL DEFAULT 30,
  image_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, conv)
);
-- V20: shared battery, SOS alerts
ALTER TABLE users ADD COLUMN IF NOT EXISTS battery INT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS battery_charging BOOLEAN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS battery_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS battery_low_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS share_battery BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS sos_contacts TEXT;
CREATE TABLE IF NOT EXISTS sos (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipients TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','ended','expired')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  last_lat DOUBLE PRECISION, last_lng DOUBLE PRECISION, last_acc REAL, last_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sos_user ON sos(user_id, status);
-- V21: favourite zones (home, work…): arrival and departure told automatically
CREATE TABLE IF NOT EXISTS zones (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'autre',
  emoji TEXT NOT NULL DEFAULT '📍',
  lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL,
  radius INT NOT NULL DEFAULT 150,
  people TEXT,
  on_arrive BOOLEAN NOT NULL DEFAULT true,
  on_leave BOOLEAN NOT NULL DEFAULT false,
  inside BOOLEAN,
  changed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS zones_user ON zones(user_id);
-- V22: the daily challenge, taken up by oneself (validated by the partner) or sent in one tap
ALTER TABLE missions ADD COLUMN IF NOT EXISTS challenge_day TEXT;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS challenge_taken BOOLEAN;
-- V23: date of birth (YYYY-MM-DD, kept as text: no time zone can shift it), for birthday reminders to one's people
ALTER TABLE users ADD COLUMN IF NOT EXISTS birth_date TEXT;
-- V44: loyalty tier, kept up to date (shown on everyone's photo, sets the limits)
ALTER TABLE users ADD COLUMN IF NOT EXISTS tier TEXT NOT NULL DEFAULT 'bronze';
-- V43: stories (24 h): a photo or a video with a caption, seen by one's people, who can like it or answer it
CREATE TABLE IF NOT EXISTS story_media (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mime TEXT NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS stories (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  media_id TEXT REFERENCES story_media(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  secs REAL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS stories_user ON stories(user_id, created_at);
-- V45: where a story was taken (optional): a name and a point, opened on the map by those who watch it
ALTER TABLE stories ADD COLUMN IF NOT EXISTS place_name TEXT;
ALTER TABLE stories ADD COLUMN IF NOT EXISTS place_lat DOUBLE PRECISION;
ALTER TABLE stories ADD COLUMN IF NOT EXISTS place_lng DOUBLE PRECISION;
-- V46: stories for some people only, text stories, close friends; messages: transcript of a voice note, live location, pins;
-- pinned conversations; the day a couple got together; memory reminders sent
ALTER TABLE stories ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'all';
ALTER TABLE stories ADD COLUMN IF NOT EXISTS bg SMALLINT;
CREATE TABLE IF NOT EXISTS close_friends (user_id TEXT NOT NULL, friend_id TEXT NOT NULL, PRIMARY KEY (user_id, friend_id));
-- « Mes dates »: appointments with reminders, for me or shared with my people
CREATE TABLE IF NOT EXISTS agenda (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', emoji TEXT NOT NULL DEFAULT '', day TEXT NOT NULL, time TEXT, tz TEXT,
  repeat TEXT NOT NULL DEFAULT '', alerts TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT now(), changed_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS agenda_user ON agenda(user_id);
CREATE TABLE IF NOT EXISTS agenda_people (event_id TEXT NOT NULL REFERENCES agenda(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (event_id, user_id));
CREATE INDEX IF NOT EXISTS agenda_people_user ON agenda_people(user_id);
CREATE TABLE IF NOT EXISTS agenda_sent (event_id TEXT NOT NULL REFERENCES agenda(id) ON DELETE CASCADE, user_id TEXT NOT NULL, occ TEXT NOT NULL, k TEXT NOT NULL, PRIMARY KEY (event_id, user_id, occ, k));
-- who sees my live position: no row = my partner yes, a friend no
CREATE TABLE IF NOT EXISTS location_viewers (user_id TEXT NOT NULL, viewer_id TEXT NOT NULL, allow BOOLEAN NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, viewer_id));
-- music: every song met (30 days at most, YouTube's rule), artists, questions already asked, the day's allowance
CREATE TABLE IF NOT EXISTS music_tracks (id TEXT PRIMARY KEY, title TEXT NOT NULL, channel TEXT NOT NULL DEFAULT '', norm TEXT NOT NULL, views BIGINT NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS music_artists (name TEXT PRIMARY KEY, qid TEXT NOT NULL, names TEXT[] NOT NULL DEFAULT '{}', channels TEXT[] NOT NULL DEFAULT '{}', at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS music_queries (k TEXT PRIMARY KEY, ids TEXT[] NOT NULL, wide BOOLEAN NOT NULL DEFAULT false, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS music_quota (day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind));
ALTER TABLE messages ADD COLUMN IF NOT EXISTS transcript TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS live_until TIMESTAMPTZ;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS live_lat DOUBLE PRECISION;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS live_lng DOUBLE PRECISION;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS live_at TIMESTAMPTZ;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS pinned_at TIMESTAMPTZ;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS pinned_by TEXT;
CREATE TABLE IF NOT EXISTS conv_pins (user_id TEXT NOT NULL, conv TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, conv));
ALTER TABLE couples ADD COLUMN IF NOT EXISTS together_since DATE;
CREATE TABLE IF NOT EXISTS memory_pings (user_id TEXT NOT NULL, day DATE NOT NULL, kind TEXT NOT NULL DEFAULT 'memory', PRIMARY KEY (user_id, day, kind));
-- V47: public profile (by choice), friend streaks (best kept), the wheel of the day
ALTER TABLE users ADD COLUMN IF NOT EXISTS handle TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS public_profile BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS users_handle ON users(lower(handle)) WHERE handle IS NOT NULL;
CREATE TABLE IF NOT EXISTS streak_best (conv TEXT PRIMARY KEY, best INT NOT NULL DEFAULT 0, a TEXT, b TEXT);
CREATE TABLE IF NOT EXISTS wheel_spins (user_id TEXT NOT NULL, day DATE NOT NULL, prize TEXT NOT NULL, points INT NOT NULL DEFAULT 0, data TEXT, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, day));
CREATE INDEX IF NOT EXISTS messages_conv_at ON messages(conv, created_at);
-- V48: the collection: moments marked on opening the app (a night, a holiday, 11:11…), pieces found (and seen)
CREATE TABLE IF NOT EXISTS collection_marks (user_id TEXT NOT NULL, mark TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, mark));
CREATE TABLE IF NOT EXISTS collection_found (user_id TEXT NOT NULL, piece TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), seen BOOLEAN NOT NULL DEFAULT false, PRIMARY KEY (user_id, piece));
-- V49: our playlist (a couple, or two friends): a Spotify / Apple Music / Deezer / YouTube link played inside Balisou
CREATE TABLE IF NOT EXISTS pair_playlists (pair_id TEXT PRIMARY KEY, url TEXT NOT NULL, by_user TEXT, at TIMESTAMPTZ NOT NULL DEFAULT now());
-- V50: statuses that end by themselves, pause mode (hidden from the map), coins, calendars, our dates, games and effects in the chat,
-- the vault, the welcome gift, « viens me rejoindre » links, moving to a new phone, the assistant's daily count
ALTER TABLE users ADD COLUMN IF NOT EXISTS status_emoji TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS status_text TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS status_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS paused_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS welcome TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS game TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS effect TEXT;
ALTER TABLE memories ADD COLUMN IF NOT EXISTS vault BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS coin_log (user_id TEXT NOT NULL, key TEXT NOT NULL, amount INT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, key));
CREATE TABLE IF NOT EXISTS calendar_opens (user_id TEXT NOT NULL, key TEXT NOT NULL, prize TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, key));
CREATE TABLE IF NOT EXISTS pair_dates (id TEXT PRIMARY KEY, pair_id TEXT NOT NULL, title TEXT NOT NULL, md TEXT NOT NULL, year INT, emoji TEXT, by_user TEXT, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS pair_dates_pair ON pair_dates(pair_id);
CREATE TABLE IF NOT EXISTS join_links (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, until TIMESTAMPTZ NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS transfer_tokens (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, until TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ);
CREATE TABLE IF NOT EXISTS assistant_uses (user_id TEXT NOT NULL, day DATE NOT NULL, n INT NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day));
-- V51: card copies (doubles, shiny ones), the daily booster, the 7-day reward, card trades, the title under one's name
CREATE TABLE IF NOT EXISTS card_inv (user_id TEXT NOT NULL, piece TEXT NOT NULL, extra INT NOT NULL DEFAULT 0, shiny INT NOT NULL DEFAULT 0, PRIMARY KEY (user_id, piece));
CREATE TABLE IF NOT EXISTS boosters (user_id TEXT NOT NULL, key TEXT NOT NULL, cards TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, key));
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_day DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_streak INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_best INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS boosters_extra INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS title TEXT;
CREATE TABLE IF NOT EXISTS card_trades (id TEXT PRIMARY KEY, from_user TEXT NOT NULL, to_user TEXT NOT NULL, give TEXT NOT NULL, want TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', at TIMESTAMPTZ NOT NULL DEFAULT now(), done_at TIMESTAMPTZ);
CREATE INDEX IF NOT EXISTS card_trades_to ON card_trades(to_user, status);
-- V52: coin purchases (Stripe Checkout): one row per payment session, credited once
CREATE TABLE IF NOT EXISTS coin_orders (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, pack TEXT NOT NULL, coins INT NOT NULL, bonus INT NOT NULL DEFAULT 0, amount INT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', at TIMESTAMPTZ NOT NULL DEFAULT now(), paid_at TIMESTAMPTZ);
CREATE INDEX IF NOT EXISTS coin_orders_user ON coin_orders(user_id);
-- V53: rewards: a frame on a story, a trail on the map, the avatar of the couple (not « look »: that one holds the profile frame)
ALTER TABLE stories ADD COLUMN IF NOT EXISTS frame TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS trail TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_look TEXT;
-- V54: cards found in prestigious places (one per place per month, a few a day)
CREATE TABLE IF NOT EXISTS loot_claims (user_id TEXT NOT NULL, gid TEXT NOT NULL, name TEXT, tier TEXT, card TEXT, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS loot_claims_user ON loot_claims(user_id, at);
-- V55: the painted illustration of each card (made by an image AI on the server, kept forever)
CREATE TABLE IF NOT EXISTS card_art (id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BYTEA NOT NULL, prompt TEXT, at TIMESTAMPTZ NOT NULL DEFAULT now());
-- V56: 48-hour events (cards that can never be found again afterwards), and the 3 cards of one's showcase
CREATE TABLE IF NOT EXISTS event_cards (user_id TEXT NOT NULL, piece TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, piece));
CREATE TABLE IF NOT EXISTS event_packs (user_id TEXT NOT NULL, event TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (user_id, event, day));
ALTER TABLE users ADD COLUMN IF NOT EXISTS showcase TEXT;
-- the small copy of each painting (binder pages), made once
ALTER TABLE card_art ADD COLUMN IF NOT EXISTS small BYTEA;
-- V57: prismatic cards (1 in 100), the duo booster (both partners came the same day), saga rewards, golden hours told
ALTER TABLE card_inv ADD COLUMN IF NOT EXISTS prism INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS duo_days (user_id TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (user_id, day));
CREATE TABLE IF NOT EXISTS saga_rewards (user_id TEXT NOT NULL, saga TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, saga));
CREATE TABLE IF NOT EXISTS golden_told (slot TEXT PRIMARY KEY, at TIMESTAMPTZ NOT NULL DEFAULT now());
-- V58: « Voyages »: the real places visited (their card, once)
CREATE TABLE IF NOT EXISTS travel_cards (user_id TEXT NOT NULL, place TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, place));
-- V59: companions (fantastic creatures to look after), their food, and the live feed of my people
CREATE TABLE IF NOT EXISTS pets (id TEXT PRIMARY KEY, owner TEXT NOT NULL, species TEXT NOT NULL, name TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0, stage INTEGER NOT NULL DEFAULT 0, warms INTEGER NOT NULL DEFAULT 0,
  sat REAL NOT NULL DEFAULT 70, joy REAL NOT NULL DEFAULT 70, nrg REAL NOT NULL DEFAULT 80, at TIMESTAMPTZ NOT NULL DEFAULT now(), nap_until TIMESTAMPTZ, born TIMESTAMPTZ NOT NULL DEFAULT now(),
  feeds INTEGER NOT NULL DEFAULT 0, plays INTEGER NOT NULL DEFAULT 0, hugs INTEGER NOT NULL DEFAULT 0, last_play TIMESTAMPTZ, last_hug TIMESTAMPTZ, last_feed TIMESTAMPTZ,
  xp_day TEXT, xp_today INTEGER NOT NULL DEFAULT 0, active BOOLEAN NOT NULL DEFAULT false, sitter TEXT, sit_req TEXT, sit_since TIMESTAMPTZ, sit_day TEXT, sit_coins INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS pets_owner ON pets(owner);
CREATE INDEX IF NOT EXISTS pets_sitter ON pets(sitter);
CREATE TABLE IF NOT EXISTS pet_food (user_id TEXT NOT NULL, food TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, food));
CREATE TABLE IF NOT EXISTS activity (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, piece TEXT, icon TEXT, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS activity_user ON activity(user_id, at);
CREATE TABLE IF NOT EXISTS story_views (
  story_id TEXT NOT NULL REFERENCES stories(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  liked BOOLEAN NOT NULL DEFAULT false,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, user_id)
);
-- V42: year of birth, private (never shown to anyone): only to check the minimum age
ALTER TABLE users ADD COLUMN IF NOT EXISTS birth_year INTEGER;
-- V41: « au volant »: last moment the person was seen moving at car speed (display only, nothing is restricted)
ALTER TABLE users ADD COLUMN IF NOT EXISTS driving_at TIMESTAMPTZ;
-- V40: replying to a message (a copy of a few words of it), stickers, GIFs, messages sent later
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_from TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_snip TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS sticker TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS gif TEXT;
CREATE TABLE IF NOT EXISTS scheduled_messages (
  id TEXT PRIMARY KEY,
  conv TEXT NOT NULL,
  from_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  send_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scheduled_due ON scheduled_messages(send_at);
-- V39: disappearing messages, chosen per conversation (24 h, 7 days, 30 days), like Snapchat
CREATE TABLE IF NOT EXISTS conv_ttl (
  conv TEXT PRIMARY KEY,
  hours INTEGER NOT NULL,
  by_user TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE messages ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS messages_expires ON messages(expires_at) WHERE expires_at IS NOT NULL;
-- V38: the language of each person (errors and notifications in English for phones not in French)
ALTER TABLE users ADD COLUMN IF NOT EXISTS lang TEXT NOT NULL DEFAULT 'fr';
-- V37: a trip shared by a link with someone who doesn't have Balisou (2 hours at most)
CREATE TABLE IF NOT EXISTS trip_links (
  token TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- V36: « Montre-moi »: once a day at a surprise time, both show what they're doing; revealed once both have
CREATE TABLE IF NOT EXISTS moment_pairs (
  pair_id TEXT PRIMARY KEY,
  a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  since TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS moments (
  id TEXT PRIMARY KEY,
  pair_id TEXT NOT NULL,
  day TEXT NOT NULL,
  prompt_at TIMESTAMPTZ NOT NULL,
  sent BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (pair_id, day)
);
CREATE TABLE IF NOT EXISTS moment_shots (
  moment_id TEXT NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  back_id TEXT NOT NULL,
  front_id TEXT,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (moment_id, user_id)
);
-- V35: « À faire ensemble »: places to try and dreams of a duo, pinned on the map, ticked when done
CREATE TABLE IF NOT EXISTS wishes (
  id TEXT PRIMARY KEY,
  pair_id TEXT NOT NULL,
  by_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  address TEXT,
  done_at TIMESTAMPTZ,
  done_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wishes_pair ON wishes(pair_id);
-- V34: polls in a conversation, and photos / messages seen only once
ALTER TABLE messages ADD COLUMN IF NOT EXISTS poll TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS once BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS opened_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS msg_votes (
  message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice INTEGER NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);
-- V33: seasons: cosmetics won (frames, effects, titles, sounds) and those worn; « Pense à toi » kept for the season XP
ALTER TABLE users ADD COLUMN IF NOT EXISTS owned TEXT NOT NULL DEFAULT '[]';
ALTER TABLE users ADD COLUMN IF NOT EXISTS look TEXT NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS thinks (
  id TEXT PRIMARY KEY,
  from_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS thinks_from ON thinks(from_user, at);
-- V32: missions in several steps (a quest): each step unlocks on site
ALTER TABLE missions ADD COLUMN IF NOT EXISTS steps TEXT;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS step_idx INTEGER NOT NULL DEFAULT 0;
-- V31: words hidden on the map: they open only on site
CREATE TABLE IF NOT EXISTS geo_notes (
  id TEXT PRIMARY KEY,
  from_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  zone_lat DOUBLE PRECISION NOT NULL,
  zone_lng DOUBLE PRECISION NOT NULL,
  body TEXT NOT NULL,
  hint TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  opened_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS geo_notes_to ON geo_notes(to_user) WHERE opened_at IS NULL;
-- V30: « double ou rien » bets
ALTER TABLE missions ADD COLUMN IF NOT EXISTS bet BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS bet_lost BOOLEAN NOT NULL DEFAULT false;
-- V29: the iPhone app: its notification token (APNs), its token to start a Live Activity, and each live trip's token
CREATE TABLE IF NOT EXISTS native_push (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sandbox BOOLEAN NOT NULL DEFAULT false,
  start_token TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS native_push_user ON native_push(user_id);
CREATE TABLE IF NOT EXISTS live_tokens (
  trip_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  sandbox BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (trip_id, user_id)
);
CREATE TABLE IF NOT EXISTS live_start (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL,
  sandbox BOOLEAN NOT NULL DEFAULT false
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS apple_sub TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_apple_sub ON users(apple_sub) WHERE apple_sub IS NOT NULL;
-- V40: App Store: accounts without a password (« Continuer avec Apple »), terms accepted, reports handled by the admins
ALTER TABLE users ADD COLUMN IF NOT EXISTS no_pass BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS story_id TEXT;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS kind TEXT;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS body TEXT NOT NULL DEFAULT '';
ALTER TABLE reports ADD COLUMN IF NOT EXISTS media_id TEXT;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS handled_at TIMESTAMPTZ;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS action TEXT;
-- V28: crashes seen on phones and on the server, grouped, for the « Santé de l'app » page and the alerts
CREATE TABLE IF NOT EXISTS app_errors (
  fp TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  place TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  stack TEXT NOT NULL DEFAULT '',
  build TEXT NOT NULL DEFAULT '',
  ua TEXT NOT NULL DEFAULT '',
  count INTEGER NOT NULL DEFAULT 1,
  users INTEGER NOT NULL DEFAULT 0,
  first_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- V27: mystery missions (the title stays hidden until opened) and gentle reminders ("relancer")
ALTER TABLE missions ADD COLUMN IF NOT EXISTS mystery BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS revealed_at TIMESTAMPTZ;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS nudged_at TIMESTAMPTZ;
-- V26: missions between any two proches (couple or friends): each mission has a pair; couple_id only for the couple
ALTER TABLE missions ALTER COLUMN couple_id DROP NOT NULL;
ALTER TABLE missions ADD COLUMN IF NOT EXISTS pair_id TEXT;
UPDATE missions SET pair_id = couple_id WHERE pair_id IS NULL;
CREATE INDEX IF NOT EXISTS missions_pair ON missions(pair_id);
CREATE INDEX IF NOT EXISTS missions_from ON missions(from_user);
CREATE INDEX IF NOT EXISTS missions_to ON missions(to_user);
-- V25: an SOS stopped as a false alarm
ALTER TABLE sos ADD COLUMN IF NOT EXISTS mistake BOOLEAN NOT NULL DEFAULT false;
-- V24: the birthday is day + month only (the year is never kept): years already saved are erased
UPDATE users SET birth_date = '2000-' || substr(birth_date, 6) WHERE birth_date IS NOT NULL AND substr(birth_date, 1, 4) <> '2000';
-- location on for everyone (once): partners always see each other while the app is open
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM settings WHERE key = 'loc_on_v1') THEN
    UPDATE users SET share_loc = true;
    INSERT INTO settings(key, value) VALUES ('loc_on_v1', '1');
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM settings WHERE key = 'points_v6') THEN
    UPDATE missions  SET points = 1;
    UPDATE rewards   SET cost = GREATEST(1, ROUND(cost / 250.0));
    UPDATE purchases SET cost = GREATEST(1, ROUND(cost / 250.0));
    UPDATE couples   SET goal_target = GREATEST(1, ROUND(goal_target / 250.0)) WHERE goal_target IS NOT NULL;
    INSERT INTO settings(key, value) VALUES ('points_v6', '1');
  END IF;
END $$;
`;

export async function openDb({ url = process.env.DATABASE_URL, dir = process.env.PGLITE_DIR } = {}) {
  let api;
  if (url) {
    // Encrypted by default (hosted databases), plain for a local one or when the URL says sslmode=disable.
    // If the server turns out not to speak SSL (some private networks), fall back to a plain connection.
    const plain = /localhost|127\.0\.0\.1/.test(url) || /sslmode=disable/.test(url);
    const make = ssl => new pg.Pool({ connectionString: url, ssl: ssl ? { rejectUnauthorized: false } : false, max: 10 });
    let pool = make(!plain);
    try {
      await pool.query('SELECT 1');
    } catch (e) {
      if (plain || !/does not support SSL/i.test(e.message)) throw e;
      await pool.end().catch(() => {});
      pool = make(false);
    }
    pool.on('error', e => console.warn('postgres:', e.message)); // a dropped idle connection must not crash the server
    api = {
      kind: 'postgres',
      query: (sql, params) => pool.query(sql, params).then(r => r.rows),
      exec: sql => pool.query(sql),
      async tx(fn) {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          const out = await fn((sql, params) => c.query(sql, params).then(r => r.rows));
          await c.query('COMMIT');
          return out;
        } catch (e) {
          await c.query('ROLLBACK').catch(() => {});
          throw e;
        } finally {
          c.release();
        }
      },
      close: () => pool.end(),
    };
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const target = dir || './data/pglite';
    if (!target.startsWith('memory://')) fs.mkdirSync(path.resolve(target), { recursive: true });
    const db = new PGlite(target);
    await db.waitReady;
    // PGlite runs one query at a time; serialise transactions so they never interleave.
    let chain = Promise.resolve();
    const serial = fn => {
      const run = chain.then(fn, fn);
      chain = run.catch(() => {});
      return run;
    };
    api = {
      kind: 'pglite',
      query: (sql, params) => serial(() => db.query(sql, params).then(r => r.rows)),
      exec: sql => serial(() => db.exec(sql)),
      tx: fn => serial(() => db.transaction(t => fn((sql, params) => t.query(sql, params).then(r => r.rows)))),
      close: () => db.close(),
    };
  }
  // the schema runs at every start; while the previous server is still live, an ALTER can meet its queries (deadlock or lock wait):
  // wait a little and try again rather than failing the deploy
  for (let i = 0; ; i++) {
    try { await api.exec(SCHEMA); break; } catch (e) {
      if (i >= 5 || !['40P01', '55P03', '40001'].includes(e.code)) throw e;
      console.warn(`schéma : ${e.code}, nouvel essai (${i + 1}/5)`);
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
  }
  return api;
}
