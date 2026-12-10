// 주도 테마 「급등 묶음」 선정 — 9.29-100 원장 [1845][1847][1848][1849][1850] (연구 lead_audit/주도테마_재연구.md 안 1 · 디렉터 결정)
// 순수 계산 + 주입한 get(url) 로만 네트워크 (런타임 LLM 0 · 규칙은 전부 숫자·목록).
//
//  ① 대상 = 그 시각 두 시장 거래대금 상위 약 10% — 네이버 priceTop(KOSPI·KOSDAQ, 거래대금 순) · ETF·ETN·우선주·스팩 제외 · 테마 구성표에 든 종목 중 순위
//     (10% 의 모수 = 테마 구성표 종목 수 — 연구 거꾸로 돌리기와 같은 방식)
//  ② 강한 종목 = +10%↑(SURGE_RATE · 9.29-140) · 테마 구성표(네이버 테마 전부 · 매일 갱신 저장)로 묶음
//  ③ 통과 = LADDER 3단계(기준①②③ · 아래 표) · 수급 합 > 0(값 없으면 보류 = 통과 + 「수급 확인 전」) · 9.29-192 모든 단계에서 테마 평균(구성 전체) ≤ 0 이면 뺌
//  ④ 3개가 안 되면 다음 단계 — 앞 단계 테마는 위에 그대로 · 새로 들어온 것만 아래 · 3개면 멈춤 · 테마마다 relax{step,keys,text}
//  ⑤ 순위 = 대형주 뺀 돈(moneyX) → +15% 수 → 구성 종목 적은 테마 · 9.29-192 합치기 = 강한 종목 2개↑ 겹침 또는 대장 같음 · 한 종목 한 테마(앞 테마 종목은 뒤 테마에서 빼고 다시 판정)
//     · 흔들림 막기 = 새 테마는 앞 회차 고른 목록에도 있었거나(2회차 연속) 돈이 밀려날 테마의 1.2배↑일 때만 자리 바꿈 · 포괄 이름 테마(지주사·밸류업·대표주·신규상장) 안 씀
//  ⑥ 대장 = 강한 종목 거래대금 1위(상한가면 표시) · 외인·기관·미장·차트·며칠째 = 꼬리표(순위에 안 씀)
//  ⑦ 등락률 = 정규장 기준: 15:40 뒤(넥스트레이드 애프터마켓·시간외 단일가가 현재가를 바꿈) 실행이면 네이버 분봉 15:30 봉 가격 ÷ 기준가(전일 정규장 종가)로 다시 잼
//     (실측 2026-10-07: 15:30 봉 에이피알 379,000 · 삼성전자 268,500 = 다음 날 기준가 · 저녁 현재가 380,500 · 269,000 은 장 뒤 가격)
import { thresholdFor, gradeC, withToday, chartUrl, stockFlow, usOf, gradeU, prevCloseOf, compactThemes, trendRows } from "./auto.js"; // auto.js 도 이 파일을 불러서(순환) 맨 위 계산에는 auto.js 값을 쓰지 않는다
import { addDays, nextBusinessDays } from "../shared/calendar.js";
import { tvStockThresholds, TV_BIG2 } from "../shared/trade-value.js";
import { avg20FromBars, rvolOf, listDaysOf } from "./shadow.js";
import { supplyTags } from "./caution.js"; /* 9.29-101 수급 꼬리 S1~S3 */ /* RVOL(거래대금 평소의 ×n) — 9.29-84 계산 그대로(20일 평균 거래대금 · 장 경과율) · 게이트 [1894] B */

export const SURGE_V = 2;
/* 9.29-140 원장 [집2544][집2545][집2546]: 강한 종목 +5%→+10% · 강한 종목 3→2개 · 개수 조건(n10 칸 이름 그대로) +10%→+15% 2개↑ · HOT_RATE = 테마 상세 「강세」 표시(+5%↑ · 선정 무관 · 그대로) */
export const SURGE_RATE = 10, SURGE_N10 = 15, LIMIT_RATE = 29.5, SURGE_TOP = 0.10, SURGE_MIN_STRONG = 2, SURGE_MIN_N10 = 2, SURGE_N = 3, SURGE_SLOTS = 5, HOT_RATE = 5;
export const SURGE_START = "09:30";            // 장중은 09:30 부터 같은 규칙 (홍인기 · 연구 1절)
export const REGULAR_AFTER = "15:40";          // 이 시각 뒤 실행은 정규장 값(15:30 봉)으로 다시 잼
export const GENERIC_RE = /지주사|밸류업|대표주|신규상장/; // 포괄 이름 (연구 03_backtest 와 같은 목록)
export const UNIV_URL = (mkt, page) => "https://m.stock.naver.com/api/stocks/priceTop/" + mkt + "?page=" + page + "&pageSize=100";
export const UNIV_PAGES = 3, UNIV_PAGES_MAX = 6; // 시장마다 3쪽(300줄)부터 · 기준선 아래로 내려갈 때까지 최대 6쪽
export const MINUTE_URL = (code, d8) => "https://api.stock.naver.com/chart/domestic/item/" + code + "/minute?startDateTime=" + d8 + "1500&endDateTime=" + d8 + "1531";
export const REG_MIN_RATE = 1.5, REG_MAX = 320;  // 정규장 다시 재기 한 run 최대 320회(9.29-192 r1 · 게이트 실측 12-01 대상 241 · 150요청 5.2초) · 움직인 종목(|등락률|) 먼저 · 9.29-192: 장 뒤 등락률로 거르지 않음(REG_MIN_RATE 는 옛 호출 기본값만) · 상한 닿으면 regPart 「일부 미보정」
export const FLOW_MAX = 40;
export const MERGE_MIN = 2, STAB_X = 1.2, EARLY_END = "10:00"; /* 9.29-192 합치기 겹친 종목 수 · 흔들림 막기 돈 배수 · 09:30~10:00 회차 = 「초반 값」 */
export const MERGE_SAME_LEAD = true;            // 대장(강한 종목 거래대금 1위)이 같으면 같은 흐름으로 합침 (10/8 실측: 반도체 장비·OLED 둘 다 대장 주성엔지니어링 → 두 칸 차지 방지 · 옛 방식 dedupe 와 같은 규칙)                      // 수급(추정) 받을 강한 종목 수 상한 / run
// 완화 사다리 (원장 [1849] 기본안) — 각 단계는 앞 단계까지 푼 조건을 그대로 두고 하나씩 더 푼다
/* 9.29-140 [집2546] 새 기준(+10% 강한 종목 2개↑ · 그중 +15% 2개↑)에 맞춘 사다리 — 레인 실측(10/1~10/28 18거래일 · work/도구/t140/measure.mjs):
   +15% 1개↑ 를 +7% 단계까지 유지(큰 상승 종목 있는 테마 먼저) → 그다음 +15% 0개 → +5%(옛 엄격 값) → 상위 15·20% · 강한 종목 2개 = 이미 바닥이라 strong 단계 없음
   (3개 못 채운 날: 이 안 2일 · +15% 를 먼저 푸는 안 2일 · +15% 끝까지 유지안 2일(1개·1개) · 옛 규칙 1일) */
/* 9.29-140r3 원장 [집2570](앞의 [집2567] 「사다리 없음」 대체): 3단계만 — ① +10%↑ 2개 · 그중 +15%↑ 2개 → ② +10%↑ 2개 · +15%↑ 1개 → ③ +10%↑ 1개 · +15%↑ 1개 · 그 밖 완화(+7%·+5%·상위 15/20%·수급 무시) 없음 · 3단계 뒤 모자라면 있는 만큼(0~2개)
   수급: 옛 사다리는 엄격·+15% 1개 단계까지 수급 봄(flow_skip 은 그다음) → ①② 그대로 · ③ 은 디렉터 결정 밖이라 같은 수급 조건(flow true)
   (57476db 8단계 = 엄격 → n10_1 → flow_skip → rate_7 → n10_0 → rate_5 → top_15 → top_20 · 앞 두 단계 값은 ①② 와 같음) · label = 화면 단계 표시 */
export const LADDER = [
  { step: 0, key: null, rate: 10, top: 0.10, minStrong: 2, minN10: 2, flow: true },
  { step: 1, key: "n10_1", rate: 10, top: 0.10, minStrong: 2, minN10: 1, flow: true, label: "기준②" },
  { step: 2, key: "strong_1", rate: 10, top: 0.10, minStrong: 1, minN10: 1, flow: true, label: "기준③" },
];
/* 9.29-160 원장 [집2710] ③(155 A 개선안 ③): 기준③(strong_1 · +10% 1종목만)으로 들어온 테마는 그 시각 「테마 전체 평균」(테마 상세 구성 전부 단순 평균 = detailNums rate · 이미 받는 상세 주소 · 새 요청 0) > CUT3_MIN_AVG 일 때만 칸에 넣음 · 아니면 빈칸(채우기 0 · 「기준 통과 n개」)
   근거 = 155 A 2-1: 기준③ & 테마 평균 ≤ 0% = 423칸 중 7칸만 정답표(1.7%) · 평균을 못 받으면(상세 요청 실패·값 없음) 조건을 못 봤으므로 지어내지 않고 기존 동작(넣음) + cut3.miss 에 근거 기록 */
export const CUT3_KEY = "strong_1", CUT3_MIN_AVG = 0;
/* 214 디렉터 「그날 종목이 오르면 어느 테마로 인해서 오르고 그 테마가 주도 테마로 돼야지」(12-10 로봇 급등주 → A 대표 자동차부품 147종목 · 테마 평균 +0.6):
   고른 테마(대표)의 테마 평균(구성 전체 · detailNums rate)이 REP_WEAK 미만이면 합친 이름(alias) 중 강한 종목 MERGE_MIN 개↑ 든 테마의 테마 평균을 받아(상세 요청 · 약한 대표만)
   대표 평균 + REP_GAP 이상인 테마 중 가장 높은 것을 대표 이름으로 바꿈 · 고른 종목 묶음(core)·순위·칸 수 무변 · 옛 대표 이름은 합친 이름 맨 앞
   근거 = work/도구/214 시험(12-01~12-09 535회차 1252칸): 무조건 바꿈 36.4~42.7%(12-02 전력설비 73칸 망가짐) · 대표 평균 < 2% 일 때만 + 1%p 차 = 43.3 → 44.6~44.7%(잃은 칸 0) */
export const REP_WEAK = 2, REP_GAP = 1;
export async function repSwap(p, map, rateOf) {
  if (!p || !Array.isArray(p.alias) || !p.alias.length || !map || !Array.isArray(map.themes)) return null;
  const r0 = await rateOf(p.no); if (typeof r0 !== "number" || !(r0 < REP_WEAK)) return null;
  let best = null;
  for (const nm of p.alias) {
    const t = map.themes.find((x) => x && x.name === nm); if (!t || GENERIC_RE.test(t.name)) continue;
    const S = new Set(t.codes || []), inN = (p.core || []).filter((c) => S.has(c)).length; if (inN < MERGE_MIN) continue;
    const r = await rateOf(t.no); if (typeof r !== "number" || r < r0 + REP_GAP) continue;
    if (!best || r > best.rate || (r === best.rate && (inN > best.inN || (inN === best.inN && t.count < best.count)))) best = { no: t.no, name: t.name, count: t.count, rate: r, inN };
  }
  return best ? Object.assign(best, { from: { no: p.no, name: p.name, rate: r0 } }) : null;
}
/* 223 원장 [3941] 디렉터 「방위도 고쳐」(12-10 A1 대표 방위산업 73종목 · 그날 +1.63% · 강한 종목 대한광통신·삼현·아이티센엔텍 은 각자 다른 이유로 오름 → 정답 광통신) · 규칙 R3 = work/도구/221 결과.md 「일2」 repOwner:
   대표 테마 평균 < R3_WEAK 이고 구성 ≥ R3_BIG 인 칸만 · 강한 종목(core)마다 「그 종목이 든 테마(구성 R3_MIN_COUNT↑ · 포괄 이름 제외) 중 그날 테마 평균 가장 높은 테마」로 귀속
   → 가장 많이 받은 테마(동률 = 평균 높은 쪽 · 다른 칸이 쓰는 이름 taken 건너뜀)가 대표 평균 + R3_GAP 이상이면 대표 이름 바꿈 · 평균 못 받은 테마는 건너뜀(지어내기 0)
   근거(223 재작업 · 구성 수를 구성표로 채운 다시 셈 · work/도구/223 결과2.md · eval223b.mjs): 43일 6695칸 · 앞 절반(10-12~11-10)에서 고름 = 평균<2 · 구성 70↑ · 3%p 차
   기록값(미리 보기 없음) 앞 절반 바뀜 183/얻음 40/잃음 1 · 뒤 절반(11-11~12-10) 282/49/3 · 상한 넣은 전 기간 454/89/4 → 「시험 중」
   요청 상한(R3_CELL_MAX · R3_RUN_MAX · 아직 안 받은 테마 상세 수) = allow(cands) 가 false 면 그 칸 건너뜀 · 12-10 15:20 A1(방위 1.56→광통신 3.63 · 차 2.07)은 3%p 차라 안 바뀜 */
export const R3_WEAK = 2, R3_BIG = 70, R3_GAP = 3, R3_MIN_COUNT = 10, R3_CELL_MAX = 15, R3_RUN_MAX = 20;
/* 회차 하나의 상세 요청 상한: has(no) = 이미 받은 상세 · 칸당 새 테마 > cellMax 또는 회차 남은 몫 초과 = 건너뜀(f.skip 셈) */
export function r3Allow(has, cellMax = R3_CELL_MAX, runMax = R3_RUN_MAX) {
  let left = runMax;
  const f = (cands) => { const need = [...new Set(cands)].filter((no) => !has(no)); if (need.length > cellMax || need.length > left) { f.skip++; return false; } left -= need.length; f.used += need.length; return true; };
  f.skip = 0; f.used = 0; return f;
}
export async function repOwner(p, map, rateOf, taken = new Set(), allow = null) {
  if (!p || !Array.isArray(p.core) || !p.core.length || !map || !Array.isArray(map.themes)) return null;
  if (!((p.count || 0) >= R3_BIG)) return null;
  const r0 = await rateOf(p.no); if (typeof r0 !== "number" || !(r0 < R3_WEAK)) return null;
  if (allow) { const cands = map.themes.filter((t) => t && t.no !== p.no && !GENERIC_RE.test(t.name) && (t.count || 0) >= R3_MIN_COUNT && p.core.some((c) => (t.codes || []).includes(c))).map((t) => t.no);
    if (!allow(cands)) return null; }
  const own = new Map();
  for (const c of p.core) {
    let best = null;
    for (const t of map.themes) {
      if (!t || GENERIC_RE.test(t.name) || (t.count || 0) < R3_MIN_COUNT || !(t.codes || []).includes(c)) continue;
      const r = await rateOf(t.no); if (typeof r !== "number") continue;
      if (!best || r > best.rate) best = { no: t.no, name: t.name, count: t.count, rate: r };
    }
    if (best) { const o = own.get(best.no) || Object.assign({ n: 0, codes: [] }, best); o.n++; o.codes.push(c); own.set(best.no, o); }
  }
  const top = [...own.values()].filter((o) => !taken.has(o.name)).sort((a, b) => b.n - a.n || b.rate - a.rate)[0];
  if (!top || top.no === p.no || top.name === p.name || !(top.rate >= r0 + R3_GAP)) return null;
  return { no: top.no, name: top.name, count: top.count, rate: top.rate, n: top.n, codes: top.codes, from: { no: p.no, name: p.name, rate: r0 } };
}
export const RELAX_TEXT = { strong_1: "+10% 1종목만", n10_1: "+15% 1종목만", flow_skip: "외인·기관 순매도", n10_0: "+15% 종목 없음", rate_7: "+7% 종목 포함", rate_5: "+5% 종목 포함", top_15: "거래대금 상위 15%까지", top_20: "거래대금 상위 20%까지" };
// 「참고」 한 줄 (원장 [1845] ④): +5% 묶음은 안 됐지만 돈이 크게 몰린 테마 — 대상(상위 10%) 안 구성 종목 4↑ · 오른 비율 ≥ 0.7 · 평균 +2%↑ · 오른 종목 거래대금 합(시총 TOP10 제외) ≥ 5,000억 · 선정 테마와 안 겹침 → 돈 합 1위 1개
//   근거: 연구 일봉 8/21~10/8 32거래일에서 이 기준이면 20일(63%)에 1개 (도구/t100/ref_stats.mjs) — TOP10 을 빼지 않으면 삼성전자·SK하이닉스 테마가 매일 1위
export const REF_MIN_N = 4, REF_MIN_UP = 0.7, REF_MIN_AVG = 2, REF_MIN_MONEY = 5000;
export const MAP_FILE = "auto/observe/theme-map.json", MAP_DAYS = 1 /* 9.29-187 A4: 7일 → 매일(아침 run · 장 전) · A팀 원인③ 11-24 표 6일 묵음 → 로봇 새 종목 빠짐 */, MAP_MIN_THEMES = 200, MAP_MAX_REQ = 320;

