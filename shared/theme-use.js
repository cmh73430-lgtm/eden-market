// 9.29-197 ④ 주도 테마 활용 지표 3개 — 계산만(네트워크 0 · 순수 함수) · 표시와 채점만(순위·선정·★ 무변) · 매수 신호·예측 아님
//  1 혼자 급등(tuAlone) = 같은 테마에 같이 +10%↑ 오른 종목이 없음 · 2 겹침(tuGrade) = ④ A·B 둘 다 고름 both · 한 칸만 one(우열 아님 · 시험 중) · 3 버틴 시간(tuHeld) = 그 칸에 끊기지 않고 남아 있기 시작한 회차
// 같은 파일을 검색기(scripts/pick-leaders.mjs)와 앱(build-standalone 이 그대로 붙임)이 씀 → import 없음 · 이름 앞머리 tu·TU
export const TU = {
  MATE_RATE: 10,     // 「같이 오름」 = 같은 테마 다른 종목 +10%↑ 1개 이상(193 트레이더 4 시험 theme_member.mjs others ≥ 1 그대로)
  GENERIC: /지주사|밸류업|대표주|신규상장/, // 시험과 같은 제외(이름만 같은 묶음)
  MAP_MAX_DAYS: 7,   // 테마 구성표가 7일 넘게 묵으면 「모름」(평소 매일 장 전 새로 받음 · 예전 주 1회)
  GAP_MIN: 7,        // 회차 사이 7분 초과 = 회차 빠짐(5분 간격 · 실측 흔들림 3~7분 · 하나 빠지면 10분)
  FIRST_AB: "09:35", // ④ A·B·D 첫 회차(09:30) · 이보다 늦은 첫 기록 = 그 앞 모름
  FIRST_C: "09:10",  // C(검색기) 첫 회차(09:05)
  AT: "15:20", MIN_DAYS: 5, H1: 60, H3: 180,
};
const tuStr = (x) => (typeof x === "string" ? x.trim() : "");
const tuMin = (t) => (typeof t === "string" && /^\d\d:\d\d/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);
const tuCanon = (aliases) => (x) => { const s = tuStr(x); return tuStr((aliases && Object.prototype.hasOwnProperty.call(aliases, s) && aliases[s]) || s); };
// 테마 하나의 이름들 = 대표 이름 + 합쳐진 이름(별칭 짝 표 적용)
export function tuNames(name, alias, aliases = null) { const c = tuCanon(aliases); return new Set([name, ...(Array.isArray(alias) ? alias : [])].map(c).filter(Boolean)); }
const tuHit = (A, B) => { for (const x of A) if (B.has(x)) return true; return false; };

