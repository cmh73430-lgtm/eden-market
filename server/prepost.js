// 프리·애프터 실시간 (티켓 203 · 9.29-203) — 따로 떨어진 페이지(prepost.html)가 읽는 auto/prepost.json 을 만든다
//  기존 애프터 수집(server/after.js · live-after.json)은 그대로 두고 그 저장이 끝난 「뒤」에 덧붙어 돈다 · 런타임 LLM 0 · 지어내기 0(없는 값 = null → 화면 「없음」)
//  등락 = 지금 값 ÷ 15:30 종가 − 1 (애프터 = 오늘 15:30 · 프리 = 전날 15:30) · 네이버 등락률(어제 종가 기준)은 안 씀 — 표본 40개 중 13개가 부호까지 달랐음(203\자료)
//  저녁 대금 = 지금 하루 누적 − 시작 때 누적(하루 1번 저장 · 첫 실행이 늦으면 저장 안 함 → 「하루 합계」)
//  거래소(KRX)와 넥스트레이드(NXT)는 끝까지 따로: 값·대금·잔량·순위를 합치지 않음 · 종합 점수·예측·매수 문구 없음
//  15:30 종가 원천 = ① 기존 수집이 이미 받은 분봉(추가 요청 0 · barsCap) ② 남은 종목 전부 야후 spark(한 번에 20종목 · 하루 1번 저장 · 9.29-203c) ③ 그래도 남은 10억↑만 price-snapshot(최대 30)
//  9.29-203c 실측(12-04 16:40): 네이버·다음의 일괄 목록·폴링·일봉은 16:00 뒤 「지금 값」이 시간외 값으로 바뀌어 15:30 종가가 아님 · KRX 정보시스템은 로그인 필요(LOGOUT)
//   야후 spark 1,138종목(57회) = 분봉 15:30 값과 1,085/1,085 같음 · 전날 종가도 네이버 기준값과 1,601/1,602 같음(다른 1개는 버림)
import { afterMove } from "./after.js";
import { GENERIC_RE } from "./surge.js"; // surge ↔ auto 순환이 있어 함수 안에서만 씀
import { KR_FEED_URL, krFeed, candArticles, dirConflict, isListTitle, KIND_DISC_URL, kindDiscBody, kindRows, discClass, discTitle } from "./brief.js";

export const PP_V = 1, PP_FILE = "prepost.json", PP_BASE_FILE = "prepost-base.json";
export const PP_BUDGET_MS = 25000, PP_CALL_MS = 5000, PP_GAP_MS = 200, PP_MAX_REQ = 80, PP_SNAP_MAX = 30, PP_FLOW_MAX = 10, PP_NEWS_MAX = 8; // 초당 5회 이하
export const PP_MIN_EOK = { after: 10, pre: 10 }; // 얇음 기준(억) · 「시험 중」 · 207: 프리 5 → 10(분석.md 4절)
export const PP_MOVE = 3, PP_TOP = 20, PP_MOVES = 10, PP_THEMES = 8, PP_THEME_MIN = 3, PP_AVG2 = 0.5, PP_SHARE = 0.5, PP_HOLD_MIN = 15, PP_STEPS = 2; // 전부 「시험 중」
export const PP_YH_N = 20, PP_YH_LEAVE_MS = 8000; // 야후 spark 한 번에 최대 20종목(21개↑ = 400 실측) · 남은 시간이 8초보다 적으면 더 안 부르고 다음 회차에 남은 것만
export const PP_YH_URL = (syms) => "https://query1.finance.yahoo.com/v8/finance/spark?symbols=" + syms.join(",") + "&range=1d&interval=1d";
export const PP_COVER = 0.7; // 15:30 종가 있는 종목이 이 비율보다 적으면 「계산 못 함」 · 시험 중
// 끄고 켜기: 자료 저장소의 auto/prepost-switch.json { "after": false, "pre": true } — 코드 수정·배포 없이 바꿈
//  파일 없음 = 애프터 켬 · 프리 끔 · 파일이 깨졌으면 둘 다 끔(fail 쪽이 안전)
export const PP_SWITCH_FILE = "prepost-switch.json";
export function ppOn(sw, mode) { if (sw === null || sw === undefined) return mode === "after"; if (typeof sw !== "object" || Array.isArray(sw)) return false; return mode === "after" ? sw.after === undefined || sw.after === true : mode === "pre" ? sw.pre === true : false; }
export const PP_BASE_UNTIL = { after: "16:05" }; // 프리는 시작 값 저장이 필요 없음 — 12-04 아침 실측: 07:55 에 NXT 누적이 빈칸 → 08:00 부터 0 에서 쌓임
export const PP_PRE_END = "08:50"; // 프리장 멈춤(08:52 표본의 거래 시각 = 08:50:00 · 08:52↔09:01 사이 602종목 중 526개 대금 그대로)
export const PP_POLL_URL = "https://polling.finance.naver.com/api/realtime/domestic/stock/005930";
export const PP_WINDOW = { after: ["16:00", "20:05"], pre: ["08:05", "08:55"] /* 08:01 은 순위가 뒤섞여 602 중 476만 · 값도 비는 중 */ };
const A_URL = "https://stock.naver.com/api/domestic/market/stock/", S_URL = "https://stock.naver.com/api/stockSecurity/";
export const PP_NXT_URL = (i) => A_URL + "ranking?exchangeType=nxt&index=" + i + "&size=100&listingType=tradingValueDesc";
export const PP_KRX_URL = A_URL + "default?tradeType=KRX&marketType=ALL&orderType=priceTop&startIdx=0&pageSize=1000";
export const PP_SNAP_URL = (c) => S_URL + "items/v2/domestic/" + c + "/price-snapshot";
export const PP_FLOW_URL = (c) => S_URL + "investor-trend/v2/domestic/" + c + "?exchangeType=all&size=1";
export const PP_MKT_URL = (m) => "https://m.stock.naver.com/api/index/" + m + "/integration";
// 9.29-203b: stock.naver.com/api/ 주소는 휴대폰(iPhone) 이름표면 307 → m.stock 으로 돌려보내져 404 (12-04 16:00 뒤 애프터 실측 「두 시장 다 못 받음」) → 이 주소만 PC 이름표 getter(desk = scorecard.regGet) · 나머지(polling·m.stock)는 기존 getter 그대로
export const PP_DESK_RE = /^https?:\/\/(stock\.naver\.com\/api\/|query1\.finance\.yahoo\.com\/)/; // 야후도 PC 이름표(9.29-203c)
export const ppGet = (mobileGet, deskGet) => (u) => (PP_DESK_RE.test(String(u)) ? deskGet(u) : mobileGet(u));