const num = (s) => { if (s === null || s === undefined || s === "") return null; const n = Number(String(s).replace(/,/g, "").replace(/^\+/, "")); return Number.isFinite(n) ? n : null; };
const round2 = (x) => Number(x.toFixed(2));

// ---- 테마 구성표 (주 1회) ----
// 목록 3쪽(테마 약 264) + 테마마다 상세 1쪽(100개 넘으면 2쪽) ≈ 270회 · 간격 pace · 시간 예산 · 200개 미만이면 실패(옛 표 유지)
export const mapStale = (m, date) => !(m && Array.isArray(m.themes) && m.themes.length >= MAP_MIN_THEMES && typeof m.builtAt === "string" && addDays(m.builtAt, MAP_DAYS) > date);
export async function buildThemeMap({ get, date, sleep = null, gapMs = 0, deadline = Infinity, clock = () => Date.now(), maxReq = MAP_MAX_REQ }) {
  const errors = [], groups = []; let requests = 0;
  const req = async (u) => { if (requests >= maxReq) throw new Error("요청 상한 " + maxReq); if (clock() > deadline) throw new Error("시간 예산 넘음"); requests++; const j = await get(u); if (sleep && gapMs) await sleep(gapMs); return j; };
  for (let p = 1; p <= 4; p++) { try { const j = await req("https://m.stock.naver.com/api/stocks/theme?page=" + p + "&pageSize=100"); const g = j && Array.isArray(j.groups) ? j.groups : []; if (!g.length) break; groups.push(...g); if (g.length < 100) break; } catch (e) { errors.push("목록 " + p + ": " + (e.message || e)); break; } }
  const themes = [];
  for (const g of groups) {
    if (!g || g.no === undefined || !g.name) continue;
    const codes = [];
    try {
      const d = await req("https://m.stock.naver.com/api/stocks/theme/" + g.no + "?page=1&pageSize=100");
      for (const s of (d && d.stocks) || []) if (s && s.itemCode) codes.push(String(s.itemCode));
      if (num(d && d.totalCount) > 100) { const d2 = await req("https://m.stock.naver.com/api/stocks/theme/" + g.no + "?page=2&pageSize=100"); for (const s of (d2 && d2.stocks) || []) if (s && s.itemCode) codes.push(String(s.itemCode)); }
    } catch (e) { errors.push("테마 " + g.no + ": " + (e.message || e)); if (/상한|예산/.test(String(e.message))) break; continue; }
    if (codes.length) themes.push({ no: g.no, name: String(g.name).trim(), count: codes.length, codes: [...new Set(codes)] });
  }
  if (themes.length < MAP_MIN_THEMES) return { map: null, requests, errors: [...errors, "테마 " + themes.length + "개 — " + MAP_MIN_THEMES + "개 미만이라 저장 안 함"] };
  const all = new Set(themes.flatMap((t) => t.codes));
  return { map: { app: "jangjeon-cockpit", kind: "theme-map", v: 1, builtAt: date, refreshDays: MAP_DAYS, rule: "네이버 테마 전부 · 상세 1~2쪽 구성 종목 · 매일 장 전(9.29-187 · 예전 주 1회 9.29-100)", themes, codes: all.size, listed: groups.length }, requests, errors };
}

// ---- 대상(거래대금 상위) ----
const PREF_RE = /.+[0-9]?우(B|C)?$/;
export function univExcluded(s) {
  if (!s || String(s.stockEndType || "") !== "stock") return "etf_etn";
  const name = String(s.stockName || ""), code = String(s.itemCode || "");
  if (PREF_RE.test(name) && !code.endsWith("0")) return "preferred"; // 보통주 「성우」 같은 이름은 코드 끝 0 이라 남김 (auto.js obsExcluded 와 같은 판별)
  if (/스팩|기업인수목적/.test(name)) return "spac";
  return null;
}
const capOf = (s) => { const v = num(s && s.marketValueRaw); return v === null || !(v > 0) ? null : Math.round(v / 1e8); };
// priceTop 응답(쪽들) → 종목 [{ code, name, market, rate, value(억), price, prev }] (제외 종목 빼고 · 같은 코드 한 번)
export function parseUniverse(pages) {
  const out = [], seen = new Set(), excluded = { etf_etn: 0, preferred: 0, spac: 0 };
  for (const p of Array.isArray(pages) ? pages : []) for (const s of (p && Array.isArray(p.stocks) ? p.stocks : [])) {
    const code = String((s && s.itemCode) || ""); if (!code || seen.has(code)) continue; seen.add(code);
    const why = univExcluded(s); if (why) { excluded[why]++; continue; }
    const raw = num(s.accumulatedTradingValueRaw), mk = s.stockExchangeType && s.stockExchangeType.code;
    out.push({ code, name: String(s.stockName || ""), market: mk === "KQ" ? "KQ" : mk === "KS" ? "KS" : null, rate: num(s.fluctuationsRatio), value: raw === null ? null : round2(raw / 1e8), price: num(s.closePrice), prev: prevCloseOf(s), cap: capOf(s) }); /* 9.29-126 [집2449] cap = 그 시각 시총(억 · 네이버 marketValueRaw · 같은 응답) */
  }
  return { stocks: out, excluded };
}
// 상위 top 비율 기준선: 구성표에 든 종목만 거래대금 순 · 모수 M = 구성표 종목 수 · N = round(top × M) 번째 거래대금 = 기준선 (못 미치게 받았으면 complete=false)
export function cutOf(stocks, memberSet, M, top) {
  const mem = (stocks || []).filter((s) => memberSet.has(s.code) && typeof s.value === "number").sort((a, b) => b.value - a.value);
  const N = Math.max(1, Math.round(top * M));
  if (!mem.length) return { cut: Infinity, N, have: 0, complete: false };
  return mem.length >= N ? { cut: mem[N - 1].value, N, have: mem.length, complete: true } : { cut: mem[mem.length - 1].value, N, have: mem.length, complete: false };
}
// 두 시장 priceTop 받기: 시장마다 3쪽 → 기준선(top 의 최대값 maxTop) 아래로 내려갈 때까지 1쪽씩 (최대 6쪽)
export async function fetchUniverse({ get, memberSet, M, maxTop = SURGE_TOP, pages = UNIV_PAGES, maxPages = UNIV_PAGES_MAX }) {
  const got = { KOSPI: [], KOSDAQ: [] }, errors = []; let requests = 0;
  const one = async (mkt, p) => { try { requests++; const j = await get(UNIV_URL(mkt, p)); if (!j || !Array.isArray(j.stocks)) throw new Error("형식 이상"); got[mkt].push(j); return j.stocks.length; } catch (e) { errors.push(mkt + " " + p + ": " + (e.message || e)); return 0; } };
  for (const mkt of ["KOSPI", "KOSDAQ"]) for (let p = 1; p <= pages; p++) if (!(await one(mkt, p))) break;
  const lastVal = (mkt) => { const a = got[mkt]; const s = a.length ? a[a.length - 1].stocks : []; const v = s.length ? num(s[s.length - 1].accumulatedTradingValueRaw) : null; return v === null ? null : v / 1e8; };
  for (let k = 0; k < maxPages - pages; k++) {
    const u = parseUniverse([...got.KOSPI, ...got.KOSDAQ]), c = cutOf(u.stocks, memberSet, M, maxTop);
    const more = ["KOSPI", "KOSDAQ"].filter((mkt) => got[mkt].length === pages + k && got[mkt].length && (lastVal(mkt) === null || lastVal(mkt) >= c.cut || !c.complete));
    if (!more.length) break;
    for (const mkt of more) await one(mkt, pages + k + 1);
  }
  const u = parseUniverse([...got.KOSPI, ...got.KOSDAQ]);
  return { stocks: u.stocks, excluded: u.excluded, requests, errors, pages: { KOSPI: got.KOSPI.length, KOSDAQ: got.KOSDAQ.length } };
}

// ---- 정규장 값으로 다시 재기 (15:40 뒤 실행) ----
// 분봉 응답 [{localDateTime:"YYYYMMDDHHmmss", currentPrice}] → 15:30:59 이하 마지막 봉 가격 (없으면 null)
export function regularPrice(bars, d8) {
  const lim = d8 + "153059"; let best = null;
  for (const b of Array.isArray(bars) ? bars : []) { const t = String((b && b.localDateTime) || ""); const p = num(b && b.currentPrice); if (t.slice(0, 8) === d8 && t <= lim && p !== null && p > 0 && (!best || t > best.t)) best = { t, p }; }
  return best ? best.p : null;
}
// stocks 중 고칠 종목(지금 등락률 ≥ minRate · 거래대금 ≥ minValue · 거래대금 큰 순 max 개) → s.rate·s.price 를 정규장 값으로 · s.reg = true. 실패 종목은 s.reg = false (지금 값 그대로)
export async function regularize(stocks, { get, date, minRate = REG_MIN_RATE, minValue = 0, max = REG_MAX, done = new Set() }) {
  const d8 = String(date).replace(/-/g, ""), errors = []; let requests = 0;
  const todo = (stocks || []).filter((s) => !done.has(s.code) && typeof s.rate === "number" && s.rate >= minRate && (s.value || 0) >= minValue && typeof s.prev === "number" && s.prev > 0).sort((a, b) => Math.abs(b.rate) - Math.abs(a.rate) || (b.value || 0) - (a.value || 0)); /* 9.29-192 r1 게이트 [REJECT 1]: 거래대금 순으로 자르면 +29% 급등주가 장 뒤 값으로 남음 → 지금 등락률 크기(움직인 종목) 먼저 · 같으면 거래대금 */
  let left = 0;
  for (const s of todo) {
    if (requests >= max) { left = todo.length - requests; errors.push("정규장 다시 재기 상한 " + max + " · 남은 " + left + "종목"); break; }
    done.add(s.code);
    try { requests++; const p = regularPrice(await get(MINUTE_URL(s.code, d8)), d8); if (p === null) { s.reg = false; errors.push(s.code + ": 15:30 봉 없음"); continue; } if (s.price !== p) s.after = { price: s.price, rate: s.rate }; s.price = p; s.rate = round2((p / s.prev - 1) * 100); s.reg = true; }
    catch (e) { s.reg = false; errors.push(s.code + ": " + (e.message || e)); }
  }
  return { requests, errors, done, left, of: todo.length }; /* 9.29-192 left > 0 = 상한에 닿아 못 고친 종목 수(「일부 미보정」) */
}

// ---- 선정 ----
/* 9.29-192 A·B 합치기 = 대표 테마 강한 종목과 겹친 종목 MERGE_MIN(2)개↑(예전 「작은 쪽 절반」은 1종목 테마끼리 1개만 겹쳐도 합쳐짐) · D(rankCOf)는 옛 자 coreOverlapOld 그대로 */
export const coreOverlap = (a, b) => { const A = new Set(a); return b.filter((x) => A.has(x)).length >= MERGE_MIN; };
export const coreOverlapOld = (a, b) => { const A = new Set(a); const inter = b.filter((x) => A.has(x)).length; return inter >= 1 && inter >= Math.ceil(Math.min(a.length, b.length) / 2); };
export function themeFlowOf(core, flows) {
  const xs = (core || []).map((c) => flows && flows[c]).filter((f) => f && typeof f.foreign === "number" && typeof f.inst === "number");
  if (!xs.length) return null;
  return { foreign: Math.round(xs.reduce((a, f) => a + f.foreign, 0)), inst: Math.round(xs.reduce((a, f) => a + f.inst, 0)), n: xs.length, of: core.length, est: xs.some((f) => f.est) || undefined, at: xs.map((f) => f.at).filter(Boolean).sort().pop() || undefined, ...(xs.some((f) => f.src === "kiwoom") ? { src: xs.every((f) => f.src === "kiwoom") ? "kiwoom" : "kiwoom+naver" } : {}) }; /* 9.29-111: 키움 값이 든 테마 수급 = src */
}
// 한 단계 평가: 통과 테마 [{ no, name, count, core(코드 · 거래대금 순), n10, money, moneyX, flow, flowState }] 순위대로
/* 9.29-140 [집2547] 순위 = 강한 종목 거래대금 합에서 그날 시총 상위 10(bigSet = bigCapsOf · B 와 같은 목록) 뺀 값(moneyX) 큰 순 → +15% 수 → 구성 종목 적은 테마 · bigSet 없으면(시총 못 얻음) 빼지 않음(moneyX = money)
   core 는 거래대금 순 그대로(합치기 「대장 같음」·수급 받을 종목 고르기 = 선정 규칙 무변) · 화면 대장·짝꿍 = 상승률 순(selectSurge slots) */
