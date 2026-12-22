// 234-3 대장 묶음별 「다음날 오른 비율」 — 표시만(대장 자리 교체·선정 로직 변경 0 · 디렉터 결정 「표시만 먼저, 20거래일 기록 뒤 교체」 원장 [4113])
// 순수 함수(네트워크 0 · 파일 0). 받는 쪽 = scripts/pick-leaders.mjs(모든 회차 · 로컬 파일만 읽음 · 요청 0) → picks.json leaderStats 새 키 · 화면 = standalone/app.js D칸 아래 한 줄 + 「자세히」
// 입력: scorecard = auto/observe/leaders-scorecard.json · days = { "YYYY-MM-DD": 그 날짜 파일 auto/YYYY-MM-DD.json }
//   표본 = 성적표 방식 a(마감 확정 선정 · ldsClean = 같은 날 확정 여러 번이면 그날 마지막 확정만) 중 D+1 채점된 줄(d1.ret 숫자)
//   그 줄의 선정일 등락률·차트 자리·대장 여부 = 같은 날 날짜 파일 close.market.leaders.themes[순위-1].slots(같은 코드) · theme.lead
//   오른 = d1.up(선정일 정규장 종가 → 다음 거래일 정규장 종가 > 0 · 성적표 규칙 그대로)
// 묶음: 상한가(+29.5%↑) · +20~29%(20 이상 29.5 미만) · 현재 대장 표시(theme.lead 코드) · 차트 추세 아래(chart.grade 0 = server/auto.js gradeC 「추세아래」 등급 · MA20 위면 꼬리표가 「눌림」이어도 같은 0 등급 · 등급 없는 옛 줄은 tag 「추세아래」) · 확정 선정 전체 · 테마 전체 평균(d1.bl)
// 중복 규칙: 같은 선정일·같은 종목 코드는 묶음마다 한 번만 센다(두 테마에 같이 들어간 종목 · 다음날 종가가 같아 결과도 같음) — 먼저 나온 줄(순위 → 슬롯 순)만 남김
// 95% 범위(±): 비율 = 1.96 × √(p(1−p)/n) (정규 근사 · %p) · 테마 평균 = 평가일마다 오른 비율(bl) 평균 · ± = 1.96 × 표준편차/√(평가일 수) (n = 평가일 수)
// 표본 적음 = n < 30 · 값 없는 칸 = null(지어내지 않음)
import { ldsClean, LDS_CODE } from "./leaders-score.js";
import { PB } from "./picker-b.js";

export const LS = { Z: 1.96, SMALL_N: 30, LIMIT: PB.LIMIT_RATE, R20: 20, BELOW: "추세아래", BELOW_GRADE: 0, UNIT: "a" };
export const LS_GROUPS = [
  ["limit", "상한가"], ["r20", "+20~29%"], ["lead", "현재 대장 표시"], ["below", "차트 추세 아래(등급 0)"], ["all", "확정 선정 전체"], ["theme", "테마 전체 평균"],
];
export const LS_NOTE = "참고 · 대장 교체는 20거래일 기록 뒤";
export const LS_RULE = "확정 선정(성적표 방식 a · 그날 마지막 확정) 다음 거래일 종가 > 선정일 종가 비율 · 같은 날 같은 종목 한 번만 · ± = 95% 범위 1.96×√(p(1−p)/n) · 테마 평균 = 평가일별 테마 종목 오른 비율 평균(± = 1.96×표준편차/√일수) · n<30 = 표본 적음";

const isN = (x) => typeof x === "number" && Number.isFinite(x);
const r1 = (x) => Math.round(x * 10) / 10;

