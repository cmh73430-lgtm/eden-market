// 234-4 「주도주 후보 10 (검증 전)」 — 계산만(순수 함수 · 네트워크 0 · 실행 중 LLM 0 · 주문 0). 받는 쪽 = scripts/pick-leaders.mjs(picks.json cand10 · 15:20 = auto/observe/cand10-log.json) · 화면 = standalone/app.js c10Html
// 규칙 = 6인 패널 합의안(원장 [4113] t234-4) 그대로:
//   후보 = ④ A·B·C·D 칸(칸마다 위 3테마) 종목 합집합 + 「대형주 제외 · 대금 300억↑ · 오름 7%↑」 종목(테마 소속 무관 · 거래대금 상위 목록에서)
//   제외 = 시세 없음 · 오름 3% 미만 · 대금 100억 미만 · 우선주 · 시총 위 30(코스피+코스닥 보통주 30 + 같은 회사 우선주 = rank-b2 b2IsBig 규칙) · 투자위험 · 거래정지 (사유 전부 기록)
//   상한가(+29.5%↑ 또는 상한가 표시) = 빼지 않고 「상한가 대장」 칸에 따로(10종 순위와 별개 · 순위 계산에 안 넣음)
//   점수(총점) = 대금 순위 + 오름 순위(둘 다 「순위 매긴 후보」 안 · 1위 = 대금 가장 큼/오름 가장 큼) + 감점 칸 → ▶작을수록 위◀
//     A·B·C·D 칸 수 = 동점 처리에만 · 대장 지목 = 0점(표시만) · 1위 테마 가점 0 · B칸 이중 점수 0
//   감점(점) = 투자경고 2 · 투자주의/단기과열 예고/투자경고 재지정 예고 1 · 이격 과열 1 · (234-6) 밀림·윗꼬리 1 · 외국계 매도 우위 1 → 감점 1점 = 10점 환산 1점 = 순위 (2N−2)/10 칸(후보 수 비례 · 총점에 더함 · 게이트 r1 ④⑤)
//   이격 모름(이격 자료 없는 종목) = 「이격 확인 필요」 · 감점 0 이지만 총점 같으면 이격 아는 종목 뒤로(모름이 유리하지 않게 · 게이트 r1 ①~③)
//     경고 조회 못 한 종목 = 「확인 필요」(경고 없음으로 치지 않음 · 감점 0 · 표시) · 이격 모름 = null(감점 0)
//   10점 환산(s10) = 10 × (2N − 총점) ÷ (2N − 2) (N = 순위 매긴 후보 수 · 총점 2 = 10점 · 2N = 0점) · 하한 5점 ⇔ 총점 ≤ N + 1(평균 순위가 가운데 안)
//   한 테마 최대 2종(테마 이름 맞춤표 C10_CANON 으로 묶어 셈) · 대금 경계 ±5%(100억·300억) 표시 · 자료 시각(칸마다 다르면 함께)
import { b2IsBig, B2 } from "./rank-b2.js";

