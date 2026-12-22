// 234-2 「새 B」(④ D칸) — 계산만(네트워크 0 · 순수 함수 · 실행 중 LLM 0 · 주문 0). 받는 쪽 = scripts/pick-leaders.mjs(5분 회차 · picks.json rankB2) · 화면 = standalone/app.js paintColB2
// 디렉터 정의(원장 [4113]): 실시간 거래대금 상위 50 → 같은 테마 종목이 제일 많은 3테마 → 그 3테마를 상한가 수 → 상한가 근접 수 → (동점) 거래대금 순으로 1~3위
//   그 3테마 종목마다 확인: 거래대금(시장 대비 %) · 호가 두꺼움 · +3%↑ 3일 연속 이미 난 것 뺌 · 전고점·신고가·매물대·저항까지 6%↑ 여유 · 20일선 위 6%↑ · 정배열 · 수급(외인·기관)
// 전문가 결정: 대형주(코스피+코스닥 시총 위 30)·묶음 테마(밸류업·지주사·대표주·S7 등) 뺌 · 오른 종목만 셈 · 매물대 = 일봉 거래량을 가격대(칸)별로 더한 근사
//   자료 없는 값 = null(「확인 필요」 · 지어내지 않음)
import { PB, resistanceOf, alignedOf } from "./picker-b.js";