const num = (s) => { if (s === null || s === undefined || s === "") return null; const n = Number(String(s).replace(/,/g, "").replace(/^\+/, "")); return Number.isFinite(n) ? n : null; };
const pos = (s) => { const n = num(s); return n !== null && n > 0 ? n : null; };
const r2 = (x) => Number(x.toFixed(2)), r1 = (x) => Number(x.toFixed(1));
const eok = (won) => (typeof won === "number" ? r1(won / 1e8) : null);
const avg = (xs) => (xs.length ? r2(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
const mins = (hm) => Number(String(hm).slice(0, 2)) * 60 + Number(String(hm).slice(3, 5));
export const ppSlot5 = (hm) => (typeof hm === "string" && /^\d\d:\d\d/.test(hm) ? Math.floor((Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))) / 5) : null); // 207 5분 칸 번호(08:05~08:09 = 같은 칸)
export const ppWindow = (mode, hm) => !!PP_WINDOW[mode] && hm >= PP_WINDOW[mode][0] && hm <= PP_WINDOW[mode][1];
export const ppPct = (now, close) => (pos(now) && pos(close) ? r2((now / close - 1) * 100) : null);

// 기존 수집의 get 을 감싸 분봉 응답에서 15:30 종가만 주워 담음(응답은 그대로 돌려줌 · 요청 0 · 실패는 그대로 던짐)
export function barsCap(get, date) {
  const d8 = String(date).replace(/-/g, ""), closes = new Map();
  return { closes, get: async (u) => { const j = await get(u); try { const m = /\/chart\/domestic\/item\/([0-9A-Z]+)\/minute/.exec(u); if (m) { const a = afterMove(j, d8); if (a) closes.set(m[1], a.p0); } } catch (e) {} return j; } };
}