export function evalStep(byCode, cuts, map, st, flows = null, bigSet = null, rank = rankCmp) {
  const cut = cuts[st.top]; if (!cut || !Number.isFinite(cut.cut)) return [];
  const res = [];
  for (const t of map.themes) {
    if (GENERIC_RE.test(t.name)) continue;
    const core = t.codes.filter((c) => { const s = byCode.get(c); return s && typeof s.rate === "number" && s.rate >= st.rate && (s.value || 0) >= cut.cut; });
    if (core.length < st.minStrong) continue;
    core.sort((a, b) => byCode.get(b).value - byCode.get(a).value);
    const n10 = core.filter((c) => byCode.get(c).rate >= (st.n10At ?? SURGE_N10)).length; /* st.n10At = 옛 규칙 재현(검증)용 · 없으면 +15% */
    if (n10 < st.minN10) continue;
    const flow = themeFlowOf(core, flows), flowState = !flow ? "pending" : flow.foreign + flow.inst > 0 ? "buy" : "sell";
    if (st.flow && flowState === "sell") continue;
    res.push({ no: t.no, name: t.name, count: t.count, core, n10, money: round2(core.reduce((a, c) => a + byCode.get(c).value, 0)), moneyX: round2(core.reduce((a, c) => a + (bigSet && bigSet.has(c) ? 0 : byCode.get(c).value), 0)), flow, flowState });
  }
  return res.sort(rank);
}
export const rankCmp = (a, b) => b.moneyX - a.moneyX || b.n10 - a.n10 || a.count - b.count;
// 테마 하나가 엄격 기준에서 실제로 풀린 조건 (표시용 · 들어온 단계의 값으로 판정 · 9.29-140 사다리 표(LADDER)에서 키를 찾음)
export function relaxKeys(t, byCode, cuts, st, ladder = LADDER) { /* 9.29-192 지금 사다리(+15% 수 · 강한 종목 수)만 · 옛 flow_skip·rate_·top_ 단계는 LADDER 에 없어 지움 */
  if (!st || st.step === 0) return [];
  const keys = [], strict = ladder[0], upto = ladder.filter((s) => s.step <= st.step && s.key);
  const has = (k) => upto.some((s) => s.key === k);
  if (t.n10 < strict.minN10) { const k = t.n10 >= 1 && has("n10_1") ? "n10_1" : "n10_0"; if (has(k)) keys.push(k); }
  if (t.core.length < strict.minStrong) { const k = upto.filter((s) => s.minStrong < strict.minStrong && s.minStrong <= t.core.length).map((s) => s.key)[0]; if (k) keys.push(k); }
  return keys;
}
/* 9.29-192 한 종목 한 테마: 앞에서 고른 테마의 강한 종목(used)을 빼고 그 단계 기준으로 다시 판정 — 통과면 고친 테마(shared = 뺀 종목) · 아니면 null */
export function rejudge(t, used, byCode, st, flows = null, bigSet = null) {
  const shared = t.core.filter((c) => used.has(c)); if (!shared.length) return t;
  const core = t.core.filter((c) => !used.has(c)); if (core.length < st.minStrong) return null;
  const n10 = core.filter((c) => byCode.get(c).rate >= (st.n10At ?? SURGE_N10)).length; if (n10 < st.minN10) return null;
  const flow = themeFlowOf(core, flows), flowState = !flow ? "pending" : flow.foreign + flow.inst > 0 ? "buy" : "sell"; if (st.flow && flowState === "sell") return null;
  return Object.assign({}, t, { core, n10, flow, flowState, shared, money: round2(core.reduce((a, c) => a + byCode.get(c).value, 0)), moneyX: round2(core.reduce((a, c) => a + (bigSet && bigSet.has(c) ? 0 : byCode.get(c).value), 0)) });
}
const nameIn = (list, t) => Array.isArray(list) && (list.includes(t.name) || (t.alias || []).some((x) => list.includes(x)));
// 사다리: ensure(top) 는 그 범위 기준선까지 대상·정규장 값을 준비하는 비동기 함수(없으면 그냥 씀) · flowsFor(codes) 는 수급(추정) 받기(없으면 수급 보류)
/* 9.29-192: accept(t, st) = 칸에 넣기 전 마지막 확인(테마 평균 > 0 · selectSurge 가 줌 · 없으면 통과) · prev = { shown: 앞 회차 화면 3개 이름, raw: 앞 회차 안정화 전 고른 이름 } (흔들림 막기 · 없으면 안 함)
   drop = 뺀 테마 기록(합침 아님 · 한 종목 한 테마 미달 · 자리 지킴에 밀림) · stab = 자리 바꿈 기록 · raw = 안정화 전 이름 */
export async function ladderSelect({ stocks, map, n = SURGE_N, flowsFor = null, ensure = null, ladder = LADDER, mergeLead = MERGE_SAME_LEAD, big = null, rank = rankCmp, finalSort = true, accept = null, prev = null, oneTheme = true, overlap = coreOverlap }) { /* rank·finalSort·oneTheme·overlap = 옛 규칙 재현(검증)용 */
  const bigSet = big && Array.isArray(big.codes) && big.codes.length ? new Set(big.codes) : null; /* 9.29-140 [집2547] 시총 상위 10 = 순위 돈에서 뺌 */
  const byCode = new Map((stocks || []).map((s) => [s.code, s]));
  const memberSet = new Set(map.themes.flatMap((t) => t.codes)), M = map.codes || memberSet.size;
  const cuts = {}; const cutFor = (top) => (cuts[top] = cutOf([...byCode.values()], memberSet, M, top));
  let flows = null, flowAsked = false;
  let picked = []; const used = [], pool = [], drop = []; let lastStep = null;
  const ok = async (t, st) => (accept ? !!(await accept(t, st)) : true);
  const relaxOf = (t, st) => { if (st.step === 0) return null; const keys = relaxKeys(t, byCode, cuts, st, ladder); return { step: st.step, keys, text: st.label || keys.map((k) => RELAX_TEXT[k]).join(" · ") }; };
  for (const st of ladder) {
    if (ensure) await ensure(st.top, st.rate);
    cutFor(st.top);
    if (st.flow && !flowAsked && flowsFor) { // 수급(추정): 엄격·1단계 후보의 강한 종목만 · 상한 FLOW_MAX
      flowAsked = true;
      const pre = evalStep(byCode, cuts, map, Object.assign({}, st, { flow: false, minN10: Math.min(1, st.minN10) }), null, bigSet, rank);
      const minS = Math.min(...ladder.filter((s) => s.flow).map((s) => s.minStrong)); /* 9.29-140r3 ③(강한 종목 1개)도 같은 수급 조건 — 앞 단계 후보 종목 먼저 · 남는 자리에 ③ 후보 */
      const more = minS < st.minStrong ? evalStep(byCode, cuts, map, Object.assign({}, st, { flow: false, minN10: Math.min(1, st.minN10), minStrong: minS }), null, bigSet, rank).flatMap((t) => t.core) : [];
      const codes = [...new Set([...pre.flatMap((t) => t.core), ...more])].slice(0, FLOW_MAX);
      try { flows = codes.length ? await flowsFor(codes) : null; } catch (e) { flows = null; }
    }
    const res = evalStep(byCode, cuts, map, st, flows, bigSet, rank);
    used.push({ step: st.step, key: st.key, passed: res.length });
    for (const t of res) if (!pool.some((p) => p.no === t.no)) pool.push(Object.assign({}, t, { st }));
    for (const t0 of res) {
      if (picked.length >= n) break;
      if (picked.some((p) => p.no === t0.no || p.alias.includes(t0.name))) continue;
      // 합치기 = 대표 테마의 강한 종목과 비교(연쇄로 커지지 않게) · 9.29-192 겹친 종목 2개↑ 또는 대장 같음
      const host = picked.find((p) => overlap(p.core, t0.core) || (mergeLead && p.core[0] === t0.core[0]));
      if (host) { if (!host.alias.includes(t0.name)) host.alias.push(t0.name); continue; }
      const t = oneTheme ? rejudge(t0, new Set(picked.flatMap((p) => p.core)), byCode, st, flows, bigSet) : t0; /* 9.29-192 한 종목 한 테마 */
      if (!t) { if (!drop.some((x) => x.no === t0.no)) drop.push({ no: t0.no, name: t0.name, step: st.step, why: "겹친 종목 빼면 기준 미달" }); continue; }
      if (!(await ok(t, st))) continue;
      picked.push(Object.assign(t, { alias: [], step: st.step, relax: relaxOf(t, st) })); /* 9.29-140r3 새 사다리 = 「기준②」·「기준③」 */
    }
    lastStep = st.step;
    if (picked.length >= n) break;
  }
  const raw = picked.map((p) => p.name), stab = [];
  /* 9.29-192 흔들림 막기: 앞 회차 화면에 없던 새 테마는 앞 회차 고른 목록(raw)에도 있었으면(2회차 연속) 들어옴 · 아니면 밀려날 앞 회차 테마(이번에도 기준 통과 · 안 겹침 · 평균 > 0)가 자리를 지킴 — 단 새 테마 돈(moneyX)이 그 테마의 STAB_X 배↑면 바꿈 */
  if (prev && Array.isArray(prev.shown) && prev.shown.length && Array.isArray(prev.raw)) {
    const fin = picked.filter((p) => nameIn(prev.shown, p) || nameIn(prev.raw, p)), incumb = prev.shown.filter((nm) => !picked.some((p) => p.name === nm || p.alias.includes(nm)));
    for (const p of picked.filter((x) => !fin.includes(x))) {
      let take = p;
      while (incumb.length) {
        const nm = incumb.shift(), q0 = pool.find((t) => t.name === nm); if (!q0) continue;
        if (fin.some((f) => overlap(f.core, q0.core) || (mergeLead && f.core[0] === q0.core[0]))) continue;
        const qs = q0.st, q = oneTheme ? rejudge(q0, new Set(fin.flatMap((f) => f.core)), byCode, qs, flows, bigSet) : q0; if (!q || !(await ok(q, qs))) continue;
        if (p.moneyX >= STAB_X * q.moneyX) { stab.push({ in: p.name, out: nm, why: "돈 " + STAB_X + "배↑" }); break; }
        const qq = Object.assign({}, q); delete qq.st; take = Object.assign(qq, { alias: [], step: qs.step, relax: relaxOf(qq, qs), held: true }); stab.push({ in: nm, out: p.name, why: "자리 지킴" }); drop.push({ no: p.no, name: p.name, step: p.step, why: "자리 지킴에 밀림" }); break;
      }
      fin.push(take);
    }
    picked = fin;
  }
  if (finalSort) picked.sort((a, b) => a.step - b.step || rank(a, b)); /* 9.29-140 [집2547][집2555] 엄격(0단계) 통과 테마 먼저 · 그 안에서 moneyX 큰 순 · 완화 테마는 빈자리만 */
  return { picked, byCode, cuts, used, lastStep, flows, M, bigSet, raw, stab, drop };
}
// 참고 한 줄: 선정 안 된 테마 중 대상(상위 10%) 안 구성 4↑ · 오른 비율 ≥ 0.7 · 평균 +2%↑ · 오른 종목 돈(TOP10 제외) ≥ 5,000억 · 선정과 안 겹침 → 1위
export function refTheme({ byCode, cut, map, picked = [], top10 = new Set() }) {
  let best = null;
  for (const t of map.themes) {
    if (GENERIC_RE.test(t.name) || picked.some((p) => p.no === t.no || p.alias.includes(t.name))) continue;
    const mem = t.codes.filter((c) => { const s = byCode.get(c); return s && typeof s.rate === "number" && (s.value || 0) >= cut; });
    if (mem.length < REF_MIN_N) continue;
    const up = mem.filter((c) => byCode.get(c).rate > 0), upR = up.length / mem.length, avg = mem.reduce((a, c) => a + byCode.get(c).rate, 0) / mem.length;
    const money = up.filter((c) => !top10.has(c)).reduce((a, c) => a + byCode.get(c).value, 0);
    if (upR < REF_MIN_UP || avg < REF_MIN_AVG || money < REF_MIN_MONEY) continue;
    const top = mem.sort((a, b) => byCode.get(b).value - byCode.get(a).value);
    if (picked.some((p) => top.slice(0, 3).filter((c) => p.core.includes(c)).length >= 2)) continue;
    if (!best || money > best.money) best = { no: t.no, name: t.name, count: t.count, n: mem.length, up: round2(upR), avg: round2(avg), money: Math.round(money), stocks: top.slice(0, 3).map((c) => { const s = byCode.get(c); return { code: c, name: s.name, rate: s.rate, value: s.value, price: s.price, prev: s.prev }; }) };
  }
  return best;
}

// 테마 상세(구성 전부) → 표시용 테마 등락률(단순평균 · 정규장 값 고친 종목은 고친 값)·오른 비율·테마 거래대금·강세 수(+5%↑)
export function detailNums(stocks, byCode) {
  const xs = (Array.isArray(stocks) ? stocks : []).map((x) => { const s = byCode && byCode.get(String(x.itemCode)); return { rate: s && s.reg ? s.rate : num(x.fluctuationsRatio), value: num(x.accumulatedTradingValueRaw) }; }).filter((x) => typeof x.rate === "number");
  if (!xs.length) return null;
  const hot = xs.filter((x) => x.rate >= HOT_RATE);
  return { rate: round2(xs.reduce((a, x) => a + x.rate, 0) / xs.length), rise: round2(xs.filter((x) => x.rate > 0).length / xs.length), value: Math.round(xs.reduce((a, x) => a + (x.value || 0), 0) / 1e8), hot: Math.round(hot.reduce((a, x) => a + (x.value || 0), 0) / 1e8), hotN: hot.length };
}
// 일봉 오늘 봉 종가를 정규장 종가로 (장 뒤 가격이 섞인 봉 방지) · 오늘 봉이 없으면 붙임
export function withRegular(bars, date, price) {
  const rows = Array.isArray(bars) ? bars : [], d = String(date || "").replace(/-/g, "");
  if (!rows.length || typeof price !== "number" || !(price > 0)) return rows;
  if (!rows.some((b) => String(b.localDate || "") === d)) return withToday(rows, date, price);
  return rows.map((b) => (String(b.localDate || "") === d ? Object.assign({}, b, { closePrice: price, highPrice: Math.max(num(b.highPrice) || 0, price) }) : b));
}
// 며칠째: history(오늘 제외 · 최근 먼저)의 확정 주도 테마 3개에 같은 번호·이름(합친 이름 포함)이 연속으로 든 날 + 오늘
export function daysInRow(t, history = []) {
  let D = 1;
  for (const h of Array.isArray(history) ? history : []) {
    const hit = ((h && h.leaders) || []).slice(0, 3).some((x) => x && (String(x.no) === String(t.no) || x.name === t.name || (Array.isArray(x.alias) && x.alias.includes(t.name)) || (t.alias || []).includes(x.name)));
    if (!hit) break; D++;
  }
  return D;
}