export const B2 = {
  TOP_N: 50,            // 거래대금 상위 50(대형주 포함 순위 · 뺀 뒤 다시 채우지 않음)
  BIG_N: 30,            // 대형주 = 코스피+코스닥 시총 위 30
  THEMES: 3, MIN_N: 2,  // 같은 테마 종목 2개↑인 테마만
  UPPER_RATE: PB.LIMIT_RATE, // 상한가 = +29.5%↑(검색기 B 「끼」와 같은 기준)
  FOLLOW_RATE: 15,      // 상한가 근접 = +15%↑(234-6 용어 통일: 디렉터 말 「근접」 · 예전 「따라가는」)(상한가 뺌 · 검색기 B 상승률 기준과 같은 값)
  STREAK_RATE: 3, STREAK_DAYS: 3, // +3%↑ 가 3거래일(오늘 포함) 이어졌으면 뺌
  GAP: 6,               // 위 전고점·신고가·매물대·저항까지 여유 6%↑
  MA_N: 20, MA_GAP: 6,  // 20일선 위 6%↑
  VP_LOOKBACK: 250, VP_BINS: 20, VP_HEAVY: 2, // 매물대 = 최근 250봉 거래량을 20칸 가격대에 (고+저+종)/3 로 더함 · 평균 칸의 2배↑ = 매물대
  GENERIC: /지주사|밸류업|대표주|신규상장|^S7/,
  // 게이트 r1(코딩전문가 결정): 거르기 스위치 = MUST(필수 · 하나라도 × = 「뺌(이유)」 줄로) · 비우면 표시만 방식 · BONUS = 가점(0~2) · 거래대금 「적합」 = 기준 수치 없음 → 표시만(시장의 %)
  MUST: ["ob", "streak3", "gap6", "flow"],
  BONUS: ["ma6", "aligned"],
  // 234-5 안2 「대금 적음」 = 같은 테마(위 50 안 · 뺌 포함 전 종목) 거래대금 중간값 × THIN 미만 · 근거 = work/증거_t234/5/D정렬_비교.md(실자료 분포)
  THIN: 0.5,
};
// 234-5 [4122][4124] 디렉터 「거래대금이 실리면서 종목이 상승하는 게 우선」 + 「두 개를 비교 후 내가 고를게」: D칸 종목 정렬 스위치(이 값 하나)
//   1 = 안1(지금 · 기본): 목록 = 등락률 → 대금 · ★대장 = 필수 전부 ○ 중 등락률 → 가점 → 대금
//   2 = 안2: 「대금 적음」 종목 = 뒤로 · ★ 불가 · 목록·★대장 = 대금 → 등락률 → 가점 · 테마 3개 고르기(상한가·근접 수)는 두 안 같음
export const B2_SORT = 1;
export const B2_SORT_TXT = { 1: "", 2: "거래대금 실린 상승 우선" };
// 대금 적음 기준값(억) = 값 있는 대금 중간값 × THIN · 값 2개 미만 = null(판정 안 함)
export function b2ThinCut(amts) {
  const v = (Array.isArray(amts) ? amts : []).filter((x) => isN(x) && x > 0).sort((a, b) => a - b);
  if (v.length < 2) return null;
  const m = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  return r1(m * B2.THIN);
}
// 정렬(두 안) · ss = b2Stock 결과(필수 × 뺀 것) · 돌려줌 { stocks(순서), lead(★ 또는 null) } · 안2 는 s.thin 을 미리 붙여 둠
const byRate = (a, b) => (b.rate ?? -1e9) - (a.rate ?? -1e9), byAmt = (a, b) => (b.amt ?? -1) - (a.amt ?? -1);
// 234-6 감점(shared/stock-items.js SI.PEN · 밀림·윗꼬리 1 · 외국계 매도 우위 1) = ★ 고르기에만(감점 적은 종목 먼저) · 목록 순서 무변 · s.pen 없음 = 0
const byPen = (a, b) => (a.pen || 0) - (b.pen || 0);
export function b2Order(ss, mode = B2_SORT) {
  const xs = (Array.isArray(ss) ? ss : []).slice();
  if (mode === 2) {
    const ord = (a, b) => (a.thin ? 1 : 0) - (b.thin ? 1 : 0) || byAmt(a, b) || byRate(a, b) || b.bonus - a.bonus;
    const stocks = xs.sort(ord);
    return { stocks, lead: stocks.filter((s) => s.pass && !s.thin).sort((a, b) => byPen(a, b) || ord(a, b))[0] || null };
  }
  const stocks = xs.sort((a, b) => byRate(a, b) || (b.amt ?? 0) - (a.amt ?? 0));
  return { stocks, lead: stocks.filter((s) => s.pass).sort((a, b) => byPen(a, b) || byRate(a, b) || b.bonus - a.bonus || (b.amt ?? 0) - (a.amt ?? 0))[0] || null };
}
export const B2_DEF = "대금 위 50(대형주 시총 위 30·묶음 테마 뺌 · 오른 종목만) → 같은 테마 많은 3테마 → 상한가(+29.5%↑) 수 → 상한가 근접(+15%↑) 수 → 대금 순";
export const B2_FLAGS = [["ob", "호가 두꺼움"], ["streak3", "+3% 3일 연속 아님"], ["gap6", "위 저항 6%↑"], ["ma6", "20일선 위 6%↑"], ["aligned", "정배열"], ["flow", "수급 +"]];
export const B2_FAIL = { ob: "호가 얇음", streak3: "+3% 3일 연속", gap6: "위 저항 6% 안 됨", flow: "수급 −", ma6: "20일선 위 6% 안 됨", aligned: "정배열 아님" };
// 조건 통과 = true · 아님 = false · 자료 없음 = null (streak3 만 뜻이 반대라 여기서 맞춤)
export const b2Ok = (flags, k) => { const v = flags ? flags[k] : null; return v === null || v === undefined ? null : k === "streak3" ? v === false : v === true; };

const isN = (x) => typeof x === "number" && Number.isFinite(x);
const r1 = (x) => (isN(x) ? Math.round(x * 10) / 10 : null);
const okBar = (b) => Array.isArray(b) && typeof b[0] === "string" && b[4] > 0;
const sortBars = (bars) => (Array.isArray(bars) ? bars : []).filter(okBar).slice().sort((a, b) => (a[0] < b[0] ? -1 : 1));

// 거래대금 상위 줄 맞추기: [code, rate, 억] 배열(live.json rankN.raw.v) 또는 { code, name, rate, value(억) }
export function b2Rows(top, names = {}) {
  const xs = (Array.isArray(top) ? top : []).map((x) => (Array.isArray(x) ? { code: String(x[0]), rate: x[1], value: x[2] } : x && x.code ? { code: String(x.code), name: x.name, rate: x.rate, value: x.value, price: x.price } : null)).filter((x) => x && x.code);
  return xs.map((x) => ({ ...x, name: x.name || names[x.code] || x.code, rate: isN(x.rate) ? x.rate : null, value: isN(x.value) ? x.value : null }))
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1)).slice(0, B2.TOP_N);
}
// 시총 위 30 = 보통주(코드 끝 0) 30개로 셈 · caps = { code: 시총(억) } (코스피+코스닥 섞어 큰 순) · 우선주는 b2IsBig 이 같은 회사(코드 앞 5자리 · theme-use.js tuAlone 과 같은 규칙)로 같이 뺌
export function b2Big(caps, n = B2.BIG_N) { return new Set(Object.entries(caps || {}).filter(([c, v]) => isN(v) && v > 0 && /0$/.test(String(c))).sort((a, b) => b[1] - a[1]).slice(0, n).map(([c]) => c)); }
export function b2IsBig(big, code) { const S = big instanceof Set ? big : new Set(big || []), c = String(code); if (S.has(c)) return true; for (const x of S) if (String(x).slice(0, 5) === c.slice(0, 5)) return true; return false; }