// 한 줄 = { c, n, now, won(하루 누적 원), bid, ask, bq, aq, base(네이버 기준값 = 지금 − 변동), halt, mg }
const side = (c, n, x) => (x && pos(x.currentPrice) ? { c: String(c), n: n || String(c), now: num(x.currentPrice), won: num(x.tradingValue), bid: pos(x.bidPrice), ask: pos(x.askPrice), ...(!pos(x.bidPrice) && !pos(x.askPrice) ? { bq: null, aq: null } : { bq: num(x.bidVolume), aq: num(x.askVolume) }) /* 사는 값·파는 값이 둘 다 비면 잔량 0 도 「못 받음」(08:01~08:10 실측) */, base: num(x.changePrice) === null ? null : num(x.currentPrice) - num(x.changePrice), ...(x.tradableStatusCode && x.tradableStatusCode !== "ok" ? { halt: 1 } : {}) } : null);
export function nxtRows(items) { const m = new Map(); for (const x of items || []) { const r = x && side(x.itemCode, x.itemName, x.nxt); if (r && !m.has(r.c)) m.set(r.c, x.marketType ? Object.assign(r, { mk: x.marketType }) : r); } return [...m.values()]; }
export function krxRows(list, ses = "AFTER_MARKET") {
  const m = new Map(); let other = 0;
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || !x.itemcode) continue;
    if (ses && x.tradingSessionType !== ses) { other++; continue; }
    const now = pos(x.nowPrice); if (!now || m.has(x.itemcode)) continue;
    const ch = num(x.prevChangePrice), mg = num(x.manageStatusGb);
    m.set(x.itemcode, { c: x.itemcode, n: x.itemname || x.itemcode, now, won: num(x.tradeAmount), bid: pos(x.askBuy), ask: pos(x.askSell), bq: num(x.totalBuyVolume), aq: num(x.totalSellVolume), base: ch === null ? null : now - ch, ...(x.tradeStopYn === "Y" || (x.tradableStatusCode && x.tradableStatusCode !== "ok") ? { halt: 1 } : {}), ...(mg ? { mg } : {}), ...(x.sosok === "0" ? { mk: "KOSPI" } : x.sosok === "1" ? { mk: "KOSDAQ" } : {}) });
  }
  return { rows: [...m.values()], other };
}
// 프리장이 맞는지: 폴링(삼성전자 NXT)의 장 이름·거래 시각. price-snapshot 의 시각은 07:55(장 전)·08:52(멈춘 뒤)에도 응답 시각이라 못 씀
export function preSession(j) { const x = j && j.datas && j.datas[0] && j.datas[0].overMarketPriceInfo; return { session: (x && x.tradingSessionType) || "", state: (x && x.overMarketStatus) || "", tradedAt: (x && x.localTradedAt) || null }; }
// 12-04 아침 시험(프리시험\*.json) 표본 한 개 → 프리 계산에 넣을 NXT 줄 (이름은 표본에 없어 names 로 받음)
export function fromPreSample(o, names = {}) {
  if (!o || !Array.isArray(o.rank) || !o.rankCols) return null;
  const cols = String(o.rankCols).split(","), at = (a, k) => a[cols.indexOf(k)], m = new Map();
  for (const x of o.rank) {
    const a = Array.isArray(x) ? x[2] : null; if (!a || m.has(x[0])) continue;
    const r = side(x[0], names[x[0]], { currentPrice: at(a, "now"), changePrice: at(a, "chg"), tradingValue: at(a, "val"), bidPrice: at(a, "bid"), askPrice: at(a, "ask"), bidVolume: at(a, "bidVol"), askVolume: at(a, "askVol") });
    if (r) m.set(r.c, r);
  }
  const end = String(o.end || "");
  return { date: end.slice(0, 10), at: end.slice(11, 16), slot: o.slot, rows: [...m.values()], total: num(o.rankTotal), ...preSession({ datas: [].concat((o.poll1 || []).filter((p) => p.c === "005930").map((p) => ({ overMarketPriceInfo: p.nxt && { tradingSessionType: p.nxt.ses, overMarketStatus: p.nxt.status, localTradedAt: p.nxt.t } }))) }), refused: (o.errors || []).some((e) => /거절|확인 화면/.test(e)) };
}

// 야후 spark 응답 → [[코드, 15:30 종가]] (9.29-203c) · 받는 조건 전부: 마지막 시각이 그날 15:30~15:59(한국 시각) · 값이 0보다 큰 정수 · 전날 종가가 네이버 기준값(지금 − 변동)과 같음
//  하나라도 어긋나면 그 종목은 안 씀(bad) → 「없음」 · 거래 정지 종목은 마지막 시각이 전날이라 자연히 빠짐
export const yhSym = (r) => (r.mk === "KOSPI" ? r.c + ".KS" : r.mk === "KOSDAQ" ? r.c + ".KQ" : null);
export function yhCloses(j, date, baseOf) {
  const got = []; let bad = 0;
  for (const [s, x] of Object.entries(j && typeof j === "object" && !Array.isArray(j) ? j : {})) {
    const c = String(s).split(".")[0], ts = x && Array.isArray(x.timestamp) ? x.timestamp[x.timestamp.length - 1] : null, v = x && Array.isArray(x.close) ? x.close[x.close.length - 1] : null;
    if (typeof ts !== "number" || !Number.isInteger(v) || v <= 0) { bad++; continue; }
    const k = new Date((ts + 9 * 3600) * 1000).toISOString(), hm = k.slice(11, 16), bs = baseOf(c);
    if (k.slice(0, 10) !== date || hm < "15:30" || hm > "15:59" || !bs.length || bs.some((b) => b !== x.chartPreviousClose)) { bad++; continue; }
    got.push([c, v]);
  }
  return { got, bad };
}

// 시작 값: 그날 첫 실행이 정해진 시각 안일 때만 저장 · 있으면 안 바꿈
export function baseStart(base, { mode, market, date, hm, rows }) {
  if (!PP_BASE_UNTIL[mode]) return { base, changed: false };
  const b = base && base[mode] && base[mode].date === date ? base[mode] : { date };
  if (b[market]) return { base, changed: false };
  if (hm > PP_BASE_UNTIL[mode] || !rows.length) return { base, changed: false };
  const won = {}; for (const r of rows) if (typeof r.won === "number") won[r.c] = r.won;
  return { base: Object.assign({}, base, { [mode]: Object.assign({}, b, { [market]: { at: hm, won } }) }), changed: true };
}
// 15:30 종가 저장(그날 것만 · 이미 있는 종목은 안 바꿈)
export function baseClose(base, date, entries) {
  const keep = base && base.close && base.close.date === date ? base.close.p : {}, p = Object.assign({}, keep); let n = 0;
  for (const [c, v] of entries) if (!p[c] && pos(v)) { p[c] = v; n++; }
  const same = base && base.close && base.close.date === date; // 같은 날의 다른 칸(yhAt)은 그대로 둠
  return n || !same ? { base: Object.assign({}, base, { close: Object.assign({}, same ? base.close : {}, { date, p }) }), changed: n > 0 } : { base, changed: false };
}

