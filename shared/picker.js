// 9.29-177 주도주 선별기(검색기) — 계산만(네트워크 0 · 순수 함수). 근거 = 바탕화면 주도주선별기_인계서.md R1~R12 · 만쥬_매수종목_분석보고서 표 3번.
// 후보 표시 도구 · 자동 주문 0 · 투자 권유 아님. 받는 쪽(수집) = scripts/pick-leaders.mjs · 화면 = standalone/app.js 「검색기」 탭.
//
// 일봉 한 줄 = [날짜 "YYYY-MM-DD", 시가, 고가, 저가, 종가, 거래량] (네이버 siseJson 꼴 · 오래된 것 → 최근)
// 거래대금 = 종가 × 거래량(원) — 보고서와 같은 근사값(일봉에 거래대금 원값 없음). 장중 회차의 오늘 값은 priceTop 거래대금 원값으로 덮어 씀(todayValue).

export const PICK = {
  MULT_MIN: 3,        // R2 거래대금 배수(오늘 또는 전날) ≥ 3 — 보고서 개별주 10건 최솟값 3.7
  RATE_STRONG: 10,    // R3 오늘 또는 전날 +10% — 10건 중 9건(점수만 · 한진칼 +9.8 이 예외라 걸러내기 아님)
  AVG_DAYS: 20,       // 배수 분모 = 직전 20거래일 평균
  HIGH_DAYS: 60,      // R4 60일 신고가(자료가 60일보다 짧으면 상장 뒤 전부)
  PEAK_DAYS: 20,      // R9 전고점 = 직전 20거래일 고가 최댓값
  RECENT_DAYS: 5,     // R7 최근 5일 안 재급등
  LIMIT_RATE: 29.5,   // R12 상한가 묶임
  BIG_CAP: 20000,     // R10 대형주 = 시총 2조(억 단위)
  ORDERBOOK_MIN: 1e8, // R5 호가 10단계 합 1억 = 평소(최근 20거래일 평균) 시장 거래대금일 때 기준 · 9.29-180 obMinOf 로 그날 시장 거래대금에 맞춰 늘고 줄음
  OB_RATIO_MIN: 0.5, OB_RATIO_MAX: 2, // 늘고 주는 한계(0.5억~2억)
  CRASH_RATE: -5,     // 지수관련주 급락일
  NEW_LIST_DAYS: 3,   // R11 상장 3거래일 안
  NEW60_MIN: 20,      // 9.29-185 60일 신고가는 직전 20거래일 이상 자료 있을 때만
  TOP_N: 100,         // R1 두 시장 거래대금 상위 100
  THEME_TOP: 5,
};

// 9.29-185 전수검사 중대3·보통6: 장중 거래대금은 하루에 고르게 쌓이지 않음(아침 몰림) → 직선 환산(지난 분 ÷ 390) 대신 실측 곡선.
// 근거 = eden-market auto/live.json 커밋 기록(5분 간격) 2026-10-27~11-27 · 19일(09:10·09:30 은 18일) · 시각별 「그 시각 누적 ÷ 그날 값」 중앙값(185 audit1 curve.mjs·curve2.mjs).
// MKT_CURVE = ÷ 날짜 파일 마감값(close.market.invest · 호가 기준 분모 20일 평균과 같은 자) · 15:30 뒤 = 15:40 실시간 ÷ 마감값 중앙 0.945(19일 · 0.803~1.000)
// SHAPE_CURVE = ÷ 그날 15:40 실시간 마지막 값(같은 원천끼리 = 하루 모양만) · 종목 장중 거래대금 배수 환산에 씀
// GitHub 러너는 얕은 체크아웃이라 git 기록을 못 읽음 → 상수로 둠(다시 잴 때 = curve.mjs 다시 돌려 바꿈)
export const MKT_CURVE = [["09:00", 0], ["09:10", 0.091], ["09:30", 0.175], ["10:00", 0.264], ["10:30", 0.353], ["11:00", 0.42], ["12:00", 0.524], ["13:00", 0.626], ["14:00", 0.727], ["15:00", 0.847], ["15:20", 0.89], ["15:30", 0.945]];
export const SHAPE_CURVE = [["09:00", 0], ["09:10", 0.097], ["09:30", 0.187], ["10:00", 0.278], ["10:30", 0.362], ["11:00", 0.425], ["12:00", 0.539], ["13:00", 0.641], ["14:00", 0.756], ["15:00", 0.892], ["15:20", 0.944], ["15:30", 1]];
const hmMin = (t) => Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3, 5));
// 그 시각까지 쌓인 비율(곡선 점 사이 = 직선 이음 · 09:00 전 0 · 15:30 뒤 마지막 값)
export function curveFrac(hm, curve = MKT_CURVE) {
  if (!/^\d\d:\d\d/.test(String(hm || ""))) return null;
  const x = hmMin(hm);
  if (x <= hmMin(curve[0][0])) return curve[0][1];
  for (let k = 1; k < curve.length; k++) { const a = hmMin(curve[k - 1][0]), b = hmMin(curve[k][0]); if (x <= b) return curve[k - 1][1] + ((curve[k][1] - curve[k - 1][1]) * (x - a)) / (b - a); }
  return curve[curve.length - 1][1];
}
// 9.29-185 전수검사 중대1: 네이버 일봉(siseJson)·m.stock …/price 의 종가 = NXT 애프터마켓까지 포함한 마지막 값(정규장 종가와 다름).
// 실측 2026-11-30 11:1x: 안랩 11-26 일봉 종가 163,300 · 11-27 전일대비 +9,500 → 기준가(정규장 종가) 164,500 · 삼성전자 11-27 일봉 179,500 · investor-trend regularMarketClosingPrice 179,100(= 11-30 현재가 184,500 − 5,400)
// 정규장 종가 = stock.naver.com/api/stockSecurity/investor-trend/v2/domestic/{code}?exchangeType=krx 의 krx.regularMarketClosingPrice(날짜별) → 일봉 종가만 바꿈(시가·고가·저가·거래량 = 일봉 그대로 · KRX 거래량과 같음 실측)
export function regularizeBars(bars, reg) {
  if (!Array.isArray(bars) || !reg) return Array.isArray(bars) ? bars : [];
  return bars.map((b) => (Array.isArray(b) && reg[b[0]] > 0 && reg[b[0]] !== b[4] ? [b[0], b[1], b[2], b[3], reg[b[0]], b[5]] : b));
}