// ---- 1 혼자 급등 ----
// 테마 구성(네이버 구성표 + 관심 테마) → 종목코드 → [{ name, codes }]
export function tuThemesOf(themes) { const m = new Map(); for (const t of themes || []) { if (!t || !tuStr(t.name) || TU.GENERIC.test(t.name) || !Array.isArray(t.codes)) continue; for (const c of t.codes) { if (!m.has(c)) m.set(c, []); m.get(c).push(t); } } return m; }
export function tuMapOk(map, date) { if (!map || !Array.isArray(map.themes) || !map.themes.length || typeof map.builtAt !== "string") return false; const d = (Date.parse(date) - Date.parse(map.builtAt)) / 864e5; return Number.isFinite(d) && d <= TU.MAP_MAX_DAYS; }
// 네이버 오른 종목 순위 한 쪽(등락률 큰 순 100) → +10%↑ 전부 담겼나(full) · 날짜 다르거나 못 받음 = full false
export function tuUpList(j, date) {
  const xs = (j && Array.isArray(j.stocks) ? j.stocks : []).map((s) => ({ code: String((s && s.itemCode) || ""), name: String((s && s.stockName) || ""), rate: s && s.fluctuationsRatio !== null && s.fluctuationsRatio !== "" && Number.isFinite(Number(String(s.fluctuationsRatio).replace(/[,+%]/g, ""))) ? Number(String(s.fluctuationsRatio).replace(/[,+%]/g, "")) : null, d: String((s && s.localTradedAt) || "").slice(0, 10) })).filter((x) => x.code && x.rate !== null && x.d === date);
  const n = j && Array.isArray(j.stocks) ? j.stocks.length : 0, tail = xs.slice(-10);
  return { xs, full: n > 0 && xs.length >= n * 0.9 && (tail.every((x) => x.rate < TU.MATE_RATE) || (typeof j.totalCount === "number" && j.totalCount <= n)) }; // 순위는 조금 앞 시세로 매겨져 옆 줄끼리 1%쯤 뒤바뀜(실측) → 끝 10줄이 모두 +10% 미만이면 다 담김
}
// 돌려줌 { k: "혼자"|"같이"|"모름", why, mates: [{ name, rate }] 위 3, n, theme }
export function tuAlone({ code, themesOf, rates, full, mapOk } = {}) {
  const un = (why) => ({ k: "모름", why, n: null, mates: [] });
  if (!mapOk || !themesOf) return un("테마 자료 없음·낡음");
  const ts = themesOf.get(code) || []; if (!ts.length) return un("속한 테마 없음");
  const found = new Map(), all = new Set(); // 같은 회사 우선주(코드 앞 5자리 같음)는 「다른 종목」으로 안 침
  for (const t of ts) for (const c of t.codes) { if (c === code || String(c).slice(0, 5) === String(code).slice(0, 5)) continue; all.add(c); const x = rates && rates.get(c); if (x && typeof x.rate === "number" && x.rate >= TU.MATE_RATE && !found.has(c)) found.set(c, { name: x.name || c, rate: x.rate, theme: t.name }); }
  if (found.size) { const ms = [...found.values()].sort((a, b) => b.rate - a.rate); return { k: "같이", why: "같은 테마 +" + TU.MATE_RATE + "%↑", n: ms.length, mates: ms.slice(0, 3).map((x) => ({ name: x.name, rate: x.rate })), theme: ms[0].theme }; }
  if (!all.size) return un("테마에 다른 종목 없음");
  if (!full) return un("오른 종목 순위를 다 못 받음");
  return { k: "혼자", why: "속한 테마 " + ts.length + "개에 +" + TU.MATE_RATE + "%↑ 다른 종목 없음", n: 0, mates: [] };
}
export const aloneKey = (it) => (it && (it.alone === "혼자" || it.alone === "같이") ? it.alone : "모름"); // 옛 줄 = 모름

// ---- 2 겹침 등급 ----
// a·b = 칸에 보인 테마 [{ no?, name, alias? }](위 3) · 한 칸이라도 비면(못 받음·없음) 모름(null)
export function tuSame(x, y, aliases = null) { return !!(x && y && ((typeof x.no === "number" && x.no === y.no) || tuHit(tuNames(x.name, x.alias, aliases), tuNames(y.name, y.alias, aliases)))); }
export function tuGrade(a, b, aliases = null) {
  const ok = (xs) => (Array.isArray(xs) ? xs : []).slice(0, 3).filter((t) => t && tuStr(t.name)), A = ok(a), B = ok(b);
  if (!A.length || !B.length) return { a: A.map(() => null), b: B.map(() => null) };
  const g = (t, o) => (o.some((y) => tuSame(t, y, aliases)) ? "both" : "one");
  return { a: A.map((t) => g(t, B)), b: B.map((t) => g(t, A)) };
}