// 시장 하나 계산(순수) · start = base[mode][market] 또는 null · closes = { 코드: 15:30 종가 }
export function marketBlock({ market, mode, hm, ts, rows, start = null, closes = {}, map = null, prev = null, nxtCodes = null }) {
  const floor = PP_MIN_EOK[mode] * 1e8, basis = start ? "session" : "day", st0 = (prev && prev.st) || {}, st = {}, sameBasis = prev && prev.basis === basis;
  const all = rows.map((r) => {
    const s = start && start.zero ? 0 : start && typeof start.won[r.c] === "number" ? start.won[r.c] : null;
    let w = basis === "day" ? r.won : s === null || r.won === null ? null : r.won - s;
    if (typeof w === "number" && w < 0) w = null; // 누적이 줄면 앞뒤가 안 맞는 값 → 없음
    const pct = ppPct(r.now, closes[r.c]), p = st0[r.c], grew = p && typeof r.won === "number" && r.won > p[0];
    const steps = p ? p[1] + (grew ? 1 : 0) : 0;
    if (pct !== null && Math.abs(pct) >= 2 && typeof w === "number" && w >= floor * 0.3) st[r.c] = [r.won, steps];
    return { r, w, pct, steps, nobase: basis === "session" && s === null && typeof r.won === "number", stall: !!p && typeof r.won === "number" && r.won === p[0], thin: typeof w === "number" ? w < floor : null };
  });
  const out = (x) => ({ c: x.r.c, n: x.r.n, p: x.r.now, pct: x.pct, v: eok(x.w), bid: x.r.bid, ask: x.r.ask, sp: x.r.bid && x.r.ask && x.r.ask >= x.r.bid ? r2((x.r.ask / x.r.bid - 1) * 100) : null, bq: x.r.bq, aq: x.r.aq, ...(x.thin ? { thin: 1 } : {}), ...(x.r.halt ? { halt: 1 } : {}), ...(x.r.mg ? { mg: x.r.mg } : {}), ...(x.stall ? { stall: 1 } : {}), ...(market === "KRX" && nxtCodes && !nxtCodes.has(x.r.c) ? { only: 1 } : {}) });
  const live = all.filter((x) => typeof x.w === "number" && x.w > 0 && !x.r.halt), fat = live.filter((x) => x.w >= floor);
  const cvr = (xs) => { const n = xs.filter((x) => x.pct !== null).length; return { n, of: xs.length, ok: !xs.length || n >= xs.length * PP_COVER }; };
  const cov = cvr(fat), covA = cvr(live); // 순위·테마 = 하한 넘은 종목 중 종가 있는 수 · 오름/내림 = 거래된 종목 중 종가 있는 수
  // 시작 값을 잡은 뒤 새로 들어온 종목: 저녁 몫을 모름 → 순위에서 빼되 하루 합계로 따로 보임(말없이 빠짐 0)
  const fr = all.filter((x) => x.nobase), fresh = { n: fr.length, list: fr.filter((x) => !x.r.halt && x.r.won >= floor).sort((a, b) => b.r.won - a.r.won).slice(0, PP_TOP).map((x) => Object.assign(out(x), { v: eok(x.r.won) })) };
  fresh.big = fr.filter((x) => !x.r.halt && x.r.won >= floor).length;
  const value = live.slice().sort((a, b) => b.w - a.w).slice(0, PP_TOP).map(out);
  const big = (cov.ok ? fat : []).filter((x) => x.pct !== null && Math.abs(x.pct) >= PP_MOVE), sure = big.filter((x) => x.steps >= PP_STEPS); // 한 건짜리 급등 막기: 대금이 두 회차↑ 늘어난 종목만
  const up = sure.filter((x) => x.pct > 0).sort((a, b) => b.pct - a.pct || b.w - a.w).slice(0, PP_MOVES).map(out), down = sure.filter((x) => x.pct < 0).sort((a, b) => a.pct - b.pct || b.w - a.w).slice(0, PP_MOVES).map(out);
  // 주도 테마: 거래 붙은 종목 3개↑ · 1등 빼도 +0.5%↑ · 한 종목이 대금 절반 미만 (시험 중)
  const by = new Map((cov.ok ? fat : []).filter((x) => x.pct !== null).map((x) => [x.r.c, x])), cand = [];
  for (const t of (map && Array.isArray(map.themes) ? map.themes : [])) {
    if (!t || !t.name || GENERIC_RE.test(t.name)) continue;
    const xs = [...new Set((t.codes || []).map(String))].map((c) => by.get(c)).filter(Boolean); if (xs.length < PP_THEME_MIN) continue;
    const s = xs.slice().sort((a, b) => b.pct - a.pct), a1 = avg(s.map((x) => x.pct)), a2 = avg(s.slice(1).map((x) => x.pct)), w = xs.reduce((q, x) => q + x.w, 0);
    if (!(a1 > 0) || a2 < PP_AVG2 || Math.max(...xs.map((x) => x.w)) >= w * PP_SHARE) continue;
    const ld = xs.filter((x) => x.pct >= a1).sort((a, b) => b.w - a.w)[0]; // 대장 = 테마 평균 이상 오른 종목 중 대금 1위
    cand.push({ name: t.name, avg: a1, avg2: a2, n: xs.length, w, codes: xs.map((x) => x.r.c), ld });
  }
  cand.sort((a, b) => b.avg - a.avg || b.w - a.w);
  const pick = [];
  for (const t of cand) { const same = pick.find((p) => { const k = t.codes.filter((c) => p.codes.includes(c)).length; return k >= Math.ceil(Math.min(p.codes.length, t.codes.length) / 2); }); if (same) { if (same.alias.length < 3) same.alias.push(t.name); } else if (pick.length < PP_THEMES) pick.push(Object.assign(t, { alias: [] })); }
  const p1 = prev && prev.themes && prev.themes[0], cont = p1 && pick[0] && p1.name === pick[0].name && mins(hm) - mins(prev.at) <= PP_HOLD_MIN && mins(hm) >= mins(prev.at);
  const themes = pick.map((t, i) => ({ name: t.name, alias: t.alias, avg: t.avg, avg2: t.avg2, n: t.n, v: eok(t.w), lead: out(t.ld), ...(i === 0 ? { since: cont && p1.since ? p1.since : hm } : {}) }));
  const leads = [], seenC = new Set(); for (const t of themes) if (!seenC.has(t.lead.c)) { seenC.add(t.lead.c); leads.push(Object.assign({ theme: t.name }, t.lead)); }
  const diff = (k, xs, key) => { if (!prev || !Array.isArray(prev[k])) return null; const a = prev[k].map(key), b = xs.map(key); return { in: b.filter((x) => !a.includes(x)), out: a.filter((x) => !b.includes(x)) }; };
  const nm = (x) => x.name || x.n;
  return { market, at: hm, ts, basis, startAt: start ? start.at : null, floor: PP_MIN_EOK[mode], count: rows.length, noClose: all.filter((x) => x.pct === null && x.w > 0).length, active: live.length, cov, covA, fresh, rise: covA.ok ? live.filter((x) => x.pct > 0).length : null, fall: covA.ok ? live.filter((x) => x.pct < 0).length : null, wait: big.length - sure.length,
    themes, leads, value, up, down, halts: all.filter((x) => x.r.halt).slice(0, 10).map((x) => ({ c: x.r.c, n: x.r.n })),
    diff: sameBasis && cov.ok && !(prev.cov && !prev.cov.ok) ? { at: prev.at, themes: diff("themes", themes, nm), value: diff("value", value, nm), up: diff("up", up, nm) } : null, st };
}
const flowOf = (j) => { const x = j && Array.isArray(j.items) ? j.items[0] : null; if (!x || !x.localTradedAt) return null; const f = (m) => (m ? { f: num(m.foreignNetVolume), i: num(m.organizationNetVolume) } : null); return { d: String(x.localTradedAt).slice(0, 10), KRX: f(x.krx), NXT: f(x.nxt) }; };
const mktOf = (j) => { const d = j && j.dealTrendInfo, p = j && j.programTrendInfo; return d || p ? { date: (d && d.bizdate) || (p && p.bizdate) || null, f: num(d && d.foreignValue), i: num(d && d.institutionalValue), prog: num(p && p.indexTotalReal), arb: num(p && p.indexDifferenceReal), non: num(p && p.indexBiDifferenceReal) } : null; };