const r1 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const pct = (a, b) => (a > 0 && b > 0 ? (a / b - 1) * 100 : null);
const valueOf = (b) => (b && b[4] > 0 && b[5] >= 0 ? b[4] * b[5] : null);
const avg = (xs) => { const v = xs.filter((x) => typeof x === "number"); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

// 그날(date) 지표. bars 에 그날이 없으면 null. todayValue(원)·todayRate·todayHigh 를 주면 그날 값 대신 씀(장중 회차).
// liveFrac(0~1) = 장중 수시 회차의 「지금까지 쌓인 비율」(SHAPE_CURVE) · 주면 오늘 배수만 하루치로 환산(대금 표시는 지금까지 값 그대로) · 15:20·19:30 은 안 줌(판정 기준 그대로)
export function metricsOf(bars, date, { todayValue = null, todayRate = null, todayHigh = null, nxtPrice = null, liveFrac = null } = {}) {
  const B = Array.isArray(bars) ? bars.filter((b) => Array.isArray(b) && typeof b[0] === "string") : [];
  const i = B.findIndex((b) => b[0] === date);
  if (i < 0) return null;
  const t = B[i], p = B[i - 1] || null, pp = B[i - 2] || null;
  const rateOf = (k) => (k >= 1 ? pct(B[k][4], B[k - 1][4]) : null);
  const rate = todayRate !== null ? todayRate : rateOf(i), prevRate = rateOf(i - 1);
  const val = todayValue !== null ? todayValue : valueOf(t), pval = valueOf(p);
  const win = (end, n) => B.slice(Math.max(0, end - n), end);
  const a20 = avg(win(i, PICK.AVG_DAYS).map(valueOf)); // 전날 배수도 같은 분모(오늘 직전 20일 · 보고서 표 3번 「배수(그날/전날)」 9건 대조로 확인)
  const up10 = []; for (let k = Math.max(1, i - PICK.AVG_DAYS); k < i; k++) { const r = rateOf(k); if (r !== null && r >= PICK.RATE_STRONG) up10.push(B[k][0]); }
  const recent = up10.filter((d) => B.findIndex((b) => b[0] === d) >= i - PICK.RECENT_DAYS).length;
  const high = Math.max(todayHigh !== null ? todayHigh : t[2], nxtPrice > 0 ? nxtPrice : 0); // 19:30 회차 = NXT 가격도 고가로(전고점 돌파가 NXT 에서 나는 경우 · 한진칼 11-09)
  const h60 = win(i, PICK.HIGH_DAYS).map((b) => b[2]), h20 = win(i, PICK.PEAK_DAYS).map((b) => b[2]);
  const new60 = h60.length >= PICK.NEW60_MIN ? high > Math.max(...h60) : null; // 9.29-185 경미: 상장 20거래일 미만은 60일 신고가 끔(상장 2일째 「신고가」 막음)
  const peak20 = h20.length ? Math.max(...h20) : null;
  const next = B[i + 1] || null;
  // 9.29-179 차트 조건(디렉터 「차트 조건도 점수에」 · 보고서 근거 없음 → 계산·기록만 · 점수 반영은 기록 쌓고 검증 뒤)
  const closeNow = todayRate !== null && p ? p[4] * (1 + todayRate / 100) : t[4];
  const ma = (n) => { const w = B.slice(Math.max(0, i - n + 1), i).map((b) => b[4]).concat([closeNow]); return w.length >= n ? w.reduce((a, x) => a + x, 0) / n : null; };
  const ma5 = ma(5), ma20 = ma(20), rng = high - t[3], body = closeNow - t[1];
  const c20 = win(i, PICK.PEAK_DAYS).map((b) => b[4]);
  const chart = {
    aligned: ma5 !== null && ma20 !== null ? closeNow > ma5 && ma5 > ma20 : null,          // 정배열(종가 > 5일선 > 20일선)
    longBull: t[1] > 0 && rng > 0 ? body / t[1] >= 0.05 && (high - closeNow) / rng <= 0.3 : null, // 장대양봉(몸통 +5%↑ · 윗꼬리 30%↓)
    longWick: rng > 0 ? (high - Math.max(closeNow, t[1])) / rng >= 0.5 : null,                // 윗꼬리 길다(범위의 절반↑ · 경고)
    box20: c20.length ? closeNow > Math.max(...c20) : null,                                    // 20일 종가 박스 돌파
  };
  chart.score = (chart.aligned ? 5 : 0) + (chart.longBull ? 5 : 0) + (chart.box20 ? 5 : 0) - (chart.longWick ? 5 : 0);
  return {
    chart,
    date, close: t[4], rate: r1(rate), prevRate: r1(prevRate),
    valueEok: val === null ? null : Math.round(val / 1e8), prevValueEok: pval === null ? null : Math.round(pval / 1e8),
    mult: val !== null && a20 ? r1(val / (liveFrac > 0 && liveFrac < 1 ? liveFrac : 1) / a20) : null, multLive: !!(todayValue !== null && liveFrac > 0 && liveFrac < 1), prevMult: pval !== null && a20 ? r1(pval / a20) : null,
    up10N: up10.length, up10Recent: recent, new60, high60Days: h60.length,
    breakout: peak20 === null ? null : high > peak20, // R9 전고점(직전 20일 고가) 돌파
    listedDays: i + 1, // 받은 자료 안에서 몇 번째 거래일(자료 시작이 상장일일 때만 「상장 n일」 뜻)
    next: next ? { date: next[0], close: r1(pct(next[4], t[4])), high: r1(pct(next[2], t[4])), open: r1(pct(next[1], t[4])) } : null,
  };
}

// R7 급등 성격
export function natureOf(m) {
  if (!m) return null;
  // 이름 = 보고서 표 3번 「급등 성격」 칸과 같게(진에어 1회·전날 = 전날 첫 급등 · 미투온 1회·5일 안 = 5일 내 재급등 · 한진칼 2회·한라캐스트 4회 = 연속 급등)
  if (m.up10N === 0) return m.rate !== null && m.rate >= PICK.RATE_STRONG ? "첫 급등" : "급등 이력 없음";
  if (m.up10N === 1 && m.prevRate !== null && m.prevRate >= PICK.RATE_STRONG) return "전날 첫 급등";
  if (m.up10N >= 2) return "연속 급등";
  return m.up10Recent > 0 ? "5일 내 재급등" : "재급등";
}
const isFirst = (n) => n === "첫 급등" || n === "전날 첫 급등";
const isCont = (n) => n === "연속 급등" || n === "5일 내 재급등" || n === "재급등";

// R2 + 오늘 상승: 후보 자격. 보고서 개별주 10건 = 전부 배수(오늘/전날) ≥ 3.7 · 오늘 등락 > 0(최소 제주은행 +4.0·진에어 +2.8) → 이 두 조건만 걸러내기 · 나머지는 점수·표시
export const qualifies = (m) => !!m && ((m.mult ?? 0) >= PICK.MULT_MIN || (m.prevMult ?? 0) >= PICK.MULT_MIN) && (m.rate ?? 0) > 0;

// 수급 비율(그날 거래량 대비 순매수 % · 보고서 6절과 같은 자) — trend 한 줄 {date, frgn, inst, indi, vol}
// 9.29-179: 그날 줄이 없으면(네이버 = 장중엔 어제까지만 · 11-25 11:2x 실측) 그 앞 가장 최근 줄 = 「전날 수급」(date 칸으로 표시 · R10 점수는 그날 줄일 때만)
export function flowOf(trend, date, vol) {
  const rows = (Array.isArray(trend) ? trend : []).filter((x) => x && x.date && x.date <= date).sort((a, b) => (a.date < b.date ? 1 : -1));
  const r = rows[0]; if (!r) return null;
  const today = r.date === date;
  const v = today && vol > 0 ? vol : r.vol > 0 ? r.vol : null;
  if (!v) return null;
  const f = (x) => (typeof x === "number" ? r1((x / v) * 100) : null);
  // 9.29-181 디렉터 「외인기관 퍼센트 말고 순매수수량으로 보여줘」: 화면은 주 수(q) · 점수는 % 그대로
  const q = (x) => (typeof x === "number" ? x : null);
  return { frgn: f(r.frgn), inst: f(r.inst), indi: f(r.indi), frgnQ: q(r.frgn), instQ: q(r.inst), indiQ: q(r.indi), date: r.date, today };
}

// 9.29-180 디렉터 「호가는 그날 시장의 거래대금에 따라 유도리있게」: 기준 = 1억 × (오늘 두 시장 거래대금 ÷ 최근 20거래일 평균) · 장중은 지난 시간 비율로 하루치 환산 · 0.5억~2억 안
// today = 오늘 코스피+코스닥 거래대금(억 · 지금까지) · avg20 = 최근 20거래일 하루 평균(억) · elapsed = 정규장 지난 비율(0~1 · 15:30 뒤 1)
export function obMinOf(today, avg20, elapsed = 1) {
  if (!(today > 0) || !(avg20 > 0) || !(elapsed > 0)) return { min: PICK.ORDERBOOK_MIN, ratio: null };
  const ratio = Math.round(Math.min(PICK.OB_RATIO_MAX, Math.max(PICK.OB_RATIO_MIN, today / Math.min(1, Math.max(elapsed, 0.05)) / avg20)) * 100) / 100; // 09:00 직후 비율 0 근처 나눗셈 막음(0.05 = 09:05 무렵)
  return { min: Math.round(PICK.ORDERBOOK_MIN * ratio), ratio };
}
// 오늘 시장 거래대금·지난 비율 정하기(게이트 180 r1·r2): ① 오늘 장 마감 값(날짜 파일 close) = 하루치 ② 실시간 자료 시각 15:30 뒤 = 하루치(묵어도 씀 · 15:40 값 = 최종의 0.92~1.00배 실측) ③ 장중 자료 = 자료 시각으로 환산 · 실행 시각보다 30분 넘게 묵으면 버림(1억)
// closeAmt = 날짜 파일 코스피+코스닥(억|null) · live = { date, at:"HH:MM", amount } | null · hm = 실행 시각
export function marketToday({ date, hm, closeAmt = null, live = null }) {
  const m = (t) => Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3, 5));
  if (closeAmt > 0) return { amount: closeAmt, elapsed: 1, src: "마감" };
  if (!live || live.date !== date || !(live.amount > 0) || !/^\d\d:\d\d/.test(String(live.at || ""))) return { amount: null, elapsed: 0, src: "없음" };
  // 9.29-185 중대3: elapsed = 지난 시간 비율(직선) ✕ → 실측 곡선 MKT_CURVE(그 시각까지 쌓인 비율 · 마감값 대비) · 15:30 뒤 실시간 = 마감값의 0.945(19일 중앙 · 경미 「19:30 분모 5%↓」 바로잡음)
  if (live.at >= "15:30") return { amount: live.amount, elapsed: curveFrac("15:30"), src: "장 마감 뒤 실시간" };
  if (m(hm) - m(live.at) > 30) return { amount: null, elapsed: 0, src: "묵음 " + live.at };
  return { amount: live.amount, elapsed: curveFrac(live.at), src: "장중 " + live.at };
}
// 9.29-179 R5 호가: ① 네이버 10단계(stock.naver.com …/order-book?depth=10 · askLevels·bidLevels) = 가격×잔량 합 정확값 · ② 없으면 askingPrice(5단계 가격 + 10단계 잔량 합) 추정(매도 = 합×1호가 · 매수 = 합×5호가 · 0~0.6% 크게 나올 수 있음 · 게이트 179 실측)
export function orderbookOf(j) {
  if (j && Array.isArray(j.askLevels) && Array.isArray(j.bidLevels)) {
    const n = (x) => { const v = Number(String(x ?? "").replace(/,/g, "")); return Number.isFinite(v) ? v : null; };
    const sum = (L) => L.reduce((a, x) => a + (n(x.price) || 0) * (n(x.volume) || 0), 0);
    return j.askLevels.length && j.bidLevels.length ? { sell: Math.round(sum(j.askLevels)), buy: Math.round(sum(j.bidLevels)), exact: true } : null;
  }
  if (!j || !Array.isArray(j.sellInfo) || !Array.isArray(j.buyInfos)) return null;
  const n = (x) => { const v = Number(String(x ?? "").replace(/,/g, "")); return Number.isFinite(v) ? v : null; };
  const ts = n(j.totalSell), tb = n(j.totalBuy);
  const sp = j.sellInfo.map((x) => n(x.price)).filter((x) => x > 0), bp = j.buyInfos.map((x) => n(x.price)).filter((x) => x > 0);
  if (ts === null || tb === null || !sp.length || !bp.length) return null;
  return { sell: Math.round(ts * Math.min(...sp)), buy: Math.round(tb * Math.min(...bp)) };
}

