// 228 주도테마 TOP3 · 테마당 5종목 (인계서 2026-12-16 요청 1 · 계산 규칙 1~6 그대로)
//  1. 테마 목록 = 네이버 테마 순위 1·2쪽(50개씩) 앞 70개
//  2. 테마 종목 = 테마 상세 100종목 (itemCode · stockName · fluctuationsRatio · accumulatedTradingValueRaw · marketValueRaw · localTradedAt)
//  3. 테마 점수 = 테마 안 +5%↑ 종목 거래대금 합(억)
//  4. 겹치는 테마 합치기 = config/top3-groups.json 묶음(같은 뜻 테마 · 인계서 예) 먼저 합집합 → 그 뒤 점수순으로 거래대금 상위 5종목이 절반↑ 겹치면 앞 묶음에 흡수(이름만 also · 점수는 앞 묶음 그대로 = 같은 종목 두 번 셈 0)
//  5. 종목 = +5%↑ · 거래대금 200억↑ 중 등락률 순 5개 · 한 종목은 한 테마에만(앞 순위 테마 우선)
//  순수 함수(top3Of) + 받기(collectTop3) · 화면은 결과를 그대로 그림(새 계산 0) · 자동 주문 0 · 후보 표시만
export const TOP3_V = 1, TOP3_LIST_N = 70, TOP3_HOT = 5, TOP3_MIN_EOK = 200, TOP3_PICK = 5, TOP3_N = 3, TOP3_KEY = 5;
const num = (x) => { const n = typeof x === "string" ? Number(x.replace(/,/g, "")) : x; return typeof n === "number" && isFinite(n) ? n : null; };
const r1 = (x) => Math.round(x * 10) / 10;

// 네이버 상세 stocks → [{ code, name, rate, value(억), cap(억), at }]
export function top3Stocks(stocks) {
  return (Array.isArray(stocks) ? stocks : []).map((s) => {
    const v = num(s && s.accumulatedTradingValueRaw), c = num(s && s.marketValueRaw);
    return { code: String((s && s.itemCode) || ""), name: String((s && s.stockName) || "").trim(), rate: num(s && s.fluctuationsRatio), value: v === null ? null : v / 1e8, cap: c === null ? null : Math.round(c / 1e8), at: (s && s.localTradedAt) || null };
  }).filter((s) => s.code && s.name && s.rate !== null);
}

// themes = [{ no, name, stocks:[top3Stocks 결과] }] (네이버 순위 순) · groups = [{ label, themes:[네이버 이름…] }]
export function top3Of(themes, groups = [], opt = {}) {
  const n = opt.n || TOP3_N, list = (Array.isArray(themes) ? themes : []).slice(0, TOP3_LIST_N);
  const hotOf = (t) => (t.stocks || []).filter((s) => s.rate >= TOP3_HOT && typeof s.value === "number");
  const byName = new Map(list.map((t) => [t.name, t])), used = new Set(), units = [];
  for (const g of Array.isArray(groups) ? groups : []) {
    const ms = (g.themes || []).map((x) => byName.get(x)).filter((t) => t && !used.has(t.name) && hotOf(t).length);
    if (!ms.length) continue;
    ms.forEach((t) => used.add(t.name));
    units.push({ label: ms.length > 1 ? String(g.label || ms[0].name) : ms[0].name, members: ms });
  }
  for (const t of list) if (!used.has(t.name) && hotOf(t).length) units.push({ label: t.name, members: [t] });
  for (const u of units) {
    const m = new Map(); u.members.forEach((t) => hotOf(t).forEach((s) => { if (!m.has(s.code)) m.set(s.code, s); }));
    u.hot = [...m.values()]; u.score = u.hot.reduce((a, s) => a + s.value, 0);
    u.key = u.hot.slice().sort((a, b) => b.value - a.value).slice(0, TOP3_KEY).map((s) => s.code);
  }
  units.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const u of units) {
    const same = kept.find((k) => { const ov = u.key.filter((c) => k.key.includes(c)).length; return ov > 0 && ov * 2 >= Math.min(u.key.length, k.key.length); });
    if (same) { same.also.push(...u.members.map((t) => t.name)); continue; }
    kept.push(Object.assign(u, { also: [] }));
  }
  const taken = new Set(), out = [];
  for (const u of kept) {
    if (out.length >= n) break;
    const picks = u.hot.filter((s) => s.value >= TOP3_MIN_EOK && !taken.has(s.code)).sort((a, b) => b.rate - a.rate || b.value - a.value).slice(0, TOP3_PICK);
    picks.forEach((s) => taken.add(s.code));
    out.push({ name: u.label, members: u.members.map((t) => t.name), also: u.also.slice(0, 6), hot: Math.round(u.score), hotN: u.hot.length,
      stocks: picks.map((s, i) => ({ code: s.code, name: s.name, rate: Math.round(s.rate * 100) / 100, value: Math.round(s.value), ...(i === 0 ? { lead: 1 } : {}) })) });
  }
  // 기준 시각 = 받은 종목 시각 중 가장 늦은 것(네이버 localTradedAt 그대로)
  let at = null; for (const t of list) for (const s of t.stocks || []) if (s.at && (!at || s.at > at)) at = s.at;
  return { v: TOP3_V, themes: out, tradedAt: at, listN: list.length, rule: `+${TOP3_HOT}%↑ 거래대금 합 · 종목 ${TOP3_MIN_EOK}억↑ 등락률 순 ${TOP3_PICK}개` };
}