// 전체 수집. get/post 주입 · 반환 { ok, file, base, baseChanged, reason, requests, ms }
//  ok=false → 부르는 쪽은 아무것도 저장 안 함(옛 파일 유지) · 거절(403·429 등)이면 그 자리에서 멈추고 저장 안 함
//  한 시장만 실패 → 그 시장은 같은 날 앞 값 그대로(kept · 앞 값의 시각) · 둘 다 실패 → ok=false
export async function collectPrePost({ mode = "after", get, post = null, date, hm, prevDay = null, map = null, prevFile = null, base = null, closes = null, clock = () => Date.now(), now = Date.now(), budgetMs = PP_BUDGET_MS, gapMs = PP_GAP_MS, callMs = PP_CALL_MS, maxReq = PP_MAX_REQ, scan = true, dupSlot = !process.argv.includes("--force"), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const t0 = clock(), end = t0 + budgetMs, errors = []; let n = 0, refused = "", cut = "";
  const call = async (tag, u, fn = get, gap = gapMs, soft = false) => { // soft = 거절(401·403·429)이어도 실행 전체를 멈추지 않음(야후 · 9.29-203c)
    if (refused || cut) return null;
    if (n >= maxReq) { cut = cut || "요청 상한"; return null; }
    if (n && gap) await sleep(gap);
    const left = end - clock(); if (left <= 0) { cut = cut || "시간 상한"; return null; }
    n++; let tm;
    try { return await Promise.race([fn(u), new Promise((_, no) => { tm = setTimeout(() => no(new Error("시간 넘김")), Math.min(callMs, left)); })]); }
    catch (e) { const m = String((e && e.message) || e).slice(0, 60); errors.push(tag + ": " + m); if (!soft && /HTTP (401|403|418|429)/.test(m)) refused = tag + " " + m; return null; }
    finally { clearTimeout(tm); }
  };
  const bad = (reason) => ({ ok: false, reason, refused, file: null, base, baseChanged: false, requests: n, ms: clock() - t0, errors });
  if (!PP_WINDOW[mode]) return bad("모르는 종류 " + mode);
  const pm = prevFile && prevFile[mode] && prevFile[mode].date === date ? prevFile[mode] : null;
  /* 207 같은 5분 칸 중복 0: prevFile = 수집기가 방금(저장 직전 단계) 읽은 최신 파일(워크플로 checkout 판 아님 · collect-pre 묶음은 한 번에 하나) · 같은 날 같은 5분 칸이면 요청 0·저장 0 · --force 면 안 막음 */
  if (mode === "pre" && dupSlot && pm && ppSlot5(pm.at) !== null && ppSlot5(pm.at) === ppSlot5(hm)) return bad("같은 5분 칸 이미 저장됨(" + pm.at + ") — 건너뜀");
  // 오늘 값인지 먼저(순위 주소에는 날짜가 없음): 애프터 = 시장 요약의 대표 종목 거래 시각 · 프리 = 삼성전자 NXT 거래 시각
  const market = {}; let tradedAt = null, ses = null;
  if (mode === "after") { const k = await call("시장 코스피", PP_MKT_URL("KOSPI")); market.KOSPI = mktOf(k); tradedAt = k && Array.isArray(k.enrollStocks) && k.enrollStocks[0] ? k.enrollStocks[0].localTradedAt : null; market.KOSDAQ = mktOf(await call("시장 코스닥", PP_MKT_URL("KOSDAQ"))); }
  else { ses = preSession(await call("장 이름", PP_POLL_URL)); tradedAt = ses.tradedAt; }
  if (refused) return bad("거절 — 멈춤 (" + refused + ")");
  if (String(tradedAt || "").slice(0, 10) !== date) return bad("거래 시각이 오늘 것이 아님(" + (tradedAt || "없음") + ")");
  if (mode === "pre" && ses.session !== "PRE_MARKET") return bad("프리장 아님(" + (ses.session || ses.state || "장 이름 없음") + ")");
  const items = []; let nOk = false, total = null;
  for (let i = 0; i < 8; i++) { const j = await call("NXT " + i, PP_NXT_URL(i)); if (!j || !Array.isArray(j.items)) break; items.push(...j.items); if (total === null) total = num(j.totalCount); if (!j.hasNext) { nOk = true; break; } }
  const nr = nxtRows(items); if (nOk && (!nr.length || (total && nr.length < total * 0.95))) { nOk = false; errors.push("NXT " + nr.length + "/" + total); }
  let kr = { rows: [], other: 0 }, kOk = false;
  if (mode === "after" && !refused) { const j = await call("KRX", PP_KRX_URL); kr = krxRows(j); kOk = kr.rows.length >= 500; if (Array.isArray(j) && !kOk) errors.push("KRX 저녁 값 " + kr.rows.length + " · 다른 장 " + kr.other); }
  if (refused) return bad("거절 — 멈춤 (" + refused + ")");
  if (!nOk && !kOk) return bad((mode === "pre" ? "NXT 순위를 다 못 받음(" + nr.length + "/" + total + ")" : "두 시장 다 못 받음") + (cut ? " · " + cut : ""));
  const nowHm = hm, ts = now, set = nOk ? new Set(nr.map((r) => r.c)) : null;
  let b = base || {}, ch = false; const upd = (x) => { b = x.base; ch = ch || x.changed; };
  /* 프리 끝 = 장 이름이 아니라 거래 시각(08:52 에도 이름은 열림 · 시각만 08:50:00 고정) · 끝난 뒤 잔량은 다른 값이 섞여(08:48→08:52 598종목 바뀜) 안 씀 */
  const ended = mode === "pre" && String(tradedAt).slice(11, 16) >= PP_PRE_END;
  if (ended) for (const r of nr) Object.assign(r, { bq: null, aq: null, bid: null, ask: null });
  if (nOk) upd(baseStart(b, { mode, market: "NXT", date, hm: nowHm, rows: nr }));
  if (kOk) upd(baseStart(b, { mode, market: "KRX", date, hm: nowHm, rows: kr.rows }));
  const start = (m) => mode === "pre" ? { at: "08:00", zero: true } : (b[mode] && b[mode].date === date && b[mode][m]) || null;
  // 15:30 종가
  let cl = {}, closeSrc = "", light = false; const cst = { yh: 0, yhReq: 0, yhBad: 0, snap: 0 };
  if (mode === "after") {
    if (closes && closes.size) upd(baseClose(b, date, closes));
    cl = b.close && b.close.date === date ? b.close.p : {};
    // ② 야후 spark: 아직 종가 없는 모든 종목(두 시장) · 20종목씩 · 0.2초마다 하나씩 띄움(초당 5회 이하 · 답을 안 기다림)
    //  그날 상태 = base.close: yhAt(한 바퀴 다 받음) · yhStop(야후 오류 — 거절 포함 — 한 번이면 그날 야후 끝 · 네이버 쪽은 계속 저장) · yhZero(받은 값 0 회차 수 · 2번째면 그날 끝)
    const bases = new Map(), syms = new Map(), c0 = b.close && b.close.date === date ? b.close : null;
    for (const r of [...(nOk ? nr : []), ...(kOk ? kr.rows : [])]) { if (pos(r.base)) bases.set(r.c, [...(bases.get(r.c) || []), r.base]); else if (!bases.has(r.c)) bases.set(r.c, []); const s = yhSym(r); if (s && !cl[r.c] && !syms.has(r.c)) syms.set(r.c, s); }
    const list = c0 && (c0.yhAt || c0.yhStop) ? [] : [...syms.values()], jobs = []; let fail = "", i = 0;
    for (i = 0; i < list.length && !refused && !cut && !fail; i += PP_YH_N) {
      if (n && gapMs) await sleep(gapMs);
      if (end - clock() < PP_YH_LEAVE_MS) break;
      const e0 = errors.length;
      jobs.push(call("야후 " + i / PP_YH_N, PP_YH_URL(list.slice(i, i + PP_YH_N)), get, 0, true).then((j) => { if (!j) { if (!cut) fail = fail || String(errors[e0] || errors[errors.length - 1] || "응답 없음").slice(0, 60); return []; } const y = yhCloses(j, date, (c) => bases.get(c) || []); cst.yhBad += y.bad; return y.got; }));
      if (i === 0 && (await jobs[0], fail)) { i += PP_YH_N; break; } // 첫 번째는 답을 보고 나서(막혔으면 나머지 안 부름)
    }
    const yg = (await Promise.all(jobs)).flat(); cst.yhReq = jobs.length; cst.yh = yg.length;
    light = yg.length > 0; // 야후로 종가를 실제로 받은 회차만 수급·뉴스·공시를 새로 안 부름(앞 값) · 실패·0개면 평소대로
    if (refused) return bad("거절 — 멈춤 (" + refused + ")");
    if (yg.length) upd(baseClose(b, date, yg));
    const mark = (o) => { const c1 = b.close && b.close.date === date ? b.close : { date, p: {} }; b = Object.assign({}, b, { close: Object.assign({}, c1, o) }); ch = true; };
    if (jobs.length && fail) { mark({ yhStop: { at: nowHm, why: fail } }); cst.stop = fail; } // 오류 한 번 = 그날 야후 끝
    else if (jobs.length && !yg.length && !cut) { const z = ((c0 && c0.yhZero) || 0) + 1; mark(z >= 2 ? { yhZero: z, yhStop: { at: nowHm, why: "받은 값 0 두 번" } } : { yhZero: z }); if (z >= 2) cst.stop = "받은 값 0 두 번"; } // 0개 = yhAt 안 찍음 · 그날 한 번만 다시
    else if (list.length && i >= list.length && !cut) mark({ yhAt: nowHm });
    cl = b.close && b.close.date === date ? b.close.p : {};
    const worth = (r, m) => { const s = start(m); return s && typeof s.won[r.c] === "number" ? r.won - s.won[r.c] : r.won; }, need = new Map();
    for (const [m, rows] of [["NXT", nr], ["KRX", kr.rows]]) for (const r of rows) { const w = worth(r, m); if (!cl[r.c] && w >= PP_MIN_EOK.after * 1e8) need.set(r.c, Math.max(need.get(r.c) || 0, w)); }
    const got = [];
    for (const [c] of [...need].sort((x, y) => y[1] - x[1]).slice(0, PP_SNAP_MAX)) { const j = await call("종가 " + c, PP_SNAP_URL(c)); if (refused || cut) break; const k = j && j.krx; if (k && String(k.localTradedAt || "").slice(0, 10) === date && pos(k.regularMarketClosingPrice)) got.push([c, num(k.regularMarketClosingPrice)]); }
    cst.snap = got.length;
    if (refused) return bad("거절 — 멈춤 (" + refused + ")");
    if (got.length) upd(baseClose(b, date, got)); cl = b.close && b.close.date === date ? b.close.p : {};
    closeSrc = date + " 15:30 종가";
    const all = new Set([...(nOk ? nr : []), ...(kOk ? kr.rows : [])].map((r) => r.c)); cst.n = [...all].filter((c) => cl[c]).length; cst.of = all.size;
  } else {
    /* 실측 12-04: 지금 값 − 변동 = 전날 15:30 종가 78/78 (08:05·08:20·08:52). 저장해 둔 종가와 다르면(권리락 등) 그 종목은 「없음」 */
    const kept = b.close && prevDay && b.close.date === prevDay ? b.close.p : {}; let diffN = 0;
    for (const r of nr) { if (!pos(r.base)) continue; if (kept[r.c] && kept[r.c] !== r.base) { diffN++; continue; } cl[r.c] = r.base; }
    closeSrc = (prevDay || "전날") + " 15:30 종가(네이버 기준값)" + (diffN ? " · 저장한 종가와 달라 뺀 종목 " + diffN + "개" : "");
  }
  const blk = (m, ok, rows) => (ok ? marketBlock({ market: m, mode, hm: nowHm, ts, rows, start: start(m), closes: cl, map, prev: pm && pm.markets ? pm.markets[m] : null, nxtCodes: set }) : pm && pm.markets && pm.markets[m] ? Object.assign({}, pm.markets[m], { kept: true }) : null);
  const markets = { NXT: blk("NXT", nOk, nr), ...(mode === "after" ? { KRX: blk("KRX", kOk, kr.rows) } : {}) };
  // 확정 외국인·기관(가장 최근 날짜) · 하루 안에 30분마다만 다시
  const ms = Object.values(markets).filter(Boolean), pick = (f, k) => { const o = []; for (let i = 0; i < 40 && o.length < k; i++) for (const m of ms) { const x = f(m)[i]; if (x && !o.some((y) => y.c === x.c) && o.length < k) o.push(x); } return o; };
  const f0 = (pm && pm.flow) || {}, flow = {};
  for (const x of pick((m) => [...m.leads, ...m.value], PP_FLOW_MAX)) { const old = f0[x.c]; if (old && (light || old.d === date || ts - old.ts < 30 * 60000)) { flow[x.c] = old; continue; } if (light) continue; const v = flowOf(await call("수급 " + x.c, PP_FLOW_URL(x.c))); if (v) flow[x.c] = Object.assign({ n: x.n, ts }, v); else if (old) flow[x.c] = old; if (refused) break; }
  // 움직인 이유: 공시(거래소 1번) + 종목 뉴스 제목 · 15분마다(scan) · 방향 반대·나열 기사 버림(아침 브리핑과 같은 거르개)
  const movers = pick((m) => [...m.up, ...m.down, ...m.leads], PP_NEWS_MAX), why = {}, w0 = (pm && pm.why) || {}, d8 = date.replace(/-/g, ""), from = mode === "after" ? d8 + "1530" : (prevDay || date).replace(/-/g, "") + "1530";
  let disc = (pm && pm.disc) || null;
  if (scan && !light && post && movers.length && !refused && mode === "after") { const h = await call("공시", KIND_DISC_URL, (u) => post(u, kindDiscBody(d8))); if (h) disc = { at: nowHm, rows: kindRows(h, d8).filter((r) => r.dt >= from && discClass(r.t)).map((r) => ({ dt: r.dt, co: r.co, t: discTitle(r.t) })).slice(0, 120) }; }
  for (const x of movers) {
    const old = w0[x.c], d = disc && disc.rows.find((r) => r.co === x.n);
    if (d) { why[x.c] = { n: x.n, t: d.t, dt: d.dt, src: "공시" }; continue; }
    if (old && !(scan && !old.t) && old.ok) { why[x.c] = old; continue; }
    if (!scan || light || refused) { if (old) why[x.c] = old; continue; }
    const j = await call("뉴스 " + x.c, KR_FEED_URL(x.c)); if (!j) { if (old) why[x.c] = old; continue; }
    const a = candArticles(krFeed(j), x.n).filter((y) => y.dt.slice(0, 12) >= from && y.t.includes(x.n) && !isListTitle(y.t) && !dirConflict(y.t, x.pct))[0];
    why[x.c] = a ? { n: x.n, t: a.t.slice(0, 60), dt: a.dt.slice(0, 12), src: a.o || "뉴스", ok: 1 } : { n: x.n, t: null, ok: 1 };
  }
  if (refused) return bad("거절 — 멈춤 (" + refused + ")");
  const rec = { date, at: nowHm, ts, tradedAt, closeSrc, ...(mode === "after" ? { closeN: cst } : {}), trial: mode === "pre", ...(ended ? { ended: PP_PRE_END } : {}), markets, market, flow, why, disc, ...(cut ? { cut } : {}), requests: n, ms: clock() - t0, errors: errors.slice(0, 8) };
  return { ok: true, reason: "", file: Object.assign({}, prevFile && prevFile.v === PP_V ? prevFile : {}, { v: PP_V, kind: "prepost", [mode]: rec }), base: Object.assign({ v: PP_V }, b), baseChanged: ch, requests: n, ms: clock() - t0, errors };
}
export function ppText(r) {
  if (!r) return "프리·애프터 없음";
  if (!r.ok) return `프리·애프터 저장 안 함(옛 파일 유지): ${r.reason} · 요청 ${r.requests} · ${(r.ms / 1000).toFixed(1)}초`;
  const x = r.file.after && r.file.after.ts >= ((r.file.pre && r.file.pre.ts) || 0) ? r.file.after : r.file.pre;
  return "프리·애프터 " + x.at + " · " + Object.values(x.markets).filter(Boolean).map((m) => `${m.market}${m.kept ? "(앞 값 " + m.at + ")" : ""} ${m.count}종목 · 거래 ${m.active} · 종가 없음 ${m.noClose} · 테마 ${m.themes.map((t) => t.name).slice(0, 3).join("/") || "없음"} · 급등 ${m.up.length} 급락 ${m.down.length}`).join(" | ") + (x.closeN ? ` · 15:30 종가 ${x.closeN.n}/${x.closeN.of}종목(이번에 야후 ${x.closeN.yh} · 요청 ${x.closeN.yhReq} · 버림 ${x.closeN.yhBad} · 낱개 ${x.closeN.snap}${x.closeN.stop ? " · 야후 그날 멈춤: " + x.closeN.stop : ""})` : "") + ` · 요청 ${r.requests} · ${(r.ms / 1000).toFixed(1)}초${r.errors.length ? " · 오류 " + r.errors.slice(0, 2).join(" / ") : ""}`;
}
