// 234-8 [4128] 메인 「주도테마 TOP3」 = A칸 위 3 테마·A 순서 · B·C·D 합의 배지 · A↔B 교체 규칙(안정화) — 순수 함수(네트워크 0 · 파일 0 · 런타임 LLM 0)
// 디렉터 원문 「그중에서 점수를 매겨서 진짜 주도주는 메인에 나오게」 「ab 중 더 정확한 거」(=A) · 받는 쪽 = scripts/pick-leaders.mjs(picks.json mainAB) + 화면 standalone/app.js(paintTop3)
// 교체 규칙: 날마다 「그날까지 최근 20거래일」 A칸·B칸 맞힘(15:20 고른 3테마가 그날 마감 상위 10에 든 수 ÷ 고른 수 = main3-shadow.json res.A·res.B)을 누적
//   지금 안 쓰는 칸이 쓰는 칸보다 10%p↑ 높고 두 칸 모두 채점 15일↑ 인 날이 3거래일 연속일 때만 바꿈 · 하루라도 끊기면 처음부터 · 반대로 돌아올 때도 같은 규칙
//   채점 없는 날(급락 등) = 표본에는 안 셈 · 거래일 달력에는 그대로 들어감(20일 창·연속 판정)
export const MAINA = { WIN: 20, MIN_DAYS: 15, GAP: 10, STREAK: 3, PICK: 3, STOCKS: 5, KEEP: 120, START: "a" };
const ok = (v) => typeof v === "number" && Number.isFinite(v);

function sumOf(byDate, days, K) {
  let d = 0, hit = 0, of = 0;
  for (const x of days) { const r = byDate.get(x), s = r && r.res && r.res[K]; if (!s || !ok(s.hit) || !ok(s.of) || s.of <= 0) continue; d++; hit += s.hit; of += s.of; }
  return { d, hit, of, pct: of ? Math.round((hit / of) * 1000) / 10 : null };
}
// rows = main3 채점 줄(m3DayOf 모양) · last = 판정할 마지막 거래일(어제) · prevOf(날짜) = 앞 거래일 · seed = 지난번 days({ 날짜: 칸+연속일 "a0"·"b2" }) — 기록은 120거래일만 남아 맨 앞 19일은 20일 창을 다시 못 채움 → 그 날들은 저장된 칸·연속일을 그대로 이어 받음(게이트 r1: 다시 세면 옛 교체가 사라져 규칙 밖으로 칸이 바뀜)
// 돌려줌 { v, col, asOf, a, b, gap(안 쓰는 칸 − 쓰는 칸 · %p), streak, need, changed(바뀐 날 | null), days: { 날짜: 칸+연속일 } } · 자료 없으면 col = START
export function maCol({ rows = [], last = null, prevOf = null, seed = null } = {}) {
  const byDate = new Map((rows || []).filter((r) => r && r.date).map((r) => [r.date, r])), first = [...byDate.keys()].sort()[0] || null, base = { v: 1, col: MAINA.START, asOf: last, a: null, b: null, gap: null, streak: 0, need: MAINA.STREAK, changed: null, days: {} };
  if (!first || !last || typeof prevOf !== "function" || last < first) return base;
  const cal = []; for (let x = last, i = 0; x && x >= first && i < MAINA.KEEP; i++) { cal.unshift(x); x = prevOf(x); }
  const sd = seed && typeof seed === "object" ? seed : {}, at = (d) => { const m = /^([ab])(\d)$/.exec(String(sd[d] || "")); return m ? { col: m[1], streak: Number(m[2]) } : null; };
  let col = MAINA.START, streak = 0, changed = null, out = base; const days = {};
  cal.forEach((day, i) => {
    const w = cal.slice(Math.max(0, i - MAINA.WIN + 1), i + 1), a = sumOf(byDate, w, "A"), b = sumOf(byDate, w, "B"), cur = col === "a" ? a : b, oth = col === "a" ? b : a;
    // 차이 = 반올림 전 비율로 비교(9.96 이 10.0 으로 넘어가지 않게) · 표시만 소수 첫째 자리
    const raw = cur.of && oth.of ? (oth.hit / oth.of - cur.hit / cur.of) * 100 : null, hitDay = raw !== null && a.d >= MAINA.MIN_DAYS && b.d >= MAINA.MIN_DAYS && raw >= MAINA.GAP - 1e-9;
    let gap = raw === null ? null : Math.round(raw * 10) / 10; const old = i < MAINA.WIN - 1 ? at(day) : null;
    if (old) { if (i && old.col !== col) changed = day; if (old.col !== col && gap !== null) gap = -gap; col = old.col; streak = old.streak; }
    else if ((streak = hitDay ? streak + 1 : 0) >= MAINA.STREAK) { col = col === "a" ? "b" : "a"; changed = day; streak = 0; gap = gap === null ? null : -gap; }
    days[day] = col + streak; out = { ...base, col, asOf: day, a, b, gap, streak, changed, days };
  });
  return out;
}

