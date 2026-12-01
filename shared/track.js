// 9.29-193 수익률 추적(채점) — 계산만(네트워크 0 · 순수 함수). 검색기 A·B · ④ 테마 대장주 공용 · 백테스트(work/도구/193/백테스트_방법.md)도 같은 함수를 씀.
// 기준가 = 고른 날 정규장 종가(장 후반 매수 · 백테_방법 3-2) · 파는 값 = D+1 시가·D+1 종가·D+3·D+5·D+10·D+20 종가(거래일 · 휴장 건너뜀)
// 기간 중 최고·최저 = D+1 ~ 지금까지 지난 마지막 채점일(최대 D+20)의 고가 최댓값·저가 최솟값(기준가 대비 %)
// 거래정지·상장폐지: 그 거래일 봉이 없거나 거래량 0·시가 0(네이버 siseJson 정지일 꼴 · 실측 카카오 2021-04-12~14 = [0,0,0,종가,0]) → 마지막 정상 종가로 셈 + stop 표시
// 비용(백테_방법 3-3): 매도세 0.20% · 수수료 매수·매도 각 0.015%(계좌 요율 칸) · 밀림 = 사고 팔 때 각각 0 / 0.3 / 0.6 / 1.0%
// 투자 권유 아님 · 자동 주문 0.

export const TRACK = {
  H: [["d1o", "D+1 시가"], ["d1c", "D+1 종가"], ["d3", "3일"], ["d5", "5일"], ["d10", "10일"], ["d20", "20일"]],
  K: { d1o: 1, d1c: 1, d3: 3, d5: 5, d10: 10, d20: 20 }, // 몇 번째 거래일
  LAST: 20,
  MIN_N: 5,          // 5건 미만 = 「쌓는 중」
  TAX: 0.2, FEE: 0.015, SLIPS: [0, 0.3, 0.6, 1.0],
  LIMIT_RATE: 29.5,  // 고른 날 종가 상한가(+29.5%↑) = 「체결 불확실」 묶음
  KEEP_DAYS: 90,     // 기록 보관·옛 기록 채워 넣기 창(달력 90일 ≈ 60거래일) — 193 r2 게이트: 같은 창이라 정리한 줄을 다시 넣지 않음
  FETCH_MAX: 100,    // 회차당 새로 받는 종목 수 상한(오래된 것부터 · 193 r2: 하루 최대 필요 ≈ (A 20 + B + 대장 9) × 채점일 6 ≈ 190 → 15:20·19:30 두 회차 200)
  SPLIT_MIN: 30,     // 9.29-194 신호등별·호가 3번 유지 나눠 보기 = 30건 미만 「쌓는 중」(194 지시 2·3절)
  TREND_N: 70,       // 정규장 종가 받는 거래일 수(채워 넣은 60거래일 전 기준가도 정규장 종가로 · 실측 investor-trend size=70 = 70줄)
};
const r2 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
const pct = (a, b) => (a > 0 && b > 0 ? (a / b - 1) * 100 : null);
const addDays = (d, n) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

// 거래일 달력: isHol(날짜) = 휴장이면 true(주말은 여기서 거름) · date 다음 거래일 n개
export function bizDaysAfter(date, n, isHol = () => false) {
  const out = []; let x = date;
  for (let k = 0; out.length < n && k < n * 3 + 30; k++) { x = addDays(x, 1); const w = new Date(x + "T00:00:00Z").getUTCDay(); if (w !== 0 && w !== 6 && !isHol(x)) out.push(x); }
  return out;
}
export const holOf = (holidaysJson) => { const s = new Set(Object.values(holidaysJson || {}).flat().map((h) => h && h.date).filter(Boolean)); return (d) => s.has(d); };

// 비용 뺀 수익률(%) — g = 그냥 수익률(%) · slip = 밀림(% · 사고 팔 때 각각)
export function netOf(g, slip = 0) {
  if (typeof g !== "number" || !Number.isFinite(g)) return null;
  const buy = (TRACK.FEE + slip) / 100, sell = (TRACK.FEE + TRACK.TAX + slip) / 100;
  return r2(((1 + g / 100) * (1 - sell) / (1 + buy) - 1) * 100);
}
const okBar = (b) => Array.isArray(b) && typeof b[0] === "string" && b[4] > 0 && !(b[5] === 0 && !(b[1] > 0)); // 정지일 = 거래량 0 · 시가 0