/* 9.29-140 상승률 높은 순(같으면 거래대금 큰 순 → 코드) — A slots · B codes · C 대장·2·3등 같은 정렬 */
/* 9.29-192 상한가 동률: +29.5%↑ 종목끼리는 같은 값으로 보고 거래대금 큰 순(호가 단위 탓에 29.7·29.9% 처럼 갈려 거래대금 적은 종목이 대장이 되던 것) */
const rateKey = (r) => (typeof r === "number" ? (r >= LIMIT_RATE ? LIMIT_RATE : r) : -Infinity);
export const rateSort = (xs) => (xs || []).filter(Boolean).slice().sort((a, b) => rateKey(b.rate) - rateKey(a.rate) || (b.value || 0) - (a.value || 0) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
const slotOf = (s) => Object.assign({ code: s.code, name: s.name, rate: s.rate, value: s.value, price: s.price, market: s.market || undefined }, typeof s.prev === "number" ? { prev: s.prev } : {}, s.rate >= LIMIT_RATE ? { limit: true } : {}, s.reg === false ? { regMiss: true } : {});
// 한 줄 글 (앱 parseLeaders 가 읽는 꼴 유지: "이름 +x% · 강세 N종목 X억 · … · 외인 … · 기관 … (대장·2등)")
const eokText = (v) => (Math.abs(v) >= 10000 ? (v / 10000).toFixed(1) + "조" : Math.round(v).toLocaleString("ko-KR") + "억");
const signedEok = (v) => (v > 0 ? "+" : v < 0 ? "-" : "") + eokText(Math.abs(v));
const STAGE_RE = /^기준[②③]$/;
export function surgeText(themes) {
  return (themes || []).map((t) => t.name + " " + (t.rate > 0 ? "+" : "") + (t.rate ?? 0) + "%"
    + " · 강세 " + t.strongN + "종목 " + eokText(t.money) + " · +" + (t.n10At || SURGE_N10) + "% " + t.n10 + "종목" /* 9.29-140: +15% (앱 parseLeaders 는 +10%·+15% 둘 다 읽음) */
    + (t.lead ? " · 대장 " + t.lead.name + (t.lead.limit ? "(상한가)" : "") : "")
    + (t.flow ? " · 외인 " + signedEok(t.flow.foreign) + " · 기관 " + signedEok(t.flow.inst) : t.flowState === "pending" ? " · 수급 확인 전" : "")
    + (t.relax ? (STAGE_RE.test(t.relax.text) ? " · " + t.relax.text /* 9.29-140r3 「기준②」·「기준③」 */ : " · 선정완화(" + t.relax.text + ")") : "")
    + " (" + (t.slots || []).slice(0, 2).map((s) => s.name).join("·") + ")").join(" / ");
}

// 본체: 대상 받기 → (15:40 뒤면 정규장 값) → 사다리 → 꼬리표(테마 상세·대장 차트·미장·며칠째·수급) → 참고 한 줄
//  get = memoGet 으로 싼 요청 함수 · map = 테마 구성표 · hm = 실제 시각 "HH:MM" · regular = 정규장 다시 재기 · flowsFor(codes) = 수급(추정) · us = 아침 미국 테마 · history = historyFrom()
// 9.29-108 원장 [2286] B 방식(비교용 기록 · 화면 0): 거래대금 상위 50(priceTop 두 시장 · ETF·ETN·우선주·스팩 제외 = 대상 목록과 같은 규칙) → 종목마다 소속 테마(테마 구성표 · 넓은 이름 제외)
//  → 50 안에서 가장 많이 겹치는 테마 3개(겹친 종목 수 → 그 종목 거래대금 합 → 구성 종목 적은 테마) · 수급 = 선정 때 이미 받은 것만(flows · 새 요청 0)
export const RANKB_N = 50, RANKB_TOP = 3;
/* 9.29-126 원장 [집2445][집2448][집2449] B = 「그날 시총 top20 빼고 상위 50 다시」: 대형주 = 그 회차 코스피+코스닥 보통주(ETF·ETN·우선주·스팩 제외 = 대상 목록과 같은 규칙) 시총 상위 RANKB_BIG(20)
   · 시총 = 네이버 marketValueRaw(현재가 × 상장주식수 · 그 시각 값) — 코스피 = 시총 순위 1쪽(CAP_URL · 30줄 · 요청 +1/회차) · 코스닥 = 선정과 같은 priceTop 응답(새 요청 0 · 3.8년 실측 코스닥 대형주 거래대금 순위 최대 32위 ≪ 받는 300줄)
   · 고정 목록(top10_kospi.json)·N조 고정 기준 안 씀 · 못 얻으면 none(「대형주 제외 못 함」) = 기존 방식(빼지 않음) · A(selectSurge)·C(rankCOf) 무변 · 대형주는 참고 한 줄(ref = 대형주 중 거래대금 위 RANKB_BIG_REF 개)만 */
export const RANKA_BIG = 10; /* 9.29-192 A 순위 돈 빼기·D 대형주 = 시총 위 10 그대로(B 만 30) */
export const RANKB_BIG = 30, RANKB_BIG_REF = 3, RANKB_BIG_NONE = "대형주 제외 못 함"; /* 9.29-140 [집2544] 시총 상위 20 → 10 · 9.29-192 B 만 10 → 30(A·D = RANKA_BIG 10 · 같은 목록 앞 10) */
export const CAP_URL = "https://m.stock.naver.com/api/stocks/marketValue/KOSPI?page=1&pageSize=50" /* 9.29-192 위 30 을 내려면 우선주 빼고도 30↑ 필요 → 50줄 */;
export function bigCapsOf({ kospi = null, stocks = [], n = RANKA_BIG }) /* 9.29-192 기본 = 위 10(A·D) · B 는 n: RANKB_BIG(30) 으로 부름 */ {
  const ks = []; for (const s of (kospi && Array.isArray(kospi.stocks) ? kospi.stocks : [])) { if (univExcluded(s)) continue; const cap = capOf(s); if (cap !== null && s.itemCode) ks.push({ code: String(s.itemCode), name: String(s.stockName || ""), market: "KS", cap }); }
  if (ks.length < n) return { none: RANKB_BIG_NONE, why: "코스피 시총 순위 " + ks.length + "개" };
  const kq = (stocks || []).filter((s) => s && s.market === "KQ" && typeof s.cap === "number");
  if (!kq.length) return { none: RANKB_BIG_NONE, why: "코스닥 시총 없음" };
  const seen = new Set(), all = [];
  for (const s of [...ks, ...kq]) { if (seen.has(s.code)) continue; seen.add(s.code); all.push({ code: s.code, name: s.name, market: s.market, cap: s.cap }); }
  const list = all.sort((a, b) => b.cap - a.cap || (a.code < b.code ? -1 : 1)).slice(0, n);
  return { codes: list.map((s) => s.code), list, src: "네이버 시총(코스피 순위 1쪽 + 코스닥 거래대금 순위 응답)" };
}
/* 9.29-192 B 고침(디렉터 객관식 · 지시 1절): ① 오른 종목만 셈(등락률 > 0 · minRate 주면 그 값↑) ② 테마 크기 보정 = 오른 겹친 수 n − 기대값(50 × 구성 수 ÷ 구성표 전체 종목 수) 큰 순 · n ≥ RANKB_MIN_N
   ③ 대형주 = 시총 위 30(RANKB_BIG) ④ A 처럼 합치기(겹친 종목 2개↑ 또는 대장 = 겹친 종목 거래대금 1위 같음 · 합쳐진 이름 alias) · 대상 50 줄(top)·수급·표시 칸 무변 · ruleV 1 = 옛 규칙(검증 재현용) */
export const RANKB_RULE = 2, RANKB_MIN_RATE = 0, RANKB_MIN_N = 2;
export function rankBOf({ stocks, map, flows = null, themesA = [], idx = {}, at = null, big = null, ruleV = RANKB_RULE, minRate = RANKB_MIN_RATE }) {
  const ok = (stocks || []).filter((s) => s && s.code && typeof s.value === "number").slice().sort((a, b) => b.value - a.value), bigSet = big && Array.isArray(big.codes) && big.codes.length ? new Set(big.codes) : null;
  const t0 = Date.now(), top = (bigSet ? ok.filter((s) => !bigSet.has(s.code)) : ok).slice(0, RANKB_N);
  const bigOut = !big ? null : bigSet ? { n: bigSet.size, src: big.src, codes: big.codes, ref: ok.filter((s) => bigSet.has(s.code)).slice(0, RANKB_BIG_REF).map((s) => ({ code: s.code, name: s.name, rate: s.rate, value: s.value })), in50: ok.slice(0, RANKB_N).filter((s) => bigSet.has(s.code)).length } : { none: big.none || RANKB_BIG_NONE, why: big.why || undefined };
  const themesOf = new Map(); for (const t of (map && map.themes) || []) { if (!t || GENERIC_RE.test(t.name)) continue; for (const c of t.codes || []) { if (!themesOf.has(c)) themesOf.set(c, []); themesOf.get(c).push(t); } }
  const rows = top.map((s, i) => { const f = flows && flows[s.code]; return { r: i + 1, code: s.code, name: s.name, mk: s.market, rate: s.rate, value: s.value, themes: (themesOf.get(s.code) || []).map((t) => t.name), ...(f && typeof f.foreign === "number" ? { flow: { f: f.foreign, i: f.inst } } : {}) }; });
  const byTop = new Map(top.map((s) => [s.code, s]));
  const up = (s) => ruleV < 2 || (typeof s.rate === "number" && s.rate > 0 && s.rate >= minRate);
  const cnt = new Map(); for (const s of top) { if (!up(s)) continue; for (const t of themesOf.get(s.code) || []) { const x = cnt.get(t.no) || { no: t.no, name: t.name, count: t.count || (t.codes || []).length, n: 0, value: 0, codes: [] }; x.n++; x.value += s.value; x.codes.push(s.code); cnt.set(t.no, x); } }
  const out = { v: 1, at, src: "네이버 거래대금 순위(priceTop · 선정과 같은 응답 · 새 요청 0)", n: rows.length, top: rows };
  let themesB;
  if (ruleV < 2) themesB = [...cnt.values()].sort((a, b) => b.n - a.n || b.value - a.value || a.count - b.count || (a.name < b.name ? -1 : 1)).slice(0, RANKB_TOP).map((x) => ({ no: x.no, name: x.name, n: x.n, value: round2(x.value), codes: rateSort(x.codes.map((c) => byTop.get(c))).map((s) => s.code) })); /* 옛 규칙(9.29-140 [집2506][집2507]) */
  else {
    const M = (map && typeof map.codes === "number" && map.codes > 0 ? map.codes : new Set(((map && map.themes) || []).flatMap((t) => t.codes || [])).size) || 1;
    const xs = [...cnt.values()].filter((x) => x.n >= RANKB_MIN_N).map((x) => Object.assign(x, { ex: round2(x.n - (RANKB_N * x.count) / M), core: x.codes.slice().sort((a, b) => byTop.get(b).value - byTop.get(a).value) }))
      .sort((a, b) => b.ex - a.ex || b.n - a.n || b.value - a.value || a.count - b.count || (a.name < b.name ? -1 : 1));
    const picked = [];
    for (const x of xs) { if (picked.length >= RANKB_TOP) break; const host = picked.find((p) => coreOverlap(p.core, x.core) || (MERGE_SAME_LEAD && p.core[0] === x.core[0])); if (host) { host.alias.push(x.name); continue; } picked.push(Object.assign(x, { alias: [] })); }
    themesB = picked.map((x) => Object.assign({ no: x.no, name: x.name, n: x.n, value: round2(x.value), codes: rateSort(x.codes.map((c) => byTop.get(c))).map((s) => s.code), ex: x.ex, count: x.count }, x.alias.length ? { alias: x.alias } : {}));
    out.rule = "오른 종목(" + (minRate > 0 ? "+" + minRate + "%↑" : "등락률 > 0") + ")만 · 겹친 수 − 기대값(50×구성 수÷" + M + ") 큰 순 · " + RANKB_MIN_N + "개↑ · 대형주 시총 위 " + RANKB_BIG + " 뺌 · 겹친 종목 " + MERGE_MIN + "개↑·대장 같음 합침";
  }
  return Object.assign(out, { themesB, themesA: (themesA || []).map((t) => t && t.name).filter(Boolean), idx, newReq: big ? 1 : 0, ...(bigOut ? { big: bigOut } : {}), ms: Date.now() - t0 });
}
/* 9.29-111 원장 [2333] 「v7 C안 = 판정에 반영」 · [2343] ③ · v7 매매수칙 §2(reference/trading_rules_v7.html 「진짜 대금이 몰린 테마 찾기」):
   C = 테마수급 상위 ∩ 테마 수익률 상위 — 테마수급 = 그 테마 구성 종목(테마 구성표)의 외인+기관 순매수 합(키움 ka10063 장중 잠정 · 억원 · 목록에 있는 값만 더함)
   · 시총 상위 10(shared/top10_kospi.json = TOP10_CODES)이 들어 있어 합계가 큰 테마 = 제외(TOP10 몫이 테마 합의 RANKC_TOP10_SHARE(절반)↑ 「그 종목 하나 때문에 순위가 높은 것」)
   · 수급 상위 RANKC_K(10) = 합 > 0 인 테마 합 큰 순 · 수익률 상위 RANKC_K = 테마 구성 종목 중 거래대금 순위(네이버 · 선정과 같은 응답 · 새 요청 0)에 든 종목 RANKC_MIN_N(2)↑ 평균 등락률 큰 순
   · 양쪽에 다 있는 테마만 → 수급 합 큰 순 3개 · 한쪽에만 있으면 패스
   · 꼬리: 외인 > 기관(외인 > 0) = 「강함」 · 기관만 큼(기관 > 0 · 외인 ≤ 0) = 「주의」 · 대장(등락률 1위) +25%↑ & 2등이 대장과 등락률 5%p 이내 = 「강한 테마」([2343] ③ · [2344])
   · 9.29-153 원장 [집2635]: 기관 값이 하나도 없는 테마(instN 0 · themeKwSum 합이 0 으로 보임)엔 「강함」 안 붙임 — 꼬리표만 · 순위·선정·합계 무변
   · 키움 값이 없으면 none = 「수급 자료 없음」(화면 「C 수급 자료 없음」) · A·B 선정 결과는 그대로(덮어쓰기 0) */
export const RANKC_TOP = 3, RANKC_K = 10, RANKC_MIN_N = 2, RANKC_TOP10_SHARE = 0.5, RANKC_LEAD = 25, RANKC_GAP = 5;
export const RANKC_NONE = "수급 자료 없음", RANKC_EMPTY = "교차 테마 없음";
/* 9.29-111 [집2353] 「테마수급」 하나의 원천: 테마 구성 종목(테마 구성표) 키움 외인·기관 합(목록에 있는 값만 · 억원) — C 선정(rankCOf)과 ④ 카드 테마 줄(collectLive row.tflow)이 이 함수 하나로 셈(두 번 계산 0) · big = TOP10 종목 몫 */
export function themeKwSum(codes, kiwoom, top10 = null) {
  let f = 0, i = 0, n = 0, big = 0; if (!kiwoom) return null;
  for (const c of codes || []) { const k = kiwoom[c]; if (!k) continue; const kf = typeof k.foreign === "number" ? k.foreign : null, ki = typeof k.inst === "number" ? k.inst : null; if (kf === null && ki === null) continue; n++; f += kf || 0; i += ki || 0; if (top10 && top10.has(c)) big += (kf || 0) + (ki || 0); }
  return n ? { foreign: round2(f), inst: round2(i), n, of: (codes || []).length, big: round2(big) } : null;
}
/* 9.29-140 [집2555] ③ C 의 「대형주 몫 50%↑ 테마 제외」 목록 = 그날 시총 상위 10(auto.js 가 같은 회차 bigCapsOf 결과를 top10 으로 넘김 · 요청 +0) · 시총 못 얻으면 고정 목록(top10_kospi.json) 폴백 · big = 어느 목록을 썼는지(화면 표시) */
export function rankCOf({ stocks, map, kiwoom = null, top10 = new Set(), at = null, big = null }) {
  const t0 = Date.now(), base = { v: 1, at, src: "키움 장중 외인·기관(ka10063 · 테마 구성 종목 합) ∩ 네이버 거래대금 순위 등락률", rule: `테마수급 상위 ${RANKC_K} ∩ 테마 수익률 상위 ${RANKC_K} · 시총 TOP10 몫 ${RANKC_TOP10_SHARE * 100}%↑ 테마 제외 · 외인>기관 강함(기관 값 있는 테마만) · 기관만 주의 · 대장 +${RANKC_LEAD}%↑ & 2등 ${RANKC_GAP}%p 이내 강한 테마`, newReq: 0 };
  const has = kiwoom && typeof kiwoom === "object" && Object.values(kiwoom).some((k) => k && (typeof k.foreign === "number" || typeof k.inst === "number"));
  if (!has || !map || !Array.isArray(map.themes)) return Object.assign(base, { none: RANKC_NONE, themesC: [], ms: Date.now() - t0 });
  const byCode = new Map((stocks || []).filter((s) => s && s.code && typeof s.rate === "number").map((s) => [s.code, s]));
  const rows = [];
  for (const t of map.themes) {
    if (!t || !t.name || GENERIC_RE.test(t.name)) continue;
    const ks = themeKwSum(t.codes, kiwoom, top10); if (!ks) continue;
    const f = ks.foreign, i = ks.inst, n = ks.n, big = ks.big;
    const mem = (t.codes || []).map((c) => byCode.get(c)).filter(Boolean); if (mem.length < RANKC_MIN_N) continue;
    const sum = f + i;
    rows.push({ no: t.no, name: t.name, count: t.count || (t.codes || []).length, foreign: round2(f), inst: round2(i), sum: round2(sum), n, instN: (t.codes || []).filter((c) => kiwoom[c] && typeof kiwoom[c].inst === "number").length, rate: round2(mem.reduce((a, s) => a + s.rate, 0) / mem.length), rn: mem.length, big10: big !== 0 && sum > 0 && big / sum >= RANKC_TOP10_SHARE, mem });
  }
  const sTop = rows.filter((r) => !r.big10 && r.sum > 0).sort((a, b) => b.sum - a.sum || a.count - b.count).slice(0, RANKC_K);
  const rTop = rows.filter((r) => !r.big10).sort((a, b) => b.rate - a.rate || b.sum - a.sum).slice(0, RANKC_K), rIdx = new Map(rTop.map((r, k) => [r.no, k + 1]));
  /* [집2374] ④ C 테마끼리 겹치면 A 처럼 합침 — A 와 같은 기준(이 파일 coreOverlap:137 「겹친 종목 ≥1 & 작은 쪽 절반↑」 · ladderSelect:196 MERGE_SAME_LEAD 「대장 같음」 · 대표 테마와만 비교) · C 의 core = 테마 구성 종목 중 거래대금 순위에 든 종목(거래대금 큰 순 · 수익률 계산과 같은 종목) · 합쳐진 테마 = alias(아래 줄은 채움) */
  const pickedC = [];
  for (const r of sTop.map((r, k) => Object.assign(r, { sR: k + 1, rR: rIdx.get(r.no) })).filter((r) => r.rR)) {
    if (pickedC.length >= RANKC_TOP) break;
    r.core = r.mem.slice().sort((a, b) => (b.value || 0) - (a.value || 0)).map((s) => s.code); r.alias = [];
    const host = pickedC.find((p) => coreOverlapOld(p.core, r.core) || (MERGE_SAME_LEAD && p.core[0] === r.core[0]));
    if (host) { if (!host.alias.includes(r.name)) host.alias.push(r.name); continue; }
    pickedC.push(r);
  }
  const themesC = pickedC.map((r) => {
    const by = rateSort(r.mem), lead = by[0], second = by[1] || null, third = by[2] || null, tags = []; /* 9.29-140 [집2509] 대장·짝꿍(2·3등) = 상승률 순(같으면 거래대금 큰 순) · C 테마 선정 무변 */
    if (r.foreign > r.inst && r.foreign > 0 && r.instN > 0) tags.push("강함"); else if (r.inst > 0 && r.foreign <= 0) tags.push("주의");
    if (lead && lead.rate >= RANKC_LEAD && second && lead.rate - second.rate <= RANKC_GAP) tags.push("강한 테마");
    const st = (s) => (s ? { code: s.code, name: s.name, rate: s.rate } : null);
    return Object.assign({ no: r.no, name: r.name, foreign: r.foreign, inst: r.inst, sum: r.sum, n: r.n, rate: r.rate, rn: r.rn, sR: r.sR, rR: r.rR, tags, lead: st(lead), second: st(second), third: st(third) }, r.alias.length ? { alias: r.alias } : {});
  });
  if (big) base.big = big;
  const out = Object.assign(base, { n: rows.length, excluded: rows.filter((r) => r.big10).sort((a, b) => b.sum - a.sum).slice(0, 5).map((r) => r.name), themesC, ms: Date.now() - t0 });
  if (!themesC.length) out.none = RANKC_EMPTY;
  return out;
}
// 9.29-108 원장 [2287] A·B 채점: 장중 회차마다 고른 3개(a · b)가 그날 마감 확정 주도 테마(이름 + 합친 이름 alias)와 몇 개 같은지 → 하루 평균 · 누적 파일 auto/observe/leaders-ab.json(날짜마다 한 줄 · 같은 날 다시 돌면 그 줄만 바꿈)
export const AB_FILE = "auto/observe/leaders-ab.json", AB_RUNS_MAX = 100;
export const AB_P1520 = "15:20"; /* 9.29-194 ④ 채점 기준 회차 */
/* 9.29-160 원장 [집2710] ②(155 A 개선안 ②): 회차 기록에 칸별 합친 이름(alias)도 — ax[i] = a[i] 칸의 합친 이름 · cx[i] = c[i] 칸(C 도 합침) · ax 가 있는 회차 = 「새 자(칸 단위)」 채점 대상 · a·b·c 이름 칸은 그대로(옛 자·다른 읽는 쪽 무변) */
const abAliasOf = (t) => (t && Array.isArray(t.alias) ? t.alias.filter((x) => typeof x === "string" && x.trim()) : []);
export const abRunOf = (live) => { if (!live || !live.at) return null; const A = (live.themes || []).filter((t) => t && t.name).slice(0, 3), C = live.rankC && Array.isArray(live.rankC.themesC) ? live.rankC.themesC.filter((t) => t && t.name).slice(0, 3) : null;
  const B = live.rankB && Array.isArray(live.rankB.themesB) ? live.rankB.themesB.filter((t) => t && t.name).slice(0, 3) : [];
  const ex = {}; /* 9.29-192 지시 4절 「나중 검증용」: ar = 흔들림 막기 전 A 이름(다르면만) · ad = 뺀 A 테마(평균 0↓·겹친 종목 빼면 미달·자리 지킴에 밀림 · 이름·까닭 짧게) · bx = B 합친 이름 · b50 = 그 회차 B 대상(거래대금 상위 50) 코드 */
  if (Array.isArray(live.raw) && JSON.stringify(live.raw.slice(0, 3)) !== JSON.stringify(A.map((t) => t.name))) ex.ar = live.raw.slice(0, 3);
  const ad = [...((live.cut3 && Array.isArray(live.cut3.out) ? live.cut3.out : []).map((x) => x && x.name && [x.name, "평균0↓"])), ...((Array.isArray(live.drop) ? live.drop : []).map((x) => x && x.name && [x.name, String(x.why || "").slice(0, 12)]))].filter(Boolean).slice(0, 12); if (ad.length) ex.ad = ad;
  if (B.some((t) => abAliasOf(t).length)) ex.bx = B.map(abAliasOf);
  if (live.rankB && Array.isArray(live.rankB.top) && live.rankB.top.length) ex.b50 = live.rankB.top.map((x) => x && x.code).filter(Boolean);
  return Object.assign({ at: live.at, a: A.map((t) => t.name), b: B.map((t) => t.name) }, live.rankC ? { c: C ? C.map((t) => t.name) : [] } : {}, { ax: A.map(abAliasOf) }, C ? { cx: C.map(abAliasOf) } : {}, ex); }; /* 9.29-111: C(rankC) 있는 회차만 c */
/* 9.29-160 ② 칸 단위 맞음 수: 칸 = [대표 이름, ...합친 이름] · 칸 하나가 정답 하나만(정답 하나도 칸 하나만) — 최대 짝짓기(칸 ≤3 · 정답 ≤10) · answers = [Set(정답 이름들)] (중립 = 정답마다 이름 1개 · 옛 자 = 확정 주도 테마마다 이름 + 합친 이름) */
export function abSlotHit(names, groups, answers) {
  const slots = (Array.isArray(names) ? names : []).map((nm, i) => [nm, ...(Array.isArray(groups) && Array.isArray(groups[i]) ? groups[i] : [])].filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()));
  const ans = Array.isArray(answers) ? answers : [], adj = slots.map((g) => ans.map((A, j) => (g.some((x) => A.has(x)) ? j : -1)).filter((j) => j >= 0)), mt = new Array(ans.length).fill(-1);
  const aug = (i, seen) => { for (const j of adj[i]) { if (seen[j]) continue; seen[j] = true; if (mt[j] < 0 || aug(mt[j], seen)) { mt[j] = i; return true; } } return false; };
  let n = 0; for (let i = 0; i < slots.length; i++) if (aug(i, [])) n++; return n;
}
/* 9.29-160 ② 새 자 = ax 가 있는 회차만(옛 회차와 안 섞음) · B 는 합치기가 없어 이름 = 칸(같은 회차 묶음으로 나란히) · 결과 { n(회차), a, aN, b, bN, c, cN } · 회차 없으면 null */
export function abSlotDay(runs, answers) {
  const sr = (Array.isArray(runs) ? runs : []).filter((r) => r && r.at && Array.isArray(r.ax)); if (!sr.length || !answers.length) return null;
  const out = { n: sr.length };
  for (const m of ["a", "b", "c"]) { const xs = sr.filter((r) => Array.isArray(r[m]) && r[m].length); if (!xs.length) continue; const g = (r) => (m === "a" ? r.ax : m === "c" ? r.cx : r.bx || null); /* 9.29-192 B 도 합치기(bx) */ out[m] = Number((xs.reduce((s, r) => s + abSlotHit(r[m], g(r), answers), 0) / xs.length).toFixed(2)); out[m + "N"] = xs.length; }
  return out;
}
export function abScore(runs, leaders, date) {
  const set = new Set(); for (const t of (leaders && leaders.themes) || []) { if (t && t.name) set.add(t.name); for (const x of (t && t.alias) || []) set.add(x); }
  const rs = (runs || []).filter((r) => r && r.at && (r.a.length || r.b.length)); if (!rs.length || !set.size) return null; /* A·B 분모·runs·last·pick = 108 그대로(C 전용 회차 안 섞음 · gate-111 [집2375]) */
  const hit = (xs) => xs.filter((x) => set.has(x)).length, avg = (k) => Number((rs.reduce((s, r) => s + hit(r[k]), 0) / rs.length).toFixed(2));
  const out = { date, runs: rs.length, a: avg("a"), b: avg("b"), bN: rs.filter((r) => r.b.length).length, close: [...set].slice(0, 6), last: { at: rs[rs.length - 1].at, a: hit(rs[rs.length - 1].a), b: hit(rs[rs.length - 1].b) }, pick: { a: rs[rs.length - 1].a.slice(0, 3), b: rs[rs.length - 1].b.slice(0, 3) } };
  /* 9.29-111 C: C 를 고른 회차(c 1개↑)만 평균(키움 값 없는 회차 = C 못 고름 → 0 으로 세지 않음) · cN = 그 회차 수 · 마지막 회차 c 는 last·pick 에 */
  const rc = (runs || []).filter((r) => r && r.at && Array.isArray(r.c) && r.c.length), lr = rs[rs.length - 1]; /* C = 별도 필터(C 고른 회차만) · last.c·pick.c = A·B 마지막 회차에 c 가 있을 때만 */
  if (rc.length) { out.c = Number((rc.reduce((s, r) => s + hit(r.c), 0) / rc.length).toFixed(2)); out.cN = rc.length; }
  if (Array.isArray(lr.c) && lr.c.length) { out.last.c = hit(lr.c); out.pick.c = lr.c.slice(0, 3); }
  const sd = abSlotDay(runs, ((leaders && leaders.themes) || []).filter((t) => t && t.name).map((t) => new Set([t.name, ...((t.alias) || [])]))); if (sd) out.s = sd;
  /* 9.29-194 4절 ④ 채점 15:20 기준: 그날 15:20 회차(없으면 그 앞 가장 가까운 회차)의 A·B·C 3개를 줄에 남김(p1520) → 검색기 colHitOf(at "15:20")가 먼저 씀 · 날짜 파일 abRuns 가 줄어도 남음 · 옛 칸 무변 */
  const p15 = (runs || []).filter((r) => r && typeof r.at === "string" && r.at <= AB_P1520 && ((Array.isArray(r.a) && r.a.length) || (Array.isArray(r.b) && r.b.length))).reduce((m, r) => (!m || r.at >= m.at ? r : m), null);
  if (p15) out.p1520 = Object.assign({ at: p15.at, a: (p15.a || []).slice(0, 3), b: (p15.b || []).slice(0, 3) }, Array.isArray(p15.c) && p15.c.length ? { c: p15.c.slice(0, 3) } : {}); /* 9.29-160 ② 새 자(칸 단위 · 합친 이름 인정) · 옛 a·b·c 무변 */
  return out;
}
export function abUpsert(file, row) {
  const f = file && Array.isArray(file.rows) ? JSON.parse(JSON.stringify(file)) : { app: "jangjeon-cockpit", kind: "leaders-ab", v: 1, rule: "장중 회차 A(지금 방식 3개)·B(거래대금 상위 50 겹침 3개) ↔ 그날 마감 확정 주도 테마 같은 개수 평균 (9.29-108 원장 [2287])", rows: [] };
  const was = f.rows.find((r) => r && r.date === row.date); if (was && was.zn && !row.zn) row = Object.assign({}, row, { zn: was.zn }); /* 9.29-143 [집2563] 지난 날 다시 돌려도 그 줄의 다음 날 중립 채점(zn)은 남김 */
  const old = JSON.stringify(was || null); f.rows = f.rows.filter((r) => r && r.date !== row.date).concat([row]).sort((x, y) => (x.date < y.date ? -1 : 1));
  return { file: f, changed: old !== JSON.stringify(row) };
}
/* 9.29-110 원장 [2318]: 다음 날 적중 — 어제 마지막 회차 A·B 3개가 다음 거래일 마감 확정 주도 테마에 다시 들어왔나(재진입 수) + 들어온 테마 등락률 평균이 플러스인가 → 적중일 = 재진입 1개↑ 이고 평균 > 0 · 마감 run 이 다음 거래일 확정을 넣을 때 직전 줄(date 가 더 이른 가장 가까운 줄)의 next 칸에 기록(같은 날 다시 돌면 그 칸만 바뀜 · 지어내기 0: 등락률 없으면 avg null → 적중 아님) */
export function abNext(file, leaders, date) {
  const f = file && Array.isArray(file.rows) ? JSON.parse(JSON.stringify(file)) : null; if (!f) return { file: file || null, changed: false };
  const ths = ((leaders && leaders.themes) || []).filter((t) => t && t.name); if (!ths.length) return { file: f, changed: false };
  const prev = f.rows.filter((r) => r && r.date < date).pop(); if (!prev || !prev.pick || !Array.isArray(prev.pick.a) || !Array.isArray(prev.pick.b)) return { file: f, changed: false };
  const by = new Map(); for (const t of ths) for (const nm of [t.name, ...(t.alias || [])]) if (!by.has(nm)) by.set(nm, t);
  const sc = (names) => { const hit = [...new Set(names.map((n) => by.get(n)).filter(Boolean))], rs = hit.map((t) => t.rate).filter((v) => typeof v === "number"), avg = rs.length ? round2(rs.reduce((a, v) => a + v, 0) / rs.length) : null; return { n: names.length, re: hit.length, avg, hit: hit.length > 0 && avg !== null && avg > 0 }; };
  const old = JSON.stringify(prev.next || null); prev.next = Object.assign({ date, a: sc(prev.pick.a), b: sc(prev.pick.b) }, Array.isArray(prev.pick.c) && prev.pick.c.length ? { c: sc(prev.pick.c) } : {}); /* 9.29-111 C 도 같은 틀 */
  return { file: f, changed: old !== JSON.stringify(prev.next), row: prev };
}
/* 9.29-143 원장 [집2563][집2565] 중립 정답표 채점 — 정답표 = 그날 마감 네이버 테마 상승률 순위(close.themes · 이미 받는 테마 100개 목록 · 새 요청 0) 위 AB_NEUTRAL_K 개 · A·B·C 어느 규칙도 아님 · 세 방식 같은 함수(abNeutralHit)로 채점
   z  = 그날 장중 회차마다 고른 테마 중 그날 정답표에 든 수 평균(방식마다 그 방식이 1개↑ 고른 회차만 · 세 방식 같은 규칙)
   zn = 「다음 날도 가는가」: 그날 마지막 회차에 고른 테마(pick)가 다음 거래일 정답표에 다시 들고 그 테마 등락률이 플러스(> 0) · 다음 거래일 목록이 없으면 안 적음(「기록 없음」) */