export const C10 = {
  N: 10,
  COL_TOP: 3,            // 칸마다 위 3테마(④ 칸 표시·채점과 같은 범위)
  MIN_RATE: 3,           // 오름 3% 미만 = 제외
  MIN_VAL: 100,          // 대금 100억 미만 = 제외
  WIDE_VAL: 300, WIDE_RATE: 7, // 칸 밖 추가 후보 = 대형주 제외 · 대금 300억↑ · 오름 7%↑
  UPPER_RATE: 29.5,      // 상한가 = +29.5%↑(rank-b2 B2.UPPER_RATE 와 같음) 또는 시세의 상한가 표시
  PEN: { warn: 2, caution: 1, heat: 1 }, // 감점(점)
  PEN_S10: 1,            // ▶감점 1점 = 10점 환산 1점 = 총점(순위합)에 (2N−2)/10 칸 더함◀(N = 순위 매긴 후보 수 · 게이트 r1 ④: 고정 5칸 → 후보 수 비례)
  FLOOR10: 5,            // 하한 = 10점 환산 5점(⇔ 총점 ≤ N + 1)
  THEME_MAX: 2,          // 한 테마(맞춤표 묶음) 최대 2종
  EDGE: 0.05, EDGES: [100, 300], // 대금 경계 ±5%
  KEEP_DAYS: 60,         // 기록 보관 = 최근 60거래일(날짜 줄 60개 · 20거래일 검증 + 여유)
};
export const C10_NAME = "주도주 후보 10 (검증 전)";
export const C10_TAG = "참고용·검증 전";
export const C10_RULE = "총점 = 대금 순위 + 오름 순위(후보 안 · 작을수록 위) + 감점×(2N−2)/10칸(감점 1점 = 10점 환산 1점) · 이격 모름 = 감점 0 · 총점 같으면 뒤로 · 칸 수 = 동점만 · 대장 지목 0점 · 한 테마 2종 · 하한 5점(총점 ≤ 후보 수+1)";
// 테마 이름 맞춤표(같은 묶음 = 한 테마로 셈 · 없는 이름 = 그 이름 그대로)
export const C10_CANON = {
  "반도체 장비": "반도체 장비·재료", "반도체 재료/부품": "반도체 장비·재료", "반도체 기판(FC-BGA/PCB/MLB 등)": "반도체 장비·재료",
  "2차전지": "2차전지", "2차전지(소재/부품)": "2차전지", "2차전지(장비)": "2차전지", "2차전지(생산)": "2차전지", "2차전지(전고체)": "2차전지", "2차전지(LFP/리튬인산철)": "2차전지", "2차전지(나트륨이온)": "2차전지",
  "로봇": "로봇", "로봇(산업용/협동로봇 등)": "로봇", "피지컬 AI/휴머노이드 로봇": "로봇", "지능형로봇/인공지능(AI)": "로봇",
  "원전": "원자력발전", "원자력발전": "원자력발전", "원자력발전소 해체": "원자력발전",
  "양자": "양자암호/양자컴퓨팅", "양자암호/양자컴퓨팅": "양자암호/양자컴퓨팅",
};
export const c10Canon = (name) => (typeof name === "string" && name ? C10_CANON[name] || name : null);

const isN = (x) => typeof x === "number" && Number.isFinite(x);
const r1 = (x) => (isN(x) ? Math.round(x * 10) / 10 : null);
const COLS = ["A", "B", "C", "D"];
// 경보 글 → 등급 · 감점 · 제외
const alertKind = (a) => {
  const t = String((a && a.alert) || ""), cd = String((a && a.alertCode) || "");
  return { risk: /위험/.test(t) || cd === "03", warn: /경고/.test(t) || cd === "02", caution: /주의/.test(t) || cd === "01", stop: !!(a && a.stop) };
};
const edgeOf = (v) => { if (!isN(v)) return null; for (const e of C10.EDGES) if (Math.abs(v - e) <= e * C10.EDGE) return e + "억 근처"; return null; };
// 같은 값 = 같은 순위(1, 2, 2, 4) · 큰 값이 1위
function rankDesc(xs, key) { const s = xs.map((x) => x[key]).slice().sort((a, b) => b - a), R = new Map(); s.forEach((v, i) => { if (!R.has(v)) R.set(v, i + 1); }); return (x) => R.get(x[key]); }

