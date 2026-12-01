// 9.29-193 검색기 B(「내 조건」 · 디렉터 매매 조건 · work/도구/193/지시.md) — 계산만(네트워크 0 · 순수 함수). 받는 쪽 = scripts/pick-leaders.mjs · 백테스트도 같은 함수.
// 필수(모두 만족): 거래대금 상위(상위 100 · 거래대금 순) · 거래대금 500억↑ · 주도 테마 소속(검색기 주도 테마 위 5 또는 C 종합 위 5 구성 종목) · +15%↑(정규장)
//   · 거래대금 전날 3배↑(그 시각 누적 값 그대로 · 시간 보정 안 함 · 전날 = 거래량×평균가((고+저+종)/3) 근사 — siseJson 에 거래대금 칸 없음)
//   · 위 저항까지 10%↑(신고가 = 통과) · 시총 1천억↑ · 호가 두터움(매수 1~5호가 각 1억↑ + 매수잔량 합 ≥ 매도잔량 합 × 2 · 상한가(매도잔량 0) = 별도 표시) · 연속 상승 2일까지(3거래일 연속 = 뺌)
// 가점(점수 순 · 근거 표시 · 각 1점): 정배열(5>20>60>120일선) · 전고점 돌파 또는 신고가 · 재료(오늘 오른 이유 뉴스 · 188 규칙) · 재무(최근 연간 영업이익 흑자 + 부채비율 200% 이하 · 네이버 연간 재무)
//   · 끼(최근 1년 상한가 1회↑ 또는 +15% 3회↑) · 수급(외국계 추정 순매수 + · 키움 꺼짐 = 표시만 · 디렉터는 MTS 로 직접 확인)
// 단계 완화(필수 통과 0종목일 때만): 1 호가 각 1억→5천만·잔량 2배→1.5배 — 9.29-194 디렉터 객관식(트레이더 6인 권고 · 194 지시.md 1절): 2·3단계(저항 7% · 전날 2배·+10%) 삭제 · 1단계까지도 0 = 「오늘 없음」
//   안 푸는 조건 = 주도 테마 · 거래대금 500억 · 시총 1천억 · 연속 상승 2일까지 · 상승률 · 전날 배수 · 저항
// 9.29-194 「끼」 = 가점 → 감점 −1(백테스트 끼 있음 D+20 −4.0/−5.2 vs 없음 +1.7/+0.7 · 탐색 수준이라 1점만) · 「500억 빠진 판」 = 같은 규칙에서 500억만 뺀 그림자(기록·채점만 · over.value = 0)
// 저항 산출: 고른 날 앞 최근 250거래일(약 1년) 일봉 고가 중 「봉우리」(앞 5봉보다 높고 뒤 5봉 이상 · 같은 높이가 이어지면 첫 봉만 · 끝쪽은 남은 봉만 봄) 가운데 지금 가격보다 높은 것의 최솟값 = 제일 가까운 저항
//   지금 가격 ≥ 그 기간 최고 고가 = 신고가(저항 없음 → 통과) · 앞 봉 20개 미만 = 「저항 자료 부족」(통과 아님)
// 투자 권유 아님 · 자동 주문 0.

export const PB = {
  VALUE_MIN: 500, CAP_MIN: 1000, STREAK_MAX: 2, LEVELS: 5,
  BASE: { ob: 1e8, ratio: 2, res: 10, mult: 3, rate: 15 },
  RELAX: [
    { step: 1, ob: 5e7, ratio: 1.5, label: "완화 1단계 · 호가 각 5천만·잔량 1.5배" },
  ],
  PIVOT_W: 5, LOOKBACK: 250, RES_MIN_BARS: 20, NEWHIGH_YEAR: 200,
  MA: [5, 20, 60, 120], KKI_RATE: 15, KKI_N15: 3, LIMIT_RATE: 29.5, DEBT_MAX: 200,
  FROM_HM: "14:30",  // 장 후반 판정: 14:30 이후 회차 · 15:20 기준
  HIST_DAYS: 380,    // 1년 일봉(달력 일)
};
export const B_KEYS = [["value", "거래대금 500억"], ["cap", "시총 1천억"], ["theme", "주도 테마"], ["rate", "상승률"], ["mult", "전날 대비 거래대금"], ["streak", "연속 상승 2일까지"], ["res", "위 저항 여유"], ["ob", "호가 두터움"]];
const r1 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const okBar = (b) => Array.isArray(b) && typeof b[0] === "string" && b[4] > 0 && !(b[5] === 0 && !(b[1] > 0));
const before = (bars, date) => (Array.isArray(bars) ? bars : []).filter((b) => okBar(b) && b[0] < date).sort((a, b) => (a[0] < b[0] ? -1 : 1));

