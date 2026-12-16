// 주도 테마 적중 성적표 — 9.29-84 원장 [1597] 「전체 테마 종목 상승비율 대비」 · [1585] · 연구 R5 보고 §6 설계 · 채움 구조는 [1556] 관찰 기록(observe)과 같은 꼴
// 기록만 한다 — 선정·판정에는 안 쓴다. 마감 확정 run(close.at ≥ 16:20) 이 auto/observe/leaders-scorecard.json 에 쌓고, 다음 날부터 D+1~D+4 종가를 채운다.
//  1행 = 선정일 × 방식(a 마감 확정 · b 장후 잠정 16:20 · c live 마지막 · s shadow) × 테마 순위(1~3) × 슬롯(1~5) · 중복 0(열쇠 date|unit|rank|slot|code)
//  ★ 종가 = 정규장(15:30) 종가만 (티켓 201): 2026-09-14 저녁장 뒤로 m.stock …/trend 의 closePrice 는 저녁(약 20:00) 값 → investor-trend 의 krx.regularMarketClosingPrice 로 바꿈. 정규장 값이 없으면 저녁 값으로 때우지 않고 빈칸(nk = 모름) → 다음 run 에 다시
//  base = 선정일 종가(일별 행 정규장 종가 · 봉 날짜 < 오늘 또는 오늘이면서 close.at ≥ 16:20 인 것만 = 마감 봉 규칙 · R5 라운드2) · D+k = 선정일 뒤 k번째 「확정 거래일」 종가 (KODEX200 행 날짜 = 거래일력 · 휴장 저절로 건너뜀)
//  ○ = D+k 수익률 > 0 · 참고 = 그 평가일 전체 테마 종목 상승비율(close.themes rise/count 합 · 기준율) 병기 · 적중률(화면) = 선정 슬롯 상승비율 − 기준율
//  크기 상한: 행 SC_MAX_ROWS · 날 SC_MAX_DAYS (오래된 것부터 버림) · 30일 지나도 봉이 없으면 done+miss (계속 요청 안 함)
import { paced, prevCloseOf, AUTO_DIR } from "./auto.js";
import { addDays } from "../shared/calendar.js";
import { ldsLatestA, ldsKeepA, LDS_CODE } from "../shared/leaders-score.js";