// 입력: date, at(계산 시각), times{A,B,C,D,quote}, cols{A|B|C|D:[{name, codes[], lead}]}(순서 = 칸 순위), quotes{code:{name, rate, value(억), price, prev, upper, at}},
//   wide[code](거래대금 상위 목록 · 추가 후보 고르는 곳), big(Set · b2Big), capRank{code:순위}, alerts{code:{alert, alertCode, stop, avoid[]}}(없는 코드 = 조회 못 함), heat{code:true|false}, themeMap{themes[{name, codes}]}
// 234-6 items = { code: { pen: { drop, fsell } } }(shared/stock-items.js siItems · 밀림·윗꼬리 1 · 외국계 매도 우위 1) → 감점에 더함(같은 단위 (2N−2)/10 칸) · 없으면(null) 예전 그대로(pen 에 칸 안 생김)
export function cand10({ date = null, at = null, times = {}, cols = {}, quotes = {}, wide = [], big = new Set(), capRank = {}, alerts = {}, heat = {}, themeMap = null, items = null } = {}) {
  const Q = quotes || {}, AL = alerts || {}, H = heat || {}, CR = capRank || {}, bigS = big instanceof Set ? big : new Set(big || []);
  const C = new Map(); // code → { cols:{A..D: 순위}, colTheme:{A..D: 이름}, lead:[칸], src:[] }
  const add = (code, src) => { const c = String(code); if (!C.has(c)) C.set(c, { code: c, cols: {}, colTheme: {}, lead: [], src: [] }); const x = C.get(c); if (!x.src.includes(src)) x.src.push(src); return x; };
  for (const k of COLS) {
    const ts = (Array.isArray(cols[k]) ? cols[k] : []).filter((t) => t && t.name).slice(0, C10.COL_TOP);
    ts.forEach((t, i) => { for (const code of [...new Set((t.codes || []).filter(Boolean).map(String))]) { const x = add(code, "칸"); if (!(k in x.cols)) { x.cols[k] = i + 1; x.colTheme[k] = t.name; } } if (t.lead) { const x = add(t.lead, "칸"); if (!(k in x.cols)) { x.cols[k] = i + 1; x.colTheme[k] = t.name; } if (!x.lead.includes(k)) x.lead.push(k); } });
  }
  for (const code of [...new Set((wide || []).filter(Boolean).map(String))]) { const q = Q[code]; if (q && isN(q.value) && isN(q.rate) && q.value >= C10.WIDE_VAL && q.rate >= C10.WIDE_RATE && !b2IsBig(bigS, code)) add(code, "대금 " + C10.WIDE_VAL + "억·" + C10.WIDE_RATE + "%↑"); }
  // 칸 밖 후보 테마 = 테마 구성표에서 이 종목이 든 테마 중 지금 후보가 가장 많이 든 테마(같으면 구성 적은 → 이름) · 묶음 테마(B2.GENERIC) 뺌 · 없으면 null
  const mapTs = (themeMap && Array.isArray(themeMap.themes) ? themeMap.themes : []).filter((t) => t && typeof t.name === "string" && Array.isArray(t.codes) && !B2.GENERIC.test(t.name));
  const themeOfMap = (code) => { let best = null; for (const t of mapTs) { if (!t.codes.includes(code)) continue; const n = t.codes.filter((c) => C.has(String(c))).length; if (!best || n > best.n || (n === best.n && (t.codes.length < best.len || (t.codes.length === best.len && t.name < best.name)))) best = { name: t.name, n, len: t.codes.length }; } return best ? best.name : null; };
  const rows = [];
  for (const x of C.values()) {
    const q = Q[x.code] || {}, a = Object.prototype.hasOwnProperty.call(AL, x.code) ? AL[x.code] || {} : null, ak = alertKind(a);
    const avoid = a && Array.isArray(a.avoid) ? a.avoid.filter((s) => typeof s === "string") : [];
    // 칸 테마 = 칸 순위가 가장 좋은 칸(같으면 A→B→C→D)
    const ck = COLS.filter((k) => k in x.cols).sort((p, r) => x.cols[p] - x.cols[r] || COLS.indexOf(p) - COLS.indexOf(r))[0];
    const theme = ck ? x.colTheme[ck] : themeOfMap(x.code);
    const rate = isN(q.rate) ? q.rate : null, value = isN(q.value) ? r1(q.value) : null;
    const why = [];
    if (rate === null || value === null) why.push("시세 없음");
    if (!/0$/.test(x.code)) why.push("우선주");
    if (b2IsBig(bigS, x.code)) why.push("시총 위 " + B2.BIG_N);
    if (ak.risk) why.push("투자위험");
    if (ak.stop) why.push("거래정지");
    const upper = rate !== null && (rate >= C10.UPPER_RATE || q.upper === true);
    if (rate !== null && !upper && rate < C10.MIN_RATE) why.push("오름 " + C10.MIN_RATE + "% 미만");
    if (value !== null && value < C10.MIN_VAL) why.push("대금 " + C10.MIN_VAL + "억 미만");
    const pen = { warn: ak.warn ? C10.PEN.warn : 0, caution: !ak.warn && (ak.caution || avoid.some((s) => /단기과열|재지정 예고/.test(s))) ? C10.PEN.caution : 0, heat: H[x.code] === true ? C10.PEN.heat : 0 };
    if (items) { const ip = items[x.code] && items[x.code].pen ? items[x.code].pen : null; pen.drop = ip && isN(ip.drop) ? ip.drop : 0; pen.fsell = ip && isN(ip.fsell) ? ip.fsell : 0; } // 234-6
    rows.push({ code: x.code, name: q.name || x.code, rate, value, price: isN(q.price) ? q.price : null, prev: isN(q.prev) ? q.prev : null, qAt: q.at || null, capRank: isN(CR[x.code]) ? CR[x.code] : null,
      cols: Object.fromEntries(COLS.map((k) => [k, x.cols[k] ?? null])), kan: COLS.filter((k) => k in x.cols).length, lead: COLS.filter((k) => x.lead.includes(k)), src: x.src,
      theme: theme || null, themeKey: c10Canon(theme), alert: a ? (a.alert || null) : null, avoid, check: a === null, heatCheck: H[x.code] !== true && H[x.code] !== false, heat: H[x.code] === true ? true : H[x.code] === false ? false : null,
      pen, penPt: pen.warn + pen.caution + pen.heat + (pen.drop || 0) + (pen.fsell || 0), upper, edge: edgeOf(value), why, in10: false });
  }
  const ok = rows.filter((r) => !r.why.length), ranked = ok.filter((r) => !r.upper), N = ranked.length;
  const vR = rankDesc(ranked, "value"), rR = rankDesc(ranked, "rate");
  for (const r of ranked) { r.vRank = vR(r); r.rRank = rR(r); const u = N <= 1 ? 0 : ((2 * N - 2) / 10) * C10.PEN_S10; r.penRank = r1(r.penPt * u); r.total = r1(r.vRank + r.rRank + r.penPt * u); r.s10 = N <= 1 ? 10 - r.penPt * C10.PEN_S10 : r1((10 * (2 * N - r.vRank - r.rRank)) / (2 * N - 2) - r.penPt * C10.PEN_S10); r._t = r.vRank + r.rRank + r.penPt * u; r._s = N <= 1 ? 10 - r.penPt * C10.PEN_S10 : (10 * (2 * N - r.vRank - r.rRank)) / (2 * N - 2) - r.penPt * C10.PEN_S10; }
  ranked.sort((a, b) => a._t - b._t || (a.heatCheck ? 1 : 0) - (b.heatCheck ? 1 : 0) || b.kan - a.kan || b.value - a.value || (a.code < b.code ? -1 : 1));
  const floorT = N + 1, top = [], cnt = {};
  for (const r of ranked) {
    if (r._s < C10.FLOOR10 - 1e-9) { r.out = "하한 미달(" + C10.FLOOR10 + "점 아래)"; continue; }
    const k = r.themeKey || "테마 없음:" + r.code; // 테마 모름 = 혼자 한 묶음
    if ((cnt[k] || 0) >= C10.THEME_MAX) { r.out = "한 테마 " + C10.THEME_MAX + "종 넘음"; continue; }
    if (top.length >= C10.N) { r.out = "10위 밖"; continue; }
    cnt[k] = (cnt[k] || 0) + 1; r.in10 = true; top.push(r);
  }
  for (const r of ranked) { delete r._t; delete r._s; }
  const upperRows = ok.filter((r) => r.upper).sort((a, b) => b.value - a.value || (a.code < b.code ? -1 : 1));
  const excluded = rows.filter((r) => r.why.length), counts = {};
  for (const r of excluded) for (const w of r.why) counts[w] = (counts[w] || 0) + 1;
  const tv = [...new Set(Object.values(times || {}).filter((v) => typeof v === "string" && v))];
  return { v: 1, name: C10_NAME, tag: C10_TAG, date, at, times: times || {}, timesSame: tv.length <= 1, rule: C10_RULE, order: "총점 작을수록 위", penRank: N <= 1 ? 0 : r1((2 * N - 2) / 10 * C10.PEN_S10), floor: { s10: C10.FLOOR10, total: floorT },
    n: rows.length, N, top, upper: upperRows, rest: ranked.filter((r) => !r.in10), excluded, counts, edge: rows.filter((r) => r.edge).map((r) => ({ code: r.code, name: r.name, value: r.value, edge: r.edge })), check: rows.filter((r) => r.check || r.heatCheck).length, checkAlert: rows.filter((r) => r.check).length, checkHeat: rows.filter((r) => r.heatCheck).length,
    ...(rows.length ? {} : { none: "후보 없음(칸·시세 자료 없음)" }) };
}

