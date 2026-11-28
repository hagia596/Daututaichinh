/* ============================================================================
   SÀN CHỨNG KHOÁN ẢO — Backend chung (Cloudflare Workers + D1)
   ----------------------------------------------------------------------------
   1 Worker + 1 D1 (SQLite trên cloud) cho mọi người chơi chung 1 sàn:
   tài khoản, tiền, cổ phiếu, công ty, chat, bảng vinh danh đều lưu chung.
   Chạy miễn phí trên free tier Cloudflare (không cần thẻ).
   - wrangler.toml: cấu hình Worker + binding D1 (DB)
   - schema.sql:  tạo bảng (dùng khi tạo D1 bằng tay / wrangler d1 execute)
   - README-BACKEND.md: hướng dẫn tạo D1 + deploy Worker từng bước
   ============================================================================ */

const JOBS = [
  { id: 'congnhan', name: 'Công nhân nhà máy', wage: 30000 },
  { id: 'giaohang', name: 'Nhân viên giao hàng', wage: 45000 },
  { id: 'vanphong', name: 'Nhân viên văn phòng', wage: 60000 },
  { id: 'kysu', name: 'Kỹ sư', wage: 100000 },
];
const ADMIN = [
  { sym: 'FMC', name: 'Thực phẩm Việt', sector: 'Thực phẩm', price: 10200, div: 120 },
  { sym: 'POW', name: 'Điện lực Miền Nam', sector: 'Điện', price: 15400, div: 180 },
  { sym: 'WTR', name: 'Nước sạch Sông Hồng', sector: 'Nước', price: 14370, div: 150 },
  { sym: 'ENG', name: 'Năng lượng Xanh', sector: 'Năng lượng', price: 22100, div: 200 },
  { sym: 'PHA', name: 'Dược phẩm An Khang', sector: 'Y tế', price: 18900, div: 170 },
  { sym: 'RTL', name: 'Bán lẻ Siêu Thị Xanh', sector: 'Bán lẻ', price: 12600, div: 110 },
  { sym: 'TRN', name: 'Vận tải Sao Vàng', sector: 'Vận tải', price: 9800, div: 90 },
  { sym: 'TEL', name: 'Viễn thông VinaNet', sector: 'Viễn thông', price: 24500, div: 240 },
  { sym: 'HOM', name: 'Bất động sản Hoàng Gia', sector: 'Bất động sản', price: 31200, div: 260 },
  { sym: 'FAS', name: 'Thời trang Việt Style', sector: 'Thời trang', price: 11800, div: 100 },
  { sym: 'MTH', name: 'May mặc Tháng Tám', sector: 'Thời trang', price: 8700, div: 80 },
  { sym: 'BHYT', name: 'Bảo hiểm Nhân Thọ', sector: 'Tài chính', price: 10270, div: 130 },
];
const ASSETS = [
  { id: 'xemay', price: 25000000, rent: 200000 },
  { id: 'oto', price: 800000000, rent: 2000000 },
  { id: 'canho', price: 2000000000, rent: 3000000 },
  { id: 'nhapho', price: 8000000000, rent: 10000000 },
  { id: 'bietthu', price: 30000000000, rent: 30000000 },
];
const BOT_NAMES = ['Trịnh Văn Hải', 'Bùi Thị Anh', 'Đỗ Thị Cường', 'Phan Ngọc Bình', 'Đinh Minh Thảo', 'Lê Hữu Đạt', 'Đặng Minh An', 'Nguyễn Thị Lan', 'Trần Văn Tuấn', 'Vũ Văn Ngọc', 'Hồ Hữu Hải', 'Đỗ Minh Tâm', 'Lý Đức Long', 'Lê Văn Linh', 'Ngô Ngọc Dũng', 'Bùi Minh Yến', 'Trần Ngọc Hương', 'Phan Minh Hưởng'];
const DISASTERS = ['Bão', 'Hạn hán', 'Dịch bệnh', 'Động đất', 'Lũ lụt', 'Tin vui kinh tế'];
const TARGET_100B = 100000000000;

/* ---------------- tiện ích ---------------- */
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const norm = (u) => (u || '').trim().replace(/^@/, '').toLowerCase();
const jparse = (s, d) => { try { const v = JSON.parse(s || 'null'); return v === null || v === undefined ? d : v; } catch (e) { return d; } };
const jstr = (v) => JSON.stringify(v === undefined || v === null ? (Array.isArray(v) ? [] : {}) : v);
function jstToday() { return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10); }
function jstMonth() { return new Date(Date.now() + 9 * 3600 * 1000).getMonth(); }
async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json; charset=utf-8',
  };
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders() });
}
function err(msg, status = 400) { return json({ ok: false, error: msg }, status); }

/* ---------------- D1 helpers ---------------- */
async function getRow(db, sql, params = []) {
  return await db.prepare(sql).bind(...params).first();
}
async function allRows(db, sql, params = []) {
  const r = await db.prepare(sql).bind(...params).all();
  return r.results || [];
}
async function runSql(db, sql, params = []) {
  return await db.prepare(sql).bind(...params).run();
}
async function metaGet(db, key, def = null) {
  const r = await getRow(db, 'SELECT value FROM meta WHERE key=?', [key]);
  return r ? r.value : def;
}
async function metaSet(db, key, value) {
  await runSql(db, 'INSERT OR REPLACE INTO meta(key,value) VALUES(?,?)', [key, String(value)]);
}

