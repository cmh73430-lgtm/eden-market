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
  // 9.29-187 티켓 A5: 급등 +15%↑ 종목은 매도 호가가 원래 얇음(KH바텍 11-30 +19.8% · 대금 1225억 · 매도 10호가 0.71억 = 탈락 실례 · C팀) → 매수 쪽만 봄
  OB_SURGE_RATE: 15,
  // 9.29-187 A5: 전날 배수만으로 통과한 종목은 오늘 +3% 이상일 때만(스피어 +0.2%·휴림로봇 +1.8% 오선정 실례 · C팀)
  PREV_ONLY_RATE: 3,
  // 9.29-187 A6: ★ 대장 돌파 점수는 성과 표본(★ 붙은 후보의 확정 다음날 성과) 100건 쌓일 때까지 보류(표시만) · B팀 38건 ★ -0.5% vs 비★ +1.9% = 근거 없음
  STAR_MIN_SAMPLES: 100,
  // 9.29-187 A3: 대형주 테마 = 시총 상위 10종목 몫이 테마 거래대금의 50%↑ → 주도 테마에서 뺌(server/surge.js RANKC_TOP10_SHARE 0.5 와 같은 기준)
  BIG10_SHARE: 0.5,
  THEME_MIN_N: 3,     // 9.29-187 A1: 주도 테마 = 테마 구성 3종목↑(1~2종목 테마가 평균만 높아 1위 되는 것 막음)
  // 9.29-187 A1 dry 실측(11-30 12:45): 김밥(냉동김밥 등) 거래대금 합 22억(한성기업 상한가 1종목) · 유심(USIM) 3억이 2·3위로 올라옴 → 돈 몰림 아님
  THEME_MIN_VALUE: 500, // 테마 구성 거래대금 합 500억↑만 주도 테마
  THEME_MIN_UP5: 2,     // +5%↑ 종목 2개↑(한 종목만 급등한 테마 제외)
  THEME_DETAIL_MIN: 8,  // 상세 받을 테마 = 구성 8종목↑(요청 아낌 · 11-30 실측 유심 5·김밥 6종목 = 상세 받아도 돈 적어 빠짐)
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
export function metricsOf(bars, date, { todayValue = null, todayRate = null, todayHigh = null, nxtPrice = null, liveFrac = null, noHigh = false } = {}) {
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
    fromHigh: noHigh || !(high > 0) || !(closeNow > 0) ? null : r1(Math.min(0, (closeNow / high - 1) * 100)), // 9.29-187 B10 「오늘 고점 대비 -N%」(추격 주의 · 고가 = 오늘 일봉 고가 · 19:30 = NXT 가격 포함 · 고가 모르면 null)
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
// 9.29-187 A5: 전날 배수만 3↑(오늘 배수 3 미만)이면 오늘 +3%↑ 일 때만(스피어 +0.2%·휴림로봇 +1.8% 실례) · 보고서 정답 중 전날 배수형(한진칼 11-09 오늘 2.8·전날 4.3·+9.8%)은 그대로 통과
export const qualifies = (m) => !!m && (m.rate ?? 0) > 0 && ((m.mult ?? 0) >= PICK.MULT_MIN || ((m.prevMult ?? 0) >= PICK.MULT_MIN && (m.rate ?? 0) >= PICK.PREV_ONLY_RATE));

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
// 9.29-187 A2(A팀 원인①): today = 네이버 테마 목록의 오늘 값(Map 이름 → { rate: 테마 평균 등락률, rise: 오른 종목 수, total }) · 주면 「본 종목에 많이 걸린 넓은 테마」 대신 오늘 실제로 움직인 테마(평균 등락률 큰 순 · 오른 종목 2↑ · 구성 3↑) 우선
//   예: 아톤·드림시큐리티 = 보안주(정보)(본 종목 52) ✕ → 양자암호/양자컴퓨팅(11-30 12:37 실측 평균 +11.48% · 26종목 중 25 오름) · today 없으면 예전 규칙(본 종목에 많이 걸린 테마)
export function assignThemes(cands, { interest = {}, map = null, generic = /지주사|밸류업|대표주|신규상장/, aliases = {}, today = null } = {}) {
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
    if (today && today.size) {
      const tv = (n) => today.get(n), live = (codeThemes.get(c.code) || []).filter((n) => { const t = tv(n); return t && t.total >= PICK.THEME_MIN_N && t.rise >= 2 && t.rate > 0; });
      live.sort((a, b) => tv(b).rate - tv(a).rate || tv(b).rise / tv(b).total - tv(a).rise / tv(a).total || (inPool.get(b) || 0) - (inPool.get(a) || 0) || a.localeCompare(b));
      if (live.length) { c.theme = live[0]; c.themeSrc = "네이버 오늘"; continue; }
    }
    const ths = (codeThemes.get(c.code) || []).slice().sort((a, b) => (inPool.get(b) || 0) - (inPool.get(a) || 0) || a.localeCompare(b));
    if (ths.length && (inPool.get(ths[0]) || 0) >= 2) { c.theme = ths[0]; c.themeSrc = "네이버"; } else { c.theme = "미분류 급등"; c.themeSrc = null; }
  }
  return cands;
}

// R6 대장·후속(테마 안 후보끼리 거래대금 순) · R12 짝꿍(테마 안 상한가 묶인 종목이 있으면 상한가 아닌 최고 상승 후보) · 점수 · 표시
export function rankAndScore(cands, { closing = false, starOn = false } = {}) {
  const groups = new Map();
  for (const c of cands) { if (!groups.has(c.theme)) groups.set(c.theme, []); groups.get(c.theme).push(c); }
  for (const [th, g] of groups) {
    const ok = g.filter((c) => c.ok).sort((a, b) => (b.m.valueEok ?? 0) - (a.m.valueEok ?? 0));
    ok.forEach((c, k) => { c.role = th === "미분류 급등" ? null : k === 0 ? "대장" : k <= 2 ? "후속" : null; c.rank = k + 1; });
    // 9.29-187 A5(C팀 「단독 테마 자동 대장 +15 · 오늘 배수 3 미만에도 대장」): 테마 안 후보가 혼자인데 오늘 배수 3 미만이면 대장 안 붙임(전날 배수로만 들어온 종목)
    if (ok.length === 1 && ok[0].role === "대장" && !((ok[0].m.mult ?? 0) >= PICK.MULT_MIN)) { ok[0].role = null; ok[0].soloWeak = true; }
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
      star: star && starOn ? 10 : 0, cobuy: cobuy ? 10 : 0, warn: warn ? -10 : 0, retail: retailOnly ? -10 : 0,
    };
    c.score = Object.values(parts).reduce((s, x) => s + x, 0); c.parts = parts;
    c.starHeld = !!star && !starOn; // 9.29-187 A6: 표본 100건 전 = 표시만(점수 0)
    c.flags = [star && "★ 대장 돌파", warn && "⚠ 첫급등 종배 주의", c.mateOf && "짝꿍 후보", retailOnly && "⚠ 개인만 매수(외·기 매도)", c.sameTop && "대장 일치(상승·대금 1위)"].filter(Boolean);
    c.flowScored = big; // R10 중소형은 표시만
  }
  return cands;
}