// ---- 3 버틴 시간 ----
// 회차 한 칸의 묶음 [[대표, ...합친 이름]] · 안 잰 회차 = null · A 는 빈 목록도 잰 것(통과 테마 없음 = 빠짐) · B·C·D 빈 목록 = 못 받은 것과 구분 안 됨 → 안 잰 것(B 는 b50 있으면 잰 것)
const TU_AL = { a: "ax", b: "bx", c: "cx" };
export function tuSlots(run, col) {
  const xs = run && run[col]; if (!Array.isArray(xs)) return null;
  if (!xs.length) return col === "a" || (col === "b" && Array.isArray(run.b50)) ? [] : null;
  const al = run[TU_AL[col]]; return xs.slice(0, 3).map((n, i) => ({ name: n, alias: Array.isArray(al) && Array.isArray(al[i]) ? al[i] : [] }));
}
// 마지막 회차(upto 까지)부터 거꾸로: 연속으로 있던 첫 회차 → { since, cut, end, min } · 마지막 회차에 없으면 null
// cut = 그 앞이 모름(회차 빠짐·안 잰 회차·하루 첫 기록이 늦음) → 「적어도」 · 빠졌다 다시 오면 다시 온 회차
export function tuHeld(runs, col, theme, { upto = null, first = TU.FIRST_AB, aliases = null } = {}) {
  const by = new Map(); for (const r of Array.isArray(runs) ? runs : []) if (r && tuMin(r.at) !== null && (!upto || r.at <= upto)) by.set(r.at, r);
  const R = [...by.values()].sort((x, y) => (x.at < y.at ? -1 : 1)); if (!R.length || !theme || !tuStr(theme.name)) return null;
  const me = tuNames(theme.name, theme.alias, aliases), inRun = (r) => { const s = tuSlots(r, col); if (s === null) return null; if (s.some((t) => tuHit(me, tuNames(t.name, t.alias, aliases)))) return true; return (col === "a" || col === "c") && s.length && !Array.isArray(r[TU_AL[col]]) ? null : false; }; // 합친 이름 기록 없는 옛 회차(A·D) = 다른 이름 밑에 묶였을 수 있음 → 모름(B 는 bx 없으면 합친 것 없음)
  let i = R.length - 1; if (inRun(R[i]) !== true) return null;
  const end = R[i].at; let cut = false;
  for (;;) {
    if (i === 0) { cut = R[0].at > first; break; }
    if (tuMin(R[i].at) - tuMin(R[i - 1].at) > TU.GAP_MIN) { cut = true; break; }
    const p = inRun(R[i - 1]); if (p === null) { cut = true; break; } if (p === false) break; i--;
  }
  return { since: R[i].at, cut, end, min: tuMin(end) - tuMin(R[i].at) };
}
export const tuHeldTxt = (h) => (h && h.since ? (h.cut ? "적어도 " : "") + h.since + "부터" : "");
export const tuBucket = (h) => (!h ? null : h.min >= TU.H3 ? "h3" : h.cut ? null : h.min >= TU.H1 ? "h2" : "h1"); // cut = 최소값이라 3시간 이상일 때만 확실 · 아니면 모름(null)

