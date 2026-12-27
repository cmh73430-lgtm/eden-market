// 206 순위 묶음(새 방법 · 시험 중) — 디렉터 2026-12-08 객관식 · 사양 work/도구/206/지시.md 2단계 · 연구 work/도구/206/연구.md 3절
//  원천 = 네이버 거래대금 상위(priceTop) + 상승률 상위(up) + 검색 상위(searchTop) · 두 시장 · 시장마다 1쪽(100줄) = 회차당 요청 6
//  겹친 종목 = 두 목록↑에 든 오른 종목 → 그 회차 겹침으로 비슷한 테마 묶기(한 종목 한 테마) → 위 3 테마 + 대장주
//  B(server/surge.js rankBOf · 잠금)·A 선정 무변 · 실패하면 이 칸만 건너뜀(기존 수집 영향 0) · 예측·매수 문구 0 · 런타임 LLM 0
import { parseUniverse, GENERIC_RE } from "./surge.js";

export const RANKN_V = 1;
export const RANKN_URL = (kind, mkt) => "https://m.stock.naver.com/api/stocks/" + kind + "/" + mkt + "?page=1&pageSize=100";
export const RANKN_LISTS = [["v", "priceTop"], ["u", "up"], ["s", "searchTop"]]; // v 거래대금 · u 상승률 · s 검색
export const RANKN_MKTS = ["KOSPI", "KOSDAQ"];
export const RANKN_MAX_REQ = 6, RANKN_BUDGET_MS = 20000, RANKN_REQ_MS = 8000;
export const RANKN_V_N = 50;        // 거래대금 목록 = 두 시장 합쳐 위 50(B 와 같은 크기 · 대형주는 안 뺌)
export const RANKN_U_MIN = 50;      // 상승률 목록 = 거래대금 50억↑만(잡주 거름 · 연구 2절)
export const RANKN_MIN_N = 2, RANKN_TOP = 3, RANKN_MERGE = 2;
export const RANKN_RAW_MAX = 200; // 220 저장하는 원자료 목록 상한(상승률·검색 각각)
export const RANKN_NONE = { fail: "받기 실패", empty: "원천 비어 있음", zero: "겹친 테마 없음" };
export const RANKN_DEF = "새 방법(시험 중): 거래대금 상위·상승률 상위·검색 상위 중 두 곳↑에 든 오른 종목으로 테마를 묶음(한 종목 한 테마) · 대장 = 든 목록 많은 순 → 거래대금 큰 순";

const r2 = (v) => Math.round(v * 100) / 100;

// 세 목록 받기 — 요청 한도(maxReq)·시간 한도(budgetMs · 요청마다 남은 시간까지만) · 하나라도 실패·빈 응답이면 ok false(이 회차 새 칸 건너뜀)
export async function fetchRankLists({ get, budgetMs = RANKN_BUDGET_MS, maxReq = RANKN_MAX_REQ, reqMs = RANKN_REQ_MS, clock = () => Date.now() }) {
  const t0 = clock(), deadline = t0 + budgetMs, pages = { v: [], u: [], s: [] }, errors = []; let requests = 0;
  for (const [k, kind] of RANKN_LISTS) for (const mkt of RANKN_MKTS) {
    if (requests >= maxReq) { errors.push("요청 한도 " + maxReq); break; }
    const left = deadline - clock(); if (left <= 0) { errors.push("시간 한도 " + budgetMs + "ms"); break; }
    requests++;
    let timer = null;
    try {
      const j = await Promise.race([get(RANKN_URL(kind, mkt)), new Promise((_, no) => { timer = setTimeout(() => no(new Error("시간 넘음")), Math.min(left, reqMs)); })]);
      if (!j || !Array.isArray(j.stocks) || !j.stocks.length) throw new Error("빈 응답");
      pages[k].push(j);
    } catch (e) { errors.push(kind + " " + mkt + ": " + String((e && e.message) || e).slice(0, 60)); }
    finally { if (timer) clearTimeout(timer); }
  }
  const ok = !errors.length && RANKN_LISTS.every(([k]) => pages[k].length === RANKN_MKTS.length);
  const lists = {}; for (const [k] of RANKN_LISTS) lists[k] = parseUniverse(pages[k]).stocks; // ETF·ETN·우선주·스팩 뺌(대상 목록과 같은 규칙)
  return { ok, lists, requests, errors, ms: clock() - t0 };
}