// 채점 한 건: it = { d: 고른 날, code, base?, ... } · bars = 그 종목 일봉(정규장 종가로 바꾼 것 · 오래된 것 → 최근) · runDate = 실행 날(이 날 이전 봉만 확정)
// it 에 base · up(고른 날 종가 상한가) · r{} · net{}(밀림 0) · net1{}(밀림 1.0%) · mx · mn · stop · done 을 채움 · 돌려줌 = 바뀌었으면 true
export function retFill(it, bars, { runDate, isHol = () => false } = {}) {
  if (!it || it.done || !it.d || !Array.isArray(bars)) return false;
  const B = bars.filter((b) => Array.isArray(b) && typeof b[0] === "string").slice().sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const i = B.findIndex((b) => b[0] === it.d);
  if (i < 0 || !okBar(B[i]) || !(runDate && it.d < runDate)) return false; // 고른 날 봉이 아직 확정 아님 · 없음
  const before = JSON.stringify([it.base, it.r, it.mx, it.mn, it.stop]);
  const base = it.base > 0 ? it.base : B[i][4]; it.base = base;
  const pv = B.slice(0, i).reverse().find(okBar); const dr = pv ? pct(B[i][4], pv[4]) : null; it.up = dr !== null && dr >= TRACK.LIMIT_RATE;
  const days = bizDaysAfter(it.d, TRACK.LAST, isHol), byD = new Map(B.map((b) => [b[0], b]));
  const lastOk = (d) => { let v = null; for (const b of B) { if (b[0] > d) break; if (b[0] > it.d && okBar(b)) v = b; } return v; };
  const r = {}, stop = [];
  for (const [k] of TRACK.H) {
    const dk = days[TRACK.K[k] - 1]; if (!dk || dk >= runDate) continue;
    const b = byD.get(dk);
    if (b && okBar(b)) r[k] = r2(pct(k === "d1o" ? (b[1] > 0 ? b[1] : b[4]) : b[4], base));
    else { const lb = lastOk(dk); r[k] = r2(pct(lb ? lb[4] : base, base)); stop.push(dk); } // 정지·폐지 = 마지막 정상 종가(없으면 기준가 = 0%)
  }
  it.r = r; it.net = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, netOf(v, 0)])); it.net1 = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, netOf(v, 1.0)]));
  const passed = days.filter((d) => d < runDate), end = passed[passed.length - 1];
  if (end) { const w = B.filter((b) => b[0] > it.d && b[0] <= end && okBar(b)); if (w.length) { it.mx = r2(pct(Math.max(...w.map((b) => b[2] > 0 ? b[2] : b[4])), base)); it.mn = r2(pct(Math.min(...w.map((b) => b[3] > 0 ? b[3] : b[4])), base)); } }
  if (stop.length) it.stop = "거래정지·폐지 의심 " + stop[0]; else delete it.stop;
  if (it.p > 0) it.cd = r2(pct(base, it.p)); // 9.29-194 2절: 15:20 가격 → 그날 정규장 종가 차이(%) = 밀림 대용(디렉터 MTS 체결은 앱이 모름)
  if (typeof r.d1o === "number") it.gap = r.d1o; // 194: 다음 날 시가 갭(종가 대비 % · = r.d1o)
  if (days.length >= TRACK.LAST && days[TRACK.LAST - 1] < runDate) it.done = true;
  return JSON.stringify([it.base, it.r, it.mx, it.mn, it.stop]) !== before || it.done === true;
}
// 이번 회차에 새로 받아야 하나: 고른 날 확정됐는데 기준가 없음 · 지난 채점일인데 칸 비었음
export function trackNeed(it, runDate, isHol = () => false) {
  if (!it || it.done || it.skip || !it.d || !(it.d < runDate)) return false;
  if (!(it.base > 0)) return true;
  const days = bizDaysAfter(it.d, TRACK.LAST, isHol), r = it.r || {};
  return TRACK.H.some(([k]) => { const dk = days[TRACK.K[k] - 1]; return dk && dk < runDate && typeof r[k] !== "number"; });
}
// 받아야 할 종목 코드(오래된 것부터 · 상한 max) — rowsList = [[{ d, code, ... }], ...]
export function trackCodes(items, runDate, isHol, max = TRACK.FETCH_MAX) {
  const xs = (items || []).filter((it) => trackNeed(it, runDate, isHol)).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  const out = []; for (const it of xs) if (!out.includes(it.code)) { out.push(it.code); if (out.length >= max) break; }
  return out;
}