// 테마 정하기: 관심 테마(설정 · 먼저) → 네이버 테마 구성표(후보끼리 가장 많이 겹치는 테마 · 넓은 이름 제외) → 「미분류 급등」
// 9.29-185 보통7: aliases = 관심 테마 → 네이버 테마 짝 표(config/picker-themes.json aliases · 예: 원전 → 원자력발전) · 짝 표에 있으면 그것 · 없을 때만 184 「이름(…)」 자동 합침
export function assignThemes(cands, { interest = {}, map = null, generic = /지주사|밸류업|대표주|신규상장/, aliases = {} } = {}) {
  const byName = new Map(); for (const [th, names] of Object.entries(interest || {})) for (const n of names || []) if (!byName.has(n)) byName.set(n, th);
  const codeThemes = new Map();
  for (const t of (map && Array.isArray(map.themes) ? map.themes : [])) { if (generic.test(t.name)) continue; for (const c of t.codes || []) { if (!codeThemes.has(c)) codeThemes.set(c, []); codeThemes.get(c).push(t.name); } }
  const inPool = new Map(); for (const c of cands) for (const th of codeThemes.get(c.code) || []) inPool.set(th, (inPool.get(th) || 0) + 1);
  // 9.29-184 디렉터 「합쳐」: 관심 테마 이름이 네이버 테마 「이름(…)」 꼴과 같은 뜻이면 네이버 이름으로 합침(예: 로봇 → 로봇(산업용/협동로봇 등)) · 여럿이면 본 종목에 많이 걸린 쪽 · 없으면 그대로
  const naverNames = [...new Set([...codeThemes.values()].flat())];
  const canon = new Map();
  const canonOf = (th) => { if (canon.has(th)) return canon.get(th); const al = aliases && typeof aliases[th] === "string" && aliases[th] ? aliases[th] : null; const hit = al ? al : naverNames.includes(th) ? th : naverNames.filter((n) => n.startsWith(th + "(")).sort((a, b) => (inPool.get(b) || 0) - (inPool.get(a) || 0) || a.localeCompare(b))[0] || th; canon.set(th, hit); return hit; };
  for (const c of cands) {
    if (byName.has(c.name)) { c.theme = canonOf(byName.get(c.name)); c.themeSrc = "관심"; continue; }
    const ths = (codeThemes.get(c.code) || []).slice().sort((a, b) => (inPool.get(b) || 0) - (inPool.get(a) || 0) || a.localeCompare(b));
    if (ths.length && (inPool.get(ths[0]) || 0) >= 2) { c.theme = ths[0]; c.themeSrc = "네이버"; } else { c.theme = "미분류 급등"; c.themeSrc = null; }
  }
  return cands;
}