export const AB_NEUTRAL_K = 10;
/* 9.29-145 원장 [집2588] 「종목 3개짜리 작은 테마 = 빼기」: 구성 종목 수(close.themes count · 네이버 테마 목록 값)가 AB_NEUTRAL_SMALL 개 이하인 테마는 정답표에서 뺌 → 남은 것 중 위 k 개(「상위 10」 유지) · count 없는 칸 = 모름 → 그대로 둠(지어내기 0)
   기준 3 근거(eden-market auto 날짜 파일 19일 close.themes 1,900칸 실측): 3종목 테마 = 목록 1.9% 인데 위 10 안 6.8%(3.6배 · 종목 적어 평균이 쉽게 튐) · 4종목 0.65배 · 6~8종목 ≈1배 */
export const AB_NEUTRAL_SMALL = 3;
export function abNeutralTop(themes, k = AB_NEUTRAL_K) {
  const xs = (Array.isArray(themes) ? themes : []).filter((t) => t && t.name && typeof t.rate === "number" && isFinite(t.rate) && !(typeof t.count === "number" && t.count <= AB_NEUTRAL_SMALL)).map((t, i) => ({ name: String(t.name).trim(), rate: t.rate, i }));
  xs.sort((a, b) => b.rate - a.rate || a.i - b.i); /* 네이버 순서(상승률 순) 그대로 · 같은 값은 받은 순 */
  return xs.slice(0, k).map((t, i) => ({ name: t.name, rate: t.rate, rk: i + 1 }));
}
const abNeutralHit = (names, top) => { const by = new Map(top.map((t) => [t.name, t])); return [...new Set((Array.isArray(names) ? names : []).filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()))].map((nm) => { const t = by.get(nm); return t ? { name: nm, rk: t.rk, rate: t.rate } : { name: nm, rk: null, rate: null }; }); };
export function abNeutralDay(runs, themes, k = AB_NEUTRAL_K) {
  const top = abNeutralTop(themes, k); if (!top.length) return null;
  const rs = (Array.isArray(runs) ? runs : []).filter((r) => r && r.at); if (!rs.length) return null;
  const out = { k, min: AB_NEUTRAL_SMALL + 1, runs: rs.length, top: top.map((t) => t.name) };
  for (const m of ["a", "b", "c"]) { const xs = rs.filter((r) => Array.isArray(r[m]) && r[m].length); if (!xs.length) continue; out[m] = Number((xs.reduce((s, r) => s + abNeutralHit(r[m], top).filter((h) => h.rk).length, 0) / xs.length).toFixed(2)); out[m + "N"] = xs.length; }
  const last = rs[rs.length - 1]; out.pick = {}; for (const m of ["a", "b", "c"]) if (Array.isArray(last[m]) && last[m].length) out.pick[m] = last[m].slice(0, 3);
  const sd = abSlotDay(rs, top.map((t) => new Set([t.name]))); if (sd) out.s = sd; /* 9.29-160 ② 새 자(칸 단위 · 합친 이름 인정 · ax 있는 회차만) · 옛 a·b·c 무변 */
  return out;
}
export function abNeutralNext(file, days, { holidays = [], today = null, k = AB_NEUTRAL_K } = {}) {
  const f = file && Array.isArray(file.rows) ? JSON.parse(JSON.stringify(file)) : null; if (!f) return { file: file || null, changed: false, filled: [] };
  const filled = [];
  for (const r of f.rows) {
    if (!r || !r.date || !r.pick) continue;
    const nd = nextBusinessDays(r.date, holidays, 1)[0]; if (!nd || (today && nd > today)) continue;
    const top = abNeutralTop(days && days[nd], k); if (!top.length) continue; /* 다음 거래일 목록 없음 = 안 적음 */
    const zn = { date: nd, k, min: AB_NEUTRAL_SMALL + 1 }; let any = false;
    for (const m of ["a", "b", "c"]) { const xs = Array.isArray(r.pick[m]) ? r.pick[m].slice(0, 3) : []; if (!xs.length) continue; zn[m] = abNeutralHit(xs, top).map((h) => Object.assign(h, { go: !!(h.rk && h.rate > 0) })); any = true; }
    if (!any) continue;
    const old = JSON.stringify(r.zn || null); r.zn = zn; if (old !== JSON.stringify(zn)) filled.push(r.date);
  }
  return { file: f, changed: filled.length > 0, filled };
}
export function abZOf(file) { const all = file && Array.isArray(file.rows) ? file.rows : [], out = {}, nx = {}, lv = {}, lv2 = {};
  for (const m of ["a", "b", "c"]) {
    const ds = all.filter((r) => r && r.zn && Array.isArray(r.zn[m]) && r.zn[m].length); if (ds.length) nx[m] = { d: ds.length, n: ds.reduce((s, r) => s + r.zn[m].length, 0), go: ds.reduce((s, r) => s + r.zn[m].filter((h) => h && h.go).length, 0), day: ds.filter((r) => r.zn[m].some((h) => h && h.go)).length };
    const ls = all.filter((r) => r && r.z && typeof r.z[m] === "number"); if (ls.length) lv[m] = { avg: Number((ls.reduce((s, r) => s + r.z[m], 0) / ls.length).toFixed(2)), d: ls.length };
    const ss = all.filter((r) => r && r.z && r.z.s && typeof r.z.s[m] === "number"); if (ss.length) lv2[m] = { avg: Number((ss.reduce((s, r) => s + r.z.s[m], 0) / ss.length).toFixed(2)), d: ss.length }; /* 9.29-160 ② 새 자(칸 단위)만 · 옛 live 와 안 섞음 */
  }
  if (Object.keys(nx).length) out.next = nx; if (Object.keys(lv).length) out.live = lv; if (Object.keys(lv2).length) out.liveS = lv2; if (!out.next && !out.live) return null;
  const ex = all.filter((r) => r && r.zn && ["a", "b", "c"].some((m) => Array.isArray(r.zn[m]) && r.zn[m].length)).pop(); if (ex) out.ex = { date: ex.date, next: ex.zn.date, k: ex.zn.k, a: ex.zn.a || null, b: ex.zn.b || null, c: ex.zn.c || null };
  out.k = ex ? ex.zn.k : AB_NEUTRAL_K; out.min = ex && typeof ex.zn.min === "number" ? ex.zn.min : AB_NEUTRAL_SMALL + 1; return out; }