// 호가(stock.naver.com …/order-book?depth=10 · 실측 2026-12-01 005930: bidLevels[0] = 매수 1호가(가장 높은 값) · totalBidVolume·totalAskVolume = 잔량 합(주))
export function obLevelsOf(j) {
  if (!j || !Array.isArray(j.bidLevels) || !Array.isArray(j.askLevels)) return null;
  const n = (x) => { const v = Number(String(x ?? "").replace(/,/g, "")); return Number.isFinite(v) ? v : null; };
  const bl = j.bidLevels.map((x) => ({ p: n(x.price), v: n(x.volume) })).filter((x) => x.p > 0 && x.v !== null).sort((a, b) => b.p - a.p);
  const al = j.askLevels.map((x) => ({ p: n(x.price), v: n(x.volume) })).filter((x) => x.p > 0 && x.v !== null);
  const bidQ = n(j.totalBidVolume) ?? bl.reduce((a, x) => a + x.v, 0), askQ = n(j.totalAskVolume) ?? al.reduce((a, x) => a + x.v, 0);
  return { bids: bl.slice(0, PB.LEVELS).map((x) => Math.round(x.p * x.v)), bidQ, askQ, upper: askQ === 0 && bidQ > 0 };
}
// 연속 상승: 그날 포함 종가가 앞 거래일보다 높은 날이 몇 날 이어졌나(정지일 건너뜀)
export function streakUp(bars, date) {
  const B = (Array.isArray(bars) ? bars : []).filter((b) => okBar(b) && b[0] <= date).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (!B.length || B[B.length - 1][0] !== date) return null;
  let k = 0; for (let i = B.length - 1; i >= 1 && B[i][4] > B[i - 1][4]; i--) k++;
  return k;
}
// 전날 거래대금(억) 근사 = 거래량 × (고+저+종)/3 (백테_방법 3-1)
export function prevValueOf(bars, date) {
  const p = before(bars, date).pop(); if (!p || !(p[5] > 0)) return null;
  const typ = p[2] > 0 && p[3] > 0 ? (p[2] + p[3] + p[4]) / 3 : p[4];
  return Math.round((p[5] * typ) / 1e8);
}
// 저항(위 설명) · price = 판정 시각 가격
export function resistanceOf(bars, date, price, { w = PB.PIVOT_W, lookback = PB.LOOKBACK } = {}) {
  const P = before(bars, date).slice(-lookback), hi = P.map((b) => (b[2] > 0 ? b[2] : b[4]));
  if (P.length < PB.RES_MIN_BARS || !(price > 0)) return { dist: null, res: null, newHigh: null, peak: null, bars: P.length, short: true };
  const max = Math.max(...hi);
  const piv = []; for (let j = 0; j < hi.length; j++) { const lo = Math.max(0, j - w), up = Math.min(hi.length - 1, j + w); let ok = true; for (let k = lo; k <= up; k++) if (k < j ? hi[k] >= hi[j] : hi[k] > hi[j]) { ok = false; break; } if (ok) piv.push({ j, h: hi[j], full: j <= hi.length - 1 - w, d: P[j][0] }); }
  const full = piv.filter((x) => x.full), peak = full.length ? full[full.length - 1] : null;
  if (price >= max) return { dist: null, res: null, newHigh: true, year: P.length >= PB.NEWHIGH_YEAR, peak: peak ? { h: peak.h, d: peak.d } : null, bars: P.length };
  const above = piv.filter((x) => x.h > price).sort((a, b) => a.h - b.h)[0];
  return { dist: r1((above.h / price - 1) * 100), res: above.h, resD: above.d, newHigh: false, peak: peak ? { h: peak.h, d: peak.d } : null, bars: P.length };
}
// 정배열 5>20>60>120(그날 종가 포함) · 120봉 미만 = null
export function alignedOf(bars, date) {
  const B = (Array.isArray(bars) ? bars : []).filter((b) => okBar(b) && b[0] <= date).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((b) => b[4]);
  if (B.length < 120) return null;
  const ma = (n) => B.slice(-n).reduce((a, x) => a + x, 0) / n, m = PB.MA.map(ma);
  return { ok: m[0] > m[1] && m[1] > m[2] && m[2] > m[3], ma: m.map((x) => Math.round(x)) };
}
// 끼: 그날 앞 최근 250거래일 상한가(+29.5%↑) 횟수 · +15%↑ 횟수
export function kkiOf(bars, date) {
  const P = before(bars, date).slice(-(PB.LOOKBACK + 1)); let up15 = 0, upper = 0;
  for (let i = 1; i < P.length; i++) { const r = (P[i][4] / P[i - 1][4] - 1) * 100; if (r >= PB.KKI_RATE) up15++; if (r >= PB.LIMIT_RATE) upper++; }
  return { up15, upper, days: Math.max(0, P.length - 1) };
}
// 재무(m.stock.naver.com/api/stock/{code}/finance/annual · 실측 2026-12-01 005930: trTitleList[{key, isConsensus}] · rowList[{title:"영업이익"|"부채비율", columns:{key:{value}}}])
export function finOf(j) {
  const fi = j && j.financeInfo; if (!fi || !Array.isArray(fi.trTitleList) || !Array.isArray(fi.rowList)) return null;
  const n = (x) => { if (x === null || x === undefined || x === "-" || x === "") return null; const v = Number(String(x).replace(/,/g, "")); return Number.isFinite(v) ? v : null; };
  const row = (t) => fi.rowList.find((r) => r && r.title === t);
  const keys = fi.trTitleList.filter((t) => t && t.isConsensus === "N").map((t) => t.key).sort();
  for (const k of keys.reverse()) { const op = n(row("영업이익") && row("영업이익").columns && row("영업이익").columns[k] && row("영업이익").columns[k].value), debt = n(row("부채비율") && row("부채비율").columns && row("부채비율").columns[k] && row("부채비율").columns[k].value); if (op !== null) return { year: k.slice(0, 4), op, debt, ok: op > 0 && debt !== null && debt <= PB.DEBT_MAX }; }
  return null;
}