/* ---------------- serialize ---------------- */
function pubCompany(c) {
  return {
    sym: c.sym, name: c.name, sector: c.sector, price: c.price, ref: c.ref, prev: c.prev,
    open: c.open, high: c.high, low: c.low, vol: c.vol, change: c.change, div: c.div,
    treasury: c.treasury, founder: c.founder, news: jparse(c.news, []), hist: jparse(c.hist, [c.price]),
    employees: jparse(c.employees, []), debt: c.debt, revenue: c.revenue, profit: c.profit,
    eps: c.eps, pe: c.pe, salesToday: c.sales_today, newsToday: c.news_today, newsDay: c.news_day,
    products: jparse(c.products, []), ownerWorthPrev: c.owner_worth_prev, linkImpact: c.link_impact,
  };
}
function pubUser(u) {
  return {
    _name: u.username, displayName: u.display_name, cash: u.cash, savings: u.savings, job: u.job,
    avatar: jparse(u.avatar, {}), holdings: jparse(u.holdings, {}), companies: jparse(u.companies, []),
    orders: jparse(u.orders, []), shorts: jparse(u.shorts, []), assets: jparse(u.assets, {}),
    fundUnits: jparse(u.fund_units, {}), loans: jparse(u.loans, []),
    quests: jparse(u.quests, { day: 1, done: {}, claimed: {} }),
    achievements: jparse(u.achievements, []), costBasis: jparse(u.cost_basis, {}),
    titles: jparse(u.titles, []), workToday: u.work_today, boughtToday: u.bought_today,
    realizedToday: u.realized_today, weekEarn: u.week_earn, lastFoodDay: u.last_food_day,
    ateToday: !!u.ate_today, sellLockUntil: u.sell_lock_until,
    seasonStart: u.season_start, prevWorth: u.prev_worth,
  };
}
function userUpdateParams(u) {
  return [
    u.cash, u.savings, jstr(u.avatar), jstr(u.holdings), jstr(u.companies), jstr(u.orders),
    jstr(u.shorts), jstr(u.assets), jstr(u.fundUnits), jstr(u.loans), jstr(u.quests),
    jstr(u.achievements), jstr(u.costBasis), jstr(u.titles),
    u.workToday || 0, u.boughtToday || 0, u.realizedToday || 0, u.weekEarn || 0,
    u.lastFoodDay || 1, u.ateToday ? 1 : 0, u.sellLockUntil || 0,
    u.seasonStart === undefined ? null : u.seasonStart,
    u.prevWorth === undefined ? null : u.prevWorth,
  ];
}
const USER_UPDATE_SQL = `UPDATE users SET cash=?, savings=?, avatar=?, holdings=?, companies=?,
  orders=?, shorts=?, assets=?, fund_units=?, loans=?, quests=?, achievements=?, cost_basis=?,
  titles=?, work_today=?, bought_today=?, realized_today=?, week_earn=?, last_food_day=?,
  ate_today=?, sell_lock_until=?, season_start=?, prev_worth=? WHERE username=?`;
async function saveUser(db, u) {
  await runSql(db, USER_UPDATE_SQL, [...userUpdateParams(u), u._name]);
}
async function saveCompany(db, c) {
  await runSql(db, `UPDATE companies SET name=?, sector=?, price=?, ref=?, prev=?, open=?, high=?,
    low=?, vol=?, change=?, div=?, treasury=?, founder=?, news=?, hist=?, employees=?, debt=?,
    revenue=?, profit=?, eps=?, pe=?, sales_today=?, news_today=?, news_day=?, products=?,
    owner_worth_prev=?, link_impact=? WHERE sym=?`,
    [c.name, c.sector, c.price, c.ref, c.prev, c.open, c.high, c.low, c.vol, c.change, c.div,
     c.treasury || 0, c.founder || null, jstr(c.news || []), jstr(c.hist || [c.price]),
     jstr(c.employees || []), c.debt || 0, c.revenue || 0, c.profit || 0, c.eps || 0, c.pe || 0,
     c.salesToday || 0, c.newsToday || 0, c.newsDay || 1, jstr(c.products || []),
     c.ownerWorthPrev === undefined ? null : c.ownerWorthPrev, c.linkImpact || 0, c.sym]);
}
function assetValue(u, prices) {
  let v = 0;
  for (const id in (u.assets || {})) v += (u.assets[id] || 0) * (prices[id] || 0);
  return v;
}
async function fundNAV(db, f) {
  const units = jparse(f.units, {});
  const tot = Object.values(units).reduce((a, b) => a + b, 0);
  if (!tot) return 10000;
  const holdings = jparse(f.holdings, {});
  let hv = 0;
  for (const sym in holdings) {
    const c = await getRow(db, 'SELECT price FROM companies WHERE sym=?', [sym]);
    if (c) hv += holdings[sym] * c.price;
  }
  return Math.max(100, Math.round(((f.cash || 0) + hv) / tot));
}
async function fundValue(db, u) {
  let v = 0;
  for (const fid in (u.fundUnits || {})) {
    const f = await getRow(db, 'SELECT * FROM funds WHERE id=?', [fid]);
    if (f) v += (u.fundUnits[fid] || 0) * (await fundNAV(db, f));
  }
  return v;
}
async function netWorth(db, u, prices) {
  let v = u.cash + (u.savings || 0) + assetValue(u, prices || {}) + (await fundValue(db, u));
  for (const s in (u.holdings || {})) {
    const c = await getRow(db, 'SELECT price FROM companies WHERE sym=?', [s]);
    if (c) v += u.holdings[s] * c.price;
  }
  return Math.round(v);
}