export function abSummary(file) { const all = file && Array.isArray(file.rows) ? file.rows : [], rs = all.filter((r) => r && typeof r.a === "number"); if (!rs.length) { const z0 = abZOf(file); return z0 ? { z: z0 } : null; } const m = (k) => Number((rs.reduce((s, r) => s + r[k], 0) / rs.length).toFixed(1)); const out = { a: m("a"), b: m("b"), n: rs.length };
  const nx = all.filter((r) => r && r.next && r.next.a && r.next.b); if (nx.length) { const q = (k) => ({ re: Number((nx.reduce((s, r) => s + r.next[k].re, 0) / nx.length).toFixed(1)), hit: nx.filter((r) => r.next[k].hit).length }); out.next = { n: nx.length, a: q("a"), b: q("b") };
    const nc = nx.filter((r) => r.next.c); if (nc.length) out.next.c = { re: Number((nc.reduce((s, r) => s + r.next.c.re, 0) / nc.length).toFixed(1)), hit: nc.filter((r) => r.next.c.hit).length, n: nc.length }; }
  const cs = rs.filter((r) => typeof r.c === "number"); if (cs.length) { out.c = Number((cs.reduce((s, r) => s + r.c, 0) / cs.length).toFixed(1)); out.cn = cs.length; } /* 9.29-111 C(고른 날만) */
  const z = abZOf(file); if (z) out.z = z; /* 9.29-143 중립 정답표 채점(있을 때만 · 옛 칸 무변) */
  return out; }
export async function selectSurge({ get, map, date, hm = null, regular = false, flowsFor = null, us = null, history = [], kospiAmount = null, kosdaqAmount = null, top10 = new Set(), n = SURGE_N, chart = true, capBig = true, prev = null }) {
  const t0 = Date.now(), errors = []; const req = { universe: 0, regular: 0, detail: 0, chart: 0 };
  if (!map || !Array.isArray(map.themes) || !map.themes.length) throw new Error("테마 구성표 없음");
  const memberSet = new Set(map.themes.flatMap((t) => t.codes)), M = map.codes || memberSet.size;
  const U = await fetchUniverse({ get, memberSet, M, maxTop: SURGE_TOP }); req.universe = U.requests; errors.push(...U.errors); /* 9.29-192 사다리 3단계 모두 상위 10% → 「대상 넓히기」(옛 상위 15·20% 단계용) 지움 */
  if (!U.stocks.length) throw new Error("거래대금 순위 못 받음");
  const stocks = U.stocks, done = new Set(); let regPart = null, regDone = false;
  /* 9.29-140 [집2547] A 순위 돈에서 그날 시총 상위 10 빼기 — B 와 같은 bigCapsOf(코스피 시총 순위 1쪽 CAP_URL 요청 +1 · 코스닥 = 받은 priceTop) · 못 얻으면 빼지 않음(none) · 9.29-192 한 번에 위 30(B) 을 내고 A 는 앞 10(RANKA_BIG) */
  let big = null; if (capBig) { try { req.cap = 1; const kospi = await get(CAP_URL); big = bigCapsOf({ kospi, stocks, n: RANKB_BIG }); if (big.none) { const b10 = bigCapsOf({ kospi, stocks, n: RANKA_BIG }); if (!b10.none) big = Object.assign(b10, { why30: big.why }); } } catch (e) { big = { none: RANKB_BIG_NONE, why: "코스피 시총 순위: " + (e.message || e) }; } } /* 9.29-192 위 30 못 내면(시총 순위 줄 모자람) 위 10 이라도 — B 는 그 수(big.n)로 표시 */
  const bigA = big && Array.isArray(big.codes) ? Object.assign({}, big, { codes: big.codes.slice(0, RANKA_BIG), list: (big.list || []).slice(0, RANKA_BIG) }) : big;
  /* 9.29-192 정규장 다시 재기 = 장 뒤 등락률로 거르지 않음(기준선 넘는 거래대금 종목 전부 · 거래대금 큰 순 · 상한 REG_MAX) · 한 번만(세 단계 모두 같은 상위 10%) · 상한 닿으면 regPart 「일부 미보정」 */
  const ensure = async (top) => {
    if (!regular || regDone) return; regDone = true;
    const c = cutOf(stocks, memberSet, M, top); const r = await regularize(stocks, { get, date, minValue: c.cut, done, minRate: -Infinity }); req.regular += r.requests; errors.push(...r.errors.slice(0, 6));
    if (r.left > 0) regPart = { left: r.left, of: r.of, max: REG_MAX, text: "일부 미보정" };
  };
  /* 9.29-192 테마 평균(구성 전체 · 정규장 고친 값) ≤ 0 = 모든 단계에서 뺌(예전 기준③만) — 칸에 넣기 전에 확인해서 빈자리는 다음 테마로 채움 · 못 받으면 조건을 못 봤으므로 넣고 cut3.miss 에 근거 */
  const byCode0 = new Map(stocks.map((s) => [s.code, s])), dnBy = new Map(), cut3 = { min: CUT3_MIN_AVG, out: [], miss: [], all: true }, r3ok = r3Allow((no) => dnBy.has(no)); /* 223 R3 회차당 상세 요청 상한 */
  const detailOf = async (no) => { if (dnBy.has(no)) return dnBy.get(no); let r;
    try { req.detail++; const d = await get("https://m.stock.naver.com/api/stocks/theme/" + no + "?page=1&pageSize=100"); let xs = (d && d.stocks) || []; // 테마 상세 1쪽(100개 넘으면 2쪽까지 — 1쪽만 평균 내면 10/8 2차전지(143종목) 2.93% vs 네이버 1.33% 로 틀어짐 · 실측)
      if (num(d && d.totalCount) > 100) { req.detail++; const d2 = await get("https://m.stock.naver.com/api/stocks/theme/" + no + "?page=2&pageSize=100"); xs = xs.concat((d2 && d2.stocks) || []); }
      r = { dn: detailNums(xs, byCode0) }; } catch (e) { errors.push("상세 " + no + ": " + (e.message || e)); r = { dn: null }; }
    dnBy.set(no, r); return r; };
  const accept = async (t, st) => { const { dn } = await detailOf(t.no);
    if (!dn || typeof dn.rate !== "number") { if (!cut3.miss.some((x) => x.no === t.no)) cut3.miss.push({ no: t.no, name: t.name, why: "테마 평균 못 받음" }); return true; }
    if (!(dn.rate > CUT3_MIN_AVG)) { if (!cut3.out.some((x) => x.no === t.no)) cut3.out.push({ no: t.no, name: t.name, rate: dn.rate, step: st.step }); return false; }
    return true; };
  const L = await ladderSelect({ stocks, map, n, flowsFor, ensure, big: bigA, accept, prev });
  const themes = [];
  for (const p of L.picked) {
    /* 9.29-140 [집2506]~[집2508] 대장·짝꿍(2·3등) = 강한 종목(core)을 상승률 높은 순으로(같으면 거래대금 큰 순) · 고르는 종목 묶음(core)·테마 선정은 그대로 */
    const by = L.byCode, slots = rateSort(p.core.map((c) => by.get(c))).slice(0, SURGE_SLOTS).map(slotOf), lead = slots[0];
    const row = { no: p.no, name: p.name, alias: p.alias, count: p.count, strongN: p.core.length, strongAvg: round2(p.core.reduce((a, c) => a + by.get(c).rate, 0) / p.core.length), n10: p.n10, n10At: SURGE_N10, /* strongAvg = 강한 종목 평균(테마 rate 는 구성 전체 평균 · 게이트 [1887]) */ limitN: p.core.filter((c) => by.get(c).rate >= LIMIT_RATE).length, money: Math.round(p.money), moneyX: Math.round(p.moneyX),
      lead: lead ? { code: lead.code, name: lead.name, rate: lead.rate, value: lead.value, limit: lead.limit || undefined } : null, slots, stocks: slots.slice(0, 2).map((s) => s.name), core: p.core,
      flow: p.flow || undefined, flowState: p.flowState, step: p.step, relax: p.relax, warn: [] };
    { const { dn } = await detailOf(p.no); if (dn) Object.assign(row, dn); else row.avgMiss = true; } /* 9.29-192 accept 가 이미 받은 상세(같은 값 · 요청 +0) */
    { const sw = await repSwap(p, map, async (no) => { const { dn } = await detailOf(no); return dn && typeof dn.rate === "number" ? dn.rate : null; }); /* 214 약한 대표 → 같이 오른 합친 이름 */
      if (sw) { const { dn } = await detailOf(sw.no); Object.assign(row, { no: sw.no, name: sw.name, count: sw.count, alias: [p.name, ...p.alias.filter((x) => x !== sw.name)], rep: { from: p.name, fromRate: sw.from.rate, rate: sw.rate, inN: sw.inN } }, dn || {}); }
      else { /* 223 R3: repSwap 이 안 바꾼 칸만 · 큰데 약한 대표 → 강한 종목이 오른 이유 테마 · 다른 칸 이름(앞 칸 최종 이름 + 뒤 칸 이름) 건너뜀 · rep.rule "R3" + test 「시험 중」(auto.js 가 rep 를 그대로 저장) */
        const taken = new Set([...themes.map((x) => x.name), ...L.picked.slice(L.picked.indexOf(p) + 1).map((x) => x.name)]);
        const o = await repOwner(p, map, async (no) => { const { dn } = await detailOf(no); return dn && typeof dn.rate === "number" ? dn.rate : null; }, taken, r3ok);
        if (o) { const { dn } = await detailOf(o.no); const rep = { from: p.name, fromRate: o.from.rate, rate: o.rate, inN: o.n, rule: "R3", test: "시험 중" };
          Object.assign(row, { no: o.no, name: o.name, count: o.count, alias: [p.name, ...(p.alias || []).filter((x) => x !== o.name)], rep, repR3: { from: p.name, to: o.name, fromRate: o.from.rate, rate: o.rate, n: o.n, codes: o.codes, test: "시험 중" } }, dn || {}); } } }
    if (p.held) row.held = true; if (p.shared && p.shared.length) row.shared = p.shared; /* 9.29-192 자리 지킴 · 앞 테마와 겹쳐 뺀 종목 */
    if (typeof row.rate !== "number") row.rate = round2(p.core.reduce((a, c) => a + by.get(c).rate, 0) / p.core.length);
    row.us = usOf(row.name, us); row.tags = { U: gradeU(row.us.u), days: daysInRow(row, history) };
    if (chart && lead) { try { req.chart++; const raw = await get(chartUrl(lead.code, date)); const c = gradeC(regular ? withRegular(raw, date, lead.price) : withToday(raw, date, lead.price), { vToday: lead.value, T: thresholdFor(kospiAmount) }); if (c) { row.chart = { lead: { grade: c.grade, tag: c.tag, offHigh: c.offHigh } }; slots[0].chart = { grade: c.grade, tag: c.tag }; } } catch (e) { errors.push("차트 " + lead.code + ": " + (e.message || e)); } }
    themes.push(row);
  }
  const ref = refTheme({ byCode: L.byCode, cut: L.cuts[SURGE_TOP] ? L.cuts[SURGE_TOP].cut : Infinity, map, picked: L.picked, top10 });
  const c10 = L.cuts[SURGE_TOP] || {};
  // 종가배팅 숫자 기준 후보 (9.29-100 원장 [1864] ③ · 표시만) · 거래대금 기준 = 매매수칙 권장안 표(원장 [1880]): 코스피 종목 = 코스피 − 삼성전자 − SK하이닉스(두 종목 그날 거래대금 = 이미 받은 거래대금 순위 응답 · 추가 요청 0) · 코스닥 종목 = 코스닥
  const big2 = TV_BIG2.map((c) => L.byCode.get(c)).filter((s) => s && typeof s.value === "number"), big2v = big2.length === TV_BIG2.length ? big2.reduce((a, s) => a + s.value, 0) : null;
  const closing = closingPicks(L.byCode, { T: tvStockThresholds({ kospi: kospiAmount, kosdaq: kosdaqAmount, big2: big2v }), flows: L.flows });
  const short = themes.length < n ? (themes.length ? "기준 통과 " + themes.length + "개" : "오늘 기준 통과 테마 없음") : undefined; /* [집2570] 3단계 뒤 있는 만큼 */
  const OUT = {
    v: SURGE_V, method: "surge", basis: regular ? "regular" : "live", hm, date, themes, ref: ref || undefined, short, closing, cut3, /* 9.29-160 ③ 뺀 테마(out)·조건 못 본 테마(miss) · 9.29-192 모든 단계(all) */ bigA: !bigA ? undefined : bigA.codes ? { n: bigA.codes.length, codes: bigA.codes } : { none: bigA.none, why: bigA.why || undefined }, /* 9.29-140 A 순위 돈에서 뺀 시총 상위 10 */
    raw: L.raw, ...(L.stab.length ? { stab: L.stab } : {}), ...(L.drop.length ? { drop: L.drop } : {}), ...(regPart ? { regPart } : {}), ...(!regular && hm && hm >= SURGE_START && hm < EARLY_END ? { early: true } : {}), /* 9.29-192 안정화 전 이름 · 자리 바꿈 · 뺀 테마 · 일부 미보정 · 초반 값 */
    universe: { n: c10.N, have: c10.have, cut: Number.isFinite(c10.cut) ? Math.round(c10.cut) : null, complete: !!c10.complete, M: L.M, pages: U.pages, excluded: U.excluded, cuts: Object.fromEntries(Object.entries(L.cuts).map(([k, v]) => [k, Number.isFinite(v.cut) ? Math.round(v.cut) : null])) },
    ladder: { used: L.used, lastStep: L.lastStep, steps: LADDER.map((s) => ({ step: s.step, key: s.key, text: s.label || (s.key ? RELAX_TEXT[s.key] : "엄격") })) }, /* 앱 rule140 = steps 에 strong_1 */
    flowSrc: L.flows ? Object.keys(L.flows).length : 0, requests: req, ms: Date.now() - t0, errors: errors.slice(0, 20),
  };
  return Object.defineProperties(OUT, { rankStocks: { value: stocks, enumerable: false }, rankFlows: { value: L.flows || null, enumerable: false }, rankBig: { value: big, enumerable: false } }); // 9.29-108 [2286] B 방식 입력(저장 안 함) · 9.29-140 rankBig = B 대형주(같은 회차 · 요청 +0)
}