// 1단계(요청 없이): 50 → 뺄 것 → 테마 고르기 · 돌려줌 { rows(남은 종목), excluded, themes[{name, codes, n, upper, follow, amt, alias}] }
export function b2Pick({ top, names = {}, big = new Set(), themeMap = null } = {}) {
  const rows = b2Rows(top, names), excluded = [], keep = [];
  const bigS = big instanceof Set ? big : new Set(big || []);
  for (const x of rows) {
    if (b2IsBig(bigS, x.code)) excluded.push({ code: x.code, name: x.name, why: "대형주(시총 위 " + B2.BIG_N + ")" });
    else if (!(x.rate > 0)) excluded.push({ code: x.code, name: x.name, why: x.rate === null ? "등락률 모름" : "안 오름" });
    else keep.push(x);
  }
  const by = new Map(keep.map((x) => [x.code, x])), skip = [], cand = [];
  for (const t of (themeMap && Array.isArray(themeMap.themes) ? themeMap.themes : [])) {
    if (!t || typeof t.name !== "string" || !Array.isArray(t.codes)) continue;
    const mem = [...new Set(t.codes.map(String))].filter((c) => by.has(c)).map((c) => by.get(c));
    if (mem.length < B2.MIN_N) continue;
    if (B2.GENERIC.test(t.name)) { skip.push(t.name); continue; }
    cand.push({ name: t.name, codes: mem.map((x) => x.code), n: mem.length, upper: mem.filter((x) => x.rate >= B2.UPPER_RATE).length, follow: mem.filter((x) => x.rate >= B2.FOLLOW_RATE && x.rate < B2.UPPER_RATE).length, amt: r1(mem.reduce((a, x) => a + (x.value || 0), 0)), alias: [] });
  }
  const ord = (a, b) => b.upper - a.upper || b.follow - a.follow || b.amt - a.amt || (a.name < b.name ? -1 : 1);
  cand.sort((a, b) => b.n - a.n || ord(a, b));
  const pickT = [];
  for (const t of cand) { // 같은 종목 묶음(구성 같음) = 앞 테마에 이름만 붙임
    const k = t.codes.slice().sort().join(","), same = pickT.find((p) => p.codes.slice().sort().join(",") === k);
    if (same) { same.alias.push(t.name); continue; }
    if (pickT.length < B2.THEMES) pickT.push(t);
  }
  pickT.sort(ord);
  return { rows: keep, all: rows, excluded, skipThemes: [...new Set(skip)], themes: pickT };
}