export const SC_FILE = AUTO_DIR + "/observe/leaders-scorecard.json";
export const SC_V = 1, SC_UNITS = { a: "마감 확정(급등 묶음)", b: "장후 잠정(16:20)", c: "장중 마지막(live)", s: "옛 방식(T·L)" }, SC_HORIZONS = [1, 2, 3, 4];
export const SC_THEMES = 3, SC_SLOTS = 5, SC_MAX_ROWS = 2400, SC_MAX_DAYS = 260, SC_CLOSE_MIN = "16:20", SC_REF_DAYS = 20, SC_KODEX = "069500", SC_BAR_N = 20, SC_EXPIRE_DAYS = 30;
export const SC_CONC = 2, SC_GAP_MS = 150, SC_BUDGET_MS = 120000; // 요청 간격은 관찰 기록과 같음 · 전체 2분
export const SC_RULE = "○ = 선정일 종가 → D+k 종가 수익률 > 0 · 기준율 = D+1 평가일 하루 테마 종목 상승비율 · D+2~4 = 평가일 테마 종목의 선정일 종가 → 평가일 종가 k일 누적 상승비율(229 · 그 앞 칸 = 계산 불가) · 종가 = 정규장(15:30) 종가 · 마감 봉만(봉 날짜 < 오늘 또는 close.at ≥ 16:20) · 방식 a 마감 확정 · b 장후 잠정 · c live 마지막 · s shadow · 표본 20거래일 전 참고용 (원장 [1597] · 연구 R5)";
export const SC_EVENING_FROM = "2026-09-14"; // 저녁장 시작일 — 이 날부터 저녁 종가 ≠ 정규장 종가 (그 앞은 두 값이 같음 · 실측 44,794줄 다름 0)
export const scRegUrl = (code, n = SC_BAR_N) => "https://stock.naver.com/api/stockSecurity/investor-trend/v2/domestic/" + code + "?exchangeType=krx&size=" + n;
const pos = (v) => { const x = Number(String(v ?? "").replace(/,/g, "")); return x > 0 ? x : null; };
// investor-trend 응답 → 오래된 순 [{ date, close }] · close = 정규장 종가(없으면 null — 저녁 값 안 씀) · 저녁장 앞 날짜만 정규장 값이 비면 closingPrice(그때는 같은 값)
export function regRows(j) {
  return (j && Array.isArray(j.items) ? j.items : []).map((it) => { const date = String((it && it.localTradedAt) || "").slice(0, 10), k = (it && it.krx) || {}; return { date, close: pos(k.regularMarketClosingPrice) ?? (date < SC_EVENING_FROM ? pos(k.closingPrice) : null) }; })
    .filter((r) => /^\d{4}-\d\d-\d\d$/.test(r.date)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
// ---- 정규장 값 공용 도우미(티켓 201 「전부 고침」): 성적표 · 테마 평균 · 관심 후보 · 미국장 전진 기록이 같이 씀 · 규칙 하나 = 값이 없으면 null(모름) → 다음 run 에 다시 · 저녁 값으로 안 때움
//  이 파일에 둔 까닭: 새 파일을 만들면 sync-eden-market.sh(다른 티켓이 고치는 중)를 고쳐야 하고, auto.js·surge.js·shadow.js 는 162 시험이 글자를 읽어 기록하는 파일이라 안 건드림
export const REG_HEAD = { "User-Agent": "Mozilla/5.0" }; // 휴대폰 이름표(iPhone)면 m.stock 으로 돌려보내져 404 (2026-12-03 실측) → 검색기(pick-leaders)와 같은 이름표
export const regGet = async (u, { fetchImpl = fetch, timeoutMs = 10000 } = {}) => { const r = await fetchImpl(u, { headers: REG_HEAD, signal: AbortSignal.timeout(timeoutMs) }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
// 뒤 단계 시간 한도(티켓 201): 이 티켓이 더하거나 바꾼 단계들의 합 = 120초(초 · 실측 1.1 · 9.6 · 3.6 · 3.2) — 느린 원천이 10분 작업의 본 수집을 밀어내지 않게
export const LATE_SEC = Object.freeze({ baseline: 15, score: 50, watch: 25, watch2: 10, forward: 20 });
// 단계 하나의 요청 함수: 요청마다 최대 10초, 단계 남은 시간까지만 기다리고 시간이 다 되면 요청 없이 바로 던짐 · 시계 = 단조 시계(performance)
export function boundGet(get, deadline, { capMs = 10000, clock = () => performance.now() } = {}) {
  return (u) => new Promise((ok, no) => {
    const left = Math.min(capMs, deadline - clock()); if (!(left > 0)) return no(new Error("단계 시간 한도 넘음"));
    const t = setTimeout(() => no(new Error("응답 없음(" + Math.round(left) + "ms)")), left);
    Promise.resolve().then(() => get(u)).then((x) => { clearTimeout(t); ok(x); }, (e) => { clearTimeout(t); no(e); });
  });
}
const int = (v) => { if (v === null || v === undefined || v === "") return null; const x = Number(String(v).replace(/,/g, "")); return Number.isFinite(x) ? x : null; };
// 정규장 종가 + 외국인·기관 순매수(주식 수 · 억 = 주식 수 × 정규장 종가) · 모르면 close·foreign·inst 모두 null
export function regTrendRows(j) {
  const by = new Map((j && Array.isArray(j.items) ? j.items : []).map((it) => [String((it && it.localTradedAt) || "").slice(0, 10), (it && it.krx) || {}]));
  return regRows(j).map(({ date, close }) => { const k = by.get(date) || {}, fq = int(k.foreignNetVolume), oq = int(k.organizationNetVolume), won = (q) => (q !== null && close ? Math.round((q * close) / 1e8) : null); return { date, close, fq, oq, foreign: won(fq), inst: won(oq), vol: int(k.tradingVolume) }; });
}
export const regUnknown = (rows) => (Array.isArray(rows) ? rows : []).filter((r) => r && r.close === null).map((r) => r.date); // 정규장 종가를 모르는 날짜들
// 그날 1분봉 → 정규장(09:00~15:30) 고가·저가·종가 · 15:30 봉이 없으면(아직·휴장) null = 모름
export function regDay(minutes, date) {
  const d8 = String(date).replace(/-/g, ""), xs = (Array.isArray(minutes) ? minutes : []).filter((b) => { const t = String((b && b.localDateTime) || ""); return t.slice(0, 8) === d8 && t.slice(8) >= "090000" && t.slice(8) <= "153000"; });
  const end = xs.find((b) => String(b.localDateTime).slice(8) === "153000"), close = end ? pos(end.currentPrice) : null; if (close === null) return null;
  const hs = xs.map((b) => pos(b.highPrice) ?? pos(b.currentPrice)), ls = xs.map((b) => pos(b.lowPrice) ?? pos(b.currentPrice)); if (hs.includes(null) || ls.includes(null)) return null;
  return { high: Math.max(...hs), low: Math.min(...ls), close };
}
// ---- 테마 평균(기준율)도 정규장으로 ----
//  그날 테마 목록의 오른 수(riseCount)는 저녁 값이라 안 씀. 대신 그날 구성 종목 폴링의 기준가(현재가 − 전일 대비 = 그 전 거래일 정규장 종가)를 적어 두고, 다음 거래일 폴링의 기준가(= 그날 정규장 종가)와 견줘 하루 뒤에 확정
//  요청 = 구성 종목 300개씩 약 8회 · 같은 날 다시 돌면 0회 · 90% 못 받거나 거래일이 끊기면 모름(null)
export const SC_BL_FILE = AUTO_DIR + "/observe/sc-baseline.json", BL_BATCH = 300, BL_MIN_SHARE = 0.9, BL_MAX_MOVE = 30.5;
export const blPollUrl = (codes) => "https://polling.finance.naver.com/api/realtime/domestic/stock/" + codes.join(",");
export function blWeights(themes, map) {
  const by = new Map(((map && map.themes) || []).map((t) => [t.no, t.codes || []])), w = {};
  for (const t of Array.isArray(themes) ? themes : []) for (const c of (t && by.get(t.no)) || []) w[c] = (w[c] || 0) + 1;
  return w;
}
// snap = { date, w: { 코드: [겹친 수, 그 전 거래일 정규장 종가] } } · now = { 코드: 기준가(= snap.date 정규장 종가) } → 오른 비율 %
export function blSettle(snap, now) {
  const w = {}, from = {}; for (const [c, [m, b]] of Object.entries((snap && snap.w) || {})) { w[c] = m; from[c] = b; }
  return blRatio(w, from, now, 1);
}
// 오른 비율 % = 겹친 수 가중 · from → to (k 거래일) · 하루 ±30.5% 를 k일로 쌓은 폭을 넘는 값(권리락 등)은 뺌 · 받은 종목 90% 미만 = 모름(null)
export function blRatio(w, from, to, k = 1) {
  let rise = 0, n = 0, all = 0; const hi = Math.pow(1 + BL_MAX_MOVE / 100, k), lo = Math.pow(1 - BL_MAX_MOVE / 100, k);
  for (const [c, m] of Object.entries(w || {})) { all += m; const x = (to || {})[c], b = (from || {})[c]; if (!(x > 0) || !(b > 0) || x / b > hi || x / b < lo) continue; n += m; if (x > b) rise += m; }
  return all > 0 && n >= all * BL_MIN_SHARE ? round2((rise / n) * 100) : null;
}
// 229: D+2~4 기준율 = 「k일 누적」 오른 비율 — 그 평가일(E) 테마 구성 종목이 고른 날(S) 종가보다 E 종가가 오른 비율. 날마다 받은 정규장 종가를 hx 에 최근 BL_HX 날만 둠
export const BL_HX = 5;
const mapCodes = (map) => ((map && map.themes) || []).flatMap((t) => (t && Array.isArray(t.codes) ? t.codes : []));
export async function collectBaseline({ get, date, prevDay, themes, map, file = null, gapMs = SC_GAP_MS, sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), deadline = Infinity, clock = () => Date.now() }) {
  const errors = []; let requests = 0;
  if (file && file.date === date) return { file, bl: file.settled || null, requests, errors, same: true };
  // 229: 구성표 전체 종목을 받음(다음 날들의 평가일 테마가 바뀌어도 고른 날 종가가 남게) · 요청 약 8회
  const w = blWeights(themes, map), old = file && file.date === prevDay ? file : null, codes = [...new Set([...Object.keys(w), ...Object.keys((old && old.w) || {}), ...mapCodes(map)])].sort(), now = {};
  if (!Object.keys(w).length) return { file, bl: null, requests, errors: ["테마 구성표 없음"] };
  for (let i = 0; i < codes.length; i += BL_BATCH) {
    if (clock() > deadline) { errors.push("시간 예산 넘음"); break; }
    try { requests++; const j = await get(blPollUrl(codes.slice(i, i + BL_BATCH))); for (const q of (j && j.datas) || []) { if (!q || String(q.localTradedAt || "").slice(0, 10) !== date) continue; const p = prevCloseOf(q); if (p > 0) now[String(q.itemCode)] = p; } } catch (e) { errors.push("폴링: " + (e.message || e)); }
    if (gapMs > 0) await sleep(gapMs);
  }
  // hx = { 종가 날짜: { 코드: 정규장 종가 } } · now = prevDay 종가 · 그 앞 날(S)마다 누적 오른 비율 cum[S] (모르면 null = 계산 불가)
  const hx0 = file && file.hx && typeof file.hx === "object" ? file.hx : {}, before = Object.keys(hx0).filter((d) => d < prevDay).sort().slice(-(BL_HX - 1));
  const value = old ? blSettle(old, now) : null, cum = {};
  if (old) { const wE = Object.fromEntries(Object.entries(old.w || {}).map(([c, [m]]) => [c, m])); before.forEach((s, i) => { cum[s] = blRatio(wE, hx0[s], now, before.length - i); }); }
  const bl = value === null ? null : { date: old.date, value, cum };
  if (file && !old) errors.push(file.date + " 테마 평균 모름(거래일 끊김)"); else if (old && value === null) errors.push(old.date + " 테마 평균 모름(받은 종목 부족)");
  const keys = Object.keys(w), have = keys.filter((c) => now[c] > 0);
  if (have.length < keys.length * BL_MIN_SHARE) return { file, bl, requests, errors: [...errors, `기준가 ${have.length}/${keys.length} — 다음 run 에 다시`] };
  const px = Object.fromEntries(Object.keys(now).sort().map((c) => [c, now[c]])), hx = Object.fromEntries([...before.map((d) => [d, hx0[d]]), ...(/^\d{4}-\d\d-\d\d$/.test(String(prevDay)) ? [[prevDay, px]] : [])]);
  return { file: { v: 1, kind: "sc-baseline", date, w: Object.fromEntries(have.map((c) => [c, [w[c], now[c]]])), settled: bl, hx }, bl, requests, errors };
}
const round2 = (x) => Number(x.toFixed(2));
const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

export const scEmpty = () => ({ app: "jangjeon-cockpit", kind: "leaders-scorecard", v: SC_V, rule: SC_RULE, updatedAt: null, days: [], rows: [] });
const scNorm = (f) => { const e = scEmpty(); return f && typeof f === "object" ? Object.assign(e, f, { kind: e.kind, v: e.v, rule: SC_RULE, days: Array.isArray(f.days) ? f.days.map((d) => Object.assign({}, d)) : [], rows: Array.isArray(f.rows) ? f.rows.map((r) => Object.assign({}, r)) : [] }) : e; };
// 그 날 전체 테마 종목 상승비율(%) = Σrise / Σcount (close.themes compact 100개). 없으면 null
export function baselineOf(themes) {
  const xs = (Array.isArray(themes) ? themes : []).filter((t) => t && typeof t.count === "number" && t.count > 0);
  const rise = xs.reduce((a, t) => a + (typeof t.rise === "number" ? t.rise : 0), 0), count = xs.reduce((a, t) => a + t.count, 0);
  return count > 0 ? round2((rise / count) * 100) : null;
}
// 마감 봉 규칙: 봉 날짜 d 가 오늘보다 이전이거나, 오늘이면서 이 run 의 close.at 이 16:20 이후
export const isFinalized = (d, today, closeAt = null) => d < today || (d === today && typeof closeAt === "string" && closeAt >= SC_CLOSE_MIN);
export const scKey = (r) => [r.date, r.unit, r.rank, r.slot, r.code].join("|");
// 선정 결과(themes[].slots[]) → 행. 슬롯 코드 6글자(숫자·대문자 · 새 형식 포함 · 229) · 테마 3개 · 슬롯 5개
export function scRowsFrom(date, unit, themes) {
  const out = [];
  (Array.isArray(themes) ? themes : []).slice(0, SC_THEMES).forEach((t, i) => (t && Array.isArray(t.slots) ? t.slots : []).slice(0, SC_SLOTS).forEach((s, j) => {
    if (!s || !LDS_CODE.test(String(s.code || ""))) return;
    out.push({ date, unit, rank: i + 1, theme: String(t.name || ""), slot: j + 1, code: String(s.code), name: String(s.name || ""), base: null, d1: null, d2: null, d3: null, d4: null, done: false });
  }));
  return out;
}
// 기록에 합치기: rows 는 열쇠로 하나만(이미 있는 행은 그대로 — 채운 칸 보존) · day = { date, closeAt, baseline, n:{a,b,c,s}, a } 는 같은 날이면 합침
//  9.29-99 원장 [1822][1823] (라운드 5 ②③): replace 에 든 방식(수집기는 a)은 같은 날 다시 돌면 그날 그 방식 행을 이번 결과로 통째 교체 — 같은 종목(코드)이면 이미 채운 칸(base·d1~d4·done·miss)은 이어 씀 · b·c·s 는 예전 그대로(열쇠 합치기)
//  기준율 = 그날 첫 확정 값 유지(이미 있으면 덮지 않음) · day.a = 그날 마지막 확정 선정(테마 이름·슬롯 코드) — 앱·다음 run 이 섞인 날을 정리하는 기준
const SC_CARRY = ["base", "d1", "d2", "d3", "d4", "done", "miss", "px", "was", "unv", "nk"]; // px "reg" = 정규장 값으로 확인한 줄 · was = 고치기 전 값 · unv = 확인 못 한 줄 · nk = 정규장 값을 몰라 빈 칸
const scFilled = (r) => SC_CARRY.slice(0, 7).filter((k) => r && r[k] !== null && r[k] !== undefined && r[k] !== false).length;
export function scMerge(file, rows = [], day = null, { replace = [] } = {}) {
  const f = scNorm(file), have = new Set(f.rows.map(scKey)), rep = new Set(replace); let added = 0;
  for (const u of rep) {
    const nu = rows.filter((r) => r && r.unit === u); if (!nu.length) continue;
    const D = nu[0].date, old = f.rows.filter((r) => r.date === D && r.unit === u), byCode = new Map();
    for (const o of old) { const p = byCode.get(o.code); if (!p || scFilled(o) > scFilled(p)) byCode.set(o.code, o); }
    f.rows = f.rows.filter((r) => !(r.date === D && r.unit === u));
    for (const r of nu) { const o = byCode.get(r.code), x = Object.assign({}, r); if (o) for (const k of SC_CARRY) if (k in o) x[k] = o[k]; if (!have.has(scKey(r))) added++; f.rows.push(x); }
  }
  for (const r of rows) { if (rep.has(r.unit)) continue; const k = scKey(r); if (have.has(k)) continue; have.add(k); f.rows.push(Object.assign({}, r)); added++; }
  if (day && day.date) {
    const i = f.days.findIndex((d) => d.date === day.date), cur = i >= 0 ? f.days[i] : null;
    const nd = Object.assign({}, cur || {}, { date: day.date, closeAt: day.closeAt ?? (cur && cur.closeAt) ?? null, baseline: cur && typeof cur.baseline === "number" ? cur.baseline : typeof day.baseline === "number" ? day.baseline : null, ...(typeof day.eve === "number" && !(cur && typeof cur.eve === "number") ? { eve: day.eve } : {}), n: Object.assign({}, (cur && cur.n) || {}, day.n || {}) });
    if (Array.isArray(day.a)) nd.a = day.a;
    if (cur) f.days[i] = nd; else f.days.push(nd);
  }
  f.days = f.days.sort(byDate).slice(-SC_MAX_DAYS);
  f.rows = f.rows.sort((a, b) => byDate(a, b) || a.unit.localeCompare(b.unit) || a.rank - b.rank || a.slot - b.slot).slice(-SC_MAX_ROWS);
  return { file: f, added };
}
export const scPending = (file, today) => scNorm(file).rows.filter((r) => r && !r.done && r.date <= today);
// 확정 거래일력: KODEX200 행 날짜 중 마감 봉 규칙 통과만 (오래된 순)
export const tradingDaysOf = (kodexRows, today, closeAt) => (Array.isArray(kodexRows) ? kodexRows : []).map((r) => r.date).filter((d) => isFinalized(d, today, closeAt)).sort();
// 이미 채운 칸을 정규장 종가로 바로잡기(수집기와 scripts/rescore-regular.mjs 가 같이 씀). 저녁장 시작일(SC_EVENING_FROM) 뒤 날짜의 칸만 본다
//  옛 줄(px 없음)은 그런 칸을 전부 확인할 수 있을 때만 한꺼번에 고침(저녁·정규장 섞지 않음) → px "reg" + 달랐으면 was(고치기 전 값) · 하나라도 값이 없으면 숫자는 그대로 두고 unv
//  새 줄(px "reg")은 값이 있는 칸만 다시 맞춤(당일 저녁에 적은 값을 다음 run 에 한 번 더 확인)
export function scRegularize(row, rows, today, closeAt = null) {
  const r = Object.assign({}, row), hs = SC_HORIZONS.map((k) => "d" + k).filter((k) => r[k] && typeof r[k].close === "number");
  const cells = [...(typeof r.base === "number" ? [["base", r.date]] : []), ...hs.map((k) => [k, r[k].date])].filter(([, d]) => d >= SC_EVENING_FROM);
  if (!cells.length) return r;
  const at = new Map((Array.isArray(rows) ? rows : []).filter((x) => x && x.close > 0 && isFinalized(x.date, today, closeAt)).map((x) => [x.date, x.close]));
  const miss = cells.filter(([, d]) => !at.has(d)).map(([k]) => k);
  if (r.px !== "reg" && miss.length) { r.unv = "정규장 종가 확인 못 함: " + miss.join("·"); return r; }
  const was = {}, next = { base: r.base };
  for (const [k, d] of cells) { if (!at.has(d)) continue; const v = at.get(d); if (k === "base") next.base = v; else next[k] = v; }
  if (next.base !== r.base) was.base = r.base;
  for (const k of hs) { const c = next[k] ?? r[k].close, ret = round2((c / next.base - 1) * 100); if (c === r[k].close && ret === r[k].ret) continue; was[k] = { close: r[k].close, ret: r[k].ret, up: r[k].up }; r[k] = Object.assign({}, r[k], { close: c, ret, up: ret > 0 }); }
  r.base = next.base; r.px = "reg"; delete r.unv;
  if (Object.keys(was).length && !r.was) r.was = was;
  return r;
}
// 한 행 채우기: rows = 그 종목 regRows(오래된 순 · 정규장 종가) · days = 거래일력 · baselines = { date: 기준율 } · 봉은 마감 봉 규칙 통과만 쓴다
//  229: cums = { 평가일: { 고른 날: k일 누적 기준율 | null } } (cumBaselines) · D+2~4 칸은 bk "cum" 으로 만들고 그 값만 씀 (없으면 대기 · 평가일 값은 왔는데 고른 날이 없으면 「계산 불가」)
export function scFill(row, rows, days, baselines = {}, today, closeAt = null, cums = {}) {
  const r = scRegularize(row, rows, today, closeAt), xs = (Array.isArray(rows) ? rows : []).filter((x) => x && x.date && x.close > 0 && isFinalized(x.date, today, closeAt));
  const at = (d) => xs.find((x) => x.date === d), nk = [];
  const expired = addDays(r.date, SC_EXPIRE_DAYS) < today;
  if (r.unv) { if (expired && xs.length) r.done = true; return r; } // 옛 저녁 값을 아직 확인 못 한 줄 = 새 칸도 안 채움(섞지 않음) → 다음 run
  const b = at(r.date);
  if (!b && typeof r.base !== "number") { if (expired && xs.length) { r.done = true; r.miss = "선정일 봉 없음(기간 지남)"; } else if (isFinalized(r.date, today, closeAt)) r.nk = ["base"]; return r; }
  if (typeof r.base !== "number") { r.base = b.close; if (r.date >= SC_EVENING_FROM) r.px = "reg"; }
  delete r.nk;
  const i = days.indexOf(r.date);
  if (i < 0) { if (expired && days.length && xs.length) r.done = true; return r; } // 거래일력에 선정일이 없음(KODEX 못 받음) → 다음 run · 기간 지났으면 끝(계속 요청 안 함)
  let all = true;
  for (const k of SC_HORIZONS) {
    if (r["d" + k] && typeof r["d" + k].ret === "number") { if (k === 1) { if (typeof r.d1.bl !== "number" && typeof baselines[r.d1.date] === "number") r.d1.bl = baselines[r.d1.date]; } else r["d" + k] = scCumCell(r["d" + k], r.date, cums); continue; }
    const td = days[i + k]; if (!td) { all = false; continue; }
    const x = at(td); if (!x) { all = false; nk.push("d" + k); continue; }
    const ret = round2((x.close / r.base - 1) * 100);
    r["d" + k] = k === 1 ? { date: td, close: x.close, ret, up: ret > 0, bl: typeof baselines[td] === "number" ? baselines[td] : null } : scCumCell({ date: td, close: x.close, ret, up: ret > 0, bl: null, bk: "cum" }, r.date, cums);
    if (td >= SC_EVENING_FROM) r.px = "reg";
  }
  if (nk.length) r.nk = nk;
  const settled = all && (r.d4.date < today || (typeof closeAt === "string" && closeAt >= "24:00")); // 당일 저녁에 채운 마지막 칸은 다음 run 에서 한 번 더 확인한 뒤 끝냄
  if (settled || (expired && xs.length)) r.done = true;
  return r;
}
// 229: D+2~4 칸(bk "cum")에 k일 누적 기준율 넣기 · 평가일 값이 아직이면 그대로(대기) · 예전 칸(bk 없음)·이미 찬 칸·계산 불가 칸은 안 건드림
export function scCumCell(c, from, cums) {
  if (!c || c.bk !== "cum" || typeof c.bl === "number" || c.blna) return c;
  const t = cums && cums[c.date]; if (!t || typeof t !== "object") return c;
  const v = t[from]; return typeof v === "number" ? Object.assign({}, c, { bl: v }) : Object.assign({}, c, { bl: null, blna: "계산 불가" });
}
export const cumBaselines = (days) => Object.fromEntries((days || []).filter((d) => d && d.bpx === "reg" && d.cum && typeof d.cum === "object").map((d) => [d.date, d.cum]));
// 229: 예전 D+2~4 칸의 기준율은 「그 날 하루」 오른 비율이라 k일 누적 수익과 견줄 수 없음 → bl 은 bl1 로 옮겨 남기고(무손실) 「계산 불가」 · 한 번만(두 번 해도 같음) → 바꾼 칸 수
export function scCumFix(f) {
  let n = 0;
  f.rows = f.rows.map((r) => { let x = r; for (const k of SC_HORIZONS.slice(1)) { const c = r["d" + k]; if (!c || typeof c.ret !== "number" || c.bk === "cum" || c.blna) continue; const nc = Object.assign({}, c, { bl: null, blna: "계산 불가" }); if (typeof c.bl === "number") nc.bl1 = c.bl; x = Object.assign({}, x, { ["d" + k]: nc }); n++; } return x; });
  return n;
}
// 쓸 수 있는 기준율 = 저녁장 앞 날짜이거나 정규장으로 확정한 날(bpx "reg")만
export const regBaselines = (days) => Object.fromEntries((days || []).filter((d) => typeof d.baseline === "number" && (d.date < SC_EVENING_FROM || d.bpx === "reg")).map((d) => [d.date, d.baseline]));
// 하루 뒤 확정된 기준율을 그날 줄과 이미 채운 칸(끝난 줄도)의 빈 bl 에 넣음 · 이미 있는 값은 안 덮음 → 바뀐 줄 수
export function scSetBaseline(f, bl) {
  if (!bl || typeof bl.value !== "number") return 0; let n = 0;
  const cum = bl.cum && typeof bl.cum === "object" ? bl.cum : null; // 229: k일 누적(고른 날마다) — D+2~4 칸만 씀
  f.days = f.days.map((d) => (d.date === bl.date && d.bpx !== "reg" ? (n++, Object.assign({}, d, typeof d.baseline === "number" && d.eve === undefined ? { eve: d.baseline } : {}, { baseline: bl.value, bpx: "reg" }, cum ? { cum } : {})) : d));
  f.rows = f.rows.map((r) => { let x = r; const c1 = r.d1; if (c1 && c1.date === bl.date && typeof c1.bl !== "number") x = Object.assign({}, x, { d1: Object.assign({}, c1, { bl: bl.value }) });
    if (cum) for (const k of SC_HORIZONS.slice(1)) { const c = r["d" + k]; if (c && c.date === bl.date) { const nc = scCumCell(c, r.date, { [bl.date]: cum }); if (nc !== c) x = Object.assign({}, x, { ["d" + k]: nc }); } }
    if (x !== r) n++; return x; });
  return n;
}
// 마감 확정 run 한 번: ① 오늘 행 추가(a·b·c·s) + 오늘 기준율 ② 덜 찬 지난 행 채우기(KODEX 1회 + 종목마다 1회 · 시간 예산 안)
//  units = { a: themes, b: themes, c: themes, s: themes } (없는 방식은 건너뜀) · allThemes = 오늘 close.themes compact(기준율)
//  fixA = { 날짜: 그날 마지막 확정 선정(ldsLatestA) } — 예전에 같은 날 확정 두 벌이 섞인 지난 날을 정리(그 날짜 파일 close.market.leaders 로 · 9.29-99) · days[].a 에도 적어 둠
export function scFixDays(file, fixA = {}) {
  const f = scNorm(file); let fixed = 0;
  for (const [d, a] of Object.entries(fixA || {})) {
    if (!Array.isArray(a) || !a.length) continue; const i = f.days.findIndex((x) => x.date === d); if (i < 0 || Array.isArray(f.days[i].a)) continue;
    const before = f.rows.length, kept = ldsKeepA(f.rows, d, a); if (kept === f.rows) continue; // 맞는 행 0(또는 기준 없음) → 손대지 않고 days[].a 도 안 적음 → 다음 run 이 다시 정리 (게이트 [1826] 권고 ①)
    f.rows = kept; f.days[i] = Object.assign({}, f.days[i], { a }); fixed += before - f.rows.length;
  }
  return { file: f, fixed };
}
export async function collectScorecard({ fetchImpl = fetch, timeoutMs = 10000, get = null, date, closeAt, file = null, units = {}, allThemes = null, bl = null, fixA = null, budgetMs = SC_BUDGET_MS, conc = SC_CONC, gapMs = SC_GAP_MS, clock = () => Date.now(), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)) } = {}) {
  const g = get || ((u) => regGet(u, { fetchImpl, timeoutMs }));
  const t0 = clock(), deadline = t0 + budgetMs, errors = []; let requests = 0;
  if (!(typeof closeAt === "string" && closeAt >= SC_CLOSE_MIN)) return { file: scNorm(file), skipped: "close.at " + closeAt + " < " + SC_CLOSE_MIN + " — 마감 봉 규칙", added: 0, filled: 0, requests: 0, errors, ms: 0 };
  const rows = []; const n = {};
  for (const u of Object.keys(SC_UNITS)) if (units[u]) { const rs = scRowsFrom(date, u, units[u]); n[u] = rs.length; rows.push(...rs); }
  const fx = fixA ? scFixDays(file, fixA) : { file, fixed: 0 };
  const { file: f, added } = scMerge(fx.file, rows, Object.assign({ date, closeAt, ...(date < SC_EVENING_FROM ? { baseline: baselineOf(allThemes) } : { eve: baselineOf(allThemes) }) /* eve = 저녁 값(참고만 · 안 씀) · 정규장 기준율은 다음 거래일 run 이 bl 로 채움 */, n }, units.a ? { a: ldsLatestA(units.a) } : {}), { replace: ["a"] });
  const cumFixed = scCumFix(f); let filled = scSetBaseline(f, bl);
  const pending = scPending(f, date);
  if (pending.length) {
    let kodex = null;
    try { requests++; kodex = regRows(await g(scRegUrl(SC_KODEX))); } catch (e) { errors.push("KODEX200: " + (e.message || e)); }
    const days = tradingDaysOf(kodex, date, closeAt), baselines = regBaselines(f.days), cums = cumBaselines(f.days);
    if (days.length) {
      const codes = [...new Set(pending.map((r) => r.code))], bars = {};
      const left = await paced(codes, async (code) => { try { requests++; bars[code] = regRows(await g(scRegUrl(code))); } catch (e) { bars[code] = null; errors.push(code + ": " + (e.message || e)); } }, { conc, gapMs, deadline, clock, sleep });
      if (left.length) errors.push(`시간 예산 넘음: ${left.length}종목 다음 run 으로`);
      f.rows = f.rows.map((r) => { if (r.done || r.date > date || !bars[r.code]) return r; const x = scFill(r, bars[r.code], days, baselines, date, closeAt, cums); if (JSON.stringify(x) !== JSON.stringify(r)) filled++; return x; });
    }
  }
  return { file: f, added, filled, pending: pending.length, requests, errors, ms: clock() - t0, n, fixed: fx.fixed, cumFixed };
}
export function scText(res) {
  if (res.skipped) return "성적표 건너뜀: " + res.skipped;
  const n = res.n || {};
  return `성적표 ${Object.keys(n).map((u) => u + " " + n[u]).join(" · ") || "행 없음"} · 새 행 ${res.added}${res.fixed ? " · 지난 날 중복 정리 " + res.fixed + "행" : ""}${res.cumFixed ? " · 2~4일 뒤 기준 계산 불가 " + res.cumFixed + "칸" : ""} · 채움 ${res.filled}/${res.pending || 0} · 요청 ${res.requests}회${typeof res.ms === "number" ? " " + (res.ms / 1000).toFixed(1) + "초" : ""}${res.errors && res.errors.length ? " · 실패 " + res.errors.slice(0, 5).join(" / ") : ""}`;
}