// 한 회차 전부: stocks = [{ code, name, cap(억|null), bars, trend, live?:{value원, rate, high, nxtRate} }]
// 9.29-187: board = themeBoardOf() 결과(네이버 테마 목록·상세 · 있으면 주도 테마를 테마 구성 전체로 · 종목 테마 배정을 오늘 움직임으로) · starOn = ★ 점수 켬(표본 100건↑)
export function pick(stocks, { date, slot = null, interest = {}, map = null, indexNames = ["SK하이닉스", "삼성전자", "삼성전기"], nasdaq = null, obMin = PICK.ORDERBOOK_MIN, aliases = {}, board = null, starOn = false } = {}) {
  const closing = slot === "15:20" || slot === "19:30";
  const idx = new Set(indexNames);
  const all = [];
  for (const s of stocks || []) {
    const lv = s.live || {};
    const m = metricsOf(s.bars, date, { todayValue: lv.value ?? null, todayRate: lv.rate ?? null, todayHigh: lv.high ?? null, nxtPrice: lv.nxtPrice ?? null, liveFrac: lv.frac ?? null, noHigh: lv.noHigh === true });
    if (!m) continue;
    const vol = (s.bars.find((b) => b[0] === date) || [])[5];
    all.push({ code: s.code, name: s.name, market: s.market || null, cap: s.cap ?? null, m, nature: natureOf(m), flow: flowOf(s.trend, date, vol), nxtRate: lv.nxtRate ?? null, ob: s.ob || null, ok: !idx.has(s.name) && qualifies(m), isIndex: idx.has(s.name), firstBar: (s.bars[0] || [])[0] || null, upper: lv.upper === true, forceThin: s.forceThin === true, inTop: s.inTop !== false, nxtPrice: lv.nxtPrice ?? null, fEst: s.fEst || null });
  }
  // R5 호가(9.29-179 · 네이버 askingPrice): 매수·매도 10호가 합이 각각 1억 미만이면 탈락 · 호가 못 받은 종목 = 판정 보류(그대로 둠)
  const thin = [];
  // 9.29-185 전수검사 (가): 상한가 종목은 매도 잔량이 원래 0 근처(팔 사람 없음) → 매도 검사 생략 · 매수만(네이버 priceTop compareToPreviousPrice.name === "UPPER_LIMIT" · 실측 안랩 11-25 「상한」 UPPER_LIMIT)
  for (const c of all) if (c.ok && (c.forceThin || (c.ob && ((!c.upper && !((c.m.rate ?? 0) >= PICK.OB_SURGE_RATE) && c.ob.sell < obMin) || c.ob.buy < obMin)))) { /* 9.29-187 A5: +15%↑ 급등도 매수만 */ /* 185r1: forceThin = 19:30 에 15:20 에서 얇아 뺀 종목(그대로 뺌) */ c.ok = false; thin.push({ code: c.code, name: c.name, sell: c.ob.sell, buy: c.ob.buy }); }
  // 테마는 지수관련주 뺀 본 종목 전부에 붙임(주도 테마 = 거래대금 쏠림 × 상승 · 디렉터 11-25) · 대장·후속·점수는 후보끼리
  const body = all.filter((c) => !c.isIndex);
  assignThemes(body, { interest, map, aliases, today: board && board.today && board.today.size ? board.today : null }); rankAndScore(body, { closing, starOn });
  const pool = body.filter((c) => c.ok);
  pool.sort((a, b) => b.score - a.score || (b.m.valueEok ?? 0) - (a.m.valueEok ?? 0));
  // 주도 테마(디렉터 11-25 「거래대금 쏠리고 상승이 테마중 제일 좋은거」): 테마별 본 종목 거래대금 합 × 평균 등락률(플러스만) 큰 순 · 두 숫자 다 표시
  const themes = new Map(), totalV = body.reduce((a, c) => a + (c.m.valueEok ?? 0), 0) || 1;
  for (const c of body) if (c.theme !== "미분류 급등" && c.inTop) { /* 9.29-185 경미: 상위 100 밖 관심 종목(설정으로 끌어온 것)은 주도 테마 합계에서 뺌(돈 쏠림 = 상위 100 기준) */ const t = themes.get(c.theme) || { name: c.theme, value: 0, rates: [], n: 0, cand: 0 }; t.value += c.m.valueEok ?? 0; if (c.m.rate !== null) t.rates.push(c.m.rate); t.n++; if (c.ok) t.cand++; themes.set(c.theme, t); }
  const topThemesOld = [...themes.values()].map((t) => { const rate = r1(avg(t.rates)); return { name: t.name, valueEok: t.value, share: r1((t.value / totalV) * 100), rate, n: t.n, cand: t.cand, upN: t.rates.filter((x) => x > 0).length, downN: t.rates.filter((x) => x < 0).length, /* 9.29-186 디렉터 「총 몇개중 몇개 오르는지 몇개 하락하는지」 */ upRatio: t.rates.length ? Math.round((t.rates.filter((x) => x > 0).length / t.rates.length) * 100) : null, /* 조사 #2 테마 안 오른 종목 비율(키움 테마그룹 화면 기준 · 표시만) */ power: rate > 0 ? Math.round((t.value / totalV) * 100 * rate * 10) / 10 : 0 }; })
    .filter((t) => t.rate > 0 && t.n >= 2).sort((a, b) => b.power - a.power || b.valueEok - a.valueEok).slice(0, PICK.THEME_TOP);
  // 9.29-187 A1: 네이버 테마 상세(구성 전체 · 상위 100 밖 포함)가 있으면 그것으로 · 없으면(받기 실패) 예전 방식(상위 100 안 합계)
  const boardTop = board && Array.isArray(board.themes) && board.themes.length ? board.themes.filter((t) => !t.excluded && !t.small).slice(0, PICK.THEME_TOP).map((t) => ({ ...t, cand: body.filter((c) => c.ok && c.theme === t.name).length })) : null;
  const topThemes = boardTop || topThemesOld;
  const index = all.filter((c) => c.isIndex).map((c) => ({ code: c.code, name: c.name, rate: c.m.rate, crash: (c.m.rate ?? 0) <= PICK.CRASH_RATE, flow: c.flow, valueEok: c.m.valueEok, mult: c.m.mult }));
  // R11: 받은 일봉이 상장일부터 시작(첫 줄이 받은 범위 시작보다 늦음)하고 그날이 상장 3거래일 안
  const newList = all.filter((c) => c.m.listedDays <= PICK.NEW_LIST_DAYS && c.firstBar && c.firstBar > (stocks.find((s) => s.code === c.code).from || "")).map((c) => ({ code: c.code, name: c.name, day: c.m.listedDays, rate: c.m.rate, valueEok: c.m.valueEok }));
  const card = (c) => ({ code: c.code, name: c.name, theme: c.theme, themeSrc: c.themeSrc, role: c.role, score: c.score, parts: c.parts, flags: c.flags,
    rate: c.m.rate, prevRate: c.m.prevRate, nxtRate: c.nxtRate, valueEok: c.m.valueEok, mult: c.m.mult, prevMult: c.m.prevMult, new60: c.m.new60, breakout: c.m.breakout,
    nature: c.nature, up10N: c.m.up10N, market: c.market, cap: c.cap, flow: c.flow, flowScored: c.flowScored, mateOf: c.mateOf || null, close: c.m.close,
    orderbook: c.ob || null, chart: c.m.chart, multLive: c.m.multLive || false, upper: c.upper || false, nxtPrice: c.nxtPrice, fEst: c.fEst, fromHigh: c.m.fromHigh ?? null, starHeld: c.starHeld || false });
  return { date, slot, picks: pool.map(card), topThemes, themeSrc: boardTop ? "네이버 테마 구성 전체" : "거래대금 상위 100 안", bigExcluded: board && Array.isArray(board.themes) ? board.themes.filter((t) => t.excluded).slice(0, 5).map((t) => t.name) : [], index, nasdaq, newList, thin, obMin, scanned: all.length, starOn };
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

// ===== 9.29-187 테마 정확도 + 화면 추가(티켓 187 · 근거 work/도구/187/검토_종목테마.md A·B·C팀) =====
const nn = (x) => { if (x === null || x === undefined || x === "" || x === "N/A") return null; const v = Number(String(x).replace(/[,+%]/g, "")); return Number.isFinite(v) ? v : null; };
export const THEME_GENERIC = /지주사|밸류업|대표주|신규상장/; // server/surge.js GENERIC_RE 와 같은 목록
// 네이버 테마 목록 한 쪽(m.stock.naver.com/api/stocks/theme?page=N&pageSize=100) → [{ no, name, total, rate, rise, fall }]
// 실측 2026-11-30 12:37: groups[] = { no:426, name:"양자암호/양자컴퓨팅", totalCount:26, changeRate:"11.48", riseCount:25, fallCount:1 } · changeRate 큰 순 · 3쪽 ≈ 265 테마
export function parseThemeList(pages) {
  const out = [], seen = new Set();
  for (const j of Array.isArray(pages) ? pages : []) for (const g of (j && Array.isArray(j.groups) ? j.groups : [])) {
    if (!g || g.no === undefined || !g.name || seen.has(g.no)) continue; seen.add(g.no);
    out.push({ no: g.no, name: String(g.name).trim(), total: nn(g.totalCount) ?? 0, rate: nn(g.changeRate), rise: nn(g.riseCount) ?? 0, fall: nn(g.fallCount) ?? 0 });
  }
  return out;
}
// 테마 상세(m.stock.naver.com/api/stocks/theme/{no}?page=1&pageSize=100) → 구성 종목 [{ code, name, rate, value(억), cap(억), upper }]
// 실측 2026-11-30 12:37 theme/426: stocks[] = { itemCode, stockName, fluctuationsRatio:"29.97", accumulatedTradingValueRaw:"32186000000"(원), marketValueRaw(원), compareToPreviousPrice.name:"UPPER_LIMIT" }
export function parseThemeDetail(j) {
  return (j && Array.isArray(j.stocks) ? j.stocks : []).filter((s) => s && s.itemCode).map((s) => {
    const v = nn(s.accumulatedTradingValueRaw), vm = nn(s.accumulatedTradingValue), cap = nn(s.marketValueRaw);
    return { code: String(s.itemCode), name: String(s.stockName || ""), rate: nn(s.fluctuationsRatio), value: v !== null ? Math.round(v / 1e6) / 100 : vm !== null ? Math.round(vm) / 100 : null, cap: cap !== null ? Math.round(cap / 1e8) : nn(s.marketValue), upper: !!(s.compareToPreviousPrice && s.compareToPreviousPrice.name === "UPPER_LIMIT") };
  });
}
// 상세 받을 테마 고르기(요청 상한): 넓은 이름 빼고 구성 3↑ · 평균 등락률 큰 순 nRate + 오른 종목 수 큰 순 nRise(겹치면 한 번) · 최대 max
export function themesToDetail(list, { nRate = 10, nRise = 3, max = 12 } = {}) {
  const ok = (list || []).filter((t) => t && !THEME_GENERIC.test(t.name) && t.total >= PICK.THEME_DETAIL_MIN && (t.rate ?? 0) > 0);
  const a = ok.slice().sort((x, y) => y.rate - x.rate).slice(0, nRate), b = ok.slice().sort((x, y) => y.rise - x.rise || y.rate - x.rate).slice(0, nRise);
  const out = []; for (const t of [...a, ...b]) if (!out.some((x) => x.no === t.no)) out.push(t);
  return out.slice(0, max);
}
// 테마 판: list = parseThemeList · details = { no: parseThemeDetail 결과 } · top10 = Set(시총 상위 10 코드)
// 점수(power) = 대금 가중 등락률(Σ 대금×등락 ÷ Σ 대금 · 구성 전체) + 10%↑ 종목 수 — B팀 고칠 방향 「네이버 구성 전체 대금 가중 등락 + 10%↑ 종목 수(겹쳐 소속)」
// 한 종목이 여러 테마에 있으면 테마마다 셈 · 시총 상위 10 몫 50%↑ = excluded(A3 · server/surge.js RANKC_TOP10_SHARE) · 대장 = 그 테마 안 오른 종목 중 거래대금 1위(rankAndScore 대장 = 후보끼리 거래대금 순과 같은 자)
export function themeBoardOf({ list = [], details = {}, top10 = new Set() } = {}) {
  const today = new Map(); for (const t of list || []) if (t && t.name && !THEME_GENERIC.test(t.name)) today.set(t.name, { rate: t.rate ?? null, rise: t.rise, total: t.total }); // 218: 등락 없음 = null(0 으로 지어내지 않음 · 쓰는 곳 assignThemes `t.rate > 0` 은 0·null 둘 다 거짓 → 결과 같음)
  const themes = [];
  for (const t of list || []) {
    const st = details && details[t.no]; if (!Array.isArray(st) || !st.length || THEME_GENERIC.test(t.name)) continue;
    const rated = st.filter((s) => typeof s.rate === "number"); if (rated.length < PICK.THEME_MIN_N) continue;
    const V = rated.reduce((a, s) => a + (s.value > 0 ? s.value : 0), 0);
    const wRate = V > 0 ? rated.reduce((a, s) => a + (s.value > 0 ? s.value * s.rate : 0), 0) / V : null; // 218: 거래대금 0 = 가중값 없음(null) · 점수(power)는 단순평균으로 셈하고 powerBy 「단순평균」 표시(옛 동작과 같은 수 · 이름만 정직)
    const big = rated.reduce((a, s) => a + (top10.has(s.code) && s.value > 0 ? s.value : 0), 0);
    const up = rated.filter((s) => s.rate > 0), up10 = rated.filter((s) => s.rate >= PICK.RATE_STRONG).length, upperN = rated.filter((s) => s.upper || s.rate >= PICK.LIMIT_RATE).length;
    /* 221 검사4 4번: 테마 판 대장 = 오른 종목 중 거래대금 1위(돈 기준) — C 칸 leaderStrengthOf(테마 돈 몫 5%↑ 중 상승률 1위)와 기준이 다름을 알고 그대로 둠: 이 값은 검색기 탭 「대장」 표시와 테마 뉴스 받을 종목(pick-leaders newsFor)에 쓰여 바꾸면 테마 재료(C 점수)가 달라지는데 지난 뉴스는 다시 받을 수 없어 지난 기록 맞힘을 잴 수 없음 */
    const lead = up.slice().sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0] || null;
    themes.push({ no: t.no, name: t.name, n: rated.length, total: t.total, valueEok: Math.round(V), rate: r1(avg(rated.map((s) => s.rate))), wRate: wRate === null ? null : r1(wRate), upN: up.length, downN: rated.filter((s) => s.rate < 0).length, up10, upperN,
      upRatio: Math.round((up.length / rated.length) * 100), power: r1((wRate ?? avg(rated.map((s) => s.rate))) + up10), ...(wRate === null ? { powerBy: "단순평균" } : {}), big10: V > 0 ? r1((big / V) * 100) : null, excluded: V > 0 && big / V >= PICK.BIG10_SHARE, small: V < PICK.THEME_MIN_VALUE || rated.filter((s) => s.rate >= 5).length < PICK.THEME_MIN_UP5,
      leader: lead ? { code: lead.code, name: lead.name, rate: lead.rate, upper: lead.upper || lead.rate >= PICK.LIMIT_RATE } : null,
      risers: up.slice().sort((a, b) => b.rate - a.rate || (b.value ?? 0) - (a.value ?? 0)).slice(0, 15).map((s) => ({ code: s.code, name: s.name, rate: s.rate, valueEok: s.value === null ? null : Math.round(s.value) })) });
  }
  themes.sort((a, b) => b.power - a.power || b.valueEok - a.valueEok);
  return { today, themes };
}
// 그날 움직인 테마 구성을 theme-map 에 덧붙임(상세 받은 테마 = 오늘 네이버 구성 · 묵은 표에 없던 새 종목도 배정 · A팀 원인③)
export function mergeMap(map, list, details) {
  const themes = (map && Array.isArray(map.themes) ? map.themes : []).map((t) => ({ ...t, codes: [...(t.codes || [])] }));
  for (const t of list || []) { const st = details && details[t.no]; if (!Array.isArray(st)) continue; let m = themes.find((x) => x.no === t.no || x.name === t.name); if (!m) { m = { no: t.no, name: t.name, codes: [] }; themes.push(m); } for (const s of st) if (!m.codes.includes(s.code)) m.codes.push(s.code); }
  return { ...(map || {}), themes };
}
// 종목 뉴스(m.stock.naver.com/api/news/stock/{code}?pageSize=5&page=1) → 오늘 기사 중 가장 최근 1건 { title, url, office, at } | null
// 실측 2026-11-30 12:40: [ { total, items:[{ officeName, datetime:"202611300927", title, mobileNewsUrl }] } ] · 오늘(date) 기사 없으면 null(지난 기사로 지어내지 않음)
// dry 실측(11-30 12:45): 「가장 최근 기사」만 고르면 시황 기사(「코스피, 증안펀드 기대감에…」·「인기 검색 종목 20選」)가 걸림 → 오늘 기사 목록(newsItemsOf · 최대 5)에서 제목에 종목 이름이 든 것만(newsPick · 없으면 null)
export function newsItemsOf(j, date) {
  const d8 = String(date || "").replace(/-/g, ""), items = [];
  const dec = (t) => String(t).replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  for (const g of Array.isArray(j) ? j : []) for (const it of (g && Array.isArray(g.items) ? g.items : [])) if (it && it.title && String(it.datetime || "").startsWith(d8)) {
    const url = /^https:\/\/n\.news\.naver\.com\//.test(String(it.mobileNewsUrl || "")) ? String(it.mobileNewsUrl) : it.officeId && it.articleId ? `https://n.news.naver.com/mnews/article/${it.officeId}/${it.articleId}` : null;
    if (url) items.push({ title: dec(it.title).slice(0, 80), url, office: it.officeName || null, at: String(it.datetime).slice(8, 10) + ":" + String(it.datetime).slice(10, 12), dt: String(it.datetime) });
  }
  items.sort((a, b) => (a.dt < b.dt ? 1 : -1));
  return items.slice(0, 5).map(({ dt, ...x }) => x);
}
// 9.29-188 2: 「오른 이유」 거르기(규칙 · LLM 0) — 제목에 종목 이름 + (오름 낱말 또는 그 종목 테마 낱말) 이고 부정·무관 낱말이 없는 기사만 · 없으면 null(표시 안 함)
// 실측 2026-11-30 네이버 종목 뉴스(오늘 기사) — 맞춘 예: 「인탑스 上·삼현 9% 급등…로봇주 동반 강세」(上·급등·강세) · 뺀 예: 「힐스테이트 민간임대 …」(임대) · 「…하도급 위반 …」(위반) · 「큐리언트, 706억원 유상증자 완료」(유상증자) · 「[서울데이터랩]개장 직후 인기 검색 종목 20選」(인기 검색)
export const NEWS_RISE = ["상한가", "급등", "강세", "↑", "上", "신고가", "수혜", "기대", "계약", "수주", "공급", "특징주", "폭등", "급상승", "상승", "올랐", "오른", "돌파", "호재", "테마", "동반", "흑자", "승인", "선정", "개발"];
export const NEWS_BAD = ["위반", "과징금", "분양", "임대", "소송", "유상증자", "횡령", "배임", "제재", "적발", "급락", "하락", "약세", "하한가", "입주", "청약", "인기 검색", "주주총회", "공시", "벌금", "리콜", "부진", "적자"];
// 테마 이름 → 낱말들: 「로봇(산업용/협동로봇 등)」 → 로봇 · 산업용 · 협동로봇 / 「피지컬 AI/휴머노이드 로봇」 → 피지컬 AI · 휴머노이드 로봇 · 휴머노이드 · 로봇
export function themeWords(name) {
  const out = new Set(); const t = String(name || "");
  const parts = t.replace(/[()（）]/g, "/").split(/[\/,·]/).map((x) => x.replace(/\s*등$/, "").trim()).filter((x) => x.length >= 2);
  for (const x of parts) { out.add(x); for (const w of x.split(/\s+/)) if (w.length >= 2 && !/^(대표주|관련주|관련)$/.test(w)) out.add(w); }
  return [...out];
}
export function newsPick(items, names, theme) {
  const ns = (names || []).filter((n) => typeof n === "string" && n.length >= 2), tw = themeWords(theme);
  let best = null, bestS = 0;
  for (const it of items || []) {
    const t = it.title; if (!ns.some((n) => t.includes(n))) continue;
    const rest = ns.reduce((a, n) => a.split(n).join(" "), t); // 종목 이름 자체에 든 글자(삼성「증권」·「로봇」틱스)가 오름·테마 낱말로 세어지지 않게 이름을 뺀 제목으로 본다
    if (NEWS_BAD.some((w) => rest.includes(w))) continue;
    const s = (NEWS_RISE.some((w) => rest.includes(w)) ? 2 : 0) + (tw.some((w) => rest.includes(w)) ? 1 : 0);
    if (s > bestS) { best = it; bestS = s; } // 같은 점수면 먼저(= 가장 최근) 기사 유지
  }
  return best;
}
export const newsOf = (j, date, names, theme) => newsPick(newsItemsOf(j, date), names, theme);
// 지수 투자자별(m.stock.naver.com/api/index/{KOSPI|KOSDAQ}/trend) → { indi, frgn, inst } 억원 · bizdate 가 그날일 때만
// 실측 2026-11-30 12:37 KOSPI: { bizdate:"20261130", personalValue:"-12,836", foreignValue:"+11,895", institutionalValue:"-4,064" } · 단위 억원(같은 날 11:52 뉴스1 「외국인 8800억 사자」와 같은 자릿수)
export function indexFlowOf(j, date) {
  if (!j || String(j.bizdate || "") !== String(date || "").replace(/-/g, "")) return null;
  const v = { indi: nn(j.personalValue), frgn: nn(j.foreignValue), inst: nn(j.institutionalValue) };
  return v.indi === null && v.frgn === null && v.inst === null ? null : v;
}
// 지난 후보 성적표(B11): picks-log 확정(next.final) 줄 → 다음 날 종가 평균·승률(종가 > 0)·표본 수 · 대장/후속/그 밖 · starN = ★ 붙은 확정 표본 수(A6 점수 켜는 기준)
// 9.29-188 1: 같은 날 같은 종목은 한 번만(15:20 줄 우선 · 19:30 줄은 그날 15:20 줄에 없던 종목만) — 표본·★ 개수 둘 다
export function dedupPicks(rows) {
  // 게이트 188 r1: 같은 날 안에서는 15:20 → 수시 → 19:30 순으로 먼저 본 줄만 셈(기록 줄 순서에 기대지 않음 · 예: 11-25 수시 10:40 이 15:20 보다 앞에 있어도 KH바텍은 15:20 의 「후속」으로)
  const rank = (slot) => { const t = String(slot || ""); return t === "15:20" ? 0 : t.startsWith("수시") ? 1 : t === "19:30" ? 2 : 3; };
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && Array.isArray(r.picks)).map((r, k) => ({ r, k }));
  list.sort((a, b) => (String(a.r.date) < String(b.r.date) ? -1 : String(a.r.date) > String(b.r.date) ? 1 : 0) || rank(a.r.slot) - rank(b.r.slot) || a.k - b.k);
  const out = [], seen = new Set();
  for (const { r } of list) for (const p of r.picks) {
    if (r.date && p && p.code) { const key = r.date + "|" + p.code; if (seen.has(key)) continue; seen.add(key); }
    out.push(p);
  }
  return out;
}
export function scorecardOf(rows) {
  const g = { all: [], 대장: [], 후속: [], 기타: [] }; let star = 0;
  for (const p of dedupPicks(rows)) {
    if (!(p.next && p.next.final && typeof p.next.close === "number")) continue;
    g.all.push(p.next.close); g[p.role === "대장" ? "대장" : p.role === "후속" ? "후속" : "기타"].push(p.next.close);
    if ((p.flags || []).some((f) => String(f).startsWith("★"))) star++;
  }
  const one = (xs) => (xs.length ? { n: xs.length, avg: r1(xs.reduce((a, x) => a + x, 0) / xs.length), win: Math.round((xs.filter((x) => x > 0).length / xs.length) * 100) } : { n: 0, avg: null, win: null });
  return { all: one(g.all), lead: one(g.대장), follow: one(g.후속), other: one(g.기타), starN: star, min: PICK.STAR_MIN_SAMPLES };
}
// 직전 회차 대비 순위 변화(13): prevNames = 직전 같은 날 회차 주도 테마 이름 순 · 돌려줌 = 숫자(+ 오름 · - 내림 · 0 같음) | "NEW" | null(직전 없음)
export function rankMove(name, idx, prevNames) {
  if (!Array.isArray(prevNames)) return null;
  const k = prevNames.indexOf(name); return k < 0 ? "NEW" : k - idx;
}
// 회차 기록 파일(7 · auto/observe/picks-themes.json): 오늘 회차들(시각·본 종목·후보·주도 테마 5·후보 테마별 개수 상위 12) + 날짜별 마지막 주도 테마 5·처음 1위 된 시각 · 최근 THEMES_DAYS 일만 · 지난 날은 요약만
export const THEMES_DAYS = 10;
// 9.29-187 B9·8: last = 이 회차 후보(코드·이름 · 다음 회차 NEW·빠짐 원천) · newsCache = 오늘 뉴스 캐시(다음 회차가 30분 안이면 다시 안 받음) — picks.json 은 안 읽음(185r1 원칙)
export function themesRecOf(prev, { date, at, slot, scanned, picks = [], topThemes = [], newsCache = null, starOn = null }) {
  const rec = prev && prev.kind === "picks-themes" && prev.days && typeof prev.days === "object" ? prev : { app: "jangjeon-cockpit", kind: "picks-themes", v: 1, days: {} };
  const d = rec.days[date] || { top5: [], top1: {}, runs: [] };
  const names = topThemes.map((t) => t.name), cnt = {}; for (const p of picks) if (p.theme) cnt[p.theme] = (cnt[p.theme] || 0) + 1;
  const counts = Object.fromEntries(Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 12));
  d.runs = (d.runs || []).filter((r) => r.at !== at).concat([{ at, slot, scanned, cand: picks.length, top5: names, counts }]).slice(-100);
  if (names[0] && !(d.top1 || {})[names[0]]) d.top1 = { ...(d.top1 || {}), [names[0]]: at };
  if (String(slot) !== "19:30" || !(d.top5 || []).length) d.top5 = names; // 날짜 마지막 주도 테마 = 장중·15:20 마지막(19:30 은 덮지 않음 · 그날 첫 기록이면 넣음)
  d.at = at; d.last = { at, picks: picks.map((p) => ({ code: p.code, name: p.name })) }; if (newsCache) d.newsCache = newsCache; if (typeof starOn === "boolean" && typeof d.starOn !== "boolean") d.starOn = starOn; /* 9.29-188 1: ★ 점수 켬/끔 = 그날 첫 판정 고정 */ rec.days[date] = d;
  for (const k of Object.keys(rec.days).sort().slice(0, -THEMES_DAYS)) delete rec.days[k];
  for (const k of Object.keys(rec.days)) if (k !== date) { delete rec.days[k].runs; delete rec.days[k].last; delete rec.days[k].newsCache; delete rec.days[k].starOn; }
  rec.updatedAt = Date.now();
  return rec;
}
// 며칠째(15): 오늘 포함 · 앞 거래일(prevBiz 로 하루씩 뒤로) 기록의 주도 테마 5 안에 이어서 있던 날 수 · 기록 끊기면 멈춤
export function streakOf(rec, name, date, prevBiz) {
  let n = 1, d = date;
  for (let k = 0; k < 30; k++) { d = prevBiz(d); const x = rec && rec.days && rec.days[d]; if (!x || !Array.isArray(x.top5) || !x.top5.includes(name)) break; n++; }
  return n;
}