// 연속 +3%↑ 날 수(오늘 포함): 오늘 = 받은 등락률 · 앞 = 일봉 종가 비교 · 일봉 모자라면 null
export function b2Streak(bars, date, rateToday) {
  if (!isN(rateToday)) return null;
  if (rateToday < B2.STREAK_RATE) return 0;
  const P = sortBars(bars).filter((b) => b[0] < date); let k = 1, i = P.length - 1;
  while (k < B2.STREAK_DAYS) { if (i < 1) return null; if ((P[i][4] / P[i - 1][4] - 1) * 100 >= B2.STREAK_RATE) { k++; i--; } else return k; }
  return k;
}
// 매물대(근사): 오늘 앞 최근 250봉 · 가격대 20칸 · 칸마다 거래량 합 · 평균의 2배↑ 칸 중 지금 가격 위(또는 지금 가격이 든 칸) 가장 가까운 칸 아래 끝까지 %(든 칸 = 0)
export function b2Profile(bars, date, price) {
  const P = sortBars(bars).filter((b) => b[0] < date && b[5] >= 0).slice(-B2.VP_LOOKBACK);
  if (P.length < PB.RES_MIN_BARS || !(price > 0)) return null;
  const lo = Math.min(...P.map((b) => (b[3] > 0 ? b[3] : b[4]))), hi = Math.max(...P.map((b) => (b[2] > 0 ? b[2] : b[4])));
  if (!(hi > lo)) return { dist: null, heavy: 0 };
  const w = (hi - lo) / B2.VP_BINS, vol = new Array(B2.VP_BINS).fill(0);
  for (const b of P) { const typ = b[2] > 0 && b[3] > 0 ? (b[2] + b[3] + b[4]) / 3 : b[4]; vol[Math.min(B2.VP_BINS - 1, Math.max(0, Math.floor((typ - lo) / w)))] += b[5]; }
  const avg = vol.reduce((a, x) => a + x, 0) / B2.VP_BINS, heavy = [];
  for (let i = 0; i < B2.VP_BINS; i++) if (avg > 0 && vol[i] >= avg * B2.VP_HEAVY) heavy.push({ lo: lo + w * i, hi: lo + w * (i + 1) });
  const up = heavy.filter((h) => h.hi > price).sort((a, b) => a.lo - b.lo)[0];
  return { dist: up ? r1(Math.max(0, (up.lo / price - 1) * 100)) : null, at: up ? Math.round(up.lo) : null, heavy: heavy.length };
}
// 호가 두꺼움(검색기 B 원래 기준: 매수 1~5호가 각 1억↑ + 매수잔량 ≥ 매도잔량×2 · 상한가 잠김 = 두꺼움) · L = obLevelsOf 결과 · 없음 = null
export function b2Ob(L, th = PB.BASE) {
  if (!L || !Array.isArray(L.bids)) return null;
  if (L.upper === true) return true;
  return L.bids.length >= PB.LEVELS && L.bids.every((x) => x >= th.ob) && L.askQ >= 0 && L.bidQ >= L.askQ * th.ratio;
}

// 종목 하나: d = { bars(일봉 [날짜,시,고,저,종,량]), price, ob(obLevelsOf), flow({ net, src }) } · 없는 값 = 확인 필요
export function b2Stock(x, d, { date, marketAmt = null } = {}) {
  const D = d || {}, bars = sortBars(D.bars), prev = bars.filter((b) => b[0] < date).pop() || null;
  let price = isN(D.price) && D.price > 0 ? D.price : isN(x.price) && x.price > 0 ? x.price : null, priceEst = false;
  if (price === null && prev && isN(x.rate)) { price = Math.round(prev[4] * (1 + x.rate / 100)); priceEst = true; }
  const withToday = price ? bars.filter((b) => b[0] < date).concat([[date, price, price, price, price, 0]]) : bars;
  const st = bars.length ? b2Streak(bars, date, x.rate) : null;
  const res = price && bars.length ? resistanceOf(bars, date, price) : null, vp = price && bars.length ? b2Profile(bars, date, price) : null;
  // 위 막힘까지 % = 저항(봉우리)·1년 최고가·매물대 중 가장 가까운 값 · 신고가이고 위 매물대 없음 = 막힘 없음(통과)
  let up = null, gap6 = null;
  if (res && !res.short && vp) {
    const ds = [res.newHigh ? null : res.dist, vp.dist].filter(isN);
    up = ds.length ? Math.min(...ds) : null; gap6 = up === null ? true : up >= B2.GAP;
  }
  const C = withToday.map((b) => b[4]), ma = price && C.length >= B2.MA_N ? C.slice(-B2.MA_N).reduce((a, v) => a + v, 0) / B2.MA_N : null;
  const maGap = ma ? r1((price / ma - 1) * 100) : null, al = price ? alignedOf(withToday, date) : null;
  const flow = D.flow && isN(D.flow.net) ? D.flow : null;
  const flags = { ob: b2Ob(D.ob), streak3: st === null ? null : st >= B2.STREAK_DAYS, gap6, ma6: maGap === null ? null : maGap >= B2.MA_GAP, aligned: al ? al.ok : null, flow: flow ? flow.net > 0 : null };
  const check = B2_FLAGS.filter(([k]) => flags[k] === null).map(([, l]) => l);
  // 234-3(t234-2 게이트 참고 지적): 거르기 스위치(MUST)를 비우면 [].every = true 라 「확인 필요」 종목도 ★ 후보가 됨 → 비었을 때는 확인 필요(자료 없는 값) 0개일 때만 통과
  const fail = B2.MUST.filter((k) => b2Ok(flags, k) === false), pass = B2.MUST.length ? B2.MUST.every((k) => b2Ok(flags, k) === true) : check.length === 0, bonus = B2.BONUS.filter((k) => b2Ok(flags, k) === true).length;
  return { code: x.code, name: x.name, rate: x.rate, amt: x.value, ratio: isN(marketAmt) && marketAmt > 0 && isN(x.value) ? Math.round((x.value / marketAmt) * 1000) / 10 : null, price, ...(priceEst ? { priceEst: true } : {}),
    flags, check, fail, pass, bonus,
    detail: { streak: st, up, res: res && !res.short ? (res.newHigh ? "신고가" : res.dist) : null, vp: vp ? vp.dist : null, maGap, flowSrc: flow ? flow.src || null : null } };
}