// ---- 채점 ----
// 하루 = 15:20 회차(없으면 그 앞 가장 가까운 회차) A·B → 같은 테마(이름·합친 이름 하나라도 같음) 한 묶음 = 하루 1번
// 맞음 = 묶음 대표 이름(A 이름 · 없으면 B 이름)이 그날 정답(마감 상위 10 테마)에 있음 — ④ 칸 「맞힘 %」와 같은 자(합친 이름으로는 맞음 안 침 → 둘 다 묶음이 이름 많아 유리해지지 않게)
export function tuDay(run, dayRuns, { aliases = null, upto = null } = {}) {
  if (!run) return [];
  const cv = tuCanon(aliases), A = (tuSlots(run, "a") || []).map((t) => ({ ...t, col: "a" })), B = (tuSlots(run, "b") || []).map((t) => ({ ...t, col: "b" }));
  const groups = [];
  for (const t of [...A, ...B]) { const ns = tuNames(t.name, t.alias, aliases), hit = groups.filter((g) => tuHit(g.names, ns)); const g = hit[0] || { names: new Set(), items: [] }; if (!hit.length) groups.push(g); for (const n of ns) g.names.add(n); g.items.push(t); for (const o of hit.slice(1)) { for (const n of o.names) g.names.add(n); g.items.push(...o.items); groups.splice(groups.indexOf(o), 1); } }
  const alKnown = Array.isArray(run.ax); // 합친 이름 기록이 없는 옛 회차 = 이름이 달라도 같은 묶음일 수 있음 → 그 날 등급 전부 모름(둘 다만 세면 치우침)
  return groups.map((g) => {
    const cols = new Set(g.items.map((x) => x.col)), rep = g.items.find((x) => x.col === "a") || g.items[0];
    const grade = !A.length || !B.length || !alKnown ? null : cols.size === 2 ? "both" : "one";
    const hs = g.items.map((x) => tuHeld(dayRuns, x.col, x, { upto: upto || run.at, aliases })), bs = hs.map(tuBucket);
    const held = bs.includes("h3") ? "h3" : bs.includes(null) ? null : bs.includes("h2") ? "h2" : "h1"; // 두 칸이면 더 오래 버틴 쪽 · 한쪽이라도 모르면 3시간 이상일 때만
    return { name: cv(rep.name), cols: [...cols].sort().join(""), grade, held, hs };
  });
}
export function tuScore({ runsBy = {}, abHist = null, closeByDate = {}, truthOf, runAt, aliases = null, before = null, days = null, at = TU.AT } = {}) {
  const K = { g: ["both", "one"], h: ["h1", "h2", "h3"] }, mk = () => ({ d: 0, hit: 0, of: 0, pct: null, ok: false }), out = { min: TU.MIN_DAYS, days: 0, grade: { both: mk(), one: mk(), unk: 0 }, held: { h1: mk(), h2: mk(), h3: mk(), unk: 0 } };
  const rows = abHist && Array.isArray(abHist.rows) ? abHist.rows : [], cv = tuCanon(aliases);
  const list = (Array.isArray(days) && days.length ? days : [...new Set([...Object.keys(runsBy || {}), ...rows.map((r) => r && r.date)])]).filter((d) => d && !(before && d >= before)).sort();
  for (const d of list) {
    const T0 = truthOf(closeByDate[d]); if (!T0) continue; const T = new Set([...T0].map(cv));
    const row = rows.find((r) => r && r.date === d), run = runAt(runsBy && runsBy[d], at) || (row && row.p1520 && row.p1520.at <= at ? row.p1520 : null);
    const gs = tuDay(run, (runsBy && runsBy[d]) || [], { aliases }); if (!gs.length) continue;
    out.days++; const seen = new Set();
    for (const g of gs) { const hit = T.has(g.name) ? 1 : 0; for (const [box, k] of [[out.grade, g.grade], [out.held, g.held]]) { if (!k) { box.unk++; continue; } box[k].of++; box[k].hit += hit; if (!seen.has(box === out.grade ? "g" + k : k)) { seen.add(box === out.grade ? "g" + k : k); box[k].d++; } } }
  }
  for (const [box, ks] of [[out.grade, K.g], [out.held, K.h]]) for (const k of ks) { const x = box[k]; x.pct = x.of ? Math.round((x.hit / x.of) * 100) : null; x.ok = x.d >= TU.MIN_DAYS; }
  return out;
}

// ===== 9.29-198 =====
// ---- ④ 칸 이름 옆: 대장주 다음 날 시가(비용 뺌) ----
export const CK = { MIN_N: 30, FROM: "14:30", LIMIT: 29.5, HIT_AT: ["10:00", "13:00", "14:30"], STALE: 30 };
const ckR1 = (x) => Math.round(x * 100) / 100;
// 15:20 잠김 여부: 호가(매도잔량 0)가 있으면 그 값 · 호가가 없어도 +29.5% 미만이면 상한가가 아니므로 안 잠김 · 그 밖 모름
export function lockOf(upperOb, rate) { if (typeof upperOb === "boolean") return upperOb; return typeof rate === "number" && rate < CK.LIMIT ? false : null; }
// items = [{ lock, net: { d1o } }] → 안 잠긴 것만 평균 · 잠김/모름은 따로 · 아직 다음 날이 안 온 것 = wait
export function leadOpen(items) {
  const g = { ok: [], lock: [], unk: [] }; let wait = 0;
  for (const it of items || []) { if (!it) continue; const v = it.net && it.net.d1o; if (typeof v !== "number") { if (!it.skip) wait++; continue; } g[it.lock === false ? "ok" : it.lock === true ? "lock" : "unk"].push(v); }
  const s = (xs) => ({ n: xs.length, avg: xs.length ? ckR1(xs.reduce((a, x) => a + x, 0) / xs.length) : null, up: xs.length ? Math.round((xs.filter((x) => x > 0).length / xs.length) * 100) : null });
  return { ...s(g.ok), ok: g.ok.length >= CK.MIN_N, lock: s(g.lock), unk: s(g.unk), wait, min: CK.MIN_N };
}