// 저녁(또는 다음 날 아침) 확정 수급: 이미 고른 테마는 그대로 · 슬롯 종목 그날 외인·기관(네이버 일별 · bizdate 맞을 때만)만 채움 · flow 를 확정값으로 바꿈 (재선정 0)
/* 9.29-101 원장 [1884] 수급 꼬리 S1~S3: 그날 수급 1행 대신 최근 20행을 한 번에(같은 주소 · 요청 수 그대로) → s.sd = { lead, days, turn, exit } (그날 행이 있을 때만) */
export const FLOW20_URL = (code) => "https://m.stock.naver.com/api/stock/" + code + "/trend?pageSize=20";
export const FLOW1_URL = (code) => "https://m.stock.naver.com/api/stock/" + code + "/trend?pageSize=1";
export async function fillFinalFlows(leaders, { get, bizdate }) {
  const L = JSON.parse(JSON.stringify(leaders || {})); let requests = 0, got = 0; const errors = [];
  const day10 = String(bizdate).slice(0, 4) + "-" + String(bizdate).slice(4, 6) + "-" + String(bizdate).slice(6, 8);
  for (const t of L.themes || []) {
    const flows = [];
    for (const s of t.slots || []) {
      try { requests++; const raw = await get(FLOW20_URL(s.code)), f = stockFlow(raw, bizdate); if (f) { s.flow = { foreign: f.foreign, inst: f.inst }; flows.push(f); got++; const sd = supplyTags(trendRows(raw), day10); if (sd) s.sd = sd; else delete s.sd; } } catch (e) { errors.push(s.code + ": " + (e.message || e)); }
    }
    if (flows.length) { t.flowFinal = { foreign: flows.reduce((a, f) => a + f.foreign, 0), inst: flows.reduce((a, f) => a + f.inst, 0), n: flows.length, of: (t.slots || []).length, bizdate }; t.flow = { foreign: t.flowFinal.foreign, inst: t.flowFinal.inst, n: flows.length, of: t.flowFinal.of }; }
  }
  if (L.closing && Array.isArray(L.closing.items)) { // 종가배팅 후보도 확정 수급으로 (최대 CLOSING_MAX)
    for (const x of L.closing.items) { try { requests++; const raw = await get(FLOW20_URL(x.code)), f = stockFlow(raw, bizdate); if (f) { x.flow = { foreign: f.foreign, inst: f.inst }; const sd = supplyTags(trendRows(raw), day10); if (sd) x.sd = sd; else delete x.sd; } } catch (e) { errors.push(x.code + ": " + (e.message || e)); } }
    L.closing.flowFinal = true;
  }
  L.flowReady = got > 0; L.flowAt = Date.now();
  L.text = surgeText(L.themes || []);
  return { leaders: L, requests, got, errors };
}
export { compactThemes };

// 수급(추정) 받기 (원장 [1848]): 키·로그인 없이 장중 종목별 외국인·기관 잠정값을 주는 곳은 아직 확인 못 함(조사 2026-10-09 · KRX 는 로그인 필요 · 네이버 PC 외국계 추정 화면 폐지)
//  → 네이버 종목 일별 수급(trend)의 「오늘 날짜 행」 이 있을 때만 쓴다. 먼저 1종목만 물어보고(오늘 행 없음 = 아직 발표 전) 없으면 나머지 요청 0 → 모두 「수급 확인 전」(탈락 안 함)
//  est = 저녁 확정 전(18:00 전) 값이면 true · 반환 { code: { foreign, inst, est, at } } 또는 null
/* 9.29-111 원장 [2343] ②안: kiwoom = 키움 장중 수급(server/sources/kiwoom.js kiwoomFlows().flows · 억원) — 외인·기관 둘 다 있는 종목은 그 값(src "kiwoom" · 네이버 요청 0) · 없는 종목만 지금처럼 네이버(첫 종목 물어보고 없으면 나머지 0) · 둘 다 없으면 null = 「수급 확인 전」 */
export function makeFlowsFor(get, bizdate, { hm = null, max = FLOW_MAX, url = FLOW1_URL, kiwoom = null } = {}) {
  return async (codes) => {
    const out = {}, xs = (codes || []).slice(0, max); if (!xs.length) return null;
    for (const c of xs) { const k = kiwoom && kiwoom[c]; if (k && typeof k.foreign === "number" && typeof k.inst === "number") out[c] = Object.assign({ foreign: k.foreign, inst: k.inst }, typeof k.program === "number" ? { program: k.program } : {}, { est: true, at: k.at || hm || undefined, src: "kiwoom" }); }
    const rest = xs.filter((c) => !out[c]);
    const one = async (c) => { const f = stockFlow(await get(url(c)), bizdate); if (f) out[c] = { foreign: f.foreign, inst: f.inst, est: !hm || hm < "18:00" ? true : undefined, at: hm || undefined }; return !!f; };
    let first = false; if (rest.length) { try { first = await one(rest[0]); } catch (e) { first = false; } }
    if (first) for (const c of rest.slice(1)) { try { await one(c); } catch (e) {} }
    return Object.keys(out).length ? out : null;
  };
}
// 마감 run 의 주도 테마 (원장 [1845] ③): 오늘 확정이 아직 없으면 「정규장 값(15:30 봉)」으로 한 번 고름 · 이미 있으면 다시 고르지 않고 확정 수급만 채움(18:00 뒤)
//  prev = 같은 날 앞선 run 의 close.market.leaders · final = 확정 수급 채울 시각(18:00 뒤 또는 지난 날 백필)
export async function collectSurgeLeaders({ get, map, date, hm, us = null, history = [], kospi = null, kosdaq = null, top10 = new Set(), prev = null, final = false, n = SURGE_N, regimeOf = null, decided = null }) {
  const bizdate = String(date).replace(/-/g, "");
  if (prev && prev.v === SURGE_V && prev.method === "surge" && Array.isArray(prev.themes)) { // 다시 고르지 않음
    if (!final || prev.flowReady) return Object.assign({}, prev, { kept: true, keptAt: hm });
    const r = await fillFinalFlows(prev, { get, bizdate });
    return Object.assign(r.leaders, { kept: true, keptAt: hm, flowReq: r.requests });
  }
  /* 9.29-192 마감 확정 = 15:40~16:00 실시간 회차(정규장 값)가 한 번 정한 것 그대로(decided = liveFinalOf · live.json 또는 날짜 파일 liveFinal) · 밤(01~05시) 늦은 마감 run 은 다시 고르지 않고 수급만 채움 */
  const D = decided && decided.date === date && Array.isArray(decided.themes) ? decided : null; /* 9.29-192 r1 게이트 [REJECT 3]: 15:40 확정이 「기준 통과 없음」(테마 0개 · short)이어도 그것이 확정 — 마감 run 이 다시 고르지 않음 */
  if (D) {
    let L = { v: SURGE_V, method: "surge", provisional: false, confirmed: true, basis: "regular", from: "live", text: surgeText(D.themes), themes: D.themes, candidates: D.themes, ref: D.ref, short: D.short, ...(D.cut3 ? { cut3: D.cut3 } : {}), closing: D.closing, universe: D.universe, ladder: D.ladder, bigA: D.bigA, ...(D.regPart ? { regPart: D.regPart } : {}),
      regime: regimeOf && kospi ? regimeOf(kospi.amount, history) : "", kospiRate: kospi && typeof kospi.value === "number" ? kospi.value : null, decidedAt: D.ts || Date.now(), decidedHm: D.hm || D.at, flowReady: false, chartReady: D.themes.some((t) => t.chart), requests: {}, errors: [] };
    if (final) { const r = await fillFinalFlows(L, { get, bizdate }); L = Object.assign(r.leaders, { flowReq: r.requests }); }
    return L;
  }
  /* 게이트 [1943] ③: 18:00 뒤 첫 마감·지난 날 백필(final)은 고를 때도 확정 수급과 같은 20행 주소로 물어 같은 종목을 두 번 받지 않음(memoGet · 값은 같은 날짜 행) */
  /* 9.29-192 15:40~16:00 확정이 없을 때만(그 시각 실시간이 안 돎) 여기서 한 번 고름 · late = 16:00 뒤 고름(밤 run) 표시 */
  const sel = await selectSurge({ get, map, date, hm, regular: true, flowsFor: makeFlowsFor(get, bizdate, { hm, url: final ? FLOW20_URL : FLOW1_URL }), us, history, kospiAmount: kospi && kospi.amount, kosdaqAmount: kosdaq && kosdaq.amount, top10, n });
  let L = { v: SURGE_V, method: "surge", provisional: false, confirmed: true, basis: sel.basis, text: surgeText(sel.themes), themes: sel.themes, candidates: sel.themes, ref: sel.ref, short: sel.short, ...(sel.cut3 && (sel.cut3.out.length || sel.cut3.miss.length) ? { cut3: sel.cut3 } : {}), closing: sel.closing, universe: sel.universe, ladder: sel.ladder, bigA: sel.bigA,
    regime: regimeOf && kospi ? regimeOf(kospi.amount, history) : "", kospiRate: kospi && typeof kospi.value === "number" ? kospi.value : null, decidedAt: Date.now(), decidedHm: hm, flowReady: false, chartReady: sel.themes.some((t) => t.chart), requests: sel.requests, errors: sel.errors, ...(sel.regPart ? { regPart: sel.regPart } : {}), ...(final || (hm && hm > FINAL_END) ? { late: true } : {}) };
  if (final) { const r = await fillFinalFlows(L, { get, bizdate }); L = Object.assign(r.leaders, { flowReq: r.requests }); }
  return L;
}
/* 9.29-192 마감 확정 한 번(15:40~16:00): 그 창의 실시간 회차(장 마감 뒤 · 정규장 값 basis regular)가 처음 정한 결과 = final · 같은 날 그 뒤 실시간 회차는 다시 고르지 않음(collect-auto) · 마감 run 은 이 결과로 확정
   liveFinalOf = 마감 확정에 쓸 칸만(뉴스 v2 같은 큰 칸 뺌) · 날짜 파일 liveFinal 에도 보관(다음 날 첫 실시간이 live.json 을 덮기 전) */