// 순수 계산: 세 목록(종목 [{code,name,market,rate,value(억)}]) + 테마 구성표 → 위 3 테마 + 대장주
export function rankNOf({ lists, map, at = null }) {
  const base = { v: RANKN_V, at, src: "네이버 거래대금 상위·상승률 상위·검색 상위(두 시장 · 1쪽씩)", rule: "두 목록↑ · 오른 종목 · 상승률 목록은 거래대금 " + RANKN_U_MIN + "억↑ · 거래대금 목록은 위 " + RANKN_V_N + " · 겹친 수 − 기대값 큰 순 · " + RANKN_MIN_N + "개↑ · 겹친 종목 " + RANKN_MERGE + "개↑ 같으면 같이 묶음 · 한 종목 한 테마" };
  const L = lists || {}, isN = (v) => typeof v === "number" && isFinite(v);
  const V = (Array.isArray(L.v) ? L.v : []).filter((s) => s && s.code && isN(s.value)).slice().sort((a, b) => b.value - a.value).slice(0, RANKN_V_N);
  const U = (Array.isArray(L.u) ? L.u : []).filter((s) => s && s.code && isN(s.rate) && s.rate > 0 && isN(s.value) && s.value >= RANKN_U_MIN);
  const S = (Array.isArray(L.s) ? L.s : []).filter((s) => s && s.code);
  const cnt = { v: V.length, u: U.length, s: S.length };
  /* 220 「기록 늘리기」: 거래대금 목록(위 50 · 계산에 쓴 그대로) [코드, 등락률, 거래대금(억)] · 상승률 목록(거른 뒤 · 받은 순) [코드, 등락률, 거래대금(억)] · 검색 목록(받은 순) [코드, 등락률] 저장 — 나중에 지난 기록으로 다른 규칙 시험용 · 고르는 계산 무변 · 상한 RANKN_RAW_MAX(원천 최대 = 두 시장 1쪽 100줄씩) */
  const r1 = (v) => (isN(v) ? Math.round(v * 10) / 10 : null), raw = { v: V.map((s) => [s.code, isN(s.rate) ? r2(s.rate) : null, r1(s.value)]), u: U.slice(0, RANKN_RAW_MAX).map((s) => [s.code, isN(s.rate) ? r2(s.rate) : null, r1(s.value)]), s: S.slice(0, RANKN_RAW_MAX).map((s) => [s.code, isN(s.rate) ? r2(s.rate) : null]) };
  /* 245 원장 [4180] 이름표: 거래대금·상승률 목록 종목의 { c 코드, n 이름 } 한 번씩(검색 목록은 화면이 안 써서 뺌) — 옛 저장은 이름을 버려 화면이 「이름 못 받음」 · v·u·s 줄 모양과 고르는 계산은 그대로 · 이름을 못 받은 종목은 안 적음 · 옛 기록(이 칸 없음)도 그대로 읽힘 */
  raw.nm = [...new Map([...V, ...U.slice(0, RANKN_RAW_MAX)].filter((s) => typeof s.name === "string" && s.name).map((s) => [s.code, s.name]))].map(([c, n]) => ({ c, n }));
  Object.assign(base, { raw });
  if (!V.length || !U.length || !S.length || !map || !Array.isArray(map.themes) || !map.themes.length) return Object.assign(base, { none: RANKN_NONE.empty, lists: cnt, n: 0, themesN: [] });
  const by = new Map(), mark = (k, xs) => { for (const s of xs) { const x = by.get(s.code) || { code: s.code, name: s.name, rate: null, value: null, l: "" }; if (!x.l.includes(k)) x.l += k; if (isN(s.rate)) x.rate = s.rate; if (isN(s.value) && (x.value === null || s.value > x.value)) x.value = s.value; if (!x.name && s.name) x.name = s.name; by.set(s.code, x); } };
  mark("s", S); mark("u", U); mark("v", V); // 같은 종목 값은 거래대금 목록 값이 마지막(가장 자주 갱신되는 순위 응답)
  const over = [...by.values()].filter((x) => x.l.length >= 2 && isN(x.rate) && x.rate > 0).sort((a, b) => b.l.length - a.l.length || (b.value || 0) - (a.value || 0) || (a.code < b.code ? -1 : 1));
  const K = over.length, oSet = new Map(over.map((x) => [x.code, x]));
  const M = (typeof map.codes === "number" && map.codes > 0 ? map.codes : new Set(map.themes.flatMap((t) => (t && t.codes) || [])).size) || 1;
  const xs = [];
  for (const t of map.themes) {
    if (!t || !t.name || GENERIC_RE.test(t.name)) continue;
    const codes = [...new Set((t.codes || []).filter((c) => oSet.has(c)))]; if (codes.length < RANKN_MIN_N) continue;
    const count = t.count || (t.codes || []).length;
    xs.push({ no: t.no, name: t.name, count, n: codes.length, ex: r2(codes.length - (K * count) / M), value: codes.reduce((a, c) => a + (oSet.get(c).value || 0), 0), codes });
  }
  xs.sort((a, b) => b.ex - a.ex || b.n - a.n || b.value - a.value || a.count - b.count || (a.name < b.name ? -1 : 1));
  const picked = [], used = new Set(), ord = (a, b) => b.l.length - a.l.length || (b.value || 0) - (a.value || 0) || (a.code < b.code ? -1 : 1);
  for (const x of xs) {
    if (picked.length >= RANKN_TOP) break;
    const host = picked.find((p) => x.codes.filter((c) => p.set.has(c)).length >= RANKN_MERGE);
    if (host) { if (!host.alias.includes(x.name)) host.alias.push(x.name); continue; }
    const own = x.codes.filter((c) => !used.has(c)); if (own.length < RANKN_MIN_N) continue; // 한 종목 한 테마: 이미 쓴 종목 빼고 2개↑ 남아야 새 칸
    own.forEach((c) => used.add(c));
    picked.push(Object.assign(x, { own, set: new Set(own), alias: [] }));
  }
  const themesN = picked.map((x) => {
    const st = x.own.map((c) => oSet.get(c)).sort(ord), rs = st.map((s) => s.rate).filter(isN), lead = st[0];
    return Object.assign({ no: x.no, name: x.name, n: st.length, ex: x.ex, count: x.count, rate: rs.length ? r2(rs.reduce((a, v) => a + v, 0) / rs.length) : null, lead: { code: lead.code, name: lead.name, rate: lead.rate, value: lead.value, l: lead.l }, stocks: st.map((s) => ({ code: s.code, name: s.name, rate: s.rate, value: s.value, l: s.l })) }, x.alias.length ? { alias: x.alias } : {});
  });
  const out = Object.assign(base, { lists: cnt, n: K, M, themesN });
  if (!themesN.length) out.none = RANKN_NONE.zero;
  return out;
}