// R6 대장·후속(테마 안 후보끼리 거래대금 순) · R12 짝꿍(테마 안 상한가 묶인 종목이 있으면 상한가 아닌 최고 상승 후보) · 점수 · 표시
export function rankAndScore(cands, { closing = false } = {}) {
  const groups = new Map();
  for (const c of cands) { if (!groups.has(c.theme)) groups.set(c.theme, []); groups.get(c.theme).push(c); }
  for (const [th, g] of groups) {
    const ok = g.filter((c) => c.ok).sort((a, b) => (b.m.valueEok ?? 0) - (a.m.valueEok ?? 0));
    ok.forEach((c, k) => { c.role = th === "미분류 급등" ? null : k === 0 ? "대장" : k <= 2 ? "후속" : null; c.rank = k + 1; });
    if (ok.length >= 2 && th !== "미분류 급등") { const byRate = ok.slice().sort((a, b) => (b.m.rate ?? 0) - (a.m.rate ?? 0))[0]; if (byRate === ok[0]) ok[0].sameTop = true; } // 조사 #3(홍인기 강의 등 · 검증 근거 없음 → 표시만)
    const limit = g.filter((c) => (c.m.rate ?? 0) >= PICK.LIMIT_RATE && qualifies(c.m)); // 게이트 179 참고: 거래대금 배수 미달 상한가는 대장 아님 → 짝꿍 안 만듦
    if (limit.length && th !== "미분류 급등") {
      const mate = ok.filter((c) => (c.m.rate ?? 0) < PICK.LIMIT_RATE).sort((a, b) => (b.m.rate ?? 0) - (a.m.rate ?? 0) || (b.m.valueEok ?? 0) - (a.m.valueEok ?? 0))[0];
      if (mate) mate.mateOf = limit.map((x) => x.name);
    }
  }
  for (const c of cands) {
    if (!c.ok) continue;
    const m = c.m, n = c.nature, big = (c.cap ?? 0) >= PICK.BIG_CAP, f = c.flow;
    const cobuy = big && f && f.today && f.frgn > 0 && f.inst > 0; // R10 = 그날 수급일 때만(전날 줄은 표시만)
    const strong = (m.rate ?? 0) >= PICK.RATE_STRONG || (m.prevRate ?? 0) >= PICK.RATE_STRONG;
    const star = isCont(n) && c.role === "대장" && (m.new60 === true || m.breakout === true);
    const warn = isFirst(n) && closing;
    // 9.29-179 조사 #1(재무관리연구 2017 · 자본시장연구원): 급등 다음 날 개인만 사고 외국인·기관이 팔면 이후 수익률 낮음 → 전날 +10%↑ · 전날 수급 개인+ 외국인− 기관− = 감점·표시
    const retailOnly = (m.prevRate ?? 0) >= PICK.RATE_STRONG && !!f && f.today === false && f.indi > 0 && f.frgn < 0 && f.inst < 0;
    const parts = {
      mult: Math.round(30 * Math.min(Math.max(m.mult ?? 0, m.prevMult ?? 0) / 10, 1)),
      strong: strong ? 20 : 0, new60: m.new60 ? 15 : 0,
      role: c.role === "대장" ? 15 : c.role === "후속" ? 8 : 0,
      star: star ? 10 : 0, cobuy: cobuy ? 10 : 0, warn: warn ? -10 : 0, retail: retailOnly ? -10 : 0,
    };
    c.score = Object.values(parts).reduce((s, x) => s + x, 0); c.parts = parts;
    c.flags = [star && "★ 대장 돌파", warn && "⚠ 첫급등 종배 주의", c.mateOf && "짝꿍 후보", retailOnly && "⚠ 개인만 매수(외·기 매도)", c.sameTop && "대장 일치(상승·대금 1위)"].filter(Boolean);
    c.flowScored = big; // R10 중소형은 표시만
  }
  return cands;
}