// ===== 9.29-189 테마 맞힌 비율(디렉터 승인 · 티켓 189): 검색기 15:20 주도 테마 위 3 · ④ 장중 주도 테마(leaders-ab pick.a 3개) ↔ 그날 시장 정답 =====
// 정답 = 그날 날짜 파일 close.themes(네이버 테마 평균 등락률 순위 · 순서 그대로) 중 구성 10종목↑ 위 10개 이름 · 실측 2026-11-25~11-30 ④ 6/12(검색기 15:20 기록은 189 부터 쌓음)
export const THEME_HIT = { KEEP: 60, TOP: 5, PICK: 3, TRUTH_K: 10, TRUTH_MIN_N: 10, MIN_DAYS: 5, N: 20 };
// 15:20 주도 테마 날짜별 기록(auto/observe/picks-themes-1520.json): 같은 날 = 덮어씀 · 최근 60일
export function themes1520Of(prev, { date, top, shadow = null, values = null, at = null }) { // 9.29-190: shadow = 새 기준 위 5 이름 · values = { 테마: 구성 거래대금 합(억) }(열기 원천) · at = 잰 시각
  const rec = prev && prev.kind === "picks-themes-1520" && Array.isArray(prev.days) ? { ...prev, days: prev.days.slice() } : { app: "jangjeon-cockpit", kind: "picks-themes-1520", v: 1, days: [] };
  const names = (Array.isArray(top) ? top : []).map((t) => (t && typeof t === "object" ? t.name : t)).filter((x) => typeof x === "string" && x).slice(0, THEME_HIT.TOP);
  if (!date || !names.length) return rec;
  const day = { date, top: names };
  const sh = (Array.isArray(shadow) ? shadow : []).map((t) => (t && typeof t === "object" ? t.name : t)).filter((x) => typeof x === "string" && x).slice(0, THEME_HIT.TOP);
  if (sh.length) day.shadow = sh;
  const parts = {}; for (const t of (Array.isArray(shadow) ? shadow : []).slice(0, THEME_HIT.TOP)) if (t && typeof t === "object" && t.name && ("lead" in t || "news" in t || "prior" in t)) parts[t.name] = { lead: t.lead ? { name: t.lead.name, rate: t.lead.rate, both: t.lead.both, upper: t.lead.upper, pts: t.lead.pts } : null, news: t.news ? 1 : 0, prior: Number.isFinite(t.prior) ? t.prior : 0 }; // 9.29-191 새 기준 위 5 의 대장주·재료·며칠째(나중 분석용 · 없으면 칸 없음 = 189·190 기록과 같은 꼴)
  if (Object.keys(parts).length) day.parts = parts;
  if (values && typeof values === "object" && Object.keys(values).length) day.values = values;
  if (at) day.at = at;
  rec.days = rec.days.filter((d) => d && d.date !== date).concat([day]).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).slice(-THEME_HIT.KEEP);
  rec.updatedAt = Date.now();
  return rec;
}
// 정답 이름(위 10) · close.themes 없거나 10종목↑ 테마 0 = null(그날 건너뜀)
export function themeTruthOf(closeThemes) {
  if (!Array.isArray(closeThemes)) return null;
  const out = closeThemes.filter((t) => t && t.name && (t.count ?? t.n ?? 0) >= THEME_HIT.TRUTH_MIN_N).slice(0, THEME_HIT.TRUTH_K).map((t) => String(t.name).trim());
  return out.length ? out : null;
}
// pickerHist = themes1520Of 결과 · abHist = leaders-ab.json(rows[].pick.a) · closeByDate = { 날짜: close.themes } · aliases = config/picker-themes.json aliases(관심 이름 → 네이버 이름)
// before = 이 날짜 앞 날만(그날 마감 정답이 아직 확정 전) · 돌려줌 = 최근 n 일(검색기 기록 + 정답 있는 날) 각각 맞은 수/고른 수 합
export function themeHitScore({ pickerHist, abHist, closeByDate = {}, aliases = {}, n = THEME_HIT.N, before = null } = {}) {
  const canon = (x) => { const s = String(x || "").trim(); return String((aliases && aliases[s]) || s).trim(); };
  const hits = (list, truth) => { const T = new Set(truth.map(canon)); const L = [...new Set((list || []).map(canon))].slice(0, THEME_HIT.PICK); return { hit: L.filter((x) => T.has(x)).length, of: L.length }; };
  const abBy = {}; for (const r of (abHist && Array.isArray(abHist.rows) ? abHist.rows : Array.isArray(abHist) ? abHist : [])) if (r && r.date && r.pick && Array.isArray(r.pick.a) && r.pick.a.length) abBy[r.date] = r.pick.a;
  const days = [];
  for (const d of (pickerHist && Array.isArray(pickerHist.days) ? pickerHist.days : [])) {
    if (!d || !d.date || !Array.isArray(d.top) || !d.top.length || (before && d.date >= before)) continue;
    const truth = themeTruthOf(closeByDate[d.date]); if (!truth) continue;
    days.push({ date: d.date, picker: hits(d.top, truth), shadow: Array.isArray(d.shadow) && d.shadow.length ? hits(d.shadow, truth) : null, ab: abBy[d.date] ? hits(abBy[d.date], truth) : null }); // 9.29-190 새 기준(shadow) 위 3 도 같은 정답으로
  }
  days.sort((a, b) => (a.date < b.date ? -1 : 1));
  const last = days.slice(-n), sum = (k) => last.reduce((a, x) => (x[k] ? { hit: a.hit + x[k].hit, of: a.of + x[k].of } : a), { hit: 0, of: 0 });
  return { n: last.length, min: THEME_HIT.MIN_DAYS, ok: last.length >= THEME_HIT.MIN_DAYS, picker: sum("picker"), shadow: sum("shadow"), shadowDays: last.filter((x) => x.shadow).length, ab: sum("ab"), abDays: last.filter((x) => x.ab).length, days: last };
}

