// 209 디렉터 객관식 「R3 합산 메인」: A·B·C·D 네 칸의 위 3 테마를 합쳐 「오늘 주도 테마 3」을 고르는 순수 함수(앱 화면 · 검색기 수집기 그림자 채점 공용 · 런타임 LLM 0 · 요청 0)
// 근거 = work/도구/209/회의.md 2절(봉인 · R1~R5 정의) · 결과.md 7절 권장 ① · 셈은 209/src/score.cjs 와 같음(점수만 소수 둘째 자리 반올림 → 부동소수 꼬리로 생기는 가짜 차이 0)
// 공통: 칸마다 위 3(별칭 맞춤 · 겹친 이름 1번) · 빈 칸 = 빼고 셈 · 다 비면 [] (화면 「없음」) · 동점 마지막 = C, A, B, D 순으로 먼저 나온 것 · 결과 3개
// R1 표 수 → 순위 점수 · R2 순위 점수(1위 3 · 2위 2 · 3위 1) → 표 수 · R3 = R2 에 칸 무게(C 1.5 · A 1.2 · B 1.0 · D 0.6) · R4 합의 먼저 · R5 = R2 + 어제 마감 위 10 이면 1.5
// 정답 = 그날 마감 close.themes(네이버 테마 평균 등락률 순) 중 구성 10종목↑ 위 10 (shared/picker.js themeTruthOf 와 같음) · 맞힘 = 고른 것 중 정답에 든 수 ÷ 고른 수
// 「고른 3테마 그날 평균 등락」 = 고른 테마마다 그날 close.themes 의 rate(네이버 테마 평균 등락률 · 정답 채점과 같은 자료) → 찾은 것만 단순 평균(소수 둘째 자리) · 하나도 없으면 null · 시험 중 기록일 뿐 매수 권유 아님
export const MAIN3 = { W: { c: 1.5, a: 1.2, b: 1.0, d: 0.6 }, ORDER: ["c", "a", "b", "d"], PICK: 3, TRUTH_K: 10, TRUTH_MIN_N: 10, PREV_BONUS: 1.5, AT: "15:20", KEEP: 120, RULES: ["R1", "R2", "R3", "R4", "R5"], KEYS: ["R1", "R2", "R3", "R4", "R5", "A", "B", "C", "D", "P"] };
export function m3Canon(aliases) { const al = aliases && typeof aliases === "object" ? aliases : {}; return (x) => { const s = String((x && typeof x === "object" ? x.name : x) || "").trim(); return String(al[s] || s).trim(); }; }
// 칸 목록(이름 글 또는 { name }) → 위 3 이름(별칭 맞춤 · 겹침 1번) · 빈 것 = null
export function m3Top3(list, canon = m3Canon()) {
  if (!Array.isArray(list)) return null;
  const xs = [...new Set(list.map(canon).filter(Boolean))].slice(0, MAIN3.PICK);
  return xs.length ? xs : null;
}
const m3R2 = (x) => Math.round(x * 100) / 100;
function m3Table(cols, w) {
  const S = new Map();
  MAIN3.ORDER.forEach((k, oi) => (cols[k] || []).forEach((nm, i) => { const s = S.get(nm) || { pts: 0, votes: 0, first: 99, from: [] }; s.pts = m3R2(s.pts + (MAIN3.PICK - i) * (w ? w[k] : 1)); s.votes++; s.first = Math.min(s.first, oi * 10 + i); s.from.push(k.toUpperCase()); S.set(nm, s); }));
  return S;
}
const m3ByPts = (x, y) => y.pts - x.pts || y.votes - x.votes;
const m3SortS = (S, cmp) => [...S.entries()].sort((x, y) => cmp(x[1], y[1]) || x[1].first - y[1].first);
const m3OutOf = (S, names) => names.map((nm) => { const s = S.get(nm); return { name: nm, pts: s.pts, votes: s.votes, from: MAIN3.ORDER.map((k) => k.toUpperCase()).filter((K) => s.from.includes(K)) }; });
// cols = { a, b, c, d } (각 칸 위 3 이름 · 없으면 null) · rule = R1~R5 · prevTruth = 전 거래일 정답 위 10(R5 만) · 돌려줌 = [{ name, pts, votes, from:["C","A"] }] 최대 3 · 다 비면 []
export function m3Rank(cols, { rule = "R3", prevTruth = null } = {}) {
  const C = {}; for (const k of MAIN3.ORDER) C[k] = Array.isArray(cols && cols[k]) && cols[k].length ? cols[k].slice(0, MAIN3.PICK) : null;
  if (rule === "R1") { const S = m3Table(C); return m3OutOf(S, m3SortS(S, (x, y) => y.votes - x.votes || y.pts - x.pts).slice(0, MAIN3.PICK).map((e) => e[0])); }
  if (rule === "R3") { const S = m3Table(C, MAIN3.W); return m3OutOf(S, m3SortS(S, m3ByPts).slice(0, MAIN3.PICK).map((e) => e[0])); }
  if (rule === "R4") {
    const S = m3Table(C), out = m3SortS(new Map([...S].filter(([, s]) => s.votes >= 2)), m3ByPts).slice(0, MAIN3.PICK).map((e) => e[0]);
    for (const k of MAIN3.ORDER) { if (out.length >= MAIN3.PICK) break; const f = (C[k] || [])[0]; if (f && !out.includes(f)) out.push(f); }
    for (const nm of m3SortS(S, m3ByPts).map((e) => e[0])) { if (out.length >= MAIN3.PICK) break; if (!out.includes(nm)) out.push(nm); }
    return m3OutOf(S, out.slice(0, MAIN3.PICK));
  }
  if (rule === "R5") { const S = m3Table(C), pt = Array.isArray(prevTruth) ? prevTruth : null; if (pt) for (const [nm, s] of S) if (pt.includes(nm)) s.pts = m3R2(s.pts + MAIN3.PREV_BONUS); return m3OutOf(S, m3SortS(S, m3ByPts).slice(0, MAIN3.PICK).map((e) => e[0])); }
  const S = m3Table(C); return m3OutOf(S, m3SortS(S, m3ByPts).slice(0, MAIN3.PICK).map((e) => e[0])); // R2
}
// 정답 위 10(별칭 맞춤) · 없으면 null
export function m3Truth(closeThemes, canon = m3Canon()) {
  if (!Array.isArray(closeThemes)) return null;
  const o = closeThemes.filter((t) => t && t.name && (t.count ?? t.n ?? 0) >= MAIN3.TRUTH_MIN_N).slice(0, MAIN3.TRUTH_K).map((t) => canon(t.name));
  return o.length ? o : null;
}
// 고른 이름들의 그날 테마 평균 등락률(close.themes rate) · rates = 이름 순서대로(못 찾으면 null) · n = 찾은 개수 · avg = 찾은 것만 평균(없으면 null)
// 게이트 209 1차: close.themes = 네이버 테마 목록 1쪽(등락 상위 100)만 → 100위 밖 테마는 빠짐 · 화면은 n < 고른 수면 「n/3개만 · 100위 밖 빠짐」(평균 회색·작게 · 3개 평균이라 하지 않음)
export function m3RateOf(names, closeThemes, canon = m3Canon()) {
  const by = new Map(); for (const t of Array.isArray(closeThemes) ? closeThemes : []) if (t && t.name && typeof t.rate === "number" && isFinite(t.rate)) { const k = canon(t.name); if (!by.has(k)) by.set(k, t.rate); }
  const rates = (names || []).map((nm) => (by.has(nm) ? by.get(nm) : null)), got = rates.filter((x) => x !== null);
  return { rates, n: got.length, avg: got.length ? m3R2(got.reduce((a, x) => a + x, 0) / got.length) : null };
}
// 마감 회차(검색기 19:30)가 직접 받은 R3 3테마 종가 테마 평균 등락(close3 = { names, rates, at, src }) 로 빈 값 채움 · 같은 이름만(R3 가 다르면 안 씀) · close.themes 값이 있으면 그 값 먼저(같은 자료) · 지어낸 값 0
export function m3Fill(row, close3) {
  if (!row || !close3 || !Array.isArray(close3.names) || !Array.isArray(close3.rates)) return row;
  row.close3 = close3;
  if (!row.res || !row.res.R3 || !row.picks || !Array.isArray(row.picks.R3)) return row;
  const rates = row.picks.R3.map((nm, i) => { const old = Array.isArray(row.rates) ? row.rates[i] : null; if (typeof old === "number") return old; const j = close3.names.indexOf(nm), v = j >= 0 ? close3.rates[j] : null; return typeof v === "number" && isFinite(v) ? v : null; }), got = rates.filter((x) => x !== null);
  row.rates = rates; row.res.R3.n = got.length; row.res.R3.avg = got.length ? m3R2(got.reduce((a, x) => a + x, 0) / got.length) : null;
  return row;
}
// 그 시각 이하 마지막 회차(abRuns · a/b/c 중 하나라도 있는 것)
export function m3RunAt(runs, at) { const xs = (Array.isArray(runs) ? runs : []).filter((r) => r && typeof r.at === "string" && r.at <= at && ((r.a || []).length || (r.b || []).length || (r.c || []).length)); return xs.length ? xs.reduce((m, r) => (r.at >= m.at ? r : m)) : null; }
// 하루 채점 한 줄: run = 15:20 회차(leaders-ab p1520 → 없으면 abRuns 15:20 이하 마지막 · a = A · b = B · c = D(수급)) · c1520 = picks-themes-1520 그날 { shadow(C), top(검색기 기존 P) }
// closeThemes = 그날 마감(없으면 picks 만 · res 없음) · prevClose = 전 거래일 마감(R5 가점) · A·B 둘 중 하나라도 없으면 null(score.cjs 와 같은 날 묶음)
export function m3DayOf({ date, run, c1520 = null, closeThemes = null, prevClose = null, aliases = {} } = {}) {
  const canon = m3Canon(aliases);
  if (!date || !run) return null;
  const cols = { a: m3Top3(run.a, canon), b: m3Top3(run.b, canon), c: c1520 ? m3Top3(c1520.shadow, canon) : null, d: m3Top3(run.c, canon) };
  if (!cols.a || !cols.b) return null;
  const prevTruth = m3Truth(prevClose, canon), picks = {};
  for (const R of MAIN3.RULES) picks[R] = m3Rank(cols, { rule: R, prevTruth }).map((x) => x.name);
  for (const k of ["a", "b", "c", "d"]) if (cols[k]) picks[k.toUpperCase()] = cols[k];
  const p = c1520 ? m3Top3(c1520.top, canon) : null; if (p) picks.P = p;
  const row = { date, at: run.at || null, cols, picks, from: m3Rank(cols, { rule: "R3" }).map((x) => x.from) };
  const truth = m3Truth(closeThemes, canon);
  if (truth) { row.truth = truth; row.res = {}; for (const [k, xs] of Object.entries(picks)) { const rt = m3RateOf(xs, closeThemes, canon); row.res[k] = { hit: xs.filter((x) => truth.includes(x)).length, of: xs.length, n: rt.n, avg: rt.avg }; if (k === "R3") row.rates = rt.rates; } }
  return row;
}
// 여러 날: days = 볼 날짜들 · abHist = leaders-ab.json · runsBy = { 날짜: abRuns } · pickerHist = picks-themes-1520.json · closeByDate = { 날짜: close.themes } · prevOf(날짜) = 전 거래일 · before = 이 날 앞만(오늘 정답 전)
export function m3DaysOf({ days = [], abHist = null, runsBy = {}, pickerHist = null, closeByDate = {}, aliases = {}, prevOf = null, before = null, at = MAIN3.AT } = {}) {
  const rows = (abHist && Array.isArray(abHist.rows) ? abHist.rows : []), pdays = (pickerHist && Array.isArray(pickerHist.days) ? pickerHist.days : []), out = [];
  for (const d of [...new Set(days)].sort()) {
    if (!d || (before && d >= before)) continue;
    const row = rows.find((r) => r && r.date === d), run = row && row.p1520 && row.p1520.at && row.p1520.at <= at ? row.p1520 : m3RunAt(runsBy && runsBy[d], at);
    const c = pdays.find((x) => x && x.date === d), pv = typeof prevOf === "function" ? prevOf(d) : null;
    const r = m3DayOf({ date: d, run, c1520: c && Array.isArray(c.shadow) && c.shadow.length ? { shadow: c.shadow, top: c.top } : c ? { shadow: null, top: c.top } : null, closeThemes: closeByDate[d] || null, prevClose: pv ? closeByDate[pv] || null : null, aliases });
    if (r) out.push(r);
  }
  return out;
}
// 누적(채점된 날만): { R3: { d, hit, of, pct } , ... }
export function m3Sum(rows, keys = MAIN3.KEYS) {
  const o = {};
  for (const k of keys) { const xs = (rows || []).filter((r) => r && r.res && r.res[k]); if (!xs.length) continue; const hit = xs.reduce((a, r) => a + r.res[k].hit, 0), of = xs.reduce((a, r) => a + r.res[k].of, 0); o[k] = { d: xs.length, hit, of, pct: of ? Math.round((hit / of) * 1000) / 10 : null }; }
  return o;
}
// 날짜별 기록 파일(auto/observe/main3-shadow.json) 합치기: 같은 날 = 새 줄 · 날짜 순 · 최근 keep 일 · 옛 줄의 close3(마감 회차가 받은 값)는 새 줄에 없으면 이어 받음(m3Fill)
// 게이트 209 2차: 같은 날 다시 돈 마감 회차가 받은 close3 와 옛 close3 = 칸별 합침 · 새 값이 숫자가 아니면 옛 값 유지(값 개수 줄지 않음) · 이름(R3)이 다르면 새 것
export function m3Close3Join(old, nw) {
  if (!old || !Array.isArray(old.names) || !Array.isArray(old.rates)) return nw || old || null;
  if (!nw || !Array.isArray(nw.names) || !Array.isArray(nw.rates)) return old;
  if (JSON.stringify(old.names) !== JSON.stringify(nw.names)) return nw;
  const ok = (v) => typeof v === "number" && isFinite(v), rates = nw.names.map((_, i) => (ok(nw.rates[i]) ? nw.rates[i] : ok(old.rates[i]) ? old.rates[i] : null));
  return rates.some((v, i) => ok(v) && !ok(nw.rates[i])) ? { ...nw, rates, keep: old.at || true } : { ...nw, rates };
}
export function m3Merge(prev, rows, keep = MAIN3.KEEP) {
  const rec = prev && prev.kind === "main3-shadow" && Array.isArray(prev.days) ? { ...prev, days: prev.days.slice() } : { app: "jangjeon-cockpit", kind: "main3-shadow", v: 1, rule: "R3 무게 순위 합(C 1.5 · A 1.2 · B 1.0 · D 0.6) · 시험 중", days: [] };
  const by = new Map(rec.days.filter((d) => d && d.date).map((d) => [d.date, d])); for (const r of rows || []) if (r && r.date) { const old = by.get(r.date), c3 = old && old.close3 ? m3Close3Join(old.close3, r.close3) : r.close3; if (c3 && c3 !== r.close3) m3Fill(r, c3); by.set(r.date, r); }
  rec.days = [...by.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).slice(-keep);
  rec.updatedAt = Date.now();
  return rec;
}
// 화면용 날마다 기록(최근 날 위) · R3 만: { date, names, from, rates, n(평균에 든 개수), avg, hit, of }
export function m3Log(rows, n = 20) {
  return (rows || []).filter((r) => r && r.res && r.res.R3).slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, n).map((r) => ({ date: r.date, names: r.picks.R3, from: r.from || null, rates: r.rates || null, n: typeof r.res.R3.n === "number" ? r.res.R3.n : Array.isArray(r.rates) ? r.rates.filter((x) => typeof x === "number").length : null, avg: r.res.R3.avg, hit: r.res.R3.hit, of: r.res.R3.of }));
}