// 전체: 돌려줌 { at, date, def, src, themes[1~3]{ name, alias, n, upper, follow, amt, ratio, stocks[], out[] }, excluded, skipThemes, n50, none? }
// data = { code: { bars, price, ob, flow } } (b2Pick 의 themes 구성 종목만 있으면 됨)
export function rankB2({ date, at = null, top, names = {}, big = new Set(), themeMap = null, marketAmt = null, data = {}, src = null, sort = B2_SORT, pen = null } = {}) {
  const P = b2Pick({ top, names, big, themeMap }), mode = sort === 2 ? 2 : 1; // 234-5 sort = 정렬 안(기본 = 스위치 B2_SORT · 비교·시험만 직접 줌)
  const by = new Map(P.rows.map((x) => [x.code, x]));
  const themes = P.themes.map((t) => {
    const ss = t.codes.map((c) => b2Stock(by.get(c), data[c], { date, marketAmt }));
    if (pen) for (const s of ss) s.pen = typeof pen[s.code] === "number" ? pen[s.code] : 0; // 234-6 감점(★ 고르기만)
    // 필수 × = 「뺌(이유)」 줄 · 확인 필요(자료 없음) = 목록에 남김(★ 후보 아님) · ★대장 = 필수 전부 ○ 중 등락률 → 가점 → 거래대금(안1) · 234-5 안2 = 대금 적음 뒤로·★ 불가 · 대금 → 등락률 → 가점
    const cut = mode === 2 ? b2ThinCut(ss.map((s) => s.amt)) : null;
    if (cut !== null) for (const s of ss) if (isN(s.amt) && s.amt < cut) s.thin = true;
    const O = b2Order(ss.filter((s) => !s.fail.length), mode), stocks = O.stocks;
    const out = ss.filter((s) => s.fail.length).map((s) => ({ code: s.code, name: s.name, rate: s.rate, amt: s.amt, why: s.fail.map((k) => (k === "streak3" && isN(s.detail.streak) ? "+" + B2.STREAK_RATE + "%↑ " + s.detail.streak + "일 연속" : B2_FAIL[k])).join(" · ") }));
    const lead = O.lead;
    if (lead) lead.star = true;
    return { name: t.name, ...(t.alias.length ? { alias: t.alias } : {}), ...(mode === 2 ? { thinCut: cut } : {}), n: t.n, upper: t.upper, follow: t.follow, amt: t.amt, ratio: isN(marketAmt) && marketAmt > 0 ? Math.round((t.amt / marketAmt) * 1000) / 10 : null, lead: lead ? { code: lead.code, name: lead.name, rate: lead.rate } : null, stocks, out };
  });
  return { v: 1, at, date, def: B2_DEF, sort: mode, ...(mode === 2 ? { sortTxt: B2_SORT_TXT[2], thinRule: "대금 적음 = 같은 테마 대금 중간값 × " + B2.THIN + " 미만" } : {}), must: B2.MUST.slice(), bonusKeys: B2.BONUS.slice(), src, n50: P.all.length, used: P.rows.length, themes, excluded: P.excluded, skipThemes: P.skipThemes, ...(themes.length ? {} : { none: P.all.length ? "같은 테마 2종목↑ 없음" : "거래대금 상위 자료 없음" }) };
}