// 받기: get(url) → JSON · 목록 2쪽 + 상세 최대 70 · deadline(ms) 넘으면 받은 만큼으로 계산하고 partial 표시 · 동시 4개
export async function collectTop3({ get, groups = [], now = new Date(), at = null, deadline = Infinity, conc = 4 }) {
  const errors = [], groupsList = [];
  for (const p of [1, 2]) {
    try { const j = await get(`https://m.stock.naver.com/api/stocks/theme?page=${p}&pageSize=50`); const gs = j && Array.isArray(j.groups) ? j.groups : []; groupsList.push(...gs); if (gs.length < 50) break; } catch (e) { errors.push(`목록 ${p}쪽: ${String((e && e.message) || e).slice(0, 60)}`); break; }
  }
  const list = groupsList.filter((g) => g && g.no && g.name).slice(0, TOP3_LIST_N).map((g) => ({ no: g.no, name: String(g.name), stocks: null }));
  if (!list.length) return { v: TOP3_V, at, ts: now.getTime(), themes: [], errors: errors.length ? errors : ["테마 목록 없음"], partial: true };
  let i = 0, late = false;
  const work = async () => { while (i < list.length) { const t = list[i++]; if (Date.now() > deadline) { late = true; return; } try { const d = await get(`https://m.stock.naver.com/api/stocks/theme/${t.no}?page=1&pageSize=100`); t.stocks = top3Stocks(d && d.stocks); } catch (e) { errors.push(`${t.name}: ${String((e && e.message) || e).slice(0, 40)}`); } } };
  await Promise.all(Array.from({ length: Math.max(1, conc) }, work));
  const got = list.filter((t) => Array.isArray(t.stocks));
  const r = top3Of(got.map((t) => ({ no: t.no, name: t.name, stocks: t.stocks })), groups);
  return Object.assign(r, { at, ts: now.getTime(), got: got.length, errors: errors.slice(0, 8), ...(late || got.length < list.length ? { partial: true } : {}) });
}
export const top3Text = (r) => !r || !r.themes ? "TOP3 없음" : r.themes.map((t, i) => `${i + 1} ${t.name} ${t.hot.toLocaleString("ko-KR")}억 (${t.stocks.map((s) => s.name + " " + (s.rate > 0 ? "+" : "") + r1(s.rate)).join(" · ")})`).join(" / ") + (r.partial ? ` · 일부(${r.got}/${r.listN || "?"})` : "");
