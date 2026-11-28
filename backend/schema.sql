-- Sàn Chứng Khoán Ảo — Schema D1 (SQLite)
-- Chạy 1 lần khi tạo database daututaichinh-db:
--   wrangler d1 execute daututaichinh-db --file=backend/schema.sql
-- hoặc dán vào mục SQL Console của D1 trên Cloudflare Dashboard.
-- Worker tự seed dữ liệu lần đầu (12 công ty Admin + ETF + 100 bot),
-- nên schema này chỉ cần tạo bảng trống là đủ.

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS users (
  username TEXT PRIMARY KEY,
  pass_hash TEXT NOT NULL,
  display_name TEXT,
  cash INTEGER NOT NULL DEFAULT 1000000,
  savings INTEGER NOT NULL DEFAULT 0,
  job TEXT,
  avatar TEXT DEFAULT '{}',
  holdings TEXT DEFAULT '{}',
  companies TEXT DEFAULT '[]',
  orders TEXT DEFAULT '[]',
  shorts TEXT DEFAULT '[]',
  assets TEXT DEFAULT '{}',
  fund_units TEXT DEFAULT '{}',
  loans TEXT DEFAULT '[]',
  quests TEXT DEFAULT '{}',
  achievements TEXT DEFAULT '[]',
  cost_basis TEXT DEFAULT '{}',
  titles TEXT DEFAULT '[]',
  work_today INTEGER NOT NULL DEFAULT 0,
  bought_today INTEGER NOT NULL DEFAULT 0,
  realized_today REAL NOT NULL DEFAULT 0,
  week_earn REAL NOT NULL DEFAULT 0,
  last_food_day INTEGER NOT NULL DEFAULT 1,
  ate_today INTEGER NOT NULL DEFAULT 0,
  sell_lock_until INTEGER NOT NULL DEFAULT 0,
  season_start REAL,
  prev_worth REAL,
  token TEXT DEFAULT '',
  token_exp INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER
);

CREATE TABLE IF NOT EXISTS companies (
  sym TEXT PRIMARY KEY,
  name TEXT,
  sector TEXT,
  price INTEGER NOT NULL,
  ref INTEGER,
  prev INTEGER,
  open INTEGER,
  high INTEGER,
  low INTEGER,
  vol INTEGER NOT NULL DEFAULT 0,
  change REAL NOT NULL DEFAULT 0,
  div INTEGER NOT NULL DEFAULT 100,
  treasury INTEGER NOT NULL DEFAULT 0,
  founder TEXT,
  news TEXT DEFAULT '[]',
  hist TEXT DEFAULT '[]',
  employees TEXT DEFAULT '[]',
  debt INTEGER NOT NULL DEFAULT 0,
  revenue INTEGER NOT NULL DEFAULT 0,
  profit INTEGER NOT NULL DEFAULT 0,
  eps INTEGER NOT NULL DEFAULT 0,
  pe REAL NOT NULL DEFAULT 0,
  sales_today INTEGER NOT NULL DEFAULT 0,
  news_today INTEGER NOT NULL DEFAULT 0,
  news_day INTEGER NOT NULL DEFAULT 1,
  products TEXT DEFAULT '[]',
  owner_worth_prev REAL,
  link_impact REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bots (
  username TEXT PRIMARY KEY,
  name TEXT,
  cash REAL NOT NULL DEFAULT 1000000,
  job TEXT,
  holdings TEXT DEFAULT '{}',
  week_earn REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS chat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user TEXT,
  text TEXT,
  is_bot INTEGER NOT NULL DEFAULT 0,
  time INTEGER
);

CREATE TABLE IF NOT EXISTS trades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT,
  type TEXT,
  text TEXT,
  amount REAL,
  day INTEGER,
  time INTEGER
);

CREATE TABLE IF NOT EXISTS funds (
  id TEXT PRIMARY KEY,
  name TEXT,
  manager TEXT,
  cash REAL NOT NULL DEFAULT 0,
  units TEXT DEFAULT '{}',
  holdings TEXT DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS cofunds (
  id TEXT PRIMARY KEY,
  name TEXT,
  sym TEXT,
  capital INTEGER NOT NULL DEFAULT 0,
  raised INTEGER NOT NULL DEFAULT 0,
  contributors TEXT DEFAULT '{}',
  status TEXT DEFAULT 'open',
  creator TEXT
);

CREATE TABLE IF NOT EXISTS ma_offers (
  id TEXT PRIMARY KEY,
  target TEXT,
  buyer TEXT,
  buyer_user TEXT,
  type TEXT,
  price INTEGER,
  status TEXT DEFAULT 'pending',
  day INTEGER
);

CREATE TABLE IF NOT EXISTS asset_prices (
  id TEXT PRIMARY KEY,
  price INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_time ON chat(id);
CREATE INDEX IF NOT EXISTS idx_trades_user ON trades(username);
CREATE INDEX IF NOT EXISTS idx_companies_founder ON companies(founder);