// 입력 만들기(순수 · 파일 내용 그대로 받음): lv = live.json · pk = picks.json(또는 이번 회차 out) · quotes0 = 이번 회차가 직접 받은 시세(가장 먼저 씀) · names0 = 이름표
// 시세 차례 = quotes0 → live 테마 칸(slots) → rankB.top → rankN.raw(v·u) → C 칸 대장·짝 → D 칸 종목 · 한 종목 = 등락률·대금 둘 다 있는 첫 출처 한 곳(시각 섞지 않음) · 전일종가만 다른 출처로 채움(시각 무관 값)
export function c10Inputs({ date, lv = null, pk = null, quotes0 = {}, names0 = {}, wide0 = [] } = {}) {
  const lvOk = !!(lv && lv.date === date), pkOk = !!(pk && pk.date === date), errors = [];
  const quotes = {}, names = { ...(names0 || {}) };
  const put = (code, q) => { if (!code) return; const c = String(code); if (q.name) names[c] = names[c] || q.name; const o = quotes[c]; if (o && isN(o.rate) && isN(o.value)) { if (!isN(o.prev) && isN(q.prev)) o.prev = q.prev; return; } if (isN(q.rate) && isN(q.value)) quotes[c] = { ...q, prev: isN(q.prev) ? q.prev : o && isN(o.prev) ? o.prev : null }; else if (!o) quotes[c] = { ...q, partial: true }; else if (!isN(o.prev) && isN(q.prev)) o.prev = q.prev; };
  for (const [c, q] of Object.entries(quotes0 || {})) put(c, q);
  const A = lvOk ? (lv.themes || []).slice(0, C10.COL_TOP) : [];
  for (const t of A) for (const s of t.slots || []) if (s && s.code) put(s.code, { name: s.name, rate: s.rate, value: s.value, price: s.price, prev: s.prev, upper: s.limit === true || undefined, at: lv.at });
  const RB = lvOk && lv.rankB ? lv.rankB : null;
  for (const x of (RB && RB.top) || []) if (x && x.code) put(x.code, { name: x.name, rate: x.rate, value: x.value, at: RB.at || lv.at });
  const RN = lvOk && lv.rankN && lv.rankN.raw ? lv.rankN : null;
  for (const k of ["v", "u"]) for (const x of (RN && Array.isArray(RN.raw[k]) ? RN.raw[k] : [])) if (Array.isArray(x)) put(x[0], { rate: x[1], value: x[2], at: RN.at || lv.at });
  const byName = new Map(Object.entries(names).map(([c, n]) => [n, c]));
  const SH = pkOk && Array.isArray(pk.shadowThemes) ? pk.shadowThemes.slice(0, C10.COL_TOP) : [];
  const colC = SH.filter((t) => t && t.name).map((t) => { const codes = []; if (t.lead && t.lead.code) { codes.push(t.lead.code); put(t.lead.code, { name: t.lead.name, rate: t.lead.rate, value: t.lead.valueEok, at: pk.at }); }
    for (const m of t.mates || []) { const c = m && byName.get(m.name); if (c) { codes.push(c); put(c, { name: m.name, rate: m.rate, value: m.valueEok, at: pk.at }); } else if (m && m.name) errors.push("C 칸 이름→코드 못 찾음: " + m.name); }
    return { name: t.name, codes, lead: t.lead && t.lead.code ? t.lead.code : null }; });
  const R2 = pkOk && pk.rankB2 && Array.isArray(pk.rankB2.themes) ? pk.rankB2 : null;
  const colD = (R2 ? R2.themes.slice(0, C10.COL_TOP) : []).filter((t) => t && t.name).map((t) => { const codes = (t.stocks || []).filter((s) => s && s.code).map((s) => { put(s.code, { name: s.name, rate: s.rate, value: s.amt, price: s.priceEst ? null : s.price, at: R2.at || pk.at }); return s.code; }); return { name: t.name, codes, lead: t.lead && t.lead.code ? t.lead.code : null }; });
  const colA = A.filter((t) => t && t.name).map((t) => ({ name: t.name, codes: (t.slots || []).map((s) => s && s.code).filter(Boolean), lead: t.lead && t.lead.code ? t.lead.code : null }));
  const topB = new Map(((RB && RB.top) || []).filter((x) => x && x.code).map((x) => [x.code, x]));
  const colB = (RB && Array.isArray(RB.themesB) ? RB.themesB.slice(0, C10.COL_TOP) : []).filter((t) => t && t.name).map((t) => { const ss = (t.codes || []).map((c) => topB.get(c)).filter(Boolean).sort((a, b) => (b.rate ?? -1e9) - (a.rate ?? -1e9) || (b.value || 0) - (a.value || 0)); return { name: t.name, codes: (t.codes || []).slice(), lead: ss[0] ? ss[0].code : null }; }); // B 대장 = 앱·pick-leaders col4 와 같은 차례
  for (const [c, q] of Object.entries(quotes)) if (!q.name && names[c]) q.name = names[c];
  // 경보: live.json alerts(같은 날 · 조회한 종목 = 빈 칸이라도 있음) + A 칸 slot 의 alert·avoid
  const alerts = {};
  if (lvOk && lv.alerts && lv.alerts.date === date && lv.alerts.codes) for (const [c, a] of Object.entries(lv.alerts.codes)) alerts[c] = { ...(a || {}) };
  const heat = {};
  for (const t of lvOk ? lv.themes || [] : []) for (const s of t.slots || []) { if (!s || !s.code) continue; if (s.alert || s.stop || (Array.isArray(s.avoid) && s.avoid.length)) alerts[s.code] = { ...(alerts[s.code] || {}), ...(s.alert ? { alert: s.alert, alertCode: s.alertCode } : {}), ...(s.stop ? { stop: true } : {}), avoid: [...new Set([...((alerts[s.code] && alerts[s.code].avoid) || []), ...(s.avoid || [])])] }; if (s.heat && typeof s.heat === "object") heat[s.code] = Array.isArray(s.heat.tags) && s.heat.tags.includes("이격 과열"); }
  const wide = [...new Set([...(wide0 || []), ...((RN && RN.raw.v) || []).map((x) => x[0]), ...((RN && RN.raw.u) || []).map((x) => x[0])].filter(Boolean).map(String))];
  const times = { A: lvOk ? lv.at || null : null, B: RB ? RB.at || lv.at || null : null, C: pkOk && SH.length ? pk.at || null : null, D: R2 ? R2.at || pk.at || null : null };
  return { cols: { A: colA, B: colB, C: colC, D: colD }, quotes, alerts, heat, wide, times, names, errors: errors.slice(0, 10) };
}