// 한 회차 전부: stocks = [{ code, name, cap(억|null), bars, trend, live?:{value원, rate, high, nxtRate} }]
export function pick(stocks, { date, slot = null, interest = {}, map = null, indexNames = ["SK하이닉스", "삼성전자", "삼성전기"], nasdaq = null, obMin = PICK.ORDERBOOK_MIN, aliases = {} } = {}) {
  const closing = slot === "15:20" || slot === "19:30";
  const idx = new Set(indexNames);
  const all = [];
  for (const s of stocks || []) {
    const lv = s.live || {};
    const m = metricsOf(s.bars, date, { todayValue: lv.value ?? null, todayRate: lv.rate ?? null, todayHigh: lv.high ?? null, nxtPrice: lv.nxtPrice ?? null, liveFrac: lv.frac ?? null });
    if (!m) continue;
    const vol = (s.bars.find((b) => b[0] === date) || [])[5];
    all.push({ code: s.code, name: s.name, market: s.market || null, cap: s.cap ?? null, m, nature: natureOf(m), flow: flowOf(s.trend, date, vol), nxtRate: lv.nxtRate ?? null, ob: s.ob || null, ok: !idx.has(s.name) && qualifies(m), isIndex: idx.has(s.name), firstBar: (s.bars[0] || [])[0] || null, upper: lv.upper === true, forceThin: s.forceThin === true, inTop: s.inTop !== false, nxtPrice: lv.nxtPrice ?? null, fEst: s.fEst || null });
  }
  // R5 호가(9.29-179 · 네이버 askingPrice): 매수·매도 10호가 합이 각각 1억 미만이면 탈락 · 호가 못 받은 종목 = 판정 보류(그대로 둠)
  const thin = [];
  // 9.29-185 전수검사 (가): 상한가 종목은 매도 잔량이 원래 0 근처(팔 사람 없음) → 매도 검사 생략 · 매수만(네이버 priceTop compareToPreviousPrice.name === "UPPER_LIMIT" · 실측 안랩 11-25 「상한」 UPPER_LIMIT)
  for (const c of all) if (c.ok && (c.forceThin || (c.ob && ((!c.upper && c.ob.sell < obMin) || c.ob.buy < obMin)))) { /* 185r1: forceThin = 19:30 에 15:20 에서 얇아 뺀 종목(그대로 뺌) */ c.ok = false; thin.push({ code: c.code, name: c.name, sell: c.ob.sell, buy: c.ob.buy }); }
  // 테마는 지수관련주 뺀 본 종목 전부에 붙임(주도 테마 = 거래대금 쏠림 × 상승 · 디렉터 11-25) · 대장·후속·점수는 후보끼리
  const body = all.filter((c) => !c.isIndex);
  assignThemes(body, { interest, map, aliases }); rankAndScore(body, { closing });
  const pool = body.filter((c) => c.ok);
  pool.sort((a, b) => b.score - a.score || (b.m.valueEok ?? 0) - (a.m.valueEok ?? 0));
  // 주도 테마(디렉터 11-25 「거래대금 쏠리고 상승이 테마중 제일 좋은거」): 테마별 본 종목 거래대금 합 × 평균 등락률(플러스만) 큰 순 · 두 숫자 다 표시
  const themes = new Map(), totalV = body.reduce((a, c) => a + (c.m.valueEok ?? 0), 0) || 1;
  for (const c of body) if (c.theme !== "미분류 급등" && c.inTop) { /* 9.29-185 경미: 상위 100 밖 관심 종목(설정으로 끌어온 것)은 주도 테마 합계에서 뺌(돈 쏠림 = 상위 100 기준) */ const t = themes.get(c.theme) || { name: c.theme, value: 0, rates: [], n: 0, cand: 0 }; t.value += c.m.valueEok ?? 0; if (c.m.rate !== null) t.rates.push(c.m.rate); t.n++; if (c.ok) t.cand++; themes.set(c.theme, t); }
  const topThemes = [...themes.values()].map((t) => { const rate = r1(avg(t.rates)); return { name: t.name, valueEok: t.value, share: r1((t.value / totalV) * 100), rate, n: t.n, cand: t.cand, upN: t.rates.filter((x) => x > 0).length, downN: t.rates.filter((x) => x < 0).length, /* 9.29-186 디렉터 「총 몇개중 몇개 오르는지 몇개 하락하는지」 */ upRatio: t.rates.length ? Math.round((t.rates.filter((x) => x > 0).length / t.rates.length) * 100) : null, /* 조사 #2 테마 안 오른 종목 비율(키움 테마그룹 화면 기준 · 표시만) */ power: rate > 0 ? Math.round((t.value / totalV) * 100 * rate * 10) / 10 : 0 }; })
    .filter((t) => t.rate > 0 && t.n >= 2).sort((a, b) => b.power - a.power || b.valueEok - a.valueEok).slice(0, PICK.THEME_TOP);
  const index = all.filter((c) => c.isIndex).map((c) => ({ code: c.code, name: c.name, rate: c.m.rate, crash: (c.m.rate ?? 0) <= PICK.CRASH_RATE, flow: c.flow, valueEok: c.m.valueEok, mult: c.m.mult }));
  // R11: 받은 일봉이 상장일부터 시작(첫 줄이 받은 범위 시작보다 늦음)하고 그날이 상장 3거래일 안
  const newList = all.filter((c) => c.m.listedDays <= PICK.NEW_LIST_DAYS && c.firstBar && c.firstBar > (stocks.find((s) => s.code === c.code).from || "")).map((c) => ({ code: c.code, name: c.name, day: c.m.listedDays, rate: c.m.rate, valueEok: c.m.valueEok }));
  const card = (c) => ({ code: c.code, name: c.name, theme: c.theme, themeSrc: c.themeSrc, role: c.role, score: c.score, parts: c.parts, flags: c.flags,
    rate: c.m.rate, prevRate: c.m.prevRate, nxtRate: c.nxtRate, valueEok: c.m.valueEok, mult: c.m.mult, prevMult: c.m.prevMult, new60: c.m.new60, breakout: c.m.breakout,
    nature: c.nature, up10N: c.m.up10N, market: c.market, cap: c.cap, flow: c.flow, flowScored: c.flowScored, mateOf: c.mateOf || null, close: c.m.close,
    orderbook: c.ob || null, chart: c.m.chart, multLive: c.m.multLive || false, upper: c.upper || false, nxtPrice: c.nxtPrice, fEst: c.fEst });
  return { date, slot, picks: pool.map(card), topThemes, index, nasdaq, newList, thin, obMin, scanned: all.length };
}