// ---- 장 후반 점검표(시장·테마·종목·체결) · 총점 없음 · 모름은 통과 아님 ----
const CK_USE = ["m", "t", "f"]; // 걸림을 세는 항목(종목 s 는 기록만)
export const CK_N = { m: "시장", t: "테마", s: "종목", f: "체결" };
export function chkMarket(light) {
  if (!light) return { k: "모름", why: "신호등 없음" };
  const pt = light.parts || {}, ix = [["코스피", pt.kospi], ["코스닥", pt.kosdaq]], low = ix.filter(([, x]) => x && x.above === false).map(([n]) => n);
  const why = `신호등 ${light.k || "모름"} · ` + ix.map(([n, x]) => n + (x && typeof x.above === "boolean" ? (x.above ? " 60일선 위" : " 60일선 아래") : " 모름")).join(" · ");
  if (light.k === "나쁨" || low.length) return { k: "걸림", why };
  return (light.k === "좋음" || light.k === "보통") && ix.every(([, x]) => x && x.above === true) ? { k: "통과", why } : { k: "모름", why };
}
// both = ④ A·B 가 같이 고른 테마 [{ name, codes:Set }] · 못 잰 회차 = null
export function chkTheme(code, both) {
  if (!Array.isArray(both)) return { k: "모름", why: "④ A·B 자료 없음·낡음" };
  const t = both.find((x) => x.codes.has(code));
  return t ? { k: "통과", why: "A·B 둘 다 고른 테마: " + t.name } : { k: "걸림", why: both.length ? "A·B 둘 다 고른 테마(" + both.map((x) => x.name).join(" · ") + ")에 없음" : "A·B 둘 다 고른 테마가 없음" };
}
export function chkStock(alone) { const k = alone && alone.k; return k === "혼자" ? { k: "혼자", why: "같은 테마에 +10%↑ 다른 종목 없음" } : k === "같이" ? { k: "같이", why: "같이 오른 종목 " + alone.n + "개" } : { k: "모름", why: (alone && alone.why) || "자료 없음" }; } // 기록만(199 2회차: 혼자/같이 차이는 우연 범위) → 걸림·모름으로 안 셈
export function chkFill(lock, at) { const w = at ? " (" + at + " 값)" : ""; return lock === true ? { k: "걸림", why: "상한가 잠김 · 매도잔량 0" + w } : lock === false ? { k: "통과", why: "상한가 잠김 아님" + w } : { k: "모름", why: "호가 없음" + w }; }
export function chkOf({ light, code, both, alone, lock, at }) { return { at, m: chkMarket(light), t: chkTheme(code, both), s: chkStock(alone), f: chkFill(lock, at) }; }
export const chkBrief = (c) => (c ? { m: c.m.k, t: c.t.k, s: c.s.k, f: c.f.k } : null);
const ckIt = (it) => (it && it.chk && typeof it.chk === "object" ? it.chk : null);
export const chkKey = (it) => { const c = ckIt(it), v = c ? CK_USE.map((k) => c[k]) : []; return !c ? "모름(옛 기록)" : v.includes("걸림") ? "하나라도 걸림" : v.every((x) => x === "통과") ? "걸림 0개" : "모름 있음"; };
export const chkItemKey = (k) => (it) => { const c = ckIt(it); const ok = k === "s" ? ["혼자", "같이"] : ["통과", "걸림"]; return c && ok.includes(c[k]) ? c[k] : "모름"; };