// 한 종목 판정 · c = { value(억), cap(억), theme(이름|null), rate, prevValue(억), streak, res(resistanceOf), ob(obLevelsOf) } · th = 단계 기준
// 돌려줌 = { pass, fail(첫 탈락 키|null), why{키: 글} }
export function judgeB(c, th = PB.BASE) {
  const why = {}, chk = [];
  chk.push(["value", typeof c.value === "number" && c.value >= (typeof th.value === "number" ? th.value : PB.VALUE_MIN)]); // 194: th.value = 0 → 500억 빠진 판(그림자)
  chk.push(["cap", typeof c.cap === "number" && c.cap >= PB.CAP_MIN]);
  chk.push(["theme", !!c.theme]);
  chk.push(["rate", typeof c.rate === "number" && c.rate >= th.rate]);
  chk.push(["mult", c.prevValue > 0 && typeof c.value === "number" && c.value >= th.mult * c.prevValue]);
  chk.push(["streak", typeof c.streak === "number" && c.streak <= PB.STREAK_MAX]);
  chk.push(["res", !!c.res && (c.res.newHigh === true || (typeof c.res.dist === "number" && c.res.dist >= th.res))]);
  const o = c.ob; chk.push(["ob", !!o && Array.isArray(o.bids) && o.bids.length >= PB.LEVELS && o.bids.every((x) => x >= th.ob) && (o.upper || (o.askQ >= 0 && o.bidQ >= o.askQ * th.ratio))]);
  why.value = typeof c.value === "number" ? Math.round(c.value).toLocaleString("ko-KR") + "억" : "모름";
  why.cap = typeof c.cap === "number" ? Math.round(c.cap).toLocaleString("ko-KR") + "억" : "모름";
  why.theme = c.theme || "주도 테마 아님";
  why.rate = typeof c.rate === "number" ? "+" + c.rate + "%" : "모름";
  why.mult = c.prevValue > 0 && typeof c.value === "number" ? "전날의 " + r1(c.value / c.prevValue) + "배(보정 없음)" : "전날 값 모름";
  why.streak = typeof c.streak === "number" ? c.streak + "일째 상승" : "모름";
  why.res = !c.res ? "일봉 모름" : c.res.short ? "저항 자료 부족(" + c.res.bars + "봉)" : c.res.newHigh ? (c.res.year ? "1년 신고가" : c.res.bars + "봉 중 최고") : "저항까지 " + c.res.dist + "%";
  why.ob = !o ? "호가 못 받음" : (o.upper ? "상한가(매도잔량 0) · " : "") + "매수 1~5호가 최소 " + (o.bids.length ? Math.round(Math.min(...o.bids) / 1e6) / 100 : 0) + "억 · 잔량 " + (o.askQ > 0 ? r1(o.bidQ / o.askQ) + "배" : "매도 0");
  const f = chk.find((x) => !x[1]);
  return { pass: !f, fail: f ? f[0] : null, ok: Object.fromEntries(chk), why };
}
export const thOf = (step) => { let th = { ...PB.BASE }; for (const r of PB.RELAX) if (r.step <= step) th = { ...th, ...Object.fromEntries(Object.entries(r).filter(([k]) => k !== "step" && k !== "label")) }; return th; };
export const stepLabel = (step) => (step === 0 ? "원래 조건(완화 0단계)" : (PB.RELAX.find((r) => r.step === step) || {}).label || "");
export const B_NONE = "오늘 없음"; // 9.29-194: 완화 1단계까지도 0종목