/* 9.29-192 디렉터 객관식 「정확도 %」: ④ A·B·C·D 칸 이름 옆 「맞힘 NN%」 — 같은 정답(themeTruthOf · 마감 상위 10 · 구성 10종목↑) · 같은 셈(그날 고른 3개 중 정답에 든 수 ÷ 고른 수 · 별칭 적용)
   A·B·D = leaders-ab 줄의 그날 마지막 회차(pick.a · pick.b · pick.c) · C = 검색기 15:20 새 기준 위 3(189~191 기록 shadow) · 오늘 뺌(before) · 최근 n(20) 거래일 · min(5)일 미만 = ok false(「쌓는 중」) · 고른 날 없는 칸 = 없음 */
/* 9.29-194 4절 ④ 채점 15:20 기준(디렉터 객관식): at("15:20") 주면 A·B·D = 그날 at 이하 가장 늦은 회차 — 원천 = leaders-ab 줄 p1520(194 마감 채점부터) → 없으면 runsBy[날짜](날짜 파일 abRuns) · 둘 다 없는 날 = 안 셈 · at 없으면 옛 동작(마지막 회차 pick) */
export function runAtOf(runs, at) { const xs = (Array.isArray(runs) ? runs : []).filter((r) => r && typeof r.at === "string" && r.at <= at && ((Array.isArray(r.a) && r.a.length) || (Array.isArray(r.b) && r.b.length) || (Array.isArray(r.c) && r.c.length))); return xs.length ? xs.reduce((m, r) => (r.at >= m.at ? r : m)) : null; }
export function colHitOf({ abHist, pickerHist, closeByDate = {}, aliases = {}, n = THEME_HIT.N, before = null, days: cal = null, at = null, runsBy = null } = {}) { /* 9.29-192 r1 게이트 [REJECT 2]: cal = 오늘 앞 최근 n 거래일 달력(모든 칸 같은 창) · 그 안에 자료 있는 날만 셈 · cal 없으면 칸마다 자료 있는 마지막 n 일(옛 동작) */
  const canon = (x) => { const s = String(x || "").trim(); return String((aliases && aliases[s]) || s).trim(); };
  const days = { a: [], b: [], c: [], d: [] };
  const win = Array.isArray(cal) && cal.length ? new Set(cal.slice(0, n)) : null;
  const push = (k, date, list) => { if (!date || (before && date >= before) || (win && !win.has(date)) || !Array.isArray(list) || !list.length) return; const truth = themeTruthOf(closeByDate[date]); if (!truth) return; const T = new Set(truth.map(canon)), L = [...new Set(list.map(canon))].slice(0, THEME_HIT.PICK); days[k].push({ date, hit: L.filter((x) => T.has(x)).length, of: L.length }); };
  if (at) { const ds = new Set([...(abHist && Array.isArray(abHist.rows) ? abHist.rows.map((r) => r && r.date) : []), ...Object.keys(runsBy || {})].filter(Boolean));
    for (const d of ds) { const row = (abHist && Array.isArray(abHist.rows) ? abHist.rows : []).find((r) => r && r.date === d), pr = row && row.p1520 && row.p1520.at && row.p1520.at <= at ? row.p1520 : runAtOf(runsBy && runsBy[d], at); if (!pr) continue; push("a", d, pr.a); push("b", d, pr.b); push("d", d, pr.c); } }
  else for (const r of (abHist && Array.isArray(abHist.rows) ? abHist.rows : [])) if (r && r.pick) { push("a", r.date, r.pick.a); push("b", r.date, r.pick.b); push("d", r.date, r.pick.c); }
  for (const d of (pickerHist && Array.isArray(pickerHist.days) ? pickerHist.days : [])) if (d) push("c", d.date, d.shadow);
  const out = { n, min: THEME_HIT.MIN_DAYS };
  for (const k of Object.keys(days)) { const xs = days[k].sort((x, y) => (x.date < y.date ? -1 : 1)).slice(-n); if (!xs.length) continue; const hit = xs.reduce((s, x) => s + x.hit, 0), of = xs.reduce((s, x) => s + x.of, 0); out[k] = { d: xs.length, hit, of, pct: of ? Math.round((hit / of) * 100) : null, ok: xs.length >= THEME_HIT.MIN_DAYS, from: xs[0].date, to: xs[xs.length - 1].date }; }
  const zero = { d: 0, hit: 0, of: 0, pct: null, ok: false }; /* 고른 기록은 있는데 채점된 날 0(오늘만 · 정답 전) = 「쌓는 중」 · D 는 자료 있을 때만 */
  if (abHist && Array.isArray(abHist.rows) && abHist.rows.some((r) => r && r.pick)) for (const k of ["a", "b"]) if (!out[k]) out[k] = Object.assign({}, zero);
  if (!out.c && pickerHist && Array.isArray(pickerHist.days) && pickerHist.days.some((d) => d && Array.isArray(d.shadow) && d.shadow.length)) out.c = Object.assign({}, zero);
  return out;
}