// 9.29-185 게이트 r1: 19:30 은 15:20 회차 호가를 따로 둔 파일(auto/observe/picks-1520.json)에서 읽음(picks.json 은 늦게 온 예약·수시가 덮을 수 있음)
// rec1520 = 15:20 회차 기록 { date, at, obMin, obRatio, ob:{code: orderbook}, thin:[{code,name,sell,buy}] }
export function rec1520Of({ date, at, obMin, obRatio = null, stocks = [], thin = [] }) {
  const ob = {}; for (const st of stocks) if (st && st.ob && st.ob.sell >= 0 && st.ob.buy >= 0) ob[st.code] = st.ob;
  return { app: "jangjeon-cockpit", kind: "picks-1520", v: 1, date, at, obMin, obRatio, ob, thin: (thin || []).map((x) => ({ code: x.code, name: x.name, sell: x.sell, buy: x.buy })) };
}
// 19:30 에 적용: 같은 날 기록이면 호가 넣고 15:20 thin 종목은 forceThin · 다른 날·없음 = 보류(호가 안 넣음) · 돌려줌 = { ok, obMin(15:20 기준 · 없으면 null), src }
export function apply1520(stocks, rec, date) {
  if (!rec || rec.date !== date || !rec.ob || typeof rec.ob !== "object") return { ok: false, obMin: null, src: "호가 보류(같은 날 15:20 기록 없음)" };
  const thin = new Set((rec.thin || []).map((x) => x && x.code));
  for (const st of stocks || []) { const o = rec.ob[st.code]; if (o) st.ob = { ...o }; if (thin.has(st.code)) st.forceThin = true; }
  return { ok: true, obMin: rec.obMin > 0 ? rec.obMin : null, src: "15:20 호가" + (rec.at ? "(" + rec.at + ")" : "") };
}