// 가점(각 1점 · 근거 글) · c 에 aligned · res · news · fin · kki · fEst · kiwoom 을 넣어 줌
export function bonusOf(c) {
  const it = [];
  const a = c.aligned; it.push({ k: "정배열", ok: !!(a && a.ok), why: !a ? "120일 자료 부족" : (a.ok ? "5>20>60>120일선" : "아님") });
  const r = c.res; const br = !!r && (r.newHigh === true || (r.peak && c.price > r.peak.h)); it.push({ k: "돌파·신고가", ok: br, why: !r || r.short ? "자료 부족" : r.newHigh ? (r.year ? "1년 신고가" : r.bars + "봉 중 최고") : r.peak ? (c.price > r.peak.h ? "전고점 " + r.peak.h.toLocaleString("ko-KR") + " 돌파" : "전고점 " + r.peak.h.toLocaleString("ko-KR") + " 아래") : "전고점 없음" });
  it.push({ k: "재료", ok: !!(c.news && c.news.title), why: c.news && c.news.title ? c.news.title : "오늘 오른 이유 뉴스 없음" });
  const f = c.fin; it.push({ k: "재무", ok: !!(f && f.ok), why: !f ? "재무 자료 없음" : (f.op > 0 ? "영업이익 흑자" : "영업이익 적자") + "(" + f.year + ") · 부채비율 " + (f.debt === null ? "모름" : f.debt + "%") + " · 기준 흑자+200% 이하" });
  const k = c.kki; it.push({ k: "끼", neg: true, ok: !!(k && (k.upper >= 1 || k.up15 >= PB.KKI_N15)), why: (!k ? "자료 없음" : "최근 1년 상한가 " + k.upper + "회 · +15% " + k.up15 + "회" + (k.days < PB.LOOKBACK ? " (자료 " + k.days + "일)" : "")) + " · 있으면 감점 1" }); // 194: 감점
  const fe = c.fEst && typeof c.fEst.net === "number" ? c.fEst.net : null; it.push({ k: "수급", ok: fe !== null && fe > 0, why: (fe === null ? "외국계 추정 없음" : "외국계 추정 " + (fe > 0 ? "+" : "") + fe.toLocaleString("ko-KR") + "주") + (c.kiwoom ? "" : " · 키움 꺼짐(외인·기관은 MTS 확인)") });
  return { score: it.filter((x) => x.ok && !x.neg).length - it.filter((x) => x.ok && x.neg).length, items: it }; // 194: 끼(neg) = −1
}