/* ---------------- seed dữ liệu lần đầu ---------------- */
async function ensureSeed(db) {
  const m = await getRow(db, "SELECT value FROM meta WHERE key='seeded'");
  if (m) return;
  const today = jstToday();
  for (const c of ADMIN) {
    const hist = Array.from({ length: 29 }, () => Math.round(c.price * rnd(0.85, 1.05)));
    await runSql(db, `INSERT OR IGNORE INTO companies(sym,name,sector,price,ref,prev,open,high,low,vol,change,div,treasury,founder,news,hist,employees,debt,revenue,profit,eps,pe,sales_today,news_today,news_day,products,owner_worth_prev,link_impact)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [c.sym, c.name, c.sector, c.price, c.price, c.price, c.price, c.price, c.price, 0, 0, c.div, 0, null, '[]', JSON.stringify(hist), '[]', 0, 0, 0, Math.round(c.div * 4), 0, 0, 0, 1, JSON.stringify([{ name: 'Dịch vụ ' + c.sector, price: Math.max(50000, Math.round(c.price * 5)) }]), null, 0]);
  }
  // ETF = trung bình 10 mã dẫn đầu
  const top = [...ADMIN].sort((a, b) => b.price - a.price).slice(0, 10);
  const avg = Math.round(top.reduce((s, c) => s + c.price, 0) / top.length);
  await runSql(db, `INSERT OR IGNORE INTO companies(sym,name,sector,price,ref,prev,open,high,low,vol,change,div,treasury,founder,news,hist,employees,debt,revenue,profit,eps,pe,sales_today,news_today,news_day,products,owner_worth_prev,link_impact)
    VALUES('ETF','ETF Thị trường VN','ETF',?,?,?,?,?,?,0,0,150,0,NULL,'[]',?, '[]',0,0,0,600,0,0,0,1,'[]',NULL,0)`,
    [avg, avg, avg, avg, avg, avg, JSON.stringify([avg])]);
  for (let i = 0; i < 100; i++) {
    const job = pick(JOBS);
    const holdings = {};
    const c = pick(ADMIN);
    const q = Math.floor(rnd(5, 60));
    holdings[c.sym] = q;
    const cash = Math.round(rnd(500000, 5000000) - q * c.price);
    await runSql(db, 'INSERT OR IGNORE INTO bots(username,name,cash,job,holdings,week_earn) VALUES(?,?,?,?,?,?)',
      ['bot' + String(i + 1).padStart(3, '0'), pick(BOT_NAMES) + ' ' + (i + 1), Math.max(100000, cash), job.id, JSON.stringify(holdings), Math.round(rnd(100000, 2000000))]);
  }
  for (const a of ASSETS) {
    await runSql(db, 'INSERT OR IGNORE INTO asset_prices(id,price) VALUES(?,?)', [a.id, a.price]);
  }
  await metaSet(db, 'day', '1');
  await metaSet(db, 'date', today);
  await metaSet(db, 'month', String(jstMonth()));
  await metaSet(db, 'quarter', '1');
  await metaSet(db, 'quarterDayStart', '1');
  await metaSet(db, 'events', '[]');
  await metaSet(db, 'seasonStart', '{}');
  await runSql(db, 'INSERT INTO chat(from_user,text,is_bot,time) VALUES(?,?,?,?)',
    ['Hệ thống', 'Chào mừng đến với Sàn Chứng Khoán Ảo! Làm việc kiếm tiền, mua cổ phiếu, mở công ty nhé.', 0, Date.now()]);
  await metaSet(db, 'seeded', '1');
}

/* ---------------- sang phiên mới (00:00 giờ Nhật) ---------------- */
async function advanceDay(db, day) {
  const ev = Math.random() < 0.35 ? pick(DISASTERS) : null;
  if (ev) {
    const evs = jparse(await metaGet(db, 'events', '[]'), []);
    evs.unshift({ day, text: ev });
    await metaSet(db, 'events', JSON.stringify(evs.slice(0, 5)));
  }
  const companies = await allRows(db, 'SELECT * FROM companies');
  for (const row of companies) {
    const c = pubCompany(row);
    let ch = rnd(-0.07, 0.07);
    if (ev === 'Bão' || ev === 'Lũ lụt') { if (c.sector === 'Vận tải' || c.sector === 'Thực phẩm') ch -= 0.03; if (c.sector === 'Y tế') ch += 0.02; }
    if (ev === 'Hạn hán') { if (c.sector === 'Thực phẩm' || c.sector === 'Nước') ch -= 0.03; if (c.sector === 'Năng lượng') ch += 0.02; }
    if (ev === 'Dịch bệnh') { if (c.sector === 'Y tế') ch += 0.05; if (c.sector === 'Bán lẻ') ch -= 0.04; }
    if (ev === 'Tin vui kinh tế') ch += 0.02;
    ch = Math.max(-0.07, Math.min(0.07, ch));
    c.prev = c.price; c.ref = c.price;
    c.price = Math.max(100, Math.round(c.price * (1 + ch)));
    c.change = Math.round(ch * 10000) / 100; c.open = c.price; c.high = c.price; c.low = c.price; c.vol = 0;
    c.hist.push(c.price); if (c.hist.length > 60) c.hist.shift();
    c.newsToday = 0;
    await saveCompany(db, c);
    // cổ tức: div/250 mỗi phiên cho người giữ
    const dv = c.div / 250;
    const holders = await allRows(db, 'SELECT * FROM users');
    for (const hr of holders) {
      const u = pubUser(hr);
      const q = u.holdings[c.sym] || 0;
      if (q > 0) { u.cash += Math.round(q * dv); u.weekEarn = (u.weekEarn || 0) + Math.round(q * dv); await saveUser(db, u); }
    }
    const bots = await allRows(db, 'SELECT * FROM bots');
    for (const b of bots) {
      const h = jparse(b.holdings, {});
      const q = h[c.sym] || 0;
      if (q > 0) await runSql(db, 'UPDATE bots SET cash=cash+? WHERE username=?', [Math.round(q * dv), b.username]);
    }
  }
  // Bot hoạt động: làm việc 8h, mua/bán, chat
  const bots = await allRows(db, 'SELECT * FROM bots');
  for (const b of bots) {
    const job = JOBS.find((j) => j.id === b.job) || JOBS[0];
    let cash = b.cash + job.wage * 8;
    let holdings = jparse(b.holdings, {});
    let weekEarn = (b.week_earn || 0) + job.wage * 8;
    if (Math.random() < 0.7) {
      const c = pick(companies);
      const q = Math.floor(rnd(5, 40));
      const cost = q * c.price * 1.0015;
      if (cash > cost) { cash -= cost; holdings[c.sym] = (holdings[c.sym] || 0) + q; }
    }
    if (Math.random() < 0.3) {
      const syms = Object.keys(holdings);
      if (syms.length) {
        const s = pick(syms);
        const q = Math.min(holdings[s], Math.floor(rnd(1, 10)));
        if (q > 0) {
          const crow = await getRow(db, 'SELECT price FROM companies WHERE sym=?', [s]);
          holdings[s] -= q; cash += q * (crow ? crow.price : 0) * 0.9985;
          if (!holdings[s]) delete holdings[s];
        }
      }
    }
    await runSql(db, 'UPDATE bots SET cash=?, holdings=?, week_earn=? WHERE username=?', [Math.round(cash), JSON.stringify(holdings), Math.round(weekEarn), b.username]);
    if (Math.random() < 0.15) {
      await runSql(db, 'INSERT INTO chat(from_user,text,is_bot,time) VALUES(?,?,?,?)',
        [b.name, pick(['Hôm nay thị trường xanh quá!', 'Ai mua FMC không?', 'Tôi vừa chốt lời POW', 'Giữ tiền chờ phiên mới thôi', 'Cổ phiếu điện tăng mạnh!']), 1, Date.now()]);
    }
  }
  await runSql(db, 'DELETE FROM chat WHERE id NOT IN (SELECT id FROM chat ORDER BY id DESC LIMIT 80)');
  // Người chơi: lãi tiết kiệm, lãi vay, tiền thuê, sinh hoạt, đói ăn
  const prices = {};
  for (const r of await allRows(db, 'SELECT * FROM asset_prices')) prices[r.id] = r.price;
  const users = await allRows(db, 'SELECT * FROM users');
  for (const hr of users) {
    const u = pubUser(hr);
    if (u.savings > 0) u.savings = Math.round(u.savings * 1.001);
    u.loans = (u.loans || []).map((L) => ({ ...L, amount: Math.round(L.amount * 1.005) }));
    const due = (u.loans || []).filter((L) => day >= L.due);
    let dead = false;
    for (const L of due) {
      if (u.cash >= L.amount) { u.cash -= L.amount; }
      else {
        // tịch thu: tiền mặt -> cổ phiếu -> nhà/xe, thiếu nữa thì phá sản
        let left = L.amount - u.cash; u.cash = 0;
        for (const s in u.holdings) {
          if (left <= 0) break;
          const crow = await getRow(db, 'SELECT price FROM companies WHERE sym=?', [s]);
          if (!crow) continue;
          const q = Math.min(u.holdings[s], Math.ceil(left / crow.price));
          u.holdings[s] -= q; left -= q * crow.price;
          if (!u.holdings[s]) delete u.holdings[s];
        }
        for (const id in u.assets) {
          if (left <= 0) break;
          const p = prices[id] || 0; if (!p) continue;
          const q = Math.min(u.assets[id], Math.ceil(left / p));
          u.assets[id] -= q; left -= q * p;
          if (!u.assets[id]) delete u.assets[id];
        }
        if (left > 0) { dead = true; break; }
      }
      u.loans = u.loans.filter((x) => x !== L);
    }
    if (dead) { await runSql(db, 'DELETE FROM users WHERE username=?', [u._name]); continue; }
    let rent = 0;
    for (const id in (u.assets || {})) {
      const a = ASSETS.find((x) => x.id === id);
      if (a) rent += (u.assets[id] || 0) * a.rent;
    }
    if (rent > 0) { u.cash += rent; u.weekEarn = (u.weekEarn || 0) + rent; }
    u.cash = Math.max(0, u.cash - 185000); // tiền sinh hoạt 185k/ngày
    u.workToday = 0; u.ateToday = false; u.boughtToday = 0; u.realizedToday = 0;
    u.quests = { day, done: {}, claimed: {} };
    u.prevWorth = await netWorth(db, u, prices);
    if (day - (u.lastFoodDay || day) > 3) {
      await runSql(db, 'DELETE FROM users WHERE username=?', [u._name]); // NGỦM vì đói
      continue;
    }
    await saveUser(db, u);
  }
  // Giá tài sản chợ nhà/xe ±5%/phiên
  for (const a of ASSETS) {
    const p = Math.max(1000000, Math.round((prices[a.id] || a.price) * rnd(0.95, 1.05)));
    await runSql(db, 'UPDATE asset_prices SET price=? WHERE id=?', [p, a.id]);
    prices[a.id] = p;
  }
  // ETF = trung bình 10 mã dẫn đầu
  const comps = await allRows(db, "SELECT * FROM companies WHERE sym!='ETF' ORDER BY price DESC LIMIT 10");
  const avg = Math.round(comps.reduce((s, c) => s + c.price, 0) / Math.max(1, comps.length));
  await runSql(db, 'UPDATE companies SET prev=price, ref=?, price=? WHERE sym=?', [avg, avg, 'ETF']);
  // Mùa giải: đổi tháng -> chốt mùa, top 3 nhận thưởng
  if (jstMonth() !== parseInt(await metaGet(db, 'month', String(jstMonth())), 10)) {
    const all = await leaderboardData(db);
    const prizes = [10000000, 5000000, 2000000];
    const titles = ['Vô địch', 'Á quân', 'Quý quân'];
    all.slice(0, 3).forEach((p, i) => {
      // chỉ thưởng tài khoản người thật
      if (!p.isBot) {
        runSql(db, 'UPDATE users SET cash=cash+? WHERE username=?', [prizes[i], p.key]).catch(() => {});
      }
    });
    await metaSet(db, 'month', String(jstMonth()));
    await metaSet(db, 'seasonStart', '{}');
    void titles;
  }
}
async function rollover(db) {
  const dateRow = await metaGet(db, 'date', null);
  const today = jstToday();
  if (dateRow === today) return;
  let day = parseInt(await metaGet(db, 'day', '1'), 10);
  const days = dateRow ? Math.min(3, Math.max(1, Math.round((new Date(today) - new Date(dateRow)) / 86400000))) : 1;
  for (let i = 0; i < days; i++) { day++; await advanceDay(db, day); }
  await metaSet(db, 'day', String(day));
  await metaSet(db, 'date', today);
}

/* ---------------- bảng vinh danh ---------------- */
async function leaderboardData(db) {
  const prices = {};
  for (const r of await allRows(db, 'SELECT * FROM asset_prices')) prices[r.id] = r.price;
  const out = [];
  for (const hr of await allRows(db, 'SELECT * FROM users')) {
    const u = pubUser(hr);
    out.push({ key: u._name, name: u.displayName, user: u._name, job: u.job, isBot: false, worth: await netWorth(db, u, prices), week: u.weekEarn || 0 });
  }
  for (const b of await allRows(db, 'SELECT * FROM bots')) {
    const holdings = jparse(b.holdings, {});
    let worth = b.cash;
    for (const s in holdings) {
      const c = await getRow(db, 'SELECT price FROM companies WHERE sym=?', [s]);
      if (c) worth += holdings[s] * c.price;
    }
    out.push({ key: b.username, name: b.name, user: b.username, job: b.job, isBot: true, worth: Math.round(worth), week: b.week_earn || 0 });
  }
  return out;
}

/* ---------------- xác thực ---------------- */
async function authUser(db, req, body) {
  const h = req.headers.get('Authorization') || '';
  const token = (h.startsWith('Bearer ') ? h.slice(7) : '') || body.token || '';
  if (!token) return null;
  const row = await getRow(db, 'SELECT * FROM users WHERE token=? AND token_exp>?', [token, Date.now()]);
  return row ? pubUser(row) : null;
}
async function issueToken(db, username) {
  const token = crypto.randomUUID() + '-' + Date.now().toString(36);
  await runSql(db, 'UPDATE users SET token=?, token_exp=? WHERE username=?', [token, Date.now() + 30 * 86400000, username]);
  return token;
}
function newUserObject(username, job) {
  return {
    _name: username, displayName: username, cash: 1000000, savings: 0, job: job.id,
    avatar: { gender: 'nam', skin: '#f2c9a0', hair: '#222', shirt: '#2ea043', pants: '#3355aa', outfit: 'Áo thun', outfits: ['Áo thun'], house: 0, vehicle: null },
    holdings: {}, companies: [], orders: [], shorts: [], assets: {}, fundUnits: {}, loans: [],
    quests: { day: 1, done: {}, claimed: {} }, achievements: [], costBasis: {}, titles: [],
    workToday: 0, boughtToday: 0, realizedToday: 0, weekEarn: 0, lastFoodDay: 1, ateToday: false,
    sellLockUntil: 0, seasonStart: 1000000, prevWorth: 1000000,
  };
}
async function insertUser(db, username, passHash, u) {
  await runSql(db, `INSERT INTO users(username,pass_hash,display_name,cash,savings,job,avatar,holdings,companies,orders,shorts,assets,fund_units,loans,quests,achievements,cost_basis,titles,work_today,bought_today,realized_today,week_earn,last_food_day,ate_today,sell_lock_until,season_start,prev_worth,token,token_exp,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [username, passHash, u.displayName, u.cash, u.savings, u.job, jstr(u.avatar), jstr(u.holdings), jstr(u.companies), jstr(u.orders), jstr(u.shorts), jstr(u.assets), jstr(u.fundUnits), jstr(u.loans), jstr(u.quests), jstr(u.achievements), jstr(u.costBasis), jstr(u.titles), 0, 0, 0, 0, 1, 0, 0, 1000000, 1000000, '', 0, Date.now()]);
}

/* ---------------- handlers ---------------- */
async function handleRequest(request, env) {
  const db = env.DB;
  if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders() });
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '') || '/';
  let body = {};
  if (request.method === 'POST') { try { body = await request.json(); } catch (e) { body = {}; } }
  try {
    await ensureSeed(db);
    if (path === '/api/health') {
      const users = await getRow(db, 'SELECT COUNT(*) n FROM users');
      const comps = await getRow(db, 'SELECT COUNT(*) n FROM companies');
      return json({ ok: true, online: true, day: await metaGet(db, 'day', '1'), date: await metaGet(db, 'date', ''), users: users ? users.n : 0, companies: comps ? comps.n : 0 });
    }
    if (path === '/api/register' && request.method === 'POST') {
      const username = norm(body.username);
      const password = String(body.password || '');
      if (!/^[a-z0-9_]{3,20}$/.test(username)) return err('Tên đăng nhập 3-20 ký tự (chữ, số, _), không dấu!');
      if (password.length < 4) return err('Mật khẩu từ 4 ký tự!');
      const exists = await getRow(db, 'SELECT username FROM users WHERE username=?', [username]);
      if (exists) return err('Tên này đã có người dùng!');
      const job = pick(JOBS);
      const u = newUserObject(username, job);
      await insertUser(db, username, await sha256(username + ':' + password), u);
      const token = await issueToken(db, username);
      return json({ ok: true, token, user: u, job });
    }
    if (path === '/api/login' && request.method === 'POST') {
      const username = norm(body.username);
      const password = String(body.password || '');
      const row = await getRow(db, 'SELECT * FROM users WHERE username=?', [username]);
      if (!row || row.pass_hash !== (await sha256(username + ':' + password))) return err('Sai tên đăng nhập hoặc mật khẩu!', 401);
      const token = await issueToken(db, username);
      return json({ ok: true, token, user: pubUser(row) });
    }
    // Các API dưới đây đều cần rollover trước để sang phiên mới đúng 00:00 JST
    if (path === '/api/market' || path === '/api/state' || path === '/api/leaderboard' || path === '/api/chat') {
      await rollover(db);
    }
    if (path === '/api/market') {
      const companies = (await allRows(db, 'SELECT * FROM companies')).map(pubCompany);
      const prices = {};
      for (const r of await allRows(db, 'SELECT * FROM asset_prices')) prices[r.id] = r.price;
      return json({ ok: true, day: parseInt(await metaGet(db, 'day', '1'), 10), date: await metaGet(db, 'date', ''), companies, assetPrices: prices, events: jparse(await metaGet(db, 'events', '[]'), []), quarter: parseInt(await metaGet(db, 'quarter', '1'), 10) });
    }
    if (path === '/api/state') {
      const companies = (await allRows(db, 'SELECT * FROM companies')).map(pubCompany);
      const bots = (await allRows(db, 'SELECT * FROM bots')).map((b) => ({ user: b.username, name: b.name, cash: b.cash, job: b.job, holdings: jparse(b.holdings, {}), weekEarn: b.week_earn || 0, isBot: true }));
      const chat = await allRows(db, 'SELECT * FROM chat ORDER BY id DESC LIMIT 30');
      const funds = await allRows(db, 'SELECT * FROM funds');
      const cofunds = await allRows(db, 'SELECT * FROM cofunds');
      const prices = {};
      for (const r of await allRows(db, 'SELECT * FROM asset_prices')) prices[r.id] = r.price;
      const users = (await allRows(db, 'SELECT * FROM users')).map(pubUser);
      const board = await leaderboardData(db);
      return json({
        ok: true, day: parseInt(await metaGet(db, 'day', '1'), 10), date: await metaGet(db, 'date', ''),
        companies, bots, chat: chat.reverse().map((m) => ({ from: m.from_user, text: m.text, isBot: !!m.is_bot, time: m.time })),
        funds: funds.map((f) => ({ id: f.id, name: f.name, manager: f.manager, cash: f.cash, units: jparse(f.units, {}), holdings: jparse(f.holdings, {}) })),
        cofunds: cofunds.map((c) => ({ id: c.id, name: c.name, sym: c.sym, capital: c.capital, raised: c.raised, contributors: jparse(c.contributors, {}), status: c.status, creator: c.creator })),
        assetPrices: prices, events: jparse(await metaGet(db, 'events', '[]'), []),
        users, leaderboard: board,
      });
    }
    if (path === '/api/chat' && request.method === 'GET') {
      const chat = await allRows(db, 'SELECT * FROM chat ORDER BY id DESC LIMIT 30');
      return json({ ok: true, chat: chat.reverse().map((m) => ({ from: m.from_user, text: m.text, isBot: !!m.is_bot, time: m.time })) });
    }
    if (path === '/api/leaderboard') {
      const board = await leaderboardData(db);
      const byWorth = [...board].sort((a, b) => b.worth - a.worth).slice(0, 20);
      const byWeek = [...board].sort((a, b) => b.week - a.week).slice(0, 20);
      return json({ ok: true, richest: byWorth, weekly: byWeek });
    }
    // --- API cần đăng nhập ---
    const me = await authUser(db, request, body);
    if (path === '/api/me') {
      if (!me) return err('Chưa đăng nhập!', 401);
      return json({ ok: true, user: me });
    }
    if (path === '/api/chat/send' && request.method === 'POST') {
      if (!me) return err('Chưa đăng nhập!', 401);
      const text = String(body.text || '').trim().slice(0, 500);
      if (!text) return err('Nhập nội dung chat!');
      await runSql(db, 'INSERT INTO chat(from_user,text,is_bot,time) VALUES(?,?,?,?)', [me.displayName, text, 0, Date.now()]);
      await runSql(db, 'DELETE FROM chat WHERE id NOT IN (SELECT id FROM chat ORDER BY id DESC LIMIT 80)');
      return json({ ok: true });
    }
    if (path === '/api/work' && request.method === 'POST') {
      if (!me) return err('Chưa đăng nhập!', 401);
      await rollover(db);
      const h = Math.min(Math.floor(body.hours || 1), 8 - (me.workToday || 0));
      if (h <= 0) return err('Hôm nay bạn đã làm đủ 8 giờ rồi!');
      const job = JOBS.find((j) => j.id === me.job) || JOBS[0];
      const earn = job.wage * h;
      me.cash += earn; me.workToday = (me.workToday || 0) + h; me.weekEarn = (me.weekEarn || 0) + earn;
      await saveUser(db, me);
      await runSql(db, 'INSERT INTO trades(username,type,text,amount,day,time) VALUES(?,?,?,?,?,?)', [me._name, 'work', 'Làm việc ' + h + ' giờ (' + job.name + ')', earn, parseInt(await metaGet(db, 'day', '1'), 10), Date.now()]);
      return json({ ok: true, user: me, earn });
    }
    if ((path === '/api/buy' || path === '/api/sell') && request.method === 'POST') {
      if (!me) return err('Chưa đăng nhập!', 401);
      await rollover(db);
      const sym = String(body.sym || '').toUpperCase();
      const qty = Math.floor(body.qty || 0);
      const row = await getRow(db, 'SELECT * FROM companies WHERE sym=?', [sym]);
      if (!row || qty <= 0) return err('Mã hoặc số lượng không hợp lệ!');
      const c = pubCompany(row);
      if (path === '/api/buy') {
        const cost = Math.round(c.price * qty * 1.0015);
        if (me.cash < cost) return err('Không đủ tiền! Cần ' + cost.toLocaleString('vi-VN') + 'đ');
        me.cash -= cost; me.holdings[sym] = (me.holdings[sym] || 0) + qty;
        me.costBasis = me.costBasis || {}; me.costBasis[sym] = c.price;
        me.boughtToday = (me.boughtToday || 0) + qty;
        c.vol += qty; c.price = Math.min(c.ref * 1.07, Math.round(c.price * (1 + qty * 0.0002)));
        await saveUser(db, me); await saveCompany(db, c);
        await runSql(db, 'INSERT INTO trades(username,type,text,amount,day,time) VALUES(?,?,?,?,?,?)', [me._name, 'buy', 'Mua ' + qty + ' cp ' + sym, -cost, parseInt(await metaGet(db, 'day', '1'), 10), Date.now()]);
        return json({ ok: true, user: me, company: c, cost });
      }
      const have = me.holdings[sym] || 0;
      if (have <= 0) return err('Bạn không có cổ phiếu này!');
      if (me.sellLockUntil && me.sellLockUntil >= parseInt(await metaGet(db, 'day', '1'), 10) && c.founder === me._name) return err('Bạn đang bị khóa bán ' + sym + ' (chống thao túng sau khi đăng tin tốt).');
      const q = Math.min(qty, have);
      const gain = Math.round(c.price * q * 0.9985);
      const avg = (me.costBasis && me.costBasis[sym]) || c.price;
      me.realizedToday = (me.realizedToday || 0) + q * (c.price - avg);
      me.cash += gain; me.holdings[sym] -= q;
      if (!me.holdings[sym]) { delete me.holdings[sym]; if (me.costBasis) delete me.costBasis[sym]; }
      c.vol += q; c.price = Math.max(c.ref * 0.93, Math.round(c.price * (1 - q * 0.0002)));
      await saveUser(db, me); await saveCompany(db, c);
      await runSql(db, 'INSERT INTO trades(username,type,text,amount,day,time) VALUES(?,?,?,?,?,?)', [me._name, 'sell', 'Bán ' + q + ' cp ' + sym, gain, parseInt(await metaGet(db, 'day', '1'), 10), Date.now()]);
      return json({ ok: true, user: me, company: c, gain });
    }
    if (path === '/api/company/create' && request.method === 'POST') {
      if (!me) return err('Chưa đăng nhập!', 401);
      await rollover(db);
      const name = String(body.name || 'Công ty mới').trim().slice(0, 60);
      const sym = String(body.sym || '').toUpperCase().slice(0, 4);
      const capital = Math.floor(body.capital || 10000000);
      if (!sym || !/^[A-Z0-9]{2,4}$/.test(sym)) return err('Mã công ty 2-4 ký tự (chữ/số)!');
      if (await getRow(db, 'SELECT sym FROM companies WHERE sym=?', [sym])) return err('Mã này đã có!');
      const need = Math.round(capital * 0.2);
      if (me.cash < need) return err('Cần góp 20% vốn điều lệ = ' + need.toLocaleString('vi-VN') + 'đ');
      me.cash -= need;
      const price = Math.max(100, Math.round(capital / 10000));
      await runSql(db, `INSERT INTO companies(sym,name,sector,price,ref,prev,open,high,low,vol,change,div,treasury,founder,news,hist,employees,debt,revenue,profit,eps,pe,sales_today,news_today,news_day,products,owner_worth_prev,link_impact)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [sym, name, 'Mới', price, price, price, price, price, price, 0, 0, 100, need, me._name, '[]', JSON.stringify([price]), '[]', 0, 0, 0, 400, 0, 0, 0, 1, JSON.stringify([{ name: 'Dịch vụ công ty', price: Math.max(50000, Math.round(price * 5)) }]), null, 0]);
      me.holdings[sym] = 5100;
      me.companies = me.companies || []; me.companies.push(sym);
      await saveUser(db, me);
      await runSql(db, 'INSERT INTO trades(username,type,text,amount,day,time) VALUES(?,?,?,?,?,?)', [me._name, 'ipo', 'IPO công ty ' + name + ' (' + sym + ')', -need, parseInt(await metaGet(db, 'day', '1'), 10), Date.now()]);
      const c = await getRow(db, 'SELECT * FROM companies WHERE sym=?', [sym]);
      return json({ ok: true, user: me, company: pubCompany(c) });
    }
    if (path.startsWith('/api/company/')) {
      const sym = decodeURIComponent(path.slice('/api/company/'.length)).toUpperCase();
      const row = await getRow(db, 'SELECT * FROM companies WHERE sym=?', [sym]);
      if (!row) return err('Không tìm thấy công ty!', 404);
      return json({ ok: true, company: pubCompany(row) });
    }
    if (path === '/api/boost' && request.method === 'POST') {
      if (!me) return err('Chưa đăng nhập!', 401);
      if (me._name !== 'hagiabinh') return err('Chức năng nâng tài sản lên 100 tỷ chỉ dành cho tài khoản chủ sàn.', 403);
      const prices = {};
      for (const r of await allRows(db, 'SELECT * FROM asset_prices')) prices[r.id] = r.price;
      const cur = await netWorth(db, me, prices);
      const diff = TARGET_100B - cur;
      if (diff === 0) return json({ ok: true, user: me, message: 'Tài sản của bạn đã đúng 100 tỷ rồi!' });
      if (diff > 0) { me.cash += diff; }
      else {
        let excess = -diff, guard = 0;
        while (me.cash < excess && guard++ < 50) {
          let progressed = false;
          if ((me.savings || 0) > 0) { const t = Math.min(me.savings, excess - me.cash); me.savings -= t; me.cash += t; progressed = true; }
          if (me.cash < excess) {
            for (const s in me.holdings) {
              if (me.cash >= excess) break;
              const crow = await getRow(db, 'SELECT price FROM companies WHERE sym=?', [s]);
              if (!crow || !(me.holdings[s] > 0)) continue;
              const q = Math.min(me.holdings[s], Math.ceil((excess - me.cash) / crow.price));
              me.holdings[s] -= q; me.cash += q * crow.price;
              if (!me.holdings[s]) delete me.holdings[s];
              progressed = true;
            }
          }
          if (me.cash < excess) {
            for (const id in (me.assets || {})) {
              if (me.cash >= excess) break;
              const p = prices[id] || 0; if (!p || !(me.assets[id] > 0)) continue;
              const q = Math.min(me.assets[id], Math.ceil((excess - me.cash) / p));
              me.assets[id] -= q; me.cash += q * p;
              if (!me.assets[id]) delete me.assets[id];
              progressed = true;
            }
          }
          if (me.cash < excess) {
            for (const fid in (me.fundUnits || {})) {
              if (me.cash >= excess) break;
              const f = await getRow(db, 'SELECT * FROM funds WHERE id=?', [fid]);
              if (!f) continue;
              const nav = await fundNAV(db, f);
              if (nav <= 0 || !(me.fundUnits[fid] > 0)) continue;
              const q = Math.min(me.fundUnits[fid], Math.ceil((excess - me.cash) / nav));
              me.fundUnits[fid] -= q; me.cash += q * nav;
              if (!me.fundUnits[fid]) delete me.fundUnits[fid];
              const units = jparse(f.units, {}); units[me._name] = (units[me._name] || 0) - q;
              if (units[me._name] <= 0) delete units[me._name];
              await runSql(db, 'UPDATE funds SET units=? WHERE id=?', [JSON.stringify(units), fid]);
              progressed = true;
            }
          }
          if (!progressed) break;
        }
        me.cash -= Math.min(excess, me.cash);
      }
      const residual = TARGET_100B - (await netWorth(db, me, prices));
      if (residual !== 0) me.cash += residual;
      await saveUser(db, me);
      await runSql(db, 'INSERT INTO trades(username,type,text,amount,day,time) VALUES(?,?,?,?,?,?)', [me._name, 'boost', 'Nâng tổng tài sản lên 100 tỷ', diff, parseInt(await metaGet(db, 'day', '1'), 10), Date.now()]);
      return json({ ok: true, user: me, worth: TARGET_100B });
    }
    if (path === '/api/sync' && request.method === 'POST') {
      if (!me) return err('Chưa đăng nhập!', 401);
      const u = body.user || {};
      if (norm(u._name) !== me._name) return err('Dữ liệu không khớp tài khoản!');
      // Đồng bộ toàn bộ trạng thái người chơi (ngân hàng, nhiệm vụ, lệnh chờ,
      // bán khống, nhà/xe, quỹ, avatar...) — các tính năng mở rộng vẫn chạy
      // logic ở client, server chỉ lưu chung để máy khác thấy được.
      const merged = { ...me, ...u, _name: me._name };
      await saveUser(db, merged);
      for (const c of (body.companies || [])) {
        if (c.founder !== me._name && !(await getRow(db, 'SELECT sym FROM companies WHERE sym=?', [c.sym]))) continue;
        const exists = await getRow(db, 'SELECT sym FROM companies WHERE sym=?', [c.sym]);
        if (exists) await saveCompany(db, { ...pubCompany(exists), ...c });
        else {
          await runSql(db, `INSERT OR IGNORE INTO companies(sym,name,sector,price,ref,prev,open,high,low,vol,change,div,treasury,founder,news,hist,employees,debt,revenue,profit,eps,pe,sales_today,news_today,news_day,products,owner_worth_prev,link_impact)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            [c.sym, c.name, c.sector || 'Mới', c.price, c.ref || c.price, c.prev || c.price, c.open || c.price, c.high || c.price, c.low || c.price, c.vol || 0, c.change || 0, c.div || 100, c.treasury || 0, c.founder || me._name, jstr(c.news || []), jstr(c.hist || [c.price]), jstr(c.employees || []), c.debt || 0, c.revenue || 0, c.profit || 0, c.eps || 0, c.pe || 0, c.salesToday || 0, c.newsToday || 0, c.newsDay || 1, jstr(c.products || []), c.ownerWorthPrev === undefined ? null : c.ownerWorthPrev, c.linkImpact || 0]);
        }
      }
      // Quỹ / góp vốn chung do client tạo cũng đồng bộ lên
      for (const f of (body.funds || [])) {
        await runSql(db, 'INSERT OR REPLACE INTO funds(id,name,manager,cash,units,holdings) VALUES(?,?,?,?,?,?)',
          [f.id, f.name, f.manager || me._name, f.cash || 0, jstr(f.units || {}), jstr(f.holdings || {})]);
      }
      for (const cf of (body.cofunds || [])) {
        await runSql(db, 'INSERT OR REPLACE INTO cofunds(id,name,sym,capital,raised,contributors,status,creator) VALUES(?,?,?,?,?,?,?,?)',
          [cf.id, cf.name, cf.sym, cf.capital, cf.raised, jstr(cf.contributors || {}), cf.status || 'open', cf.creator || me._name]);
      }
      return json({ ok: true, user: merged });
    }
    return err('Không tìm thấy API: ' + path, 404);
  } catch (e) {
    return json({ ok: false, error: String(e && e.message || e) }, 500);
  }
}

export default { async fetch(request, env, ctx) { return handleRequest(request, env); } };
export { handleRequest };