// ===== 9.29-190 새 기준(그림자) 주도 테마 — 디렉터 승인 「쌓인 뒤 비교」(티켓 190) =====
// 화면 순위(지금 기준 power)는 그대로 · 새 기준은 기록만(15:20 위 5) · 같은 정답으로 둘 다 매일 채점 → 5거래일↑ 쌓인 뒤 나은 쪽 채택.
// 거르기 = 지금과 같음(구성 거래대금 합 500억↑ · +5%↑ 2종목↑ · 시총 상위 10 몫 50%↑ 뺌 = board.themes 의 small·excluded).
// 새 기준 점수(shadow) = 지금 점수(power = 대금 가중 등락률 + 10%↑ 종목 수)
//   + 오른 비율 점수   = 오른 종목 수 ÷ 구성 수 × 5                      (0~5)
//   + 쏠림 점수       = 시장 전체 거래대금 위 30 안에 든 구성 종목 수 × 2
//   + 열기 점수       = 3 × (min(열기, 4) − 1)                          (−3~+9 · 열기 없음 = 0)
//   열기(heat) = 오늘 그 테마 구성 거래대금 합 ÷ 지난 15:20 기록 날들(최근 60일 · 오늘 뺌) 평균 · 지난 기록 3일 미만이면 null(만들지 않음 · 점수 0)
//   장중·마감 뒤 회차는 시각이 달라 쌓인 양이 다름 → 오늘 값·지난 값 모두 SHAPE_CURVE 로 15:20 기준에 맞춤(값 × 쌓인비율(15:20) ÷ 쌓인비율(그 시각)) · 쌓인 비율 0.05 미만(09:05 무렵 전) = null
//   + 대장주 점수(9.29-191 디렉터 「대장주 강도도 새 기준에 넣어」) = min(대장 등락률, 30) ÷ 10 + 둘 다 1위 1 + 상한가 1   (0~5 · 대장 없음 = 0)
//     대장 = 그 테마 구성 중 거래대금이 테마 합의 5%↑ 인 오른 종목 가운데 등락률 1위(같으면 거래대금 큰 쪽) · 몫 기준이라 장중·마감 시각과 무관
//     둘 다 1위 = 그 대장이 테마 구성 전체 거래대금 1위이기도 함 · 상한가 = 상세의 upper 표시 또는 등락률 29.5%↑
//   + 재료 점수(9.29-191 「재료랑 며칠째도」) = 오늘 「오른 이유」 기사 있으면 1 (0/1 · 규칙 · LLM 0)
//     = 이번 회차가 이미 받아 둔 종목 뉴스 캐시(newsCache · 오늘 기사만 · 요청 새로 0)에서 그 테마 오른 구성 종목들의 기사를 모아 newsPick(188 규칙: 이름 + 오름/테마 낱말 · 부정 낱말 뺌)이 고른 게 있으면 · 캐시 없음·기사 없음 = 0
//   + 며칠째 점수(9.29-191) = min(앞 거래일 연속 주도 테마 위 5 날 수, 3) × 1   (0~3 · 오늘 처음 = 0 → 이어진 테마를 더 침 · 원천 = picks-themes.json 날짜별 top5 · streakOf − 1 · 기록 없음 = 0)
//   최종: shadow = power + 오른비율×5 + 위30×2 + 3×(min(열기,4)−1) + [min(대장%,30)/10 + 둘다1위 1 + 상한 1] + 재료 1 + min(앞 연속일,3)
export const SHADOW = { UP_W: 5, TOP30: 30, TOP30_W: 2, HEAT_W: 3, HEAT_CAP: 4, HEAT_MIN_DAYS: 3, MIN_FRAC: 0.05, LEAD_SHARE: 0.05, LEAD_CAP: 30, LEAD_DIV: 10, LEAD_BOTH: 1, LEAD_UPPER: 1, NEWS_W: 1, STREAK_CAP: 3, STREAK_W: 1 };
// 재료: st = 구성 · newsCache = { 코드: { got, items(newsItemsOf = 오늘 기사) } } · 돌려줌 = { title, url, ... } 또는 null — 캐시에 있는 종목만 봄(요청 0)
export function themeNewsOf(st, newsCache, theme) {
  if (!newsCache || typeof newsCache !== "object") return null;
  const up = (Array.isArray(st) ? st : []).filter((s) => s && s.code && typeof s.rate === "number" && s.rate > 0);
  const items = []; for (const s of up) { const c = newsCache[s.code]; if (c && Array.isArray(c.items)) items.push(...c.items); }
  if (!items.length) return null;
  return newsPick(items, up.map((s) => s.name), theme);
}
// 며칠째: prior = 앞 거래일 연속 날 수(오늘 뺌) · 숫자 아님·음수 = 0
export const streakPtsOf = (prior) => (Number.isFinite(prior) && prior > 0 ? Math.min(Math.floor(prior), SHADOW.STREAK_CAP) * SHADOW.STREAK_W : 0);
// 대장주 강도: st = parseThemeDetail 구성 [{ code, name, rate, value(억), upper }] · 돌려줌 = { code, name, rate, valueEok, both, upper, pts } 또는 null(대장 없음)
export function leaderStrengthOf(st) {
  const rated = (Array.isArray(st) ? st : []).filter((s) => s && typeof s.rate === "number");
  const V = rated.reduce((a, s) => a + (s.value > 0 ? s.value : 0), 0); if (!(V > 0)) return null;
  const lead = rated.filter((s) => s.rate > 0 && s.value > 0 && s.value / V >= SHADOW.LEAD_SHARE).sort((a, b) => b.rate - a.rate || b.value - a.value)[0];
  if (!lead) return null;
  const topV = rated.filter((s) => s.value > 0).sort((a, b) => b.value - a.value)[0];
  const both = !!topV && topV.code === lead.code, upper = lead.upper === true || lead.rate >= PICK.LIMIT_RATE;
  const pts = Math.round((Math.min(lead.rate, SHADOW.LEAD_CAP) / SHADOW.LEAD_DIV + (both ? SHADOW.LEAD_BOTH : 0) + (upper ? SHADOW.LEAD_UPPER : 0)) * 100) / 100;
  return { code: lead.code, name: lead.name, rate: lead.rate, valueEok: Math.round(lead.value), both, upper, pts };
}
// 그 시각 값을 15:20 기준으로 맞춤 · 못 맞추면 null
export function to1520(valueEok, hm) {
  const f = curveFrac(hm, SHAPE_CURVE), base = curveFrac("15:20", SHAPE_CURVE);
  if (!(valueEok > 0) || f === null || f < SHADOW.MIN_FRAC) return null;
  return (valueEok * base) / f;
}
// hist = picks-themes-1520.json(days[].values = { 테마: 구성 거래대금 합(억) } · days[].at = 잰 시각) · 오늘(date) 이후 날은 안 씀
export function themeHeatOf(name, valueEok, { hist, date, hm }) {
  const now = to1520(valueEok, hm); if (now === null) return null;
  const past = [];
  for (const d of (hist && Array.isArray(hist.days) ? hist.days : [])) {
    if (!d || !d.date || (date && d.date >= date) || !d.values || !(d.values[name] > 0)) continue;
    const v = to1520(d.values[name], d.at || "15:20"); if (v !== null) past.push(v);
  }
  if (past.length < SHADOW.HEAT_MIN_DAYS) return null;
  const avgPast = past.reduce((a, x) => a + x, 0) / past.length;
  return avgPast > 0 ? Math.round((now / avgPast) * 100) / 100 : null;
}
// board = themeBoardOf 결과 · details = { 테마번호: parseThemeDetail } · top30 = Set(시장 전체 거래대금 위 30 코드) · 돌려줌 = 새 기준 위 top 개
export function shadowThemesOf({ board, details = {}, top30 = new Set(), hist = null, date = null, hm = "15:20", top = PICK.THEME_TOP, newsCache = null, prior = null } = {}) { // 9.29-191: newsCache = 이번 회차 뉴스 캐시 · prior = { 테마: 앞 거래일 연속 날 수 }
  if (!board || !Array.isArray(board.themes)) return null;
  const r1s = (x) => Math.round(x * 10) / 10;
  const out = board.themes.filter((t) => !t.excluded && !t.small).map((t) => {
    const st = Array.isArray(details[t.no]) ? details[t.no] : [];
    const top30N = new Set(st.filter((s) => top30.has(s.code)).map((s) => s.code)).size;
    const heat = themeHeatOf(t.name, t.valueEok, { hist, date, hm });
    const upPts = t.n ? (t.upN / t.n) * SHADOW.UP_W : 0, topPts = top30N * SHADOW.TOP30_W, heatPts = heat === null ? 0 : SHADOW.HEAT_W * (Math.min(heat, SHADOW.HEAT_CAP) - 1);
    const lead = leaderStrengthOf(st), leadPts = lead ? lead.pts : 0; // 9.29-191 대장주 강도
    const nw = themeNewsOf(st, newsCache, t.name), newsPts = nw ? SHADOW.NEWS_W : 0; // 9.29-191 재료
    const days = prior && Number.isFinite(prior[t.name]) ? prior[t.name] : 0, dayPts = streakPtsOf(days); // 9.29-191 며칠째
    return { name: t.name, shadow: r1s(t.power + upPts + topPts + heatPts + leadPts + newsPts + dayPts), power: t.power, upRatio: t.upRatio, top30N, heat, lead, news: nw ? nw.title : null, prior: days, valueEok: t.valueEok, avg: typeof t.rate === "number" && isFinite(t.rate) ? t.rate : null };
  }).sort((a, b) => b.shadow - a.shadow || b.valueEok - a.valueEok).slice(0, top);
  return shadowWeakLast(out);
}
// 213 디렉터 객관식 「고치기」: 종목 많고 단순평균 등락 약한 큰 묶음 테마가 대금 쏠림(대금 가중 등락·위30·열기)만으로 C 1위에 오르는 것 막음
//   약함(weak) = 위 top 개 안에서 단순평균 등락(avg = board t.rate · 구성 종목 등락 그냥 평균)이 그 안 최댓값 × SHADOW_WEAK.SHARE(0.5) 미만 → 뒤로(안정 정렬 · 위 top 개 묶음 그대로 · 순서만)
//   최댓값 ≤ 0 이거나 avg 없음 = 안 건드림 · 근거 = work/도구/213 sim(12-02~12-09 6일 장중 436회차: C 69.6→73.8% · R3 57.0→59.2% · 15:20 같음 · 시간대 7개 나빠진 칸 0) · 시험 중
export const SHADOW_WEAK = { SHARE: 0.5 };
export function shadowWeakLast(xs) {
  if (!Array.isArray(xs)) return xs;
  const rs = xs.map((t) => (t && typeof t.avg === "number" && isFinite(t.avg) ? t.avg : null)).filter((x) => x !== null), mx = rs.length ? Math.max(...rs) : null;
  if (!(mx > 0)) return xs.map((t) => ({ ...t, weak: false }));
  const isWeak = (t) => typeof t.avg === "number" && isFinite(t.avg) && t.avg < mx * SHADOW_WEAK.SHARE;
  const marked = xs.map((t) => ({ ...t, weak: isWeak(t) }));
  return [...marked.filter((t) => !t.weak), ...marked.filter((t) => t.weak)];
}
// 242 늦게 온 검색기 회차 막기 — 12-17 22:14 · 12-18 21:54 에 몇 시간 늦은 예약이 「수시」로 돌아 그날 정식 결과(15:20·19:30)가 든 picks.json 을 덮었다(기록 실측).
//  rows = picks-log.json 줄(정식 회차만 쌓임) · 돌려주는 값 = 건너뛸 이유(글) 또는 null(그대로 돎) · 그날 정식 줄이 하나도 없으면 막지 않음(빈칸보다 나음)
export const PICK_WIN = { "15:20": ["15:10", "15:40"], "19:30": ["19:20", "20:05"] }, PICK_LIVE_END = "15:05";
export function latePick({ slot, hm, date, rows } = {}) {
  const t = String(slot || ""), have = Object.keys(PICK_WIN).filter((s) => (Array.isArray(rows) ? rows : []).some((r) => r && r.date === date && r.slot === s));
  if (!have.length) return null;
  if (t.startsWith("수시")) return hm > PICK_LIVE_END ? `${date} 늦게 온 수시 회차(${hm}) — 그날 정식 결과(${have.join("·")}) 있음` : null;
  const w = PICK_WIN[t]; if (!w || (hm >= w[0] && hm <= w[1])) return null;
  // 같은 이름 줄이 있거나, 15:20 이 늦게 왔는데 더 뒤 회차(19:30) 결과가 이미 있으면 덮지 않음
  return have.some((s) => s >= t) ? `${date} 늦게 온 ${t} 회차(${hm} · 창 ${w[0]}~${w[1]} 밖) — 그날 정식 결과(${have.join("·")}) 있음` : null;
}