// 회차 판정: cands = 거래대금 상위(거래대금 순) 종목 판정 자료 · 돌려줌 = { step, label, picks, stat }
// stat.universe = 본 종목 수 · stat.funnel = 원래 조건 차례 탈락 수 [{k, label, drop, left}] · stat.failAny = 원래 조건 항목별 미달 수(서로 겹침 · 앞 조건 통과와 무관 · 저항·호가는 자료 있는 종목만) · stat.byStep = 단계별 통과 수
// 194: over = 단계 기준 위에 덮을 값(500억 빠진 판 = { value: 0 })
export function pickB(cands, { maxStep = PB.RELAX.length, over = null } = {}) {
  const C = (cands || []).filter(Boolean), stat = { universe: C.length, byStep: [], funnel: [], failAny: {} }, T = (s) => (over ? { ...thOf(s), ...over } : thOf(s));
  const j0 = C.map((c) => judgeB(c, T(0)));
  let left = C.length; for (const [k, label] of B_KEYS) { const drop = j0.filter((j) => j.fail === k).length; left -= drop; stat.funnel.push({ k, label, drop, left }); }
  for (const [k] of B_KEYS) stat.failAny[k] = j0.filter((j, i) => !j.ok[k] && (!(k === "res" || k === "ob") || (k === "res" ? !!C[i].res : !!C[i].ob))).length;
  let step = 0, picks = [];
  for (; step <= maxStep; step++) { const th = T(step); picks = C.map((c) => ({ c, j: judgeB(c, th) })).filter((x) => x.j.pass); stat.byStep.push(picks.length); if (picks.length) break; }
  if (step > maxStep) step = maxStep;
  return { step, label: picks.length ? stepLabel(step) : B_NONE, th: T(step), picks: picks.map(({ c, j }) => ({ c, why: j.why })), stat };
}

// ===== 9.29-194 시장 신호등(194 지시 3절) — 15:20 기준 3가지 · 이미 모으는 값 재사용(live.json program·intraRuns) + 지수 일봉 2요청(siseJson KOSPI·KOSDAQ 실측 2026-12-02 = 82줄 · 지수 값 그대로) =====
// 60일선 = 그날 포함 최근 60거래일 종가 평균(그날 값 = 판정 시각 지수) · 60봉 미만 = null(모름)
// 점수 s = 지수(둘 다 60일선 위 +1 · 하나라도 아래 −1 · 하나만 앎 = 그 하나 · 둘 다 모름 0) + 비차익 프로그램(순매수 +1 · 순매도 −1) + 외국인 선물(+1 · −1) · 0·모름 = 0
// 신호등 = s ≥ 2 좋음 · s ≤ −2 나쁨 · 나머지 보통 · 셋 다 모름 = null · 지수 하나라도 60일선 아래 = 「내림장 · B 쉬기 권장」 경고(막지 않음 · 표시만)
export const LIGHT = { MA: 60, GOOD: 2, BAD: -2, WARN: "내림장 · B 쉬기 권장" };
export function ma60Of(bars, date, now = null) {
  const B = (Array.isArray(bars) ? bars : []).filter((b) => Array.isArray(b) && typeof b[0] === "string" && b[4] > 0 && b[0] <= date).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((b) => [b[0], b[4]]);
  if (now > 0) { if (B.length && B[B.length - 1][0] === date) B[B.length - 1][1] = now; else B.push([date, now]); }
  if (B.length < LIGHT.MA || B[B.length - 1][0] !== date) return null;
  const c = B[B.length - 1][1], ma = B.slice(-LIGHT.MA).reduce((a, x) => a + x[1], 0) / LIGHT.MA;
  return { close: c, ma60: Math.round(ma * 100) / 100, above: c >= ma };
}
const sgn = (v) => (typeof v === "number" && Number.isFinite(v) ? (v > 0 ? 1 : v < 0 ? -1 : 0) : null);
export function lightOf({ kospi = null, kosdaq = null, nonArb = null, fut = null } = {}) {
  const ix = [kospi, kosdaq].filter((x) => x && typeof x.above === "boolean");
  const iS = ix.length ? (ix.every((x) => x.above) ? 1 : -1) : null, pS = sgn(nonArb), fS = sgn(fut);
  if (iS === null && pS === null && fS === null) return { k: null, s: null, warn: null };
  const s = (iS || 0) + (pS || 0) + (fS || 0), below = [["코스피", kospi], ["코스닥", kosdaq]].filter(([, x]) => x && x.above === false).map(([n]) => n);
  return { k: s >= LIGHT.GOOD ? "좋음" : s <= LIGHT.BAD ? "나쁨" : "보통", s, warn: below.length ? below.join("·") + " 60일선 아래 · " + LIGHT.WARN : null };
}