// 묶음 요약: 기간별 평균(그냥·비용 뺀 밀림 0·1.0%)·중앙값·오른 비율·건수 · 5건 미만 = building
export function sumOf(items, k) {
  const xs = (items || []).map((it) => it && it.r && it.r[k]).filter((v) => typeof v === "number");
  if (!xs.length) return { n: 0, avg: null, med: null, up: null, net: null, net1: null, building: true };
  const s = xs.slice().sort((a, b) => a - b), m = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  const avg = xs.reduce((a, x) => a + x, 0) / xs.length;
  const nets = (items || []).map((it) => it && it.r && typeof it.r[k] === "number" ? netOf(it.r[k], 0) : null).filter((v) => typeof v === "number");
  const nets1 = (items || []).map((it) => it && it.r && typeof it.r[k] === "number" ? netOf(it.r[k], 1.0) : null).filter((v) => typeof v === "number");
  const nAt = (slip) => r2(xs.reduce((a, x) => a + netOf(x, slip), 0) / xs.length); // 193 r2: 밀림 네 경우(0·0.3·0.6·1.0%) 모두
  return { n: xs.length, avg: r2(avg), med: r2(m), up: Math.round((xs.filter((x) => x > 0).length / xs.length) * 100), net: r2(nets.reduce((a, x) => a + x, 0) / nets.length), net1: r2(nets1.reduce((a, x) => a + x, 0) / nets1.length), nets: TRACK.SLIPS.map(nAt), building: xs.length < TRACK.MIN_N };
}
export function trackSummary(items) {
  const xs = (items || []).filter(Boolean), mx = xs.map((x) => x.mx).filter((v) => typeof v === "number"), mn = xs.map((x) => x.mn).filter((v) => typeof v === "number");
  const h = {}; for (const [k] of TRACK.H) h[k] = sumOf(xs, k);
  return { n: xs.length, h, mx: mx.length ? r2(mx.reduce((a, x) => a + x, 0) / mx.length) : null, mn: mn.length ? r2(mn.reduce((a, x) => a + x, 0) / mn.length) : null, stop: xs.filter((x) => x.stop).length, up: xs.filter((x) => x.up).length };
}
// 193 r2 게이트 FAIL ①: 검색기 A 옛 기록 채워 넣기 — picks-log 의 15:20 줄(고른 날 종가에 살 수 있던 회차만 · 19:30·수시는 종가 뒤·장중이라 뺌)을 track A 로
// 창 = runDate 앞 KEEP_DAYS 달력 일 · 그날 줄이 이미 있으면 건드리지 않음(여러 번 돌려도 같음) · 같은 날 같은 종목 한 번(188 dedup 처럼 15:20 줄 우선) · A = 위 20(수집기와 같은 수)
// 돌려줌 = 새로 넣은 줄 수 · 넣은 줄 = { date, at, A, B: [], bf: "picks-log" }
export function backfillA(rows, logRows, runDate) {
  const old = addDays(runDate, -TRACK.KEEP_DAYS), have = new Set((rows || []).map((r) => r && r.date)), add = [];
  for (const L of (logRows || []).filter((x) => x && x.slot === "15:20" && typeof x.date === "string" && x.date < runDate && x.date >= old && Array.isArray(x.picks))) {
    if (have.has(L.date)) continue; have.add(L.date);
    const seen = new Set(), A = [];
    for (const p of L.picks) { if (!p || !p.code || seen.has(p.code)) continue; seen.add(p.code); A.push({ d: L.date, code: String(p.code), name: p.name || "", theme: p.theme || null, role: p.role || null, score: typeof p.score === "number" ? p.score : null, bf: 1 }); if (A.length >= 20) break; }
    add.push({ date: L.date, at: L.at || "15:20", A, B: [], bf: "picks-log" });
  }
  if (add.length) { rows.push(...add); rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)); }
  return add.length;
}
export const roleKey = (it) => (it.role === "대장" ? "대장" : it.role === "후속" ? "후속" : "기타");
// 나눠 보기: fn(it) = 묶음 이름(null = 뺌)
// minN(194) = 그 수 미만이면 기간마다 building(「쌓는 중」) · 없으면 TRACK.MIN_N(5) 그대로
export function splitSum(items, fn, minN = null) {
  const g = new Map(); for (const it of items || []) { const k = fn(it); if (k === null || k === undefined) continue; if (!g.has(k)) g.set(k, []); g.get(k).push(it); }
  return Object.fromEntries([...g.entries()].map(([k, v]) => { const s = trackSummary(v); if (minN) for (const h of Object.values(s.h)) if (h.n < minN) h.building = true; if (minN) s.min = minN; return [k, s]; }));
}
// A vs B: 기간마다 둘 다 5건↑이고 평균이 다를 때만 더 높은 쪽("A"|"B") · 아니면 null
export function cmpAB(sa, sb) {
  const out = {};
  for (const [k] of TRACK.H) { const a = sa && sa.h && sa.h[k], b = sb && sb.h && sb.h[k]; out[k] = a && b && !a.building && !b.building && a.avg !== b.avg ? (a.avg > b.avg ? "A" : "B") : null; }
  return out;
}
// 겹침(④A·④B·④C) · 연속 상승 일수 · 완화 단계 · 가점 묶음 이름
// 193 r3 게이트: 겹침·연속을 안 잰 줄(옛 기록 채워 넣은 줄 등 · ov4 칸·streak 칸 없음) = 「모름」(겹침/안 겹침·1/2/3일째 비교에서 뺌) · 잰 줄 = ov4 배열(빈 배열 = 안 겹침)
export const ovKey = (it) => (!Array.isArray(it.ov4) ? "모름" : it.ov4.length ? "겹침" : "안 겹침");
export const streakKey = (it) => (typeof it.streak === "number" ? (it.streak >= 3 ? "3일째↑" : it.streak <= 1 ? "1일째" : "2일째") : "모름");
export const relaxKey = (it) => (typeof it.relax === "number" ? it.relax + "단계" : null);
export const bonusKey = (it) => (typeof it.bonus === "number" ? (it.bonus < 0 ? "감점(끼)" : it.bonus === 0 ? "가점 0(필수만)" : it.bonus <= 2 ? "가점 1~2" : "가점 3↑") : null); // 194: 끼 = −1 → 음수 = 감점 묶음
// 9.29-194 2절 상한가 잠김(15:20 매도잔량 0) vs 일반 · 3절 신호등 · 2절 호가 3번 유지 — 안 잰 줄(옛 기록) = 「모름」(비교에 안 섞음)
export const lockKey = (it) => (it.lock === true ? "상한가 잠김" : it.lock === false ? "일반" : "모름");
export const lightKey = (it) => (it.light === "좋음" || it.light === "보통" || it.light === "나쁨" ? it.light : "모름");
export const ob3Key = (it) => (it.ob3 === "유지" ? "두터움 유지" : it.ob3 === "아님" ? "유지 안 됨" : "모름");
// 기록 정리: 기록 줄 { date, ... } · KEEP_DAYS 넘고 전부 끝난 줄만 뺌(안 끝난 줄은 D+20 채울 때까지 둠 · 80줄 상한)
export function pruneRows(rows, runDate, lists = ["A", "B", "S"]) { // 194: S = 500억 빠진 판
  const old = addDays(runDate, -TRACK.KEEP_DAYS);
  return (rows || []).filter((r) => !(r.date < old && lists.every((k) => (r[k] || []).every((it) => it.done || it.skip)))).slice(-80);
}
// 고른 날 봉이 7일 넘게 안 오면(상장폐지 직전 등) skip 표시 — 지어내기 0 · 채점 뒤에 부름 · tried(코드) = 이번에 그 종목 일봉을 실제로 받았나(못 받은 종목은 다음에 다시 · 받기 상한에 밀린 종목을 skip 하지 않게)
export function markSkip(items, runDate, tried = () => true) {
  for (const it of items || []) if (!it.done && !it.skip && !(it.base > 0) && it.d && tried(it.code) && (Date.parse(runDate) - Date.parse(it.d)) / 864e5 >= 7) it.skip = "고른 날 봉 없음";
}