// 한 회차: 받기 → 계산 · 실패면 { none: 받기 실패 } (부르는 쪽이 옛 값 유지 판단) · 던지지 않음
export async function collectRankN({ get, map, at = null, budgetMs = RANKN_BUDGET_MS, maxReq = RANKN_MAX_REQ, clock = () => Date.now() }) {
  try {
    const f = await fetchRankLists({ get, budgetMs, maxReq, clock });
    if (!f.ok) return { v: RANKN_V, at, none: RANKN_NONE.fail, themesN: [], newReq: f.requests, errors: f.errors.slice(0, 6), ms: f.ms };
    return Object.assign(rankNOf({ lists: f.lists, map, at }), { newReq: f.requests, ms: f.ms });
  } catch (e) { return { v: RANKN_V, at, none: RANKN_NONE.fail, themesN: [], newReq: 0, errors: [String((e && e.message) || e).slice(0, 80)] }; }
}

// 실패한 회차 = 같은 날 직전 값 그대로(old 표시) · 없으면 실패 그대로
export function rankNKeep(cur, prev) {
  if (cur && !(cur.none === RANKN_NONE.fail)) return cur;
  if (prev && Array.isArray(prev.themesN) && prev.themesN.length) return Object.assign({}, prev, { old: true, oldWhy: cur && cur.errors ? cur.errors.slice(0, 2) : [], newReq: cur ? cur.newReq || 0 : 0 });
  return cur;
}

// 장중 회차 기록(abRuns 한 줄)에 새 칸만 더함: rn = 위 3 이름 · rnx = 칸별 같이 묶음 · 옛 값(old) 회차는 안 붙임(그 회차 값 아님)
export function rankNRun(run, rankN) {
  if (!run || !rankN || rankN.old || !Array.isArray(rankN.themesN) || !rankN.themesN.length) return run;
  const T = rankN.themesN.slice(0, RANKN_TOP).filter((t) => t && t.name);
  run.rn = T.map((t) => t.name);
  if (T.some((t) => Array.isArray(t.alias) && t.alias.length)) run.rnx = T.map((t) => (Array.isArray(t.alias) ? t.alias : []));
  return run;
}

export function rankNText(r) {
  if (!r) return "새 방법: 없음";
  const head = `새 방법(순위 묶음 · 시험 중) 목록 v${r.lists ? r.lists.v : "-"}·u${r.lists ? r.lists.u : "-"}·s${r.lists ? r.lists.s : "-"} · 겹친 종목 ${r.n ?? "-"} · 요청 ${r.newReq ?? 0} · ${r.ms ?? 0}ms`;
  if (r.old) return head + " · 이번 회차 실패 → 직전 값(" + r.at + ") 유지 · " + (r.oldWhy || []).join(" / ");
  if (r.none) return head + " · " + r.none + (r.errors && r.errors.length ? " · " + r.errors.join(" / ") : "");
  return head + ": " + r.themesN.map((t) => `${t.name}${t.alias ? "=" + t.alias.join("=") : ""} ${t.n}종목(대장 ${t.lead.name} ${t.lead.l})`).join(" / ");
}