// 칸 테마 → 메인 줄 모양(TOP3 카드·다른 줄이 같이 쓰는 모양: name · members · also · stocks[{ code, name, rate, value, lead }]) · 종목 최대 5
//   A = live.json themes(순서 그대로 · 대장 = slots 첫 줄 = A칸 ★ · 나머지 등락률 큰 순) · B = rankB.themesB(겹친 종목 등락률 → 대금 순 · 첫 줄 = 대장 · B칸과 같은 차례)
export function maThemes(L, col = "a") {
  const xs = (v) => (Array.isArray(v) ? v : []).filter((t) => t && t.name).slice(0, MAINA.PICK), num = (v) => (ok(v) ? v : null), rt = (x) => (ok(x.rate) ? x.rate : -Infinity), st = (x, i) => ({ code: x.code, name: x.name, rate: num(x.rate), value: num(x.value), ...(i === 0 ? { lead: 1 } : {}) });
  const mk = (t, ss, all) => ({ no: t.no, name: t.name, alias: Array.isArray(t.alias) ? t.alias : [], members: [t.name], also: Array.isArray(t.alias) ? t.alias.slice() : [], rate: num(t.rate), value: num(t.value), count: num(t.count), stocks: ss.slice(0, MAINA.STOCKS).map(st), all });
  if (col === "b") {
    const R = L && L.rankB, by = new Map((R && Array.isArray(R.top) ? R.top : []).filter((x) => x && x.code).map((x) => [x.code, x]));
    return xs(R && R.themesB).map((t) => { const ss = (Array.isArray(t.codes) ? t.codes : []).map((c) => by.get(c)).filter((x) => x && x.name).sort((x, y) => rt(y) - rt(x) || (y.value || 0) - (x.value || 0)); return mk(t, ss, ss.length); });
  }
  return xs(L && L.themes).map((t) => { const ss = (Array.isArray(t.slots) ? t.slots : []).filter((x) => x && x.name && x.code), l = ss[0]; return mk(t, l ? [l, ...ss.slice(1).sort((x, y) => rt(y) - rt(x))] : [], ss.length); });
}
// 합의: 메인 테마마다 다른 칸 위 3 에 같은 테마(same = theme-use.js tuSame · 번호·이름·합친 이름)가 있는지 · cols = { a|b|c|d: 테마 목록 | null(자료 없음) } · 돌려줌 [{ hit: ["B","C"], miss: ["D"], none: [자료 없는 칸] }]
export function maAgree(themes, cols, own, same) {
  const ks = ["a", "b", "c", "d"].filter((k) => k !== own);
  return (themes || []).map((t) => {
    const o = { hit: [], miss: [], none: [] };
    for (const k of ks) { const v = cols && Array.isArray(cols[k]) ? cols[k].filter((x) => x && x.name).slice(0, MAINA.PICK) : null; (!v || !v.length ? o.none : v.some((x) => same(t, x)) ? o.hit : o.miss).push(k.toUpperCase()); }
    return o;
  });
}