// 15:20 기록 넣기(순수): 같은 날 줄 있으면 안 바꿈(하루 1번 · 첫 15:20 값) · 최근 KEEP_DAYS 날짜만 남김 · 돌려줌 { file, put }
export function c10LogPut(old, row, keep = C10.KEEP_DAYS) {
  const f = old && Array.isArray(old.rows) ? { ...old, rows: old.rows.slice() } : { app: "jangjeon-cockpit", kind: "cand10-log", v: 1, rows: [] };
  f.rule = "하루 1번(그날 첫 15:20 회차) · 같은 날 다시 돌아도 안 덮음 · 최근 " + keep + "거래일 보관 · 20거래일 검증용";
  if (!row || !row.date || f.rows.some((x) => x && x.date === row.date)) return { file: f, put: false };
  f.rows = f.rows.concat([row]).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-keep); f.updatedAt = row.savedAt || null;
  return { file: f, put: true };
}
// 기록 한 줄(모든 후보 · 제외 포함): 날짜·시각·코드·이름·등락률·대금·현재가·전일종가·시총순위·칸별 순위·대장 지목·테마·경고·항목별 점수·총점·제외 사유·10위 안
export function c10LogRow(res, { slot = "15:20", savedAt = null } = {}) {
  if (!res || !res.date) return null;
  const all = [...res.top, ...res.upper, ...res.rest, ...res.excluded];
  return { date: res.date, at: res.at, slot, times: res.times, savedAt, rule: res.rule, penRank: res.penRank, N: res.N,
    rows: all.map((r) => ({ code: r.code, name: r.name, rate: r.rate, value: r.value, price: r.price, prev: r.prev, qAt: r.qAt, capRank: r.capRank, cols: r.cols, kan: r.kan, lead: r.lead, src: r.src, theme: r.theme, themeKey: r.themeKey,
      alert: r.alert, avoid: r.avoid, check: r.check, heatCheck: r.heatCheck, heat: r.heat, sc: { vRank: r.vRank ?? null, rRank: r.rRank ?? null, pen: r.pen, penRank: r.penRank ?? null }, total: r.total ?? null, s10: r.s10 ?? null, upper: r.upper, edge: r.edge, why: r.why, out: r.out || null, in10: r.in10 })) };
}