// 비율 칸: ups = 오른 수 · n = 표본 수 → { pct, n, up, moe(±%p), small }
export function lsProp(ups, n) {
  if (!(n > 0)) return { pct: null, n: 0, up: 0, moe: null, small: true };
  const p = ups / n;
  return { pct: r1(p * 100), n, up: ups, moe: r1(LS.Z * Math.sqrt((p * (1 - p)) / n) * 100), small: n < LS.SMALL_N };
}
// 평균 칸: xs = 평가일별 오른 비율(%) → { pct(평균), n(일수), moe(1.96·sd/√n · 표본 표준편차 n−1), small }
export function lsMean(xs) {
  const v = (Array.isArray(xs) ? xs : []).filter(isN), n = v.length;
  if (!n) return { pct: null, n: 0, moe: null, small: true };
  const m = v.reduce((a, b) => a + b, 0) / n, sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : null;
  return { pct: r1(m), n, moe: sd === null ? null : r1((LS.Z * sd) / Math.sqrt(n)), small: n < LS.SMALL_N };
}
// 선정 줄 하나의 선정일 정보: { rate, tag, lead } · 날짜 파일·테마·종목 못 찾음 = null
export function lsInfo(row, day) {
  const L = day && day.close && day.close.market && day.close.market.leaders, ts = L && Array.isArray(L.themes) ? L.themes : null;
  if (!ts || !row) return null;
  const t = ts[row.rank - 1]; if (!t) return null;
  const sl = Array.isArray(t.slots) ? t.slots : [], s = sl[row.slot - 1] && sl[row.slot - 1].code === row.code ? sl[row.slot - 1] : sl.find((x) => x && x.code === row.code);
  if (!s) return null;
  return { rate: isN(s.rate) ? s.rate : null, tag: s.chart && typeof s.chart.tag === "string" ? s.chart.tag : null, grade: s.chart && isN(s.chart.grade) ? s.chart.grade : null, lead: !!(t.lead && t.lead.code && t.lead.code === row.code) };
}
// 묶음 판정(줄 하나 → 들어가는 묶음 키 목록 · 「all」 은 정보 없어도 들어감)
export function lsGroupsOf(info) {
  const g = ["all"]; if (!info) return g;
  if (isN(info.rate) && info.rate >= LS.LIMIT) g.push("limit");
  if (isN(info.rate) && info.rate >= LS.R20 && info.rate < LS.LIMIT) g.push("r20");
  if (info.lead) g.push("lead");
  if (info.grade === LS.BELOW_GRADE || (info.grade === null && info.tag === LS.BELOW)) g.push("below");
  return g;
}
const span = (ds) => { const u = [...new Set(ds)].sort(); return u.length ? { from: u[0], to: u[u.length - 1], days: u.length } : { from: null, to: null, days: 0 }; };

// 전체: 돌려줌 { v, rule, note, groups[{ key, label, pct, n, up, moe, small, from, to, days }], rows(쓴 줄 수), dup(뺀 중복 수), noInfo(날짜 파일에서 못 찾은 줄) }
export function leaderStats({ scorecard, days = {}, today = null } = {}) {
  const rows = ldsClean(scorecard || {}).filter((r) => r && r.unit === LS.UNIT && LDS_CODE.test(String(r.code || "")) && r.d1 && isN(r.d1.ret) && typeof r.d1.up === "boolean" && (!today || r.date < today))
    .slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.rank - b.rank || a.slot - b.slot));
  const seen = {}, bin = {}, dup = {}; let noInfo = 0;
  for (const [k] of LS_GROUPS) { seen[k] = new Set(); bin[k] = []; dup[k] = 0; }
  for (const r of rows) {
    const info = lsInfo(r, days[r.date]); if (!info) noInfo++;
    for (const k of lsGroupsOf(info)) { const key = r.date + "|" + r.code; if (seen[k].has(key)) { dup[k]++; continue; } seen[k].add(key); bin[k].push(r); }
  }
  const groups = LS_GROUPS.map(([key, label]) => {
    if (key === "theme") { // 평가일(d1.date)마다 테마 종목 오른 비율 한 번 · 확정 선정 줄의 평가일만
      const by = new Map(); for (const r of bin.all) if (isN(r.d1.bl) && !by.has(r.d1.date)) by.set(r.d1.date, r.d1.bl);
      const ds = [...by.keys()], m = lsMean([...by.values()]), sp = span(bin.all.filter((r) => by.has(r.d1.date)).map((r) => r.date));
      return { key, label, ...m, up: null, ...sp, evalFrom: ds.length ? ds.sort()[0] : null, evalTo: ds.length ? ds[ds.length - 1] : null };
    }
    const xs = bin[key];
    return { key, label, ...lsProp(xs.filter((r) => r.d1.up).length, xs.length), ...span(xs.map((r) => r.date)), dup: dup[key] };
  });
  return { v: 1, rule: LS_RULE, note: LS_NOTE, unit: LS.UNIT, rows: rows.length, noInfo, groups };
}