// ===== 9.29-194 호가 확인 3번(194 지시 2절) — 실제 도는 검색기 회차 값만 씀(새 요청 0) =====
// 실측(eden-market picks-themes.json 12-01 회차 · 깨우기 dispatch.ps1 54~63행): 장중 수시 = 5분마다 09:05~15:05 까지(15:10~15:40 은 스크립트가 「15:20」 으로 정하므로 수시 안 부름) → 15:05 와 15:20 사이 회차는 없음
// 그래서 칸 이름 = 실제 도는 회차 그대로(194 r1 정직 표기): 「15:00」(수시 14:55~15:04 중 15:00 에 가까운 회차) · 「15:05」(수시 15:05~15:14 중 15:05 에 가까운 회차) · 「15:20」(15:20 판정 회차 그 자체)
// 칸마다 그 회차가 받은 호가(order-book depth=10 · 검색기 A 위 20 + B 앞 조건 통과 종목) 한 줄 = { m: 매수 1~5호가 중 최소(원), n: 호가 수, b: 매수잔량, a: 매도잔량, u: 상한가 1 }
// 「두터움 유지」 = 세 칸 모두 있고 셋 다 원래 기준(1~5호가 각 1억↑ + 잔량 2배↑ · 상한가 = 통과) · 칸 모자라면 「모름(N/3)」 · 날짜별 보관(다른 날 덮어쓰기 0 · 같은 날 같은 칸 = 목표 시각에 더 가까운 회차만)
export const OB3 = { BUCKETS: [["15:00", "14:55", "15:04"], ["15:05", "15:05", "15:14"]], LAST: "15:20", KEEP: 60, N: 3 };
const hmMin = (t) => Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3, 5));
export function ob3Bucket(slot, hm) {
  if (slot === "15:20") return OB3.LAST;
  if (!String(slot).startsWith("수시")) return null;
  const b = OB3.BUCKETS.find(([, a, z]) => hm >= a && hm <= z); return b ? b[0] : null;
}
export const ob3Rec = (L) => (L && Array.isArray(L.bids) ? { m: L.bids.length ? Math.min(...L.bids) : 0, n: L.bids.length, b: L.bidQ, a: L.askQ, u: L.upper ? 1 : 0 } : null);
export function ob3Put(file, { date, bucket, at, obs } = {}) {
  const f = file && file.days && typeof file.days === "object" ? file : { app: "jangjeon-cockpit", kind: "track-ob3", v: 1, rule: "호가 확인 3번(15:00·15:05·15:20 = 실제 도는 회차) · 날짜별 보관", days: {} };
  if (!date || !bucket || !obs || !Object.keys(obs).length) return { file: f, put: false };
  const day = f.days[date] || (f.days[date] = {}), was = day[bucket], tgt = hmMin(bucket);
  if (was && was.at && Math.abs(hmMin(was.at) - tgt) < Math.abs(hmMin(at) - tgt)) return { file: f, put: false }; // 이미 목표에 더 가까운 회차
  day[bucket] = { at, ob: obs };
  const keep = Object.keys(f.days).sort().slice(-OB3.KEEP); f.days = Object.fromEntries(keep.map((d) => [d, f.days[d]]));
  f.updatedAt = Date.now();
  return { file: f, put: true };
}
export const ob3Thick = (x, th = PB.BASE) => !!x && x.n >= PB.LEVELS && x.m >= th.ob && (x.u === 1 || (x.a >= 0 && x.b >= x.a * th.ratio));
export function ob3Of(day, code) {
  const ks = [...OB3.BUCKETS.map((b) => b[0]), OB3.LAST], have = ks.map((k) => day && day[k] && day[k].ob && day[k].ob[code]).filter(Boolean);
  const thick = have.filter((x) => ob3Thick(x)).length;
  if (have.length < OB3.N) return { k: "모름", n: have.length, thick };
  return { k: thick === OB3.N ? "유지" : "아님", n: have.length, thick };
}