// 성과 기록: 지난 회차 picks 에 다음 거래일 시가·고가·종가(기준가 대비 %) 붙이기 — bars 는 코드별 일봉(정규장 종가로 바꾼 것)
// 9.29-185 전수검사 중대2: 다음 거래일 봉이 실행 날보다 앞일 때만 확정(final) · 다음 거래일 = 오늘이면(장중 값) 안 채움 · 예전에 장중 값으로 채운 줄(final 없음) = 다시 계산(못 하면 지움)
// 기준가 = p.base(19:30 회차 NXT 가격 · 있으면) → 없으면 그날 정규장 종가 · 40일 넘은 줄·다음 봉 없는 줄 = nextSkip 표시(건너뜀 · 지어내기 0)
export function fillNext(logRows, barsByCode, { runDate = null } = {}) {
  let filled = 0;
  for (const row of Array.isArray(logRows) ? logRows : []) for (const p of row.picks || []) {
    if (p.next && p.next.final) continue;
    const bars = barsByCode[p.code]; if (!bars) continue;
    const B = bars.filter((b) => Array.isArray(b) && typeof b[0] === "string");
    const i = B.findIndex((b) => b[0] === row.date), t = B[i], n = B[i + 1];
    if (i < 0 || !n || (runDate && n[0] >= runDate)) { if (p.next && !p.next.final) delete p.next; if (i >= 0 && !n && runDate && (Date.parse(runDate) - Date.parse(row.date)) / 864e5 >= 7) p.nextSkip = "다음 봉 없음(거래정지 등)"; continue; } // 7일 넘게 다음 봉이 없으면 표시만
    const base = p.base > 0 ? p.base : t[4];
    p.next = { date: n[0], close: r1(pct(n[4], base)), high: r1(pct(n[2], base)), open: r1(pct(n[1], base)), base, final: true }; delete p.nextSkip; filled++;
  }
  return filled;
}