export const FINAL_FROM = "15:40", FINAL_END = "16:00";
export const isFinalLive = (live) => !!(live && live.closed && live.basis === "regular" && Array.isArray(live.themes) && !live.wait && live.final);
export function liveFinalOf(live) {
  if (!isFinalLive(live)) return null;
  const themes = live.themes.map((t) => { const x = Object.assign({}, t); delete x.news2; return x; });
  return Object.assign({ date: live.date, at: live.at, hm: live.final.hm || null, ts: live.final.ts || live.ts || null, themes }, ...["ref", "short", "cut3", "closing", "universe", "ladder", "bigA", "regPart"].filter((k) => live[k] !== undefined).map((k) => ({ [k]: live[k] })));
}

// 시장경보 꼬리표 자료 (9.29-100 원장 [1872] K7 · 네이버만 · 키 없음): 네이버 종목 기본정보 /api/stock/{코드}/basic 의 marketAlertType{code,text}(실측 2026-10-09: SH에너지화학 {"02","투자경고"} · KIND 투자경고 목록과 일치) ·
//  tradeStopType(TRADING 아니면 거래정지) · isManagement(관리종목) · newlyListed(신규 상장) — 목록·테마 응답에는 이 칸이 없어서(실측) 종목마다 1회 · 하루 캐시(같은 날 받은 종목은 다시 안 물음) · run 당 상한 ALERT_MAX
//  화면 글은 네이버 text 그대로(투자주의·투자경고·투자위험 등 · 코드 표는 아직 02 하나만 실측) · 단기과열은 이 칸에 오는지 미확인
export const ALERT_MAX = 20;
export const ALERT_URL = (code) => "https://m.stock.naver.com/api/stock/" + code + "/basic";
export function parseAlert(j) {
  if (!j || typeof j !== "object") return null;
  const a = j.marketAlertType && j.marketAlertType.text ? String(j.marketAlertType.text) : null, ts = j.tradeStopType && j.tradeStopType.name;
  return Object.assign({}, a ? { alert: a, alertCode: String((j.marketAlertType && j.marketAlertType.code) || "") } : {}, ts && ts !== "TRADING" ? { stop: true } : {}, j.isManagement ? { mgmt: true } : {}, j.newlyListed ? { newly: true } : {});
}
// themes[].slots[] 에 s.alert·s.stop·s.mgmt·s.newly 를 붙인다 · cache = { date, codes: { 코드: 결과 } } (직전 live.json 의 alerts) · 돌려줌 = 이번 캐시(저장용)
export async function attachAlerts(themes, { get, date, cache = null, max = ALERT_MAX }) {
  const codes = cache && cache.date === date && cache.codes ? Object.assign({}, cache.codes) : {}; let requests = 0; const errors = [];
  for (const t of Array.isArray(themes) ? themes : []) for (const s of (t && t.slots) || []) {
    const c = String((s && s.code) || ""); if (!/^[0-9A-Z]{6}$/.test(c)) continue;
    if (!(c in codes)) { if (requests >= max) continue; try { requests++; codes[c] = parseAlert(await get(ALERT_URL(c))) || {}; } catch (e) { errors.push(c + ": " + String((e && e.message) || e).slice(0, 30)); continue; } }
    Object.assign(s, codes[c]);
  }
  return { date, codes, requests, errors: errors.slice(0, 5) };
}

// ---- 종가배팅 숫자 기준 후보 (원장 [1864] ③ · 표시만 · 선정·순위 영향 0) ----
//  당일 +10%↑ · 거래대금 ≥ T(코스피 거래대금 연동 기준 — 사용자 표 10조 미만 500억 · 10조 700억 · 20조 1,000억 · thresholdFor) · 외인+기관 (확정·오늘 행) 순매수 > 0 이면 ok · 수급 없으면 「수급 확인 전」
//  매도 = 다음 날 시가~장 초반(김수경·변영태 2011 · 전날 외인·기관 순매수 → 다음 날 시가까지 +) · 대상 = 이미 받은 거래대금 상위 종목(추가 요청 0)
export const CLOSING_RATE = 10, CLOSING_MAX = 10;
export function closingPicks(byCode, { T = 500, flows = null, max = CLOSING_MAX } = {}) {
  const TT = typeof T === "number" ? { KS: T, KQ: T } : T, tOf = (s) => (s.market === "KQ" ? TT.KQ : TT.KS); // 시장별 기준 (원장 [1880])
  const items = [...(byCode ? byCode.values() : [])].filter((s) => typeof s.rate === "number" && s.rate >= CLOSING_RATE && (s.value || 0) >= tOf(s))
    .sort((a, b) => b.value - a.value).slice(0, max).map((s) => Object.assign({ code: s.code, name: s.name, market: s.market || undefined, rate: s.rate, value: Math.round(s.value) }, flows && flows[s.code] ? { flow: { foreign: flows[s.code].foreign, inst: flows[s.code].inst } } : {}));
  return { rule: "+" + CLOSING_RATE + "%↑ · 거래대금 코스피 종목 " + TT.KS + "억↑ · 코스닥 종목 " + TT.KQ + "억↑ · 외인+기관 순매수 > 0 · 다음 날 시가~장 초반 매도", T: { KS: TT.KS, KQ: TT.KQ }, base: TT.base || undefined, items };
}

// ---- 과열 꼬리표 3종 (원장 [1864] ② · 표시만 · 선정·순위·탈락 영향 0) ----
//  갭 과열 = 시가 ÷ 전일 종가 −1 ≥ +6%(불개미 · 장 전엔 앱이 NXT 프리 등락률로) · 이격 과열 = 지금가 ÷ 20일선 −1 ≥ +10%(부자회사원 · 20일선 = 직전 19 종가 + 지금가) · 시장경보 근접 = 5거래일 전 종가 대비 +45%↑
//  (투자경고 요건 5일 +60%↑ 근처 · 아주경제 2024-01-17 · 기본값) · 자료 = 일봉(종목마다 하루 1회 · 오늘 봉 뺌) + 시가(polling 여러 종목 1회) · 하루 캐시(live.json heat)
export const HEAT_GAP = 6, HEAT_DISP = 10, HEAT_RUN5 = 45, HEAT_MAX = 15;
export function heatBase(bars, date) {
  const d8 = String(date).replace(/-/g, "");
  const rows = (Array.isArray(bars) ? bars : []).map((b) => ({ d: String(b.localDate || ""), c: num(b.closePrice) })).filter((r) => r.c && r.d && r.d < d8).sort((a, b) => (a.d < b.d ? -1 : 1));
  if (rows.length < 19) return null;
  const last19 = rows.slice(-19);
  const y = rows[rows.length - 1], y2 = rows[rows.length - 2]; /* 9.29-101 원장 [1884] S6 전일 상한가: 바로 앞 거래일 종가가 그 전날보다 +29.5%↑ (일봉 종가 기준 · 장 뒤 거래로 상한가가 풀린 날은 안 잡힐 수 있음) */
  return Object.assign({ s19: last19.reduce((a, r) => a + r.c, 0), c5: rows.length >= 5 ? rows[rows.length - 5].c : null, d: y.d }, y2 && y2.c > 0 && (y.c / y2.c - 1) * 100 >= LIMIT_RATE ? { lu: true } : {});
}
export function heatOf({ price, prev, open, base }) {
  const out = {}; const tags = [];
  if (typeof open === "number" && open > 0 && typeof prev === "number" && prev > 0) { out.gap = round2((open / prev - 1) * 100); if (out.gap >= HEAT_GAP) tags.push("갭 과열"); }
  if (base && typeof price === "number" && price > 0) {
    out.disp = round2((price / ((base.s19 + price) / 20) - 1) * 100); if (out.disp >= HEAT_DISP) tags.push("이격 과열");
    if (base.c5) { out.r5 = round2((price / base.c5 - 1) * 100); if (out.r5 >= HEAT_RUN5) tags.push("시장경보 근접"); }
  }
  return tags.length ? Object.assign(out, { tags }) : Object.keys(out).length ? out : null;
}
/* 게이트 [1894] B: 같은 일봉 응답으로 20일 평균 거래대금(a20 · shadow.js avg20FromBars)도 같이 → hm 을 주면 슬롯에 s.rvol(평소 대비 배수 · rvolOf) — 추가 요청 0(일봉은 과열 꼬리표가 이미 받음) */
export async function attachHeat(themes, { get, date, cache = null, max = HEAT_MAX, wantOpen = true, hm = undefined }) {
  const c = cache && cache.date === date && cache.codes ? { date, codes: Object.assign({}, cache.codes), open: Object.assign({}, cache.open || {}), a20: Object.assign({}, cache.a20 || {}), ld: Object.assign({}, cache.ld || {}) } : { date, codes: {}, open: {}, a20: {}, ld: {} };
  let requests = 0; const errors = []; /* 9.29-147 [집2531] ld = 상장 n일(listDaysOf · 20일 평균 못 낸 새내기만 숫자 · 그 밖 false) · 같은 일봉 응답(요청 +0) · 옛 캐시(ld 없음)의 a20 null 종목만 한 번 다시 받음 */
  const slots = (Array.isArray(themes) ? themes : []).flatMap((t) => (t && t.slots) || []).filter((s) => s && /^[0-9A-Z]{6}$/.test(String(s.code || "")));
  for (const s of slots) { if (s.code in c.codes && s.code in c.a20 && (c.a20[s.code] !== null || s.code in c.ld)) continue; if (requests >= max) break; try { requests++; const raw = await get(chartUrl(s.code, date)); c.codes[s.code] = heatBase(raw, date); const a = avg20FromBars(raw, date); c.a20[s.code] = a && typeof a.avg20 === "number" ? a.avg20 : null; if (c.a20[s.code] === null) { const n = a && a.error ? null : listDaysOf(raw, date); c.ld[s.code] = typeof n === "number" ? n : false; } } catch (e) { errors.push(s.code + ": " + String((e && e.message) || e).slice(0, 30)); } }
  const needOpen = wantOpen ? [...new Set(slots.map((s) => s.code))].filter((k) => !(c.open[k] > 0)) : [];
  if (needOpen.length) { try { requests++; const j = await get("https://polling.finance.naver.com/api/realtime/domestic/stock/" + needOpen.slice(0, 20).join(",")); for (const d of (j && j.datas) || []) { const o = num(d && (d.openPriceRaw ?? d.openPrice)); if (d && d.itemCode && o > 0) c.open[String(d.itemCode)] = o; } } catch (e) { errors.push("시가: " + String((e && e.message) || e).slice(0, 30)); } }
  for (const s of slots) { const h = heatOf({ price: s.price, prev: s.prev, open: c.open[s.code], base: c.codes[s.code] }); if (h) s.heat = h; if (c.codes[s.code] && c.codes[s.code].lu) s.lu1 = true; if (hm !== undefined) { const x = rvolOf(s.value, c.a20[s.code], hm); if (x !== null) s.rvol = x; else if (typeof c.ld[s.code] === "number") s.ld = c.ld[s.code]; } }
  return { date, codes: c.codes, open: c.open, a20: c.a20, ld: c.ld, requests, errors: errors.slice(0, 5) };
}
/* 9.29-147 원장 [집2531] B 칸 표시 자료 보강(B 선정·순위 rankBOf 무변 · 표시 값만 덧붙임):
   ① 테마 평균 = A 와 같은 정의(테마 구성 종목 전체 단순 평균 · detailNums · 정규장 고친 값 같이) — 같은 회차 A 테마(번호 또는 이름 같음)면 그 값 그대로(요청 0 · A·B 큰 숫자 같음) · 아니면 테마 상세 1쪽(100개 넘으면 2쪽 · memoGet)
   ② 평소×N = B 칸에 보이는 종목(테마마다 겹친 종목 상승률 위 RANKB_SLOTS 개 = 앱 rankBRows 와 같은 순서)만 일봉(attachHeat 하루 캐시 · A 슬롯과 같은 캐시 → 겹친 종목·이미 받은 종목 요청 0 · 새 종목만 하루 1번) → top 줄에 rvol · 못 내면 상장 n일(ld)
   · 공개 원천(네이버)만 · 키움 TR 0 · 실패해도 B 선정·A 그대로 */
export const RANKB_SLOTS = 3, RANKB_RVOL_MAX = 9;
export async function rankBExtra(rb, { get, themesA = [], stocks = [], date, hm = undefined, cache = null }) {
  const errors = []; let detail = 0;
  if (!rb || !Array.isArray(rb.themesB)) return { detail, heat: null, requests: 0, errors };
  const byCode = new Map((stocks || []).filter((s) => s && s.code).map((s) => [s.code, s]));
  for (const t of rb.themesB) {
    const a = (themesA || []).find((x) => x && ((typeof x.no === "number" && x.no === t.no) || x.name === t.name));
    if (a && typeof a.rate === "number") { t.rate = a.rate; continue; }
    try { detail++; const d = await get("https://m.stock.naver.com/api/stocks/theme/" + t.no + "?page=1&pageSize=100"); let xs = (d && d.stocks) || [];
      if (num(d && d.totalCount) > 100) { detail++; const d2 = await get("https://m.stock.naver.com/api/stocks/theme/" + t.no + "?page=2&pageSize=100"); xs = xs.concat((d2 && d2.stocks) || []); }
      const dn = detailNums(xs, byCode); if (dn) t.rate = dn.rate; } catch (e) { errors.push("B 테마 평균 " + t.no + ": " + String((e && e.message) || e).slice(0, 30)); }
  }
  const top = new Map((Array.isArray(rb.top) ? rb.top : []).filter((x) => x && x.code).map((x) => [x.code, x]));
  const slots = [...new Set(rb.themesB.flatMap((t) => (Array.isArray(t.codes) ? t.codes : []).slice(0, RANKB_SLOTS)))].map((c) => top.get(c)).filter(Boolean).map((x) => ({ code: x.code, value: x.value }));
  const ht = await attachHeat([{ slots }], { get, date, cache, wantOpen: false, max: RANKB_RVOL_MAX, hm });
  for (const s of slots) { const x = top.get(s.code); if (typeof s.rvol === "number") x.rvol = s.rvol; else if (typeof s.ld === "number") x.ld = s.ld; }
  errors.push(...ht.errors.map((e) => "B 평소×N: " + e));
  return { detail, heat: { date: ht.date, codes: ht.codes, open: ht.open, a20: ht.a20, ld: ht.ld }, requests: detail + ht.requests, errors };
}
