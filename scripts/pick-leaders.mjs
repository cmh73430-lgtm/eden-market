// 9.29-177 주도주 선별기(검색기) 수집 — 15:20(정규장 종배) · 19:30(NXT 종배) · 수동 실행. 계산 = shared/picker.js
// 결과: auto/picks.json(지금 회차 · 앱 「검색기」 탭이 읽음) + auto/observe/picks-log.json(회차 기록 · 다음 거래일 시가·고가·종가 붙임 = 성과 추적)
// 사용: node scripts/pick-leaders.mjs [--dir=<eden-market 경로 · 기본 현재 폴더>] [--slot=15:20|19:30] [--date=YYYY-MM-DD] [--dry] [--force]
// 쓰기는 로컬 파일만(커밋·푸시는 eden/picker.yml 이 함). 자동 주문 0 · 투자 권유 아님 · 실행 중 LLM 0 · 키·토큰 0(네이버 공개 주소만).
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { execFileSync } from "node:child_process"; /* 221 15:20 판 다시 받기(git) */
import { pick, fillNext, orderbookOf, obMinOf, marketToday, regularizeBars, curveFrac, SHAPE_CURVE, rec1520Of, apply1520, PICK, parseThemeList, parseThemeDetail, themesToDetail, themeBoardOf, mergeMap, newsItemsOf, newsPick, indexFlowOf, scorecardOf, rankMove, themesRecOf, streakOf, themes1520Of, themeHitScore, shadowThemesOf, colHitOf, themeTruthOf, runAtOf, latePick } from "../shared/picker.js";
import { PB, obLevelsOf, streakUp, prevValueOf, resistanceOf, alignedOf, kkiOf, finOf, pickB, bonusOf, ma60Of, lightOf, ob3Bucket, ob3Rec, ob3Put, ob3Of } from "../shared/picker-b.js"; // 9.29-193 검색기 B(내 조건) · 194 신호등·호가 3번
import { TRACK, holOf, retFill, trackCodes, trackSummary, splitSum, cmpAB, ovKey, streakKey, relaxKey, bonusKey, roleKey, pruneRows, markSkip, backfillA, lockKey, lightKey, ob3Key } from "../shared/track.js"; // 9.29-193 수익률 추적(A·B·④ 대장)
import { m3DaysOf, m3Merge, m3Sum, m3Log, m3Fill, m3Canon } from "../shared/main3.js"; // 209 R3 합산 메인 · R1~R5·칸 혼자·검색기 기존 매일 그림자 채점(순수 함수 · 요청 0)
import { B2, b2Big, b2Pick, rankB2 } from "../shared/rank-b2.js"; // 234-2 ④ D칸 새 B(대금 위 50 → 같은 테마 많은 3 → 상한가 순 · 순수 함수 · 기존 선정·채점 무변)
import { leaderStats } from "../shared/leader-stats.js"; // 234-3 대장 묶음별 다음날 오른 비율(표시만 · 로컬 파일만 · 요청 0)
import { maCol } from "../shared/main-a.js"; // 234-8 메인 TOP3 = A칸(또는 B칸) 판정
import { C10, cand10, c10Inputs, c10LogPut, c10LogRow } from "../shared/cand10.js"; // 234-4
import { B2_SORT } from "../shared/rank-b2.js"; // 234-6 D칸 기록에 「화면 안」 표시
import { siNewsCount } from "../shared/stock-items.js"; // 게이트 r1 ① 재료 기사 셈
import { SI, siItem, siPen, siMatPrev, siLogPut, siLogItem, siLogD, siRisk } from "../shared/stock-items.js"; // 234-6 종목 항목(모멘텀·재료·수급) 공통 함수(순수 · 감점 2개 = D칸 ★·후보 10 총점만) // 234-4 주도주 후보 10(검증 전 · 순수 함수 · 새 요청 0)
import { tuThemesOf, tuMapOk, tuUpList, tuAlone, aloneKey, tuHeld, tuScore, TU, tuGrade, tuSame, CK, lockOf, leadOpen, chkOf, chkBrief, chkKey, chkItemKey } from "../shared/theme-use.js"; // 9.29-197 혼자 급등·겹침 등급·버틴 시간(표시·채점만 · 선정 무변)

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const DIR = args.dir || process.cwd();
const kst = () => new Date(Date.now() + 9 * 3600e3).toISOString();
const date = args.date || kst().slice(0, 10), hm = kst().slice(11, 16);
const slot = args.slot || (hm >= "15:10" && hm <= "15:40" ? "15:20" : hm >= "19:20" && hm <= "20:05" ? "19:30" : "수시 " + hm); // 종배 회차(15:20·19:30) 밖 = 「수시」(⚠ 종배 주의 점수 안 깎음)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const d8 = (d) => d.replace(/-/g, "");
const addDays = (d, n) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const readJson = (p, dflt = null) => { try { return JSON.parse(readFileSync(join(DIR, p), "utf8")); } catch (e) { return dflt; } };
const writeJson = (p, v) => { const f = join(DIR, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(v)); };
const num = (s) => { if (s === null || s === undefined || s === "" || s === "N/A") return null; const n = Number(String(s).replace(/[,+%]/g, "")); return Number.isFinite(n) ? n : null; };
let requests = 0; const errors = [];
async function get(url, { json = true, tries = 4 } = {}) {
  let e;
  for (let i = 0; i < tries; i++) {
    try { requests++; const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error("HTTP " + r.status); return json ? await r.json() : await r.text(); }
    catch (x) { e = x; await sleep(700 * (i + 1)); }
  }
  throw e;
}

// 휴장·주말 건너뜀(--force 면 돎)
const hol = readJson("data/holidays.json", {}); const holSet = new Set(Object.values(hol).flat().map((h) => h && h.date));
const dow = new Date(date + "T00:00:00Z").getUTCDay();
if (!args.force && (dow === 0 || dow === 6 || holSet.has(date))) { console.log(`${date} 휴장·주말 — 건너뜀`); process.exit(0); }
// 242 늦게 온 회차가 그날 정식 결과(15:20·19:30)를 덮지 않게 — 네이버 요청 전에 끝냄(--force·--date 는 예전대로 돎) · 판단 자료 = picks-log.json 만
const lateWhy = args.force || args.date ? null : latePick({ slot, hm, date, rows: (readJson("auto/observe/picks-log.json") || {}).rows });
if (lateWhy) { console.log(lateWhy + " → 덮지 않고 건너뜀"); process.exit(0); }

let cfg = { themes: {}, index: [] }; try { cfg = JSON.parse(readFileSync(new URL("../config/picker-themes.json", import.meta.url), "utf8")); } catch (e) { errors.push("관심 테마 설정 못 읽음: " + (e.message || e)); } // 설정 = 이 스크립트 옆 config(eden-market 에도 같은 자리로 복사)
const map0 = readJson("auto/observe/theme-map.json");
const tPrev = readJson("auto/observe/picks-themes.json"), prevDay = tPrev && tPrev.days && tPrev.days[date] ? tPrev.days[date] : null; // 9.29-187 B9·13·8: 같은 날 직전 회차(NEW·빠짐·순위 변화·뉴스 캐시) = 회차 기록 파일 · 다른 날이면 안 씀 · picks.json 은 안 읽음(185r1)
const prevBiz = (d) => { let x = d; for (let k = 0; k < 15; k++) { x = addDays(x, -1); const w = new Date(x + "T00:00:00Z").getUTCDay(); if (w !== 0 && w !== 6 && !holSet.has(x)) return x; } return x; };
const isExcluded = (s) => { const t = String(s.stockEndType || ""), n = String(s.stockName || ""); return /etf|etn/i.test(t) || /스팩|기업인수목적/.test(n); }; // 우선주는 넣음(짝꿍 대한항공우 같은 경우)

// R1 거래대금 상위: 코스피 2쪽 + 코스닥 1쪽(각 100) → ETF·ETN·스팩 빼고 거래대금 순 상위 100
// 9.29-185 경미: 코스피 1쪽은 ETF·ETN 이 45개쯤(전수검사 실측) → 빼고 나면 주식이 모자람 → 코스피 2쪽까지(요청 +1)
const top = new Map(), capSeen = new Map(); // 9.29-187 A3: 시총 상위 10 = 받은 거래대금 상위(코스피 2쪽·코스닥 1쪽) + 테마 상세의 시총으로
for (const [mkt, page] of [["KOSPI", 1], ["KOSPI", 2], ["KOSDAQ", 1]]) {
  try {
    const j = await get(`https://m.stock.naver.com/api/stocks/priceTop/${mkt}?page=${page}&pageSize=100`);
    for (const s of (j && j.stocks) || []) {
      if (!s || !s.itemCode || isExcluded(s)) continue;
      if (num(s.marketValue) > 0) capSeen.set(String(s.itemCode), num(s.marketValue));
      const ov = s.overMarketPriceInfo || {};
      top.set(String(s.itemCode), { code: String(s.itemCode), name: String(s.stockName), market: mkt === "KOSPI" ? "코스피" : "코스닥", cap: num(s.marketValue), value: num(s.accumulatedTradingValue) === null ? null : num(s.accumulatedTradingValue) * 1e6, rate: num(s.fluctuationsRatio), price: num(s.closePrice), vol: num(s.accumulatedTradingVolume), tradedAt: s.localTradedAt || null,
        nxtPrice: ov.tradingSessionType && ov.tradingSessionType !== "REGULAR_MARKET" ? num(ov.overPrice) : null, nxtRate: ov.tradingSessionType && ov.tradingSessionType !== "REGULAR_MARKET" ? num(ov.fluctuationsRatio) : null, nxtSession: ov.tradingSessionType || null,
        chg: num(s.compareToPreviousClosePriceRaw ?? s.compareToPreviousClosePrice), upper: !!(s.compareToPreviousPrice && s.compareToPreviousPrice.name === "UPPER_LIMIT") }); // 9.29-185 (가) 상한가 = compareToPreviousPrice.name "UPPER_LIMIT"(실측 m.stock …/price 안랩 11-25 code 1 「상한」 · priceTop 2026-11-30 11:20 아이씨티케이 29.97%·씨메스로보틱스 29.98% = UPPER_LIMIT)
    }
  } catch (e) { errors.push(`거래대금 상위 ${mkt} ${page}쪽: ${e.message || e}`); }
}
const top100 = [...top.values()].filter((s) => s.value !== null).sort((a, b) => b.value - a.value).slice(0, PICK.TOP_N);
if (!top100.length) { console.error("거래대금 상위를 못 받음 — 저장 안 함 · " + errors.join(" / ")); process.exit(1); }
// 게이트 177 REJECT ②: 시세 날짜 = 거래대금 상위 체결 시각(localTradedAt)의 날짜(가장 많은 값) · 실행 날과 다르면(늦게 돈 예약이 자정을 넘김 등) 저장 안 함 → 날짜 틀린 기록·지어낸 「오늘」 일봉 0
const cnt = {}; for (const s of top100) { const d = String(s.tradedAt || "").slice(0, 10); if (d) cnt[d] = (cnt[d] || 0) + 1; }
const mktDate = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
// 9.29-185 경미: --force 도 이 검사는 못 넘김(--date 과거 + --force = 오늘 시세를 지난 날 기록으로 덮어씀 막음 · --force 는 휴장·주말 건너뜀만 풂)
if (mktDate !== date) { console.log(`시세 날짜 ${mktDate || "모름"} ≠ 실행 날 ${date} — 저장 안 함(지난 날은 오늘 시세로 다시 못 만듦)`); process.exit(0); }

// 9.29-187 A1·A2: 네이버 테마 목록 3쪽(오늘 평균 등락률·오른 종목 수 · 테마 ~265개) + 상위 테마 상세(최대 12 · 구성 전체 등락률·거래대금·시총) → 주도 테마 = 구성 전체 · 종목 테마 = 오늘 움직인 테마
// 요청 = 목록 3 + 상세 ≤12 (실측 2026-11-30 12:37 theme?page=1..3 · theme/426 = 26종목 전부 한 쪽)
const tPages = [];
for (let p = 1; p <= 3; p++) { try { const j = await get(`https://m.stock.naver.com/api/stocks/theme?page=${p}&pageSize=100`, { tries: 2 }); if (!j || !Array.isArray(j.groups) || !j.groups.length) break; tPages.push(j); if (j.groups.length < 100) break; } catch (e) { errors.push(`테마 목록 ${p}쪽: ${e.message || e}`); break; } }
const tList = parseThemeList(tPages), tDetail = {};
// 구성 100종목 넘는 테마(자동차부품 146 · 11-30 실측)는 2쪽까지(1쪽 = 등락률 높은 순 100 → 1쪽만 쓰면 가중 등락률이 부풀음)
for (const t of themesToDetail(tList)) { try { tDetail[t.no] = parseThemeDetail(await get(`https://m.stock.naver.com/api/stocks/theme/${t.no}?page=1&pageSize=100`, { tries: 2 })); if (t.total > 100) { await sleep(120); tDetail[t.no] = tDetail[t.no].concat(parseThemeDetail(await get(`https://m.stock.naver.com/api/stocks/theme/${t.no}?page=2&pageSize=100`, { tries: 2 })).filter((x) => !tDetail[t.no].some((y) => y.code === x.code))); } for (const x of tDetail[t.no]) if (x.cap > 0 && !capSeen.has(x.code)) capSeen.set(x.code, x.cap); } catch (e) { errors.push(`테마 상세 ${t.name}: ${e.message || e}`); } await sleep(120); }
let top10 = new Set([...capSeen.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map((x) => x[0]));
if (top10.size < 10) { try { top10 = new Set(JSON.parse(readFileSync(new URL("../shared/top10_kospi.json", import.meta.url), "utf8")).codes || []); } catch (e) {} } // 시총 못 얻으면 고정 목록(server/surge.js 와 같은 폴백)
const board = tList.length ? themeBoardOf({ list: tList, details: tDetail, top10 }) : null;
if (!tList.length) errors.push("테마 목록 못 받음 — 주도 테마 = 예전 방식(상위 100 안)");
const map = tList.length ? mergeMap(map0, tList, tDetail) : map0;
// 9.29-187 A6: ★ 점수 = ★ 붙은 후보의 확정 성과 100건 쌓인 뒤에만(그 전엔 표시만)
const log = readJson("auto/observe/picks-log.json", { app: "jangjeon-cockpit", kind: "picks-log", v: 1, rows: [] });
const sc0 = scorecardOf(log.rows), starOnNew = sc0.starN >= PICK.STAR_MIN_SAMPLES;
// 9.29-188 1: 같은 날은 첫 회차 판정 고정(회차 기록 파일 days[date].starOn) — 15:20 과 19:30 사이에 표본이 100 을 넘어 같은 날 점수가 달라지지 않게
const starOn = prevDay && typeof prevDay.starOn === "boolean" ? prevDay.starOn : starOnNew;

// 관심 테마·지수관련주 종목 이름 → 코드(상위 100 에 있으면 그대로 · 없으면 네이버 자동완성 · 캐시 auto/observe/picker-codes.json)
const codeCache = readJson("auto/observe/picker-codes.json", {});
const byName = new Map(top100.map((s) => [s.name, s.code]));
const wantNames = [...new Set([...Object.values(cfg.themes || {}).flat(), ...(cfg.index || [])])];
for (const n of wantNames) {
  if (byName.has(n) || codeCache[n]) continue;
  try { const j = await get(`https://ac.stock.naver.com/ac?q=${encodeURIComponent(n)}&target=stock`); const it = ((j && j.items) || []).find((x) => x && x.name === n && /^[0-9A-Z]{6}$/.test(String(x.code))); if (it) codeCache[n] = String(it.code); else errors.push(`이름 못 찾음: ${n}`); } catch (e) { errors.push(`이름 찾기 ${n}: ${e.message || e}`); }
  await sleep(150);
}
const pool = new Map(top100.map((s) => [s.code, s]));
for (const n of wantNames) { const c = byName.get(n) || codeCache[n]; if (c && !pool.has(c)) pool.set(c, { code: c, name: n, cap: null, value: null, rate: null, extra: true }); }

// 종목마다 일봉 140일 + 투자자별 순매수·정규장 종가(investor-trend 한 번 · 예전 m.stock …/trend 자리 = 요청 수 같음)
// 9.29-185 중대1: investor-trend/v2 krx.regularMarketClosingPrice = 날짜별 정규장 종가(실측 2026-11-30 · 삼성전자 11-27 179,100 · 일봉 179,500 = NXT 포함) · foreign/organization/individualNetVolume = 예전 trend 의 순매수와 같은 값(삼성전자 11-27 +2,554,942 실측)
const TREND_N = 30; // 정규장 종가가 필요한 범위 = 배수 분모 20일 + 직전 +10% 횟수(21일 전까지) · 5·20일선 → 30거래일
async function trendOf(code, n = TREND_N) {
  const j = await get(n === TREND_N ? `https://stock.naver.com/api/stockSecurity/investor-trend/v2/domestic/${code}?exchangeType=krx&size=${TREND_N}` : `https://stock.naver.com/api/stockSecurity/investor-trend/v2/domestic/${code}?exchangeType=krx&size=${n}`, { tries: 2 }); // 193 r2: 추적 = 70거래일
  const reg = {}, trend = [];
  for (const it of (j && Array.isArray(j.items) ? j.items : [])) {
    const d = String(it.localTradedAt || "").slice(0, 10), k = it.krx || {}; if (!/^\d{4}-\d\d-\d\d$/.test(d)) continue;
    const rc = num(k.regularMarketClosingPrice); if (rc > 0) reg[d] = rc;
    trend.push({ date: d, frgn: num(k.foreignNetVolume), inst: num(k.organizationNetVolume), indi: num(k.individualNetVolume), vol: num(k.tradingVolume) });
  }
  return { reg, trend };
}
const from = addDays(date, -140);
const parseSise = (t) => { const rows = []; for (const m of String(t).matchAll(/\["(\d{8})",\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)/g)) rows.push([m[1].slice(0, 4) + "-" + m[1].slice(4, 6) + "-" + m[1].slice(6), +m[2], +m[3], +m[4], +m[5], +m[6]]); return rows; };
const stocks = [];
const isLiveSlot = String(slot).startsWith("수시");
for (const s of pool.values()) {
  let bars = [], trend = [];
  try { bars = parseSise(await get(`https://api.finance.naver.com/siseJson.naver?symbol=${s.code}&requestType=1&startTime=${d8(from)}&endTime=${d8(date)}&timeframe=day`, { json: false })); } catch (e) { errors.push(`일봉 ${s.name}: ${e.message || e}`); continue; }
  let reg = {};
  try { ({ reg, trend } = await trendOf(s.code)); } catch (e) {
    errors.push(`정규장 종가 ${s.name}: ${e.message || e}`); // 못 받으면 예전 수급 주소로(정규장 종가 없이 · 그 종목만 NXT 포함 종가)
    try { const tr = await get(`https://m.stock.naver.com/api/stock/${s.code}/trend?pageSize=3&bizdate=${d8(date)}`); trend = (Array.isArray(tr) ? tr : []).map((r) => ({ date: String(r.bizdate).slice(0, 4) + "-" + String(r.bizdate).slice(4, 6) + "-" + String(r.bizdate).slice(6, 8), frgn: num(r.foreignerPureBuyQuant), inst: num(r.organPureBuyQuant), indi: num(r.individualPureBuyQuant), vol: num(r.accumulatedTradingVolume) })); } catch (e2) { errors.push(`수급 ${s.name}: ${e2.message || e2}`); }
  }
  const live = String(s.tradedAt || "").slice(0, 10) === date && s.price > 0;
  if (live) { reg[date] = s.price; const pv = bars.filter((b) => b[0] < date).pop(); if (pv && !reg[pv[0]] && s.chg !== null && s.chg !== undefined) reg[pv[0]] = s.price - s.chg; } // 오늘 = 거래대금 상위 현재가(정규장 · price-snapshot krx.currentPrice 와 같음 실측) · 어제 = 현재가 − 전일대비(기준가)
  bars = regularizeBars(bars, reg);
  // 오늘 일봉이 아직 없으면 거래대금 상위 값으로 한 줄 채움(고가 모름 = 현재가)
  let noHigh = false;
  if (!bars.some((b) => b[0] === date) && s.price > 0 && s.vol >= 0 && String(s.tradedAt || "").slice(0, 10) === date) { bars.push([date, s.price, s.price, s.price, s.price, s.vol]); noHigh = true; } // 그 종목 체결 날짜가 오늘일 때만 · 9.29-187 고가 모름 = 「고점 대비」 안 보임
  // 9.29-185 보통6: 장중 수시 회차 = 오늘 배수를 실측 곡선(SHAPE_CURVE)으로 하루치 환산(그 종목 체결 시각 기준) · 15:20·19:30 = 환산 안 함(판정 기준 그대로)
  const frac = isLiveSlot && live ? curveFrac(String(s.tradedAt).slice(11, 16) || hm, SHAPE_CURVE) : null;
  stocks.push({ code: s.code, name: s.name, market: s.market || null, cap: s.cap, bars, trend, from, inTop: !s.extra, live: { value: s.value, rate: s.rate, nxtPrice: slot === "19:30" ? s.nxtPrice : null, nxtRate: s.nxtRate, frac, upper: s.upper === true, noHigh } });
  await sleep(120);
}

// 나스닥 선물(지수관련주 칸 · 야후 NQ=F · 못 받으면 「자료 없음」)
let nasdaq = null;
try { const j = await get("https://query1.finance.yahoo.com/v8/finance/chart/NQ=F?range=1d&interval=5m"); const m = j.chart.result[0].meta; const p = m.regularMarketPrice, pc = m.previousClose ?? m.chartPreviousClose; if (p > 0 && pc > 0) nasdaq = { rate: Math.round((p / pc - 1) * 1000) / 10, at: m.regularMarketTime ? new Date(m.regularMarketTime * 1000 + 9 * 3600e3).toISOString().slice(11, 16) : null }; } catch (e) { errors.push(`나스닥 선물: ${e.message || e}`); }

// 9.29-179 R5 호가: 1차 후보(최대 40)만 네이버 askingPrice 받아 금액 추정 → 다시 계산(1억 미만 탈락 · 못 받으면 보류)
// 9.29-180 호가 기준 = 그날 시장 거래대금에 맞춤: 오늘 = auto/live.json(같은 날) 코스피+코스닥 거래대금 · 평균 = 지난 날짜 파일 close.market.invest 20거래일 · 장중은 지난 시간 비율로 환산
const amt = (iv) => (iv && iv.kospi && iv.kosdaq && iv.kospi.amount > 0 && iv.kosdaq.amount > 0 ? iv.kospi.amount + iv.kosdaq.amount : null);
const hist = []; for (let k = 1; k <= 45 && hist.length < 20; k++) { const d = addDays(date, -k); const j = readJson(`auto/${d}.json`); const v = j && j.close && j.close.market ? amt(j.close.market.invest) : null; if (v) hist.push(v); }
// 게이트 180 REJECT ③: 지난 시간 비율 = 실행 시각 ✕ → 자료 자체 시각(kospi.time) · 오늘 장 마감 값(날짜 파일 close)이 있으면 그것(하루치 · 비율 1) · 실시간 자료가 30분 넘게 묵었으면 1억 그대로
const todayRec = readJson(`auto/${date}.json`), closeAmt = todayRec && todayRec.close && todayRec.close.market ? amt(todayRec.close.market.invest) : null;
/* 221 검사4 6번: 15:20 회차 = 실시간 15:20 판(live.json at ≥ 15:20)으로 고름 — 시작 때 받은 판이 15:15 판이던 날 12-04~12-10 5/5일(④ 「15:20 대장」 이 15:15 판)
   → 오늘 판인데 15:20 전이면 저장소(origin/main)의 live.json 을 다시 받아 봄(30초 간격 최대 6번 · git 없음·못 받음 = 있는 판 그대로 + errors 한 줄) · --date(지난 날 다시 돌리기)·PICK_LV_WAIT=0 이면 안 기다림 */
async function live1520(v0) {
  const ok = (v) => !!(v && v.date === date && typeof v.at === "string" && v.at >= "15:20");
  if (slot !== "15:20" || args.date || process.env.PICK_LV_WAIT === "0" || !v0 || v0.date !== date || ok(v0)) return v0;
  let v = v0;
  for (let i = 0; i < 6; i++) {
    try { execFileSync("git", ["-C", DIR, "fetch", "-q", "origin", "main"], { stdio: "ignore", timeout: 30000 }); const j = JSON.parse(execFileSync("git", ["-C", DIR, "show", "origin/main:auto/live.json"], { maxBuffer: 64e6, timeout: 30000 }).toString("utf8")); if (j && j.date === date && typeof j.at === "string" && (!v.at || j.at >= v.at)) v = j; } catch (e) { errors.push("live.json 15:20 판 다시 받기 실패: " + String((e && e.message) || e).slice(0, 60)); break; }
    if (ok(v)) { console.log(`live.json ${v0.at} 판 → ${v.at} 판으로 고름(15:20 회차)`); return v; }
    await sleep(30000);
  }
  errors.push(`live.json 15:20 판 못 받음 — ${v.at} 판으로 고름`); return v;
}
const lv = await live1520(readJson("auto/live.json")), lvOk = lv && lv.kospi && lv.kosdaq && lv.kospi.amount > 0 && lv.kosdaq.amount > 0;
const mt = marketToday({ date, hm, closeAmt, live: lvOk ? { date: lv.date, at: typeof lv.kospi.time === "string" ? lv.kospi.time.slice(11, 16) : null, amount: lv.kospi.amount + lv.kosdaq.amount } : null }); // kospi.time "2026-11-25T12:25:23+09:00" → 12:25
const todayAmt = mt.amount, mins = mt.elapsed * 390;
if (todayAmt === null) errors.push(`호가 기준 = 1억 그대로(오늘 시장 거래대금 ${mt.src})`);
const ob = obMinOf(todayAmt, hist.length >= 10 ? hist.reduce((a, x) => a + x, 0) / hist.length : null, mins / 390);
if (ob.ratio === null) errors.push(`호가 기준 = 1억 그대로(시장 거래대금 자료 부족 · 오늘 ${todayAmt ?? "없음"} · 평균 ${hist.length}일)`);
const first = pick(stocks, { date, slot, interest: cfg.themes, map, indexNames: cfg.index, nasdaq, obMin: ob.min, aliases: cfg.aliases, board, starOn });
// 9.29-185 중대5 + 게이트 r1: 19:30 = 장 끝난 호가판(잔량 거의 빔)이라 15:20 결과가 뒤집힘 → 15:20 회차가 따로 남긴 auto/observe/picks-1520.json(같은 날 · 호가·호가 기준·얇아 뺀 목록) 그대로 · 15:20 에서 뺀 종목은 19:30 에도 뺌 · 없으면 호가 검사 보류
// picks.json 은 안 봄(늦게 온 예약·수시가 덮어도 영향 0)
const a1520 = slot === "19:30" ? apply1520(stocks, readJson("auto/observe/picks-1520.json"), date) : null;
const obSrc = a1520 ? a1520.src : "지금 호가";
if (a1520 && !a1520.ok) errors.push("19:30 " + a1520.src);
for (const p of slot === "19:30" ? [] : first.picks.slice(0, 40)) {
  try { let ob = null, oj = null; try { oj = await get(`https://stock.naver.com/api/stockSecurity/items/v2/domestic/${p.code}/order-book?depth=10`, { tries: 2 }); ob = orderbookOf(oj); } catch (e) {} if (!ob) ob = orderbookOf(await get(`https://m.stock.naver.com/api/stock/${p.code}/askingPrice`)); const s = stocks.find((x) => x.code === p.code); if (ob && s) s.ob = Object.assign(ob, { at: hm }); const L = oj ? obLevelsOf(oj) : null; if (L && s) s.obL = Object.assign(L, { at: hm }); /* 9.29-193 검색기 B 호가 = 같은 응답(새 요청 0) */ } catch (e) { errors.push(`호가 ${p.name}: ${e.message || e}`); }
  await sleep(120);
}
// 9.29-185 중대4 R10: 그날 외국인·기관 순매수를 장중에 주는 네이버 주소 없음(실측 2026-11-30 11:12 · investor-trend/v2 · m.stock …/trend · integration 셋 다 11-27 까지) · 장중 = 외국계 창구 추정(broker-trades foreignEstimate · 기관 없음)만 → 표시만(점수 0) · R10 점수는 그날 줄 있을 때만(장 마감 뒤)
// 디렉터 객관식 「후보 전부에 표시」(게이트 r1 5): 1차 후보 전부(상한 FEST_MAX · 호가 받는 범위와 같음) · 수시 5분마다 새로
const FEST_MAX = 40;
if (slot !== "19:30") for (const p of first.picks.slice(0, FEST_MAX)) {
  try { const j = await get(`https://stock.naver.com/api/stockSecurity/items/v2/domestic/${p.code}/broker-trades`, { tries: 2 }); const fe = j && j.tradingDateKst === date && j.foreignEstimate ? num(j.foreignEstimate.netVolume) : null; const st = stocks.find((x) => x.code === p.code); if (fe !== null && st) st.fEst = { net: fe, at: hm }; } catch (e) { errors.push(`외국계 추정 ${p.name}: ${e.message || e}`); }
  await sleep(120);
}
const obMinUse = a1520 && a1520.ok && a1520.obMin ? a1520.obMin : ob.min; // 15:20 호가를 쓰면 기준도 15:20 그대로
const r = pick(stocks, { date, slot, interest: cfg.themes, map, indexNames: cfg.index, nasdaq, obMin: obMinUse, aliases: cfg.aliases, board, starOn }); r.obSrc = obSrc; r.obRatio = ob.ratio; r.marketAmt = todayAmt; r.marketAvg20 = hist.length ? Math.round(hist.reduce((a, x) => a + x, 0) / hist.length) : null;
// 9.29-183 디렉터 「종목옆에 어디지수소속인지」: 상위 100 = 받은 시장 · 관심 종목(시장 모름)만 네이버 basic 의 stockExchangeType 으로(후보만 · 최대 20)
for (const p of r.picks.filter((x) => !x.market).slice(0, 20)) { try { const b = await get(`https://m.stock.naver.com/api/stock/${p.code}/basic`); const t = b && b.stockExchangeType && (b.stockExchangeType.nameKor || b.stockExchangeType.code); p.market = /코스닥|KOSDAQ|KQ/i.test(String(t)) ? "코스닥" : /코스피|유가|KOSPI|KS/i.test(String(t)) ? "코스피" : t ? String(t) : null; } catch (e) { errors.push(`시장 ${p.name}: ${e.message || e}`); } await sleep(120); }
// 9.29-187 B8·14: 오늘 오른 이유 = 네이버 종목 뉴스 오늘 기사 1건(후보 위 20 + 주도 테마 대장 5 · 같은 날 직전 회차 캐시 30분 · 새로 받는 건 회차당 최대 NEWS_MAX)
// 실측 2026-11-30 12:40 m.stock.naver.com/api/news/stock/466100?pageSize=3&page=1 = [{ items:[{ datetime, title, officeName, mobileNewsUrl }] }]
const NEWS_TTL = 30, NEWS_MAX = 12, hmM = (t) => Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3, 5));
const newsCache = Object.fromEntries(Object.entries((prevDay && prevDay.newsCache) || {}).filter(([, v]) => v && Array.isArray(v.items) && v.got && hmM(hm) - hmM(v.got) >= 0 && hmM(hm) - hmM(v.got) < NEWS_TTL));
let newsReq = 0;
// 캐시 = 오늘 기사 최대 5건(제목·주소) · 고르기 = 제목에 그 종목 이름(테마 = 대장 뉴스 중 테마 오른 종목 이름 하나라도)
const newsFor = async (code) => { if (!code) return null; if (newsCache[code]) return newsCache[code].items; if (newsReq >= NEWS_MAX) return null; newsReq++; try { const items = newsItemsOf(await get(`https://m.stock.naver.com/api/news/stock/${code}?pageSize=10&page=1`, { tries: 2 }), date); newsCache[code] = { got: hm, items }; await sleep(120); return items; } catch (e) { errors.push(`뉴스 ${code}: ${e.message || e}`); return null; } };
const used = new Set();
for (const p of r.picks.slice(0, 20)) { used.add(p.code); const n = newsPick(await newsFor(p.code), [p.name], p.theme); if (n) p.news = n; }
for (const t of r.topThemes || []) if (t.leader) { used.add(t.leader.code); const n = newsPick(await newsFor(t.leader.code), [t.leader.name, ...(t.risers || []).map((x) => x.name)], t.name); if (n) t.news = { ...n, of: t.leader.name }; }
// 9.29-187 B10: 코스피·코스닥 장중 투자자별 합계(억원 · m.stock.naver.com/api/index/{KOSPI|KOSDAQ}/trend 실측 2026-11-30 12:37 KOSPI 개인 -12,836 · 외국인 +11,895 · 기관 -4,064)
const mktFlow = {};
for (const [k, c] of [["kospi", "KOSPI"], ["kosdaq", "KOSDAQ"]]) { try { const f = indexFlowOf(await get(`https://m.stock.naver.com/api/index/${c}/trend`, { tries: 2 }), date); if (f) mktFlow[k] = f; } catch (e) { errors.push(`지수 수급 ${c}: ${e.message || e}`); } }
// 9.29-187 B9: 같은 날 직전 회차보다 새로 들어온 후보 = isNew · 빠진 후보 이름(최대 10)
const prevRun = prevDay && prevDay.last && Array.isArray(prevDay.last.picks) ? prevDay.last : null;
const prevCodes = prevRun ? new Set(prevRun.picks.map((p) => p.code)) : null;
if (prevCodes) for (const p of r.picks) if (!prevCodes.has(p.code)) p.isNew = true;
const nowCodes = new Set(r.picks.map((p) => p.code)), dropped = prevRun ? prevRun.picks.filter((p) => !nowCodes.has(p.code)).slice(0, 10).map((p) => p.name) : [];
// 9.29-187 13·15: 주도 테마 순위 변화(직전 같은 날 회차) · 며칠째(최근 거래일 주도 테마 5 연속 · 2일↑만) · 오늘 처음 1위 된 시각(회차 기록 파일)
const prevTop = prevDay && Array.isArray(prevDay.runs) && prevDay.runs.length ? prevDay.runs[prevDay.runs.length - 1].top5 : null;
const newsKeep = Object.fromEntries(Object.entries(newsCache).filter(([c]) => used.has(c)));
const tRec = themesRecOf(tPrev, { date, at: hm, slot, scanned: r.scanned, picks: r.picks, topThemes: r.topThemes || [], newsCache: newsKeep, starOn });
(r.topThemes || []).forEach((t, i) => { t.move = rankMove(t.name, i, prevTop); const d = streakOf(tRec, t.name, date, prevBiz); if (d >= 2) t.days = d; if (i === 0 && tRec.days[date] && tRec.days[date].top1[t.name]) t.top1At = tRec.days[date].top1[t.name]; });

const out = { app: "jangjeon-cockpit", kind: "picks", v: 1, date, slot, at: hm, ...r, mktFlow, dropped, scorecard: sc0, newsReq, pool: { top: top100.length, interest: pool.size - top100.length }, requests, errors: errors.slice(0, 30), note: "후보 표시 도구 · 자동 주문 0 · 투자 권유 아님 · 호가 10단계(R5) 1억 미만 = 탈락 · 못 받은 종목 = 보류", updatedAt: Date.now() };

// 성과 기록: 같은 날·같은 회차는 그 줄만 바꿈 · 지난 줄에 다음 거래일 값 붙임(그 종목 일봉 다시 받음 · 최대 40종목)
// 9.29-183 디렉터 「5분마다」: 장중 수시(5분마다) 결과는 picks.json 만 바꿈 · 성과 기록(picks-log)은 15:20·19:30 만(수시 줄이 하루 70여 줄 쌓여 400줄 한도로 옛 기록을 밀어내지 않게)
const isLive = String(slot).startsWith("수시");
const row = { date, slot, at: hm, picks: r.picks.slice(0, 20).map((p) => ({ code: p.code, name: p.name, score: p.score, role: p.role, theme: p.theme, flags: p.flags, nature: p.nature, close: p.close, ...(slot === "19:30" && p.nxtPrice > 0 ? { base: p.nxtPrice } : {}) })) }; // 9.29-185 경미 + 게이트 r1 3: 19:30 줄만 base = 그 회차 NXT 가격 · 15:20 줄은 base 없음 → fillNext 가 그날 정규장 종가(옛 줄과 같은 기준)를 씀
if (!isLive) log.rows = log.rows.filter((x) => !(x.date === date && x.slot === slot)).concat([row]).slice(-400);
// 9.29-185 중대2·경미: 확정(final) 안 된 줄만 · 40일 넘은 줄은 건너뜀 표시(한도 40종목을 영영 못 채우는 옛 줄이 차지하지 않게)
const old40 = addDays(date, -40);
if (!isLive) for (const x of log.rows) if (x.date < old40) for (const p of x.picks || []) if (!(p.next && p.next.final) && !p.nextSkip) p.nextSkip = "40일 넘음";
const need = isLive ? [] : [...new Set(log.rows.filter((x) => x.date < date && x.date >= old40).flatMap((x) => x.picks.filter((p) => !(p.next && p.next.final) && !p.nextSkip).map((p) => p.code)))].slice(0, 40);
const barsByCode = Object.fromEntries(stocks.map((s) => [s.code, s.bars]));
for (const c of need) { if (barsByCode[c]) continue; try { const b = parseSise(await get(`https://api.finance.naver.com/siseJson.naver?symbol=${c}&requestType=1&startTime=${d8(addDays(date, -45))}&endTime=${d8(date)}&timeframe=day`, { json: false })); let reg = null; try { reg = (await trendOf(c)).reg; } catch (e) { errors.push(`성과 정규장 종가 ${c}: ${e.message || e}`); } if (reg) barsByCode[c] = regularizeBars(b, reg); } catch (e) { errors.push(`성과 일봉 ${c}: ${e.message || e}`); } await sleep(120); } // 정규장 종가 못 받은 종목 = 이번엔 안 채움(다음 회차에 다시)
const filled = isLive ? 0 : fillNext(log.rows, barsByCode, { runDate: date }); log.updatedAt = Date.now();
if (!isLive) out.scorecard = scorecardOf(log.rows); // 게이트 188 r1 참고: 성적표는 이번 회차 성과 채움 뒤 값으로(★ 켬/끔 판정은 그날 고정값 sc0 그대로)
// 9.29-189 테마 맞힌 비율: 15:20 회차 주도 테마 위 5 를 날짜별로 쌓음(같은 날 = 덮어씀 · 60일) · 검색기 위 3 · ④(leaders-ab pick.a) ↔ 그날 마감 정답(날짜 파일 close.themes 구성 10↑ 위 10) · 오늘(정답 확정 전)은 뺌 · 정답 늦게 오면 다음 회차에 들어감
// 9.29-190 새 기준(그림자) 주도 테마: 화면 순위는 그대로 · 기록만(out.shadowThemes · 15:20 = 날짜별 기록 shadow·values) · 열기 = 지난 15:20 기록 대비(오늘 뺌)
const t1520prev = readJson("auto/observe/picks-themes-1520.json");
const top30 = new Set(top100.slice(0, 30).map((s) => s.code));
const shPrior = board && Array.isArray(board.themes) ? Object.fromEntries(board.themes.map((t) => [t.name, streakOf(tRec, t.name, date, prevBiz) - 1])) : null; // 9.29-191 며칠째: 앞 거래일 연속(오늘 뺌)
out.shadowThemes = r.themeSrc === "네이버 테마 구성 전체" ? shadowThemesOf({ board, details: tDetail, top30, hist: t1520prev, date, hm, newsCache, prior: shPrior }) : null; // 상세 못 받은 날(예전 방식) = 새 기준 없음
const t1520 = slot === "15:20" ? themes1520Of(t1520prev, { date, top: r.topThemes || [], shadow: out.shadowThemes || [], values: board && Array.isArray(board.themes) ? Object.fromEntries(board.themes.filter((t) => t.valueEok > 0).map((t) => [t.name, t.valueEok])) : null, at: hm }) : t1520prev;
const closeByDate = {}; for (const d of (t1520 && Array.isArray(t1520.days) ? t1520.days : [])) if (d && d.date < date) { const j = readJson(`auto/${d.date}.json`); if (j && j.close && Array.isArray(j.close.themes)) closeByDate[d.date] = j.close.themes; }
const abHist = readJson("auto/observe/leaders-ab.json");
out.themeHit = themeHitScore({ pickerHist: t1520, abHist, closeByDate, aliases: cfg.aliases || {}, before: date });
/* 9.29-192 ④ 칸 이름 옆 「맞힘 NN%」: A·B·D = leaders-ab 마지막 회차 · C = 15:20 새 기준 · 정답 = 같은 날짜 파일 close.themes(검색기 기록 없는 날도 읽음) · 오늘 뺌 */
for (const r of (abHist && Array.isArray(abHist.rows) ? abHist.rows : []).slice(-40)) if (r && r.date && r.date < date && !closeByDate[r.date]) { const j = readJson(`auto/${r.date}.json`); if (j && j.close && Array.isArray(j.close.themes)) closeByDate[r.date] = j.close.themes; }
const cal20 = []; for (let x = date, k = 0; k < 20; k++) { x = prevBiz(x); cal20.push(x); } /* 9.29-192 r1 최근 20거래일 달력(오늘 뺌 · 모든 칸 같은 창) */
/* 9.29-194 4절 ④ 채점 15:20 기준: A·B·D = 그날 15:20 회차(없으면 그 앞 가장 가까운 회차) · 원천 = leaders-ab 줄 p1520(194부터 마감 채점이 남김) → 없으면 날짜 파일 abRuns(11-16부터 실측 있음) · 둘 다 없는 날 = 안 셈 */
const runsBy = {}; for (const d of cal20) { const j = readJson(`auto/${d}.json`); if (j && Array.isArray(j.abRuns) && j.abRuns.length) runsBy[d] = j.abRuns; if (j && j.close && Array.isArray(j.close.themes) && !closeByDate[d]) closeByDate[d] = j.close.themes; }
out.themeHit.cols = colHitOf({ abHist, pickerHist: t1520, closeByDate, aliases: cfg.aliases || {}, before: date, days: cal20, at: "15:20", runsBy });
out.themeHit.colsLast = colHitOf({ abHist, pickerHist: t1520, closeByDate, aliases: cfg.aliases || {}, before: date, days: cal20 }); /* 비교용(옛 = 그날 마지막 회차 · 화면 안 씀) */
out.themeHit.colsAt = Object.fromEntries(CK.HIT_AT.map((at) => { const x = colHitOf({ abHist, pickerHist: null, closeByDate, aliases: cfg.aliases || {}, before: date, days: cal20, at, runsBy }); return [at, { a: x.a, b: x.b, d: x.d }]; })); /* 198: 10:00·13:00·14:30 회차 테마의 마감 맞힘(자세히 안 · C 는 그 시각 기록 없음) */
out.themeHit.use = tuScore({ runsBy, abHist, closeByDate, truthOf: themeTruthOf, runAt: runAtOf, aliases: cfg.aliases || {}, before: date, days: cal20 }); /* 9.29-197 2·3절 둘 다/한 칸만·버틴 시간별 맞힘(15:20 회차 · 같은 날 같은 테마 1번 · 최근 20거래일 · 새 요청 0) */
/* 209 디렉터 객관식 「R3 합산 메인」: 15:20 회차(leaders-ab p1520 → 없으면 날짜 파일 abRuns) A·B·D + 15:20 기록 C·검색기 기존 → R1~R5 · 칸 혼자 · 검색기 기존을 날마다 같은 정답(마감 상위 10)으로 채점 · 「고른 3테마 그날 평균 등락」(close.themes rate) · 기존 필드 무변(새 필드 main3 · 새 파일 main3-shadow.json) · 오늘 뺌 */
let m3File = null;
{ const m3Prev = prevBiz(cal20[cal20.length - 1]); if (m3Prev && !closeByDate[m3Prev]) { const j = readJson(`auto/${m3Prev}.json`); if (j && j.close && Array.isArray(j.close.themes)) closeByDate[m3Prev] = j.close.themes; } /* 맨 앞 날의 R5 가점(전 거래일 정답)도 같은 셈 */
  const m3Old = readJson("auto/observe/main3-shadow.json"), m3OldBy = new Map(((m3Old && Array.isArray(m3Old.days)) ? m3Old.days : []).filter((x) => x && x.date).map((x) => [x.date, x]));
  const m3Rows = m3DaysOf({ days: cal20, abHist, runsBy, pickerHist: t1520, closeByDate, aliases: cfg.aliases || {}, prevOf: prevBiz, before: date });
  for (const r of m3Rows) { const o = m3OldBy.get(r.date); if (o && o.close3) m3Fill(r, o.close3, closeByDate[r.date] || null, m3Canon(cfg.aliases || {})); } /* 게이트 209 1차 ①: 지난 마감 회차가 받은 값으로 100위 밖 빈 칸 채움 · 211: 그 날 정답 close.themes 확정 뒤 = close3 각 칸 정답 값으로 바꿈(100위 밖만 19:30 유지 · 칸별 출처) */
  /* 게이트 209 1차 ①: 마감 회차(19:30)에 오늘 R3(15:20 회차 · live.json abRuns + 15:20 기록 C) 3테마의 종가 테마 평균 등락 = 이번 회차가 이미 받은 네이버 테마 목록(3쪽 · close.themes 1쪽과 같은 changeRate · 요청 새로 0) · 목록에 없으면 null(지어낸 값 0) */
  let m3Today = null;
  if (slot === "19:30") { const tr = lv && lv.date === date && Array.isArray(lv.abRuns) && lv.abRuns.length ? lv.abRuns : null; m3Today = m3DaysOf({ days: [date], abHist, runsBy: tr ? { [date]: tr } : {}, pickerHist: t1520, closeByDate: {}, aliases: cfg.aliases || {} })[0] || null;
    if (m3Today && tList.length) { const cn = m3Canon(cfg.aliases || {}), by = new Map(); for (const t of tList) if (typeof t.rate === "number" && isFinite(t.rate) && !by.has(cn(t.name))) by.set(cn(t.name), t.rate); const nm3 = m3Today.picks.R3; m3Fill(m3Today, { names: nm3, rates: nm3.map((nm) => (by.has(nm) ? by.get(nm) : null)), at: hm, src: "네이버 테마 목록 " + tPages.length + "쪽 " + tList.length + "개" }); } }
  out.main3 = { rule: "R3 무게 순위 합(C 1.5 · A 1.2 · B 1.0 · D 0.6) · 시험 중", at: "15:20", sum: m3Sum(m3Rows), log: m3Log(m3Rows, 20), ...(m3Today ? { today: m3Today.close3 } : {}) };
  if (!isLive) m3File = m3Merge(m3Old, m3Today ? m3Rows.concat([m3Today]) : m3Rows);
  /* 234-8 [4128] 메인 TOP3 를 A칸·B칸 중 어느 쪽으로: 최근 20거래일 맞힘 누적(양쪽 채점 15일↑ · 10%p↑ 차이 · 3거래일 연속일 때만 바꿈 · 처음 = A) · 입력 = main3-shadow 지난 줄 + 이번에 셈한 줄(같은 날 = 새 줄) · 어제까지만 · 새 요청 0 · 새 키 mainAB 만(기존 키·선정 무변) · 실패 = A */
  try {
    const mr = new Map([...m3OldBy, ...m3Rows.map((x) => [x.date, x])].filter(([d, x]) => d < date && x)), { days: abDays, ...ab } = maCol({ rows: [...mr.values()], last: prevBiz(date), prevOf: prevBiz, seed: m3Old && m3Old.abDays });
    out.mainAB = ab; if (m3File) m3File.abDays = abDays; /* 날짜별 판정(오래된 줄이 잘려도 이어짐) */
  } catch (e) { out.mainAB = { v: 1, col: "a", none: "계산 실패: " + (e.message || e) }; } }
/* 9.29-197 3절 C 칸 버틴 시간: 회차 기록(picks-themes 오늘 runs)에 C 위 3 이름(c3)을 남겨 다음 회차가 셈 · 19:30 은 15:20 뒤 빈 구간이라 안 씀 */
{ const day = tRec.days[date], me = day && Array.isArray(day.runs) ? day.runs.find((x) => x.at === hm) : null;
  for (const t of (out.shadowThemes || []).slice(0, 3)) { const g = tList.find((x) => x.name === t.name); if (!g) continue; if (typeof g.rate === "number") t.rate = g.rate; t.mates = (tDetail[g.no] || []).filter((x) => x.code !== (t.lead && t.lead.code) && typeof x.rate === "number").sort((a, b) => b.rate - a.rate).slice(0, 2).map((x) => ({ name: x.name, rate: x.rate, valueEok: x.value })); } /* 198 C 칸도 같은 줄 모양(테마 평균 · 종목 2개 · 이미 받은 값) */
  if (me && Array.isArray(out.shadowThemes)) { me.c3 = out.shadowThemes.slice(0, 3).map((t) => t && t.name).filter(Boolean); const rs = day.runs.map((x) => (Array.isArray(x.c3) ? { at: x.at, c: x.c3, cx: [] } : { at: x.at })); if (slot !== "19:30") for (const t of out.shadowThemes.slice(0, 3)) { const h = t && t.name ? tuHeld(rs, "c", { name: t.name }, { first: TU.FIRST_C, upto: hm }) : null; if (h) t.held = { since: h.since, cut: h.cut }; } } }

// ===== 9.29-193 검색기 B(내 조건) · ④ 겹침 · 수익률 추적(검색기 A·B · ④ 대장) — 근거 work/도구/193/지시.md · 백테스트_방법.md =====
const req0 = requests, t0b = Date.now(), isHol = holOf(hol);
const noOf = new Map(tList.map((t) => [t.name, t.no]));
const codesOf = (name, no) => { const n = no ?? noOf.get(name); if (n !== undefined && Array.isArray(tDetail[n]) && tDetail[n].length) return tDetail[n].map((x) => x.code); const m = ((map && map.themes) || []).find((t) => t.name === name); return m && Array.isArray(m.codes) ? m.codes : []; };
// ④ 칸 테마(A = live.json themes 위 3 · B = rankB.themesB 위 3 · C = 새 기준 위 3) · 구성 = 네이버 테마 구성표(+ 그 칸이 보여 준 종목)
const lvOkDay = !!(lv && lv.date === date);
const col4 = {
  A: lvOkDay ? (lv.themes || []).slice(0, 3).filter((t) => t && t.name).map((t) => ({ name: t.name, codes: new Set([...codesOf(t.name, t.no), ...(t.slots || []).map((x) => x && x.code).filter(Boolean)]), lead: t.lead && t.lead.code ? { code: t.lead.code, name: t.lead.name } : null })) : [],
  B: lvOkDay && lv.rankB && Array.isArray(lv.rankB.themesB) ? lv.rankB.themesB.slice(0, 3).filter((t) => t && t.name).map((t) => { const by = new Map((lv.rankB.top || []).filter((x) => x && x.code).map((x) => [x.code, x])), ss = (t.codes || []).map((c) => by.get(c)).filter(Boolean).sort((a, b) => (b.rate ?? -1e9) - (a.rate ?? -1e9) || (b.value || 0) - (a.value || 0)); return { name: t.name, codes: new Set([...codesOf(t.name, t.no), ...(t.codes || [])]), lead: ss[0] ? { code: ss[0].code, name: ss[0].name } : null }; }) : [], // B 대장 = 앱 rankBRows 와 같은 차례(겹친 종목 등락률 큰 순 → 거래대금)
  C: (out.shadowThemes || []).slice(0, 3).filter((t) => t && t.name).map((t) => ({ name: t.name, codes: new Set(codesOf(t.name)), lead: t.lead && t.lead.code ? { code: t.lead.code, name: t.lead.name } : null })),
};
const colD = lvOkDay && lv.rankC && Array.isArray(lv.rankC.themesC) ? lv.rankC.themesC.slice(0, 3).filter((t) => t && t.name && t.lead && t.lead.code).map((t) => ({ name: t.name, lead: { code: t.lead.code, name: t.lead.name } })) : [];
const ov4Of = (code) => ["A", "B", "C"].filter((k) => col4[k].some((t) => t.codes.has(code)));
for (const p of r.picks) { const o = ov4Of(p.code); if (o.length) p.ov4 = o; }
if (slot === "15:20") for (const p of r.picks.slice(0, 20)) { const st = stocks.find((x) => x.code === p.code), L = st && st.obL; if (L) { p.lock = L.upper === true; const pr = p.price ?? p.close ?? (st.live && st.bars.length ? st.bars[st.bars.length - 1][4] : null); if (L.bidQ >= 0 && pr > 0) p.bidEok = Math.round((L.bidQ * pr) / 1e7) / 10; } } // 194 2절: 15:20 상한가 잠김 = 「체결 어려움」 꼬리표
// 9.29-197 1절 혼자 급등: 같은 테마(네이버 구성표 + 관심 테마)에 같이 +10%↑ 오른 종목이 없으면 「혼자」 · 등락률 = 네이버 오른 종목 순위 1쪽씩(코스피·코스닥 · 새 요청 2) + 이미 받은 값 · 순위·선정·★ 무변(표시·채점만)
const r15a = slot === "19:30" ? readJson("auto/observe/track-picks.json", { rows: [] }).rows.find((x) => x && x.date === date) : null; // 19:30 = 15:20 판정 그대로(있으면)
let aloneFull = true, aloneReq = 0; const aloneRates = new Map();
for (const [c, s] of top) if (typeof s.rate === "number" && String(s.tradedAt || "").slice(0, 10) === date) aloneRates.set(c, { name: s.name, rate: s.rate });
for (const xs of Object.values(tDetail)) for (const x of xs) if (typeof x.rate === "number" && !aloneRates.has(x.code)) aloneRates.set(x.code, { name: x.name, rate: x.rate });
for (const m of ["KOSPI", "KOSDAQ"]) { try { const u = tuUpList(await get(`https://m.stock.naver.com/api/stocks/up/${m}?page=1&pageSize=100`, { tries: 2 }), date); aloneReq++; for (const x of u.xs) aloneRates.set(x.code, { name: x.name, rate: x.rate }); if (!u.full) aloneFull = false; } catch (e) { aloneReq++; aloneFull = false; errors.push(`오른 종목 순위 ${m}: ${e.message || e}`); } }
const aloneThemes = tuThemesOf([...((map && map.themes) || []), ...Object.entries(cfg.themes || {}).map(([name, ns]) => ({ name, codes: ns.map((n) => byName.get(n) || codeCache[n]).filter(Boolean) }))]), aloneMapOk = tuMapOk(map0, date);
const aloneOf = (code) => { const old = r15a ? [...(r15a.A || []), ...(r15a.B || [])].find((x) => x.code === code && x.aloneRes) : null; return old ? old.aloneRes : tuAlone({ code, themesOf: aloneThemes, rates: aloneRates, full: aloneFull, mapOk: aloneMapOk }); };
for (const p of r.picks) p.alone = aloneOf(p.code);
// 검색기 B 판정: 15:20 회차 · 14:30 이후 수시 회차(표시만) · 19:30 = 15:20 판정 그대로(장 끝난 호가판은 비어 뒤집힘 · 185 와 같은 까닭)
// 9.29-198 점검표: A·B 같이 고른 테마(오늘 live.json · 30분 안) · 한 칸이 비거나 낡으면 null = 모름
const lvFresh = lvOkDay && typeof lv.at === "string" && Math.abs(hmM(hm) - hmM(lv.at)) <= CK.STALE;
const bothG = lvFresh ? tuGrade(lv.themes, lv.rankB && lv.rankB.themesB) : null;
const both4 = bothG && bothG.a.length && bothG.b.length ? col4.A.filter((t, i) => bothG.a[i] === "both").map((t) => { const me = lv.themes.find((x) => x && x.name === t.name), bs = lv.rankB.themesB.filter((x) => x && tuSame(x, me)).map((x) => x.name); return { name: t.name, codes: new Set([...t.codes, ...col4.B.filter((b) => bs.includes(b.name)).flatMap((b) => [...b.codes])]) }; }) : null;
const trk = readJson("auto/observe/track-picks.json", { app: "jangjeon-cockpit", kind: "track-picks", v: 1, rows: [] });
const tl4 = readJson("auto/observe/track-lead4.json", { app: "jangjeon-cockpit", kind: "track-lead4", v: 1, rows: [] });
const bOn = slot === "15:20" || (isLiveSlot && hm >= PB.FROM_HM);
const stockBy = new Map(stocks.map((s) => [s.code, s]));
const leadT = []; for (const t of (r.topThemes || []).slice(0, PICK.THEME_TOP)) leadT.push({ name: t.name, src: "검색기", codes: new Set(codesOf(t.name, t.no)) });
for (const t of (out.shadowThemes || []).slice(0, PICK.THEME_TOP)) if (!leadT.some((x) => x.name === t.name)) leadT.push({ name: t.name, src: "C 종합", codes: new Set(codesOf(t.name)) });
let bReq = 0;
// 9.29-194 2절 호가 확인 3번: 이 회차가 칸(15:00·15:05·15:20 = 실제 도는 회차)에 들면 받은 호가를 날짜별로 남김(새 요청 0) · 3절 신호등(15:20 기준 · B 판정 회차만 · 지수 일봉 2요청)
const ob3F = readJson("auto/observe/track-ob3.json", null), ob3B = ob3Bucket(slot, hm); let ob3File = ob3F, ob3Day = ob3F && ob3F.days ? ob3F.days[date] || null : null, ob3Put1 = false;
const hmN = (t) => (typeof t === "string" && /^\d\d:\d\d/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);
async function lightNow() {
  const ix = {};
  for (const [k, sym] of [["kospi", "KOSPI"], ["kosdaq", "KOSDAQ"]]) {
    try { const bars = parseSise(await get(`https://api.finance.naver.com/siseJson.naver?symbol=${sym}&requestType=1&startTime=${d8(addDays(date, -130))}&endTime=${d8(date)}&timeframe=day`, { json: false, tries: 2 })); bReq++; const now = lvOkDay && lv[k] && lv[k].close > 0 ? lv[k].close : null; ix[k] = ma60Of(bars, date, now); } catch (e) { errors.push(`신호등 지수 ${sym}: ${e.message || e}`); ix[k] = null; }
  }
  // 비차익 = live.json program.nonArb(그 회차 누적 · 억) · 외국인 선물 = live.json intraRuns 중 15:20(지금 시각이 더 이르면 지금) 이하 가장 늦은 회차 f(없으면 intra.fut.foreign) · live.json 이 오늘 아니거나 30분 넘게 묵었으면 모름
  const lvAt = lvOkDay ? lv.at || null : null, fresh = !!lvAt && hmN(lvAt) !== null && Math.abs(hmN(hm) - hmN(lvAt)) <= 30;
  const cut = hm < "15:20" ? hm : "15:20", run = fresh && Array.isArray(lv.intraRuns) ? lv.intraRuns.filter((x) => x && x.at && x.at <= cut && typeof x.f === "number").pop() : null;
  const nonArb = fresh && lv.program && typeof lv.program.nonArb === "number" ? lv.program.nonArb : null, fut = run ? run.f : fresh && lv.intra && lv.intra.fut && typeof lv.intra.fut.foreign === "number" ? lv.intra.fut.foreign : null;
  const L = lightOf({ kospi: ix.kospi, kosdaq: ix.kosdaq, nonArb, fut });
  return { ...L, at: hm, parts: { kospi: ix.kospi, kosdaq: ix.kosdaq, nonArb: { v: nonArb, at: nonArb === null ? null : lvAt }, fut: { v: fut, at: run ? run.at : fut === null ? null : (lv.intra && lv.intra.at) || lvAt } }, src: fresh ? "live.json " + lvAt : "live.json 없음·묵음(" + (lvAt || "다른 날") + ")" };
}
if (bOn && top100.length) {
  out.light = await lightNow();
  const cands = [], valErr = [];
  for (const s of top100) {
    const st = stockBy.get(s.code), bars = st ? st.bars : [];
    const lt = leadT.find((t) => t.codes.has(s.code));
    const c = { code: s.code, name: s.name, market: s.market, value: s.value === null ? null : Math.round(s.value / 1e8), cap: s.cap, rate: s.rate, price: s.price, theme: lt ? lt.name : null, themeSrc: lt ? lt.src : null, prevValue: prevValueOf(bars, date), streak: streakUp(bars, date), upper: s.upper, bars };
    const tb = bars.find((b) => b[0] === date); if (tb && tb[5] > 0 && tb[2] > 0 && s.value > 0) valErr.push(((tb[5] * (tb[2] + tb[3] + tb[4])) / 3 / s.value - 1) * 100); // 근사(거래량×평균가) ÷ 실제 거래대금 — 같은 날 실측 오차
    cands.push(c);
  }
  // 앞 조건(가장 푼 기준)을 통과한 종목만 1년 일봉·호가를 더 받음(요청 아낌)
  // 9.29-194: 완화 = 1단계(호가)까지만 → 앞 조건 = 원래 값(+15% · 전날 3배) · 「500억 빠진 판」(그림자) 때문에 거래대금 500억은 앞 조건에서 뺌(그림자 = 기록·채점만)
  const looseS = (c) => c.cap >= PB.CAP_MIN && c.theme && c.rate >= PB.BASE.rate && c.streak !== null && c.streak <= PB.STREAK_MAX && c.prevValue > 0 && c.value >= PB.BASE.mult * c.prevValue;
  const loose = (c) => looseS(c) && c.value >= PB.VALUE_MIN;
  for (const c of cands.filter(looseS)) {
    try { const y = parseSise(await get(`https://api.finance.naver.com/siseJson.naver?symbol=${c.code}&requestType=1&startTime=${d8(addDays(date, -PB.HIST_DAYS))}&endTime=${d8(date)}&timeframe=day`, { json: false })); bReq++; const have = new Map(c.bars.map((b) => [b[0], b])); c.bars = y.map((b) => have.get(b[0]) || b).concat(c.bars.filter((b) => !y.some((x) => x[0] === b[0]))).sort((a, b) => (a[0] < b[0] ? -1 : 1)); } catch (e) { errors.push(`B 1년 일봉 ${c.name}: ${e.message || e}`); } // 최근 140일 = 정규장 종가로 바꾼 값 그대로 · 그 앞 = 일봉(NXT 포함 종가)
    c.res = resistanceOf(c.bars, date, c.price);
    if (c.res && (c.res.newHigh || c.res.dist >= PB.BASE.res)) { // 194: 저항 완화 삭제 → 10%
      const st = stockBy.get(c.code); let L = st && st.obL ? st.obL : null;
      if (!L && slot !== "19:30") { try { L = obLevelsOf(await get(`https://stock.naver.com/api/stockSecurity/items/v2/domestic/${c.code}/order-book?depth=10`, { tries: 2 })); bReq++; if (L) L.at = hm; } catch (e) { errors.push(`B 호가 ${c.name}: ${e.message || e}`); } await sleep(120); }
      c.ob = L;
    }
    await sleep(120);
  }
  const B = pickB(cands), S = pickB(cands, { over: { value: 0 } }); // 194: S = 500억 빠진 판(같은 규칙 · 같은 단계 · 거래대금 500억만 뺌)
  if (ob3B) { const obs = {}; for (const p of r.picks.slice(0, 20)) { const st = stockBy.get(p.code), x = ob3Rec(st && st.obL); if (x) obs[p.code] = x; } for (const c of cands.filter(looseS)) { const x = ob3Rec(c.ob); if (x) obs[c.code] = x; }
    const pr = ob3Put(ob3F, { date, bucket: ob3B, at: hm, obs }); ob3File = pr.file; ob3Put1 = pr.put; ob3Day = ob3File.days[date] || null; }
  const picksB = [];
  for (const { c, why } of B.picks) {
    let news = null; const nc = newsCache[c.code]; if (nc) news = newsPick(nc.items, [c.name], c.theme); else if (bReq < 30) { try { const items = newsItemsOf(await get(`https://m.stock.naver.com/api/news/stock/${c.code}?pageSize=10&page=1`, { tries: 2 }), date); bReq++; news = newsPick(items, [c.name], c.theme); } catch (e) { errors.push(`B 뉴스 ${c.name}: ${e.message || e}`); } }
    let fin = null; try { fin = finOf(await get(`https://m.stock.naver.com/api/stock/${c.code}/finance/annual`, { tries: 2 })); bReq++; } catch (e) { errors.push(`B 재무 ${c.name}: ${e.message || e}`); }
    const st = stockBy.get(c.code); let fEst = st && st.fEst ? st.fEst : null;
    if (!fEst && slot !== "19:30") { try { const j = await get(`https://stock.naver.com/api/stockSecurity/items/v2/domestic/${c.code}/broker-trades`, { tries: 2 }); bReq++; const fe = j && j.tradingDateKst === date && j.foreignEstimate ? num(j.foreignEstimate.netVolume) : null; if (fe !== null) fEst = { net: fe, at: hm }; } catch (e) {} }
    const bo = bonusOf({ ...c, aligned: alignedOf(c.bars, date), kki: kkiOf(c.bars, date), news, fin, fEst, kiwoom: false });
    const o = c.ob, o3 = ob3Day ? ob3Of(ob3Day, c.code) : null;
    picksB.push({ lock: o ? o.upper === true : null, bidEok: o && o.bidQ >= 0 && c.price > 0 ? Math.round((o.bidQ * c.price) / 1e7) / 10 : null, ob3: o3, // 194 2절: 15:20 상한가 잠김(매도잔량 0) · 매수잔량(억) · 호가 3번
 code: c.code, name: c.name, market: c.market, theme: c.theme, themeSrc: c.themeSrc, rate: c.rate, valueEok: c.value, cap: c.cap, price: c.price, mult: c.prevValue > 0 ? Math.round((c.value / c.prevValue) * 10) / 10 : null, streak: c.streak, upper: c.upper === true || !!(o && o.upper),
      res: c.res ? { dist: c.res.dist, newHigh: c.res.newHigh, year: c.res.year || false, res: c.res.res || null } : null, ob: o ? { min: Math.min(...o.bids), ratio: o.askQ > 0 ? Math.round((o.bidQ / o.askQ) * 10) / 10 : null, upper: o.upper, at: o.at || null } : null,
      bonus: bo.score, bonusItems: bo.items, why, news: news ? { title: news.title, url: news.url, office: news.office, at: news.at } : null, relax: B.step, ov4: ov4Of(c.code), alone: aloneOf(c.code) });
    await sleep(120);
  }
  picksB.sort((a, b) => b.bonus - a.bonus || (b.valueEok || 0) - (a.valueEok || 0));
  const ve = valErr.slice().sort((a, b) => a - b);
  const bCodes = new Set(picksB.map((p) => p.code));
  const picksS = S.picks.map(({ c }) => ({ code: c.code, name: c.name, market: c.market, theme: c.theme, rate: c.rate, valueEok: c.value, price: c.price, streak: c.streak, relax: S.step, inB: bCodes.has(c.code), lock: c.ob ? c.ob.upper === true : null, bidEok: c.ob && c.ob.bidQ >= 0 && c.price > 0 ? Math.round((c.ob.bidQ * c.price) / 1e7) / 10 : null, ob3: ob3Day ? ob3Of(ob3Day, c.code) : null, ov4: ov4Of(c.code), alone: aloneOf(c.code) }));
  out.pickB = { on: true, at: hm, slot, step: B.step, label: B.label, picks: picksB, shadow: { label: S.label, step: S.step, n: picksS.length, picks: picksS, note: "500억 빠진 판 = 같은 규칙에서 거래대금 500억만 뺀 그림자 · 기록·채점만(화면 순위 = 검색기 B)" }, stat: { ...B.stat, valErr: ve.length ? { n: ve.length, med: Math.round(ve[Math.floor(ve.length / 2)] * 10) / 10 } : null },
    rules: "필수 9 = 거래대금 상위 · 500억↑ · 주도 테마(검색기 위 5·C 종합 위 5) · +15%↑ · 전날 3배↑ · 위 저항 10%↑(신고가 통과) · 시총 1천억↑ · 매수 1~5호가 각 1억↑+잔량 2배↑ · 연속 상승 2일까지 · 완화 = 1단계(호가 5천만·1.5배)까지만 · 그래도 0 = 오늘 없음", prevNote: "전날 거래대금 = 거래량×평균가 근사 · 그 시각 누적 값 그대로(시간 보정 없음)", leadThemes: leadT.map((t) => t.name), loose: cands.filter(loose).length, looseS: cands.filter(looseS).length };
} else if (slot === "19:30") {
  const r15 = trk.rows.find((x) => x.date === date); out.pickB = r15 && r15.bRes ? { ...r15.bRes, src: "15:20 판정 그대로" } : { on: false, note: "오늘 15:20 판정 기록 없음" }; if (r15 && r15.lightRes) out.light = { ...r15.lightRes, src: "15:20 그대로" }; // 194: 신호등도 15:20 값
} else out.pickB = { on: false, note: PB.FROM_HM + "부터 판정(장 후반 매수 기준)" };
// 기록(15:20 만 · 고른 날 종가 기준 · A = 위 20 · B = 전부) + ④ 대장(15:20 · 19:30 은 마감 확정 live.final 이면 덮음)
const lightK = out.light && out.light.k ? out.light.k : null;
const obOf = (p) => { if (typeof p.lock === "boolean") return { lock: p.lock, bidEok: p.bidEok ?? null }; const st = stockBy.get(p.code), L = st && st.obL, pr = p.price ?? p.close ?? null; return L ? { lock: L.upper === true, bidEok: L.bidQ >= 0 && pr > 0 ? Math.round((L.bidQ * pr) / 1e7) / 10 : null } : { lock: null, bidEok: null }; }; // 194 2절: 15:20 호가(매도잔량 0 = 상한가 잠김) · 못 받은 종목 = 모름(null)
const chkOn = slot === "15:20" || (isLiveSlot && hm >= CK.FROM), rowOld = trk.rows.find((x) => x.date === date) || null;
const chkFix = (code) => { const o = rowOld ? [...(rowOld.A || []), ...(rowOld.B || []), ...(rowOld.S || [])].find((x) => x.code === code && x.chkRes) : null; return o ? o.chkRes : null; }; // 15:20 판정 고정(다시 돌아도·19:30 도 그대로)
const chkFor = (p) => { if (isLiveSlot && hm >= "15:20" && rowOld) return chkFix(p.code); /* 201: 15:20 판정이 남은 뒤의 수시 회차는 화면 점검을 바꾸지 않음(15:20 때 없던 종목 = 모름) */ if (slot === "15:20" || slot === "19:30") { const f = chkFix(p.code); if (f) return f; } if (!chkOn) return null; const st = stockBy.get(p.code), L = st && st.obL; return chkOf({ light: out.light, code: p.code, both: both4, alone: p.alone, lock: lockOf(L ? L.upper === true : typeof p.lock === "boolean" ? p.lock : null, p.rate), at: slot === "15:20" ? "15:20" : hm }); };
for (const p of [...r.picks, ...((out.pickB && out.pickB.picks) || []), ...((out.pickB && out.pickB.shadow && out.pickB.shadow.picks) || [])]) { const c = chkFor(p); if (c) p.chk = c; }
const itemOf = (p, extra) => ({ d: date, code: p.code, name: p.name, theme: p.theme || null, p: p.price ?? p.close ?? null, streak: typeof p.streak === "number" ? p.streak : streakUp((stockBy.get(p.code) || {}).bars, date), ov4: Array.isArray(p.ov4) ? p.ov4 : [],
  ...obOf(p), light: lightK, ob3: ob3Day ? ob3Of(ob3Day, p.code).k : null, ...(p.alone ? { alone: p.alone.k, aloneRes: p.alone } : {}), ...(p.chk ? { chk: chkBrief(p.chk), chkRes: p.chk } : {}), ...extra }); // 194: 신호등·호가 3번(유지/아님/모름) // 193 r3: 15:20 회차 = 겹침 잼(빈 배열 = 안 겹침) · 칸 없음 = 모름
if (slot === "15:20") {
  const bp = out.pickB && out.pickB.on ? out.pickB : null;
  const row = { date, at: hm, A: r.picks.slice(0, 20).map((p) => itemOf(p, { role: p.role || null, score: p.score })), B: bp ? bp.picks.map((p) => itemOf(p, { relax: p.relax, bonus: p.bonus })) : [], S: bp && bp.shadow ? bp.shadow.picks.map((p) => itemOf(p, { relax: p.relax, inB: p.inB })) : [], bStep: bp ? bp.step : null, bFunnel: bp ? bp.stat.funnel.map((x) => [x.k, x.drop]) : null, bUniverse: bp ? bp.stat.universe : null, bRes: bp, light: lightK, lightRes: out.light || null }; // 194: S = 500억 빠진 판 · light = 신호등
  trk.rows = trk.rows.filter((x) => x.date !== date).concat([row]);
}
const leadRow = (fin) => ({ date, at: hm, fin, ...Object.fromEntries(["A", "B", "C"].map((k) => [k.toLowerCase(), col4[k].filter((t) => t.lead).filter((t, i, xs) => xs.findIndex((y) => y.lead.code === t.lead.code) === i).map((t) => ({ d: date, code: t.lead.code, name: t.lead.name, theme: t.name })) /* 같은 칸에서 대장이 같으면 한 번(먼저 나온 테마) */])) });
// 9.29-198: 15:20 에 고른 그 칸 대장(a15…d15 · 잠김 여부)을 따로 남김(19:30 마감 확정이 덮는 a·b·c 와 별개 · 다시 돌아도 첫 값) · 상한가인데 호가가 없는 대장만 호가 1번 더 받음
const lead15 = {}; let leadReq = 0;
const keep15 = (o) => Object.fromEntries(["a15", "b15", "c15", "d15"].filter((k) => o && Array.isArray(o[k])).map((k) => [k, o[k]]));
const tl4Old = tl4.rows.find((x) => x.date === date) || null;
if (slot === "15:20" && !(tl4Old && Array.isArray(tl4Old.a15))) {
  const lockBy = new Map();
  for (const [k, xs] of [["a15", col4.A], ["b15", col4.B], ["c15", col4.C], ["d15", colD]]) {
    lead15[k] = [];
    for (const t of xs) {
      if (!t.lead || lead15[k].some((x) => x.code === t.lead.code)) continue;
      const c = t.lead.code;
      if (!lockBy.has(c)) {
        const st = stockBy.get(c), q = aloneRates.get(c), L0 = st && st.obL; let up = L0 ? L0.upper === true : null;
        if (up === null && lockOf(null, q && q.rate) === null) { try { leadReq++; const L = obLevelsOf(await get(`https://stock.naver.com/api/stockSecurity/items/v2/domestic/${c}/order-book?depth=10`, { tries: 2 })); if (L) up = L.upper === true; } catch (e) { errors.push(`④ 대장 호가 ${t.lead.name}: ${e.message || e}`); } }
        lockBy.set(c, lockOf(up, q && q.rate));
      }
      lead15[k].push({ d: date, code: c, name: t.lead.name, theme: t.name, lock: lockBy.get(c) });
    }
  }
} else Object.assign(lead15, keep15(tl4Old));
if (slot === "15:20" && (col4.A.length || col4.B.length || col4.C.length)) tl4.rows = tl4.rows.filter((x) => x.date !== date).concat([{ ...leadRow(false), ...lead15 }]);
if (slot === "19:30" && lvOkDay && lv.final && typeof lv.final === "object" && lv.final.hm) tl4.rows = tl4.rows.filter((x) => x.date !== date).concat([{ ...leadRow(true), ...lead15 }]);
// 채점: 15:20·19:30 회차만 · 받아야 할 종목(오래된 것부터 · 상한 40) · 오늘 받은 일봉·성과용 일봉 다시 씀
const allA = () => trk.rows.flatMap((x) => x.A || []), allB = () => trk.rows.flatMap((x) => x.B || []), allS = () => trk.rows.flatMap((x) => x.S || []), allL = () => tl4.rows.flatMap((x) => [...(x.a || []).map((i) => ({ ...i, _c: "a" })), ...(x.b || []).map((i) => ({ ...i, _c: "b" })), ...(x.c || []).map((i) => ({ ...i, _c: "c" }))]);
let trackFilled = 0, trackFetched = 0, trackBf = 0;
if (!isLive) {
  trackBf = backfillA(trk.rows, log.rows, date); // 193 r2: picks-log 15:20 옛 줄 → 검색기 A(창 90일 · 그날 줄 있으면 안 건드림)
  const items = [...allA(), ...allB(), ...allS(), ...tl4.rows.flatMap((x) => [...(x.a || []), ...(x.b || []), ...(x.c || []), ...(x.a15 || []), ...(x.b15 || []), ...(x.c15 || []), ...(x.d15 || [])])];
  for (const c of trackCodes(items, date, isHol)) { if (barsByCode[c]) continue; try { const b = parseSise(await get(`https://api.finance.naver.com/siseJson.naver?symbol=${c}&requestType=1&startTime=${d8(addDays(date, -TRACK.KEEP_DAYS))}&endTime=${d8(date)}&timeframe=day`, { json: false })); let reg = null; try { reg = (await trendOf(c, TRACK.TREND_N)).reg; } catch (e) { errors.push(`추적 정규장 종가 ${c}: ${e.message || e}`); } if (reg) { barsByCode[c] = regularizeBars(b, reg); trackFetched++; } } catch (e) { errors.push(`추적 일봉 ${c}: ${e.message || e}`); } await sleep(120); }
  for (const it of items) if (barsByCode[it.code] && retFill(it, barsByCode[it.code], { runDate: date, isHol })) trackFilled++;
  markSkip(items, date, (c) => !!barsByCode[c]); // 채점 뒤 · 이번에 일봉 있는 종목만
  trk.rows = pruneRows(trk.rows, date, ["A", "B", "S"]); tl4.rows = pruneRows(tl4.rows, date, ["a", "b", "c", "a15", "b15", "c15", "d15"]);
}
const brief = (it) => ({ d: it.d, name: it.name, code: it.code, r: it.r || {}, mx: it.mx ?? null, mn: it.mn ?? null, ...(typeof it.lock === "boolean" ? { lock: it.lock } : {}), ...(typeof it.cd === "number" ? { cd: it.cd } : {}), ...(it.light ? { light: it.light } : {}), ...(it.alone ? { alone: it.alone } : {}), ...(Array.isArray(it.ov4) && it.ov4.length ? { ov4: it.ov4 } : {}), ...(typeof it.relax === "number" ? { relax: it.relax } : {}), ...(typeof it.bonus === "number" ? { bonus: it.bonus } : {}), ...(it.stop ? { stop: it.stop } : {}), ...(it.up ? { up: true } : {}), ...(it.theme ? { theme: it.theme } : {}) });
{ const A = allA(), Bx = allB(), Sx = allS(), sA = trackSummary(A), sB = trackSummary(Bx), sS = trackSummary(Sx);
  const cdOf = (xs) => { const v = xs.map((x) => x.cd).filter((x) => typeof x === "number"); return v.length ? { n: v.length, avg: Math.round((v.reduce((a, x) => a + x, 0) / v.length) * 100) / 100 } : { n: 0, avg: null }; }; // 194: 15:20→종가 차이 평균(밀림 대용)
  out.track = { basis: "고른 날 정규장 종가 기준 · 거래일 · 비용 뺀 값 = 매도세 0.20%+수수료 0.015%×2(밀림 0·0.3·0.6·1.0% 네 경우 · 사고 팔 때 각각)", A: sA, B: sB, S: sS, cmp: cmpAB(sA, sB), days: trk.rows.length, from: trk.rows[0] ? trk.rows[0].date : null, sell: "d1o", cd: { A: cdOf(A), B: cdOf(Bx) },
    split: { roleA: splitSum(A, roleKey), ovA: splitSum(A, ovKey), ovB: splitSum(Bx, ovKey), streakA: splitSum(A, streakKey), streakB: splitSum(Bx, streakKey), relaxB: splitSum(Bx, relaxKey), bonusB: splitSum(Bx, bonusKey),
      lockA: splitSum(A, lockKey), lockB: splitSum(Bx, lockKey), lightA: splitSum(A, lightKey, TRACK.SPLIT_MIN), lightB: splitSum(Bx, lightKey, TRACK.SPLIT_MIN), chkA: splitSum(A, chkKey, CK.MIN_N), chkB: splitSum(Bx, chkKey, CK.MIN_N), chkItem: Object.fromEntries(["m", "t", "s", "f"].map((k) => [k, { A: splitSum(A, chkItemKey(k), CK.MIN_N), B: splitSum(Bx, chkItemKey(k), CK.MIN_N) }])), aloneA: splitSum(A, aloneKey), aloneB: splitSum(Bx, aloneKey), ob3A: splitSum(A, ob3Key, TRACK.SPLIT_MIN), ob3B: splitSum(Bx, ob3Key, TRACK.SPLIT_MIN) }, // 194 2·3절
    recent: { A: A.slice(-15).reverse().map(brief), B: Bx.slice(-15).reverse().map(brief) }, bDaily: trk.rows.slice(-10).map((x) => ({ date: x.date, n: (x.B || []).length, step: x.bStep, universe: x.bUniverse, funnel: x.bFunnel, ...(Array.isArray(x.S) ? { s: x.S.length } : {}), ...(x.light ? { light: x.light } : {}) })) };
  let seed4 = {}; try { seed4 = JSON.parse(readFileSync(new URL("../config/lead4-seed.json", import.meta.url), "utf8")); } catch (e) { errors.push("④ 대장 옛 기록 못 읽음"); } /* 198: 옛 15:20 대장(저장 이력) · 없으면 새 기록만 */
  const L = allL(); out.lead4 = { basis: "④ 칸 테마 대장주 · 15:20 기록(마감 확정 있으면 그 값) · 고른 날 종가 기준", a: trackSummary(L.filter((x) => x._c === "a")), b: trackSummary(L.filter((x) => x._c === "b")), c: trackSummary(L.filter((x) => x._c === "c")), days: tl4.rows.length, open: Object.fromEntries(["a", "b", "c", "d"].map((k) => [k, leadOpen((Array.isArray(seed4[k]) ? seed4[k].filter((i) => i && i.d < date) : []).concat(tl4.rows.filter((x) => Array.isArray(x[k + "15"]) || !(seed4[k] || []).some((i) => i.d === x.date)).flatMap((x) => (Array.isArray(x[k + "15"]) ? x[k + "15"] : (x[k] || []).map((i) => ({ ...i, lock: null }))))))])), recent: L.slice(-9).reverse().map((x) => ({ ...brief(x), col: x._c.toUpperCase() })) }; }
out.b193 = { req: requests - req0 - aloneReq, bReq, ms: Date.now() - t0b, trackFetched, trackFilled, trackBf };
out.track.bf = trk.rows.filter((x) => x.bf).length;
out.b194 = { ob3: ob3B, ob3Put: ob3Put1, light: out.light ? out.light.k : null }; // 옛 기록에서 채워 넣은 날 수(화면 「자세히」 표시)

console.log(`호가 기준 ${Math.round(r.obMin / 1e6) / 100}억(시장 ×${r.obRatio ?? "—"} · 오늘 ${r.marketAmt ?? "—"}억 · 쌓인 비율 ${Math.round(mt.elapsed * 1000) / 1000}(${mt.src}) · 평균 ${r.marketAvg20 ?? "—"}억 · ${obSrc})`); console.log(`검색기 ${date} ${slot}(${hm}) · 본 종목 ${r.scanned}(상위 ${top100.length} + 관심 ${pool.size - top100.length}) · 후보 ${r.picks.length} · 요청 ${requests} · 성과 채움 ${filled}`);
for (const p of r.picks.slice(0, 10)) console.log(`  ${p.score} ${p.name} [${p.theme}${p.role ? " " + p.role : ""}] ${p.rate}%${p.upper ? "(상한)" : ""} · 배수 ${p.mult}${p.multLive ? "(장중 환산)" : ""}/${p.prevMult} · ${p.nature}${p.orderbook ? ` · 호가 ${Math.round(p.orderbook.sell / 1e6) / 100}/${Math.round(p.orderbook.buy / 1e6) / 100}억` : ""}${p.fEst ? " · 외국계 " + p.fEst.net : ""}${p.flags.length ? " · " + p.flags.join(" ") : ""}`);
console.log(`주도 테마(${r.themeSrc}): ` + r.topThemes.map((t, i) => `${i + 1}.${t.name} 점수 ${t.power}(가중 ${t.wRate ?? t.rate}% · 10%↑ ${t.up10 ?? "—"}${t.leader ? " · 대장 " + t.leader.name + " " + t.leader.rate + "%" : ""}${t.move !== null && t.move !== undefined ? " · " + t.move : ""})`).join(" / ") + (r.bigExcluded && r.bigExcluded.length ? " · 대형주 테마 뺌: " + r.bigExcluded.join(",") : "") + ` · 테마 목록 ${tList.length} · 상세 ${Object.keys(tDetail).length} · 뉴스 새로 ${newsReq} · ★점수 ${starOn ? "켬" : "보류(표본 " + sc0.starN + "/" + PICK.STAR_MIN_SAMPLES + ")"}` + (r.thin.length ? " · 호가 얇아 뺌: " + r.thin.map((x) => x.name).join(",") : ""));
console.log("새 기준(기록만): " + (out.shadowThemes ? out.shadowThemes.map((t, i) => `${i + 1}.${t.name} ${t.shadow}(지금 ${t.power} · 오른 ${t.upRatio}% · 위30 ${t.top30N} · 열기 ${t.heat ?? "없음"} · 대장 ${t.lead ? t.lead.name + " " + t.lead.rate + "% +" + t.lead.pts : "없음"} · 재료 ${t.news ? "있음" : "없음"} · 앞 연속 ${t.prior}일)`).join(" / ") : "없음(테마 상세 못 받음)"));
console.log("④ 칸 맞힘(최근 20거래일 · 오늘 뺌): " + ["a", "b", "c", "d"].map((k) => { const x = out.themeHit.cols[k]; return k.toUpperCase() + " " + (x ? (x.ok ? x.pct + "%" : "쌓는 중") + "(" + x.hit + "/" + x.of + " · " + x.d + "일)" : "없음"); }).join(" · "));
console.log(`테마 맞힌 비율(최근 ${out.themeHit.n}일 · 5일부터 표시): 검색기 ${out.themeHit.picker.hit}/${out.themeHit.picker.of} · 새 기준 ${out.themeHit.shadow.hit}/${out.themeHit.shadow.of} · ④ ${out.themeHit.ab.hit}/${out.themeHit.ab.of} · 15:20 기록 ${t1520 && t1520.days ? t1520.days.length : 0}일`);
{ const PBo = out.pickB || {}; const pc = (x) => (typeof x === "number" ? (x > 0 ? "+" : "") + x + "%" : "—");
  console.log(PBo.on ? `검색기 B(${PBo.slot} ${PBo.at}): ${PBo.picks.length}종목 · ${PBo.label} · 본 ${PBo.stat.universe} · 앞 조건 통과(1년 일봉 받음) ${PBo.loose} · 단계별 통과 ${PBo.stat.byStep.join("/")} · 거래대금 근사 오차 중앙 ${PBo.stat.valErr ? PBo.stat.valErr.med + "%(" + PBo.stat.valErr.n + ")" : "—"}` : `검색기 B: ${PBo.note || PBo.src || "없음"}`);
  if (PBo.on) { console.log("  조건별 탈락(원래 조건 · 차례대로): " + PBo.stat.funnel.map((x) => `${x.label} -${x.drop}(남음 ${x.left})`).join(" → ")); console.log("  항목별 미달(겹침): " + Object.entries(PBo.stat.failAny).map(([k, v]) => k + " " + v).join(" · ")); for (const p of PBo.picks) console.log(`  B ${p.name} [${p.theme}] ${p.rate}% · ${p.valueEok}억 ×${p.mult} · ${p.streak}일째 · ${p.why.res} · ${p.why.ob} · 가점 ${p.bonus} (${p.bonusItems.filter((x) => x.ok).map((x) => x.k).join("·")})${p.ov4.length ? " · ④" + p.ov4.join("④") : ""}`); }
  const T = out.track; console.log(`추적: 기록 ${T.days}일 · A ${T.A.n}건 · B ${T.B.n}건 · ④ 대장 ${out.lead4.days}일 · 이번 채움 ${trackFilled} · 새로 받음 ${trackFetched} · 옛 기록 넣음 ${trackBf}일(전체 ${T.bf}일) · ` + ["d1c", "d5", "d20"].map((k) => `${k} A ${pc(T.A.h[k].avg)}(${T.A.h[k].n}) B ${pc(T.B.h[k].avg)}(${T.B.h[k].n})`).join(" · "));
  console.log(`193 더한 요청 ${out.b193.req}(B ${out.b193.bReq}) · ${Math.round(out.b193.ms / 100) / 10}초 · ④ 겹침 A후보 ${r.picks.filter((p) => p.ov4).length}/${r.picks.length} · ④칸 A ${col4.A.length} B ${col4.B.length} C ${col4.C.length}`); }
{ const Lt = out.light, S0 = out.pickB && out.pickB.shadow, T = out.track, pc = (x) => (typeof x === "number" ? (x > 0 ? "+" : "") + x + "%" : "—");
  console.log(`194 신호등: ${Lt ? (Lt.k || "모름") + " (점수 " + Lt.s + " · 코스피 " + (Lt.parts && Lt.parts.kospi ? Lt.parts.kospi.close + "/60일 " + Lt.parts.kospi.ma60 : "모름") + " · 코스닥 " + (Lt.parts && Lt.parts.kosdaq ? Lt.parts.kosdaq.close + "/60일 " + Lt.parts.kosdaq.ma60 : "모름") + " · 비차익 " + (Lt.parts ? Lt.parts.nonArb.v : "—") + " · 외인 선물 " + (Lt.parts ? Lt.parts.fut.v : "—") + " · " + Lt.src + ")" + (Lt.warn ? " ⚠ " + Lt.warn : "") : "없음"} · 호가 3번 칸 ${ob3B || "아님"}${ob3B ? (ob3Put1 ? " 기록" : " 안 넣음(더 가까운 회차 있음)") : ""} · 500억 빠진 판 ${S0 ? S0.n + "종목(" + S0.label + ")" : "—"} · 다음 날 시가 A ${pc(T.A.h.d1o.avg)}(${T.A.h.d1o.n}) B ${pc(T.B.h.d1o.avg)}(${T.B.h.d1o.n}) 500억뺀 ${pc(T.S.h.d1o.avg)}(${T.S.h.d1o.n}) · 15:20→종가 A ${pc(T.cd.A.avg)}(${T.cd.A.n}) B ${pc(T.cd.B.avg)}(${T.cd.B.n})`);
  console.log("④ 15:20 기준 맞힘: " + ["a", "b", "c", "d"].map((k) => { const x = out.themeHit.cols[k], y = out.themeHit.colsLast[k]; return k.toUpperCase() + " " + (x ? (x.pct ?? "—") + "%(" + x.hit + "/" + x.of + " · " + x.d + "일)" : "없음") + " ← 마지막 회차 " + (y ? (y.pct ?? "—") + "%(" + y.hit + "/" + y.of + " · " + y.d + "일)" : "없음"); }).join(" · ")); }
{ const U = out.themeHit.use, f = (x) => `${x.pct ?? "—"}%(${x.hit}/${x.of} · ${x.d}일)`, cnt = (xs) => ["혼자", "같이", "모름"].map((k) => k + " " + xs.filter((p) => p.alone && p.alone.k === k).length).join(" · ");
  out.b198 = { leadReq }; const O = out.lead4.open;
  console.log(`198 칸 대장 다음 날 시가(비용 뺌): ${["a", "b", "c", "d"].map((k) => k.toUpperCase() + " " + (O[k].avg ?? "—") + "%(" + O[k].n + "건 · 잠김 " + O[k].lock.n + " · 모름 " + O[k].unk.n + " · 대기 " + O[k].wait + ")").join(" · ")} · 대장 호가 요청 ${leadReq} · A·B 둘 다 ${both4 ? both4.map((t) => t.name).join(",") || "없음" : "모름"} · 점검 A ${r.picks.slice(0, 8).map((p) => p.name + ":" + (p.chk ? chkKey({ chk: chkBrief(p.chk) }) : "—")).join(" · ")}`);
  console.log("④ 시각별 맞힘: " + CK.HIT_AT.map((at) => at + " " + ["a", "b", "d"].map((k) => { const x = out.themeHit.colsAt[at][k]; return k.toUpperCase() + " " + (x ? x.hit + "/" + x.of : "—"); }).join(" ")).join(" · "));
  out.b197 = { req: aloneReq, full: aloneFull, mapOk: aloneMapOk };
  console.log(`197 혼자 급등(A): ${cnt(r.picks)} · B ${out.pickB && out.pickB.picks ? cnt(out.pickB.picks) : "—"} · 새 요청 ${aloneReq}(순위 ${aloneFull ? "다 받음" : "일부"}) · A·B 둘 다 ${f(U.grade.both)} 한 칸만 ${f(U.grade.one)} 모름 ${U.grade.unk} · 버틴 1시간↓ ${f(U.held.h1)} 1~3 ${f(U.held.h2)} 3시간↑ ${f(U.held.h3)} 모름 ${U.held.unk}`); }
// 234-6 [4124][4125][4131] 종목 항목(모멘텀·재료·수급) = shared/stock-items.js siItem(순수) · 이 칸은 자료 모으기만(지어내기 0 · 없는 값 = null = 「확인 필요」)
//   모멘텀 = 오늘 일봉(검색기 일봉 → D칸 1년 일봉 → live.json stk 시가·고가·저가·현재가) · 회전율 = 대금(억) ÷ 시총(억)(거래대금 상위·테마 상세 시총 → 시총 순위 → stk 시총)
//   재료 = 네이버 종목 뉴스 오늘 기사 건수(같은 날 뉴스 캐시 → stk 오늘 기사 → 새로 받기) · 수급 = 네이버 investor-trend 외인·기관 순매수(주 · 가장 최근 날) · 외국계 = broker-trades 추정(장중 · 19:30 안 받음) · 프로그램 = 종목별 자료 없음(확인 필요)
//   새 요청 상한 = IT_REQ_MAX(회차당 · 뉴스 받은 것은 같은 날 뉴스 캐시에 넣어 30분 다시 안 받음) · 같은 회차 안 한 종목 한 번
// 게이트 r1 ②: 항목용 뉴스 = 따로 파일 auto/observe/items-news.json(같은 날 · 30분) · 검색기 뉴스 캐시(picks-themes.json newsCache · C칸 재료 점수 원천)에는 쓰기 0(읽기만)
const itNews0 = readJson("auto/observe/items-news.json"), itNews = Object.fromEntries(Object.entries(itNews0 && itNews0.date === date && itNews0.news ? itNews0.news : {}).filter(([, v]) => v && Array.isArray(v.items) && v.got && hmM(hm) - hmM(v.got) >= 0 && hmM(hm) - hmM(v.got) < NEWS_TTL));
const IT = new Map(), IT_REQ_MAX = 40, itLog = readJson("auto/observe/items-log.json"); let itReq = 0, itNewsPut = false;
const tdBy = new Map(); for (const xs of Object.values(tDetail)) for (const x of xs) if (x && x.code && !tdBy.has(x.code)) tdBy.set(x.code, x);
const stkL = lvOkDay && lv.stk && typeof lv.stk === "object" ? lv.stk : {};
const itNum = (v) => { const n = num(typeof v === "string" ? v.replace(/[억원]/g, "") : v); return n; };
const itBar = (bars) => { const b = (Array.isArray(bars) ? bars : []).find((x) => x && x[0] === date); return b ? { o: b[1], h: b[2], l: b[3], c: b[4] } : null; };
async function itemsFor(codes, D = {}, themeBy = {}) {
  for (const c0 of codes) {
    const c = String(c0 || ""); if (!/^[0-9A-Z]{6}$/.test(c) || IT.has(c)) continue;
    const st = stockBy.get(c), s0 = top.get(c), td = tdBy.get(c), lk = stkL[c] && typeof stkL[c] === "object" ? stkL[c] : null, dd = D[c] || {}, li = lk && lk.i ? lk.i : {};
    const s0ok = !!(s0 && String(s0.tradedAt || "").slice(0, 10) === date);
    const name = (s0 && s0.name) || (td && td.name) || (lk && lk.n) || (st && st.name) || c;
    const rate = s0ok && typeof s0.rate === "number" ? s0.rate : td && typeof td.rate === "number" ? td.rate : lk && typeof lk.r === "number" ? lk.r : null;
    const value = s0ok && typeof s0.value === "number" ? Math.round(s0.value / 1e6) / 100 : td && typeof td.value === "number" ? td.value : itNum(li["대금"]);
    const cap = (s0 && s0.cap > 0 ? s0.cap : null) ?? (capSeen.get(c) || null) ?? (b2Caps && b2Caps[c] > 0 ? b2Caps[c] : null) ?? itNum(li["시총"]);
    let bar = st && !(st.live && st.live.noHigh) ? itBar(st.bars) : null;
    if (!bar) bar = itBar(dd.bars);
    if (!bar && lk && itNum(li["고가"]) > 0 && lk.p > 0) bar = { o: itNum(li["시가"]), h: itNum(li["고가"]), l: itNum(li["저가"]), c: lk.p };
    // 재료(오늘 기사 건수 · 최대 5)
    let items = newsCache[c] ? newsCache[c].items : itNews[c] ? itNews[c].items : null;
    if (!items && lk && Array.isArray(lk.ne)) { const xs = lk.ne.filter((x) => x && String(x.dt || "").startsWith(d8(date))); if (xs.length) items = xs.map((x) => ({ title: String(x.t || "").replace(/&quot;/g, '"').slice(0, 80) })); }
    if (!items && itReq < IT_REQ_MAX) { itReq++; try { items = newsItemsOf(await get(`https://m.stock.naver.com/api/news/stock/${c}?pageSize=10&page=1`, { tries: 2 }), date); itNews[c] = { got: hm, items }; itNewsPut = true; await sleep(120); } catch (e) { errors.push(`항목 뉴스 ${c}: ${e.message || e}`); } }
    // 수급(외인·기관 · 가장 최근 날)
    let trend = st && Array.isArray(st.trend) ? st.trend : null;
    if (!trend && itReq < IT_REQ_MAX) { itReq++; try { trend = (await trendOf(c, 5)).trend; await sleep(120); } catch (e) { errors.push(`항목 수급 ${c}: ${e.message || e}`); } }
    const tr = (trend || []).filter((x) => x && typeof x.date === "string" && x.date <= date && (typeof x.frgn === "number" || typeof x.inst === "number")).sort((a, b) => (a.date < b.date ? 1 : -1))[0] || null;
    let fe = (st && st.fEst) || dd.fe || null;
    if (!fe && slot !== "19:30" && itReq < IT_REQ_MAX) { itReq++; try { const j = await get(`https://stock.naver.com/api/stockSecurity/items/v2/domestic/${c}/broker-trades`, { tries: 2 }); const v = j && j.tradingDateKst === date && j.foreignEstimate ? num(j.foreignEstimate.netVolume) : null; if (v !== null) fe = { net: v, at: hm }; await sleep(120); } catch (e) { errors.push(`항목 외국계 ${c}: ${e.message || e}`); } }
    const nc = siNewsCount(items, name, themeBy[c] || null, newsPick); // 게이트 r1 ①: 이름 든 · 시황 아닌 기사만(검색기 재료 기준과 같음)
    IT.set(c, siItem({ code: c, name, rate, value, cap, bar, news: nc.n, title: nc.title, flow: tr ? { date: tr.date, frgn: tr.frgn, inst: tr.inst, today: tr.date === date } : null, fEst: fe, prevMat: siMatPrev(itLog, c, date) }));
  }
  return Object.fromEntries([...IT.entries()]);
}
// 234-2 ④ D칸 「새 B」(원장 [4113]) = shared/rank-b2.js · 원천 = live.json rankN.raw.v(같은 날 · 대형주 포함 거래대금 위 50) → 없으면 이번 회차 거래대금 상위 · 테마 = 테마 구성표 · 시장 대금 = r.marketAmt
//   새 요청 = 시총 순위 2쪽(대형주 위 30) + 고른 3테마 종목의 1년 일봉 · 호가(없을 때) · 외국계 추정(없을 때) · 결과 = out.rankB2 새 키만(기존 키·선정·채점 값 무변 · out.requests 는 위에서 이미 정함)
let b2BigSet = null, b2Caps = null, b2Two = null; // 234-6 b2Two = D칸 안1·안2 순서·★(15:20 기록) · 234-4 cand10 이 같은 대형주(시총 위 30) 판정을 다시 씀(값 무변 · 참조만)
{ const q0 = requests, t2 = Date.now(), e2 = [];
  try {
    const raw = lvOkDay && lv.rankN && lv.rankN.raw && Array.isArray(lv.rankN.raw.v) && lv.rankN.raw.v.length ? lv.rankN.raw.v : null;
    const topB2 = raw || top100.slice(0, B2.TOP_N).map((s) => ({ code: s.code, name: s.name, rate: s.rate, value: s.value === null ? null : s.value / 1e8, price: s.price }));
    const names = Object.fromEntries([...top.values()].map((s) => [s.code, s.name])), caps = Object.fromEntries(capSeen);
    for (const m of ["KOSPI", "KOSDAQ"]) { try { const j = await get(`https://m.stock.naver.com/api/stocks/marketValue/${m}?page=1&pageSize=100`, { tries: 2 }); for (const s of (j && j.stocks) || []) if (s && s.itemCode && !isExcluded(s) && num(s.marketValue) > 0) { caps[String(s.itemCode)] = num(s.marketValue); if (!names[s.itemCode]) names[s.itemCode] = String(s.stockName); } } catch (e) { e2.push(`시총 순위 ${m}: ${e.message || e}`); } }
    const big = b2Big(caps), pk = b2Pick({ top: topB2, names, big, themeMap: map }), data = {};
    b2BigSet = big; b2Caps = caps; /* 234-4 */
    for (const c of [...new Set(pk.themes.flatMap((t) => t.codes))]) {
      const st = stockBy.get(c), s0 = top.get(c), d = { price: s0 && String(s0.tradedAt || "").slice(0, 10) === date && s0.price > 0 ? s0.price : null };
      const have = new Map(((st && st.bars) || []).map((b) => [b[0], b]));
      try { const y = parseSise(await get(`https://api.finance.naver.com/siseJson.naver?symbol=${c}&requestType=1&startTime=${d8(addDays(date, -PB.HIST_DAYS))}&endTime=${d8(date)}&timeframe=day`, { json: false })); d.bars = y.map((b) => have.get(b[0]) || b).concat([...have.values()].filter((b) => !y.some((x) => x[0] === b[0]))); } catch (e) { d.bars = [...have.values()]; e2.push(`일봉 ${c}: ${e.message || e}`); }
      let L = st && st.obL ? st.obL : null;
      if (!L && slot !== "19:30") { try { L = obLevelsOf(await get(`https://stock.naver.com/api/stockSecurity/items/v2/domestic/${c}/order-book?depth=10`, { tries: 2 })); } catch (e) { e2.push(`호가 ${c}: ${e.message || e}`); } }
      d.ob = L;
      const tr = st && Array.isArray(st.trend) ? st.trend.find((x) => x && x.date === date && typeof x.frgn === "number" && typeof x.inst === "number") : null;
      let fe = st && st.fEst ? st.fEst : null;
      if (!tr && !fe && slot !== "19:30") { try { const j = await get(`https://stock.naver.com/api/stockSecurity/items/v2/domestic/${c}/broker-trades`, { tries: 2 }); const v = j && j.tradingDateKst === date && j.foreignEstimate ? num(j.foreignEstimate.netVolume) : null; if (v !== null) fe = { net: v, at: hm }; } catch (e) { e2.push(`외국계 추정 ${c}: ${e.message || e}`); } }
      d.flow = tr ? { net: tr.frgn + tr.inst, src: "외인+기관 순매수(주)" } : fe ? { net: fe.net, src: "외국계 추정(장중 · 기관 없음)" } : null;
      if (fe) d.fe = fe; /* 234-6 항목(외국계) 같은 값 다시 씀 */ data[c] = d; await sleep(120);
    }
    // 234-6 감점(밀림·윗꼬리 · 외국계 매도 우위) = ★ 고르기에만 · 안1(화면 · B2_SORT) + 안2(15:20 기록만 · 같은 입력 · 새 요청 0)
    let penD = null; try { const im = await itemsFor(Object.keys(data), data, Object.fromEntries(pk.themes.flatMap((t) => t.codes.map((c) => [c, t.name])))); penD = siPen(Object.fromEntries(Object.keys(data).filter((c) => im[c]).map((c) => [c, im[c]]))); } catch (e) { e2.push("항목 계산 실패: " + (e.message || e)); }
    out.rankB2 = { ...rankB2({ date, at: hm, top: topB2, names, big, themeMap: map, marketAmt: r.marketAmt ?? null, data, src: raw ? "live.json rankN " + (lv.rankN.at || lv.at || "") + " 회차 거래대금 위 50" : "이번 회차 거래대금 상위(네이버)", pen: penD }), bigN: big.size, req: requests - q0, ms: Date.now() - t2, errors: e2.slice(0, 10) }; // 화면 = 스위치 기본값(안1)
    if (slot === "15:20") { const b2In = { date, at: hm, top: topB2, names, big, themeMap: map, marketAmt: r.marketAmt ?? null, data, pen: penD }; b2Two = { s1: siLogD(rankB2({ ...b2In, sort: 1 })), s2: siLogD(rankB2({ ...b2In, sort: 2 })) }; } // 234-6 디렉터 「둘 다 기록하고 20거래일 뒤 결정」: 15:20 만 두 안(같은 입력 · 새 요청 0)
  } catch (e) { out.rankB2 = { v: 1, date, at: hm, themes: [], none: "계산 실패: " + (e.message || e), errors: e2.slice(0, 10) }; }
  const R2 = out.rankB2; console.log(`234-2 D칸 새 B: ` + ((R2.themes || []).map((t, i) => `${i + 1}.${t.name} 상한 ${t.upper} · 근접 ${t.follow} · ${t.n}종목 · ${t.amt}억`).join(" / ") || R2.none) + ` · 요청 ${R2.req ?? "—"}`); }
// 234-3 [4113] 디렉터 「대장주 = 표시만 먼저, 20거래일 기록 뒤 교체」: 묶음별 다음날 오른 비율 = shared/leader-stats.js · 원천 = auto/observe/leaders-scorecard.json + auto/YYYY-MM-DD.json(로컬 파일만 · 네트워크 요청 0)
//   모든 회차에서 계산(수시 회차가 picks.json 을 덮어도 키가 빠지지 않게 · 값은 하루 한 번 성적표가 채울 때만 바뀜) · 결과 = out.leaderStats 새 키만(기존 키·선정·채점·대장 자리 무변) · 실패 = { none } (try 경계)
try {
  const sc = readJson("auto/observe/leaders-scorecard.json"), days = {};
  if (sc && Array.isArray(sc.rows)) { const want = new Set(sc.rows.map((x) => x && x.date).filter((d) => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d))); for (const f of readdirSync(join(DIR, "auto"))) { const d = f.slice(0, 10); if (want.has(d) && f === d + ".json") days[d] = readJson("auto/" + f); } }
  out.leaderStats = sc && Array.isArray(sc.rows) ? { ...leaderStats({ scorecard: sc, days, today: date }), at: hm } : { v: 1, groups: [], none: "성적표 없음" };
} catch (e) { out.leaderStats = { v: 1, groups: [], none: "계산 실패: " + (e.message || e) }; }
console.log("234-3 대장 묶음 다음날 오른 비율: " + ((out.leaderStats.groups || []).map((g) => g.label + " " + (g.pct ?? "—") + "%(n" + g.n + " ±" + (g.moe ?? "—") + ")").join(" · ") || out.leaderStats.none));
// 234-4 [4113] 「주도주 후보 10 (검증 전)」 = shared/cand10.js(6인 패널 합의안) · 원천 = 이번 회차 거래대금 상위 시세(top · 같은 날 체결) + 테마 상세 + live.json(A·B 칸·경보·이격) + 이번 회차 C(shadowThemes)·D(rankB2) · 새 요청 0
//   결과 = out.cand10 새 키만(기존 키·선정·채점 값 무변) · 15:20 회차 = auto/observe/cand10-log.json 에 하루 1번(그날 첫 15:20 · 같은 날 안 덮음 · 최근 60거래일) · 실패 = { none } (try 경계 · 메인 흐름 무영향)
let c10File = null;
try {
  const q0 = {}, nm0 = {};
  for (const [c, s] of top) { nm0[c] = s.name; if (String(s.tradedAt || "").slice(0, 10) === date && typeof s.rate === "number" && s.value !== null) q0[c] = { name: s.name, rate: s.rate, value: Math.round(s.value / 1e6) / 100, price: s.price > 0 ? s.price : null, prev: s.price > 0 && typeof s.chg === "number" ? s.price - s.chg : null, upper: s.upper === true, at: hm }; }
  for (const xs of Object.values(tDetail)) for (const x of xs) if (x.name && !nm0[x.code]) nm0[x.code] = x.name; for (const [n, c] of Object.entries(codeCache)) if (!nm0[c]) nm0[c] = n; // C 칸 짝(이름만) → 코드
  for (const xs of Object.values(tDetail)) for (const x of xs) if (!q0[x.code] && typeof x.rate === "number" && typeof x.value === "number") q0[x.code] = { name: x.name, rate: x.rate, value: x.value, upper: x.upper === true, at: hm };
  const ci = c10Inputs({ date, lv, pk: { ...out, date }, quotes0: q0, names0: nm0, wide0: top100.map((s) => s.code) });
  const caps = b2Caps || Object.fromEntries(capSeen), capRank = {}; Object.entries(caps).filter(([, v]) => typeof v === "number" && v > 0).sort((a, b) => b[1] - a[1]).forEach(([c], i) => { capRank[c] = i + 1; });
  // 234-6 항목 = 화면에 나오는 모든 칸 종목(A·B·C·D 칸 + 메인 TOP3 + 후보 10 칸 밖 후보) · 감점 = 후보 10 총점에만
  const bigU = b2BigSet || b2Big(caps), wideC = ci.wide.filter((c) => { const q = ci.quotes[c]; return q && typeof q.value === "number" && typeof q.rate === "number" && q.value >= C10.WIDE_VAL && q.rate >= C10.WIDE_RATE; });
  const t3C = lvOkDay && lv.top3 && Array.isArray(lv.top3.themes) ? lv.top3.themes.flatMap((t) => (t.stocks || []).map((x) => x && x.code)) : [];
  const thBy = {}; for (const k of ["A", "B", "C", "D"]) for (const t of (ci.cols[k] || []).slice(0, C10.COL_TOP)) for (const c of [...(t.codes || []), t.lead]) if (c && !thBy[c]) thBy[c] = t.name;
  for (const t of lvOkDay && lv.top3 && Array.isArray(lv.top3.themes) ? lv.top3.themes : []) for (const x of t.stocks || []) if (x && x.code && !thBy[x.code]) thBy[x.code] = (t.members || [])[0] || t.name;
  let itAll = null; try { itAll = await itemsFor([...new Set([...["A", "B", "C", "D"].flatMap((k) => (ci.cols[k] || []).slice(0, C10.COL_TOP).flatMap((t) => [...(t.codes || []), t.lead])), ...t3C, ...wideC].filter(Boolean))], {}, thBy); } catch (e) { ci.errors.push("항목 계산 실패: " + (e.message || e)); }
  const res = cand10({ date, at: hm, times: { ...ci.times, quote: hm }, cols: ci.cols, quotes: ci.quotes, wide: ci.wide, big: bigU, capRank, alerts: ci.alerts, heat: ci.heat, themeMap: map, items: itAll });
  const brief10 = (r) => ({ code: r.code, name: r.name, rate: r.rate, value: r.value, theme: r.theme, cols: r.cols, kan: r.kan, lead: r.lead, alert: r.alert, avoid: r.avoid, check: r.check, heatCheck: r.heatCheck, heat: r.heat, vRank: r.vRank ?? null, rRank: r.rRank ?? null, penPt: r.penPt, penRank: r.penRank ?? null, total: r.total ?? null, s10: r.s10 ?? null, edge: r.edge, src: r.src, qAt: r.qAt, ...(r.out ? { out: r.out } : {}) });
  out.cand10 = { v: 1, name: res.name, tag: res.tag, date, at: hm, slot, times: res.times, timesSame: res.timesSame, rule: res.rule, order: res.order, penRank: res.penRank, floor: res.floor, n: res.n, N: res.N, check: res.check, checkAlert: res.checkAlert, checkHeat: res.checkHeat, top: res.top.map(brief10), upper: res.upper.map(brief10), rest: res.rest.slice(0, 10).map(brief10), counts: res.counts, excluded: res.excluded.map((r) => ({ code: r.code, name: r.name, why: r.why })), edge: res.edge, errors: ci.errors, ...(res.none ? { none: res.none } : {}) };
  if (slot === "15:20") { const pr = c10LogPut(readJson("auto/observe/cand10-log.json"), c10LogRow(res, { slot, savedAt: Date.now() })); if (pr.put) c10File = pr.file; out.cand10.logPut = pr.put; }
} catch (e) { out.cand10 = { v: 1, date, at: hm, top: [], none: "계산 실패: " + (e.message || e) }; }
// 234-6 out.items = 화면 칸 종목 항목(새 키만 · 기존 키·A·B·C 선정·순서 무변) · 시장 위험 한 줄(코스닥 · 표시만) · 15:20 = auto/observe/items-log.json 하루 1번(항목 + D칸 안1·안2 순서·★ · 60거래일)
let itFile = null;
try {
  const kq = lvOkDay && lv.kosdaq && typeof lv.kosdaq.value === "number" ? lv.kosdaq.value : null;
  out.items = { v: 1, date, at: hm, rule: "모멘텀(고점 대비 " + SI.DROP + "%↑ 밀림·윗꼬리 = 감점 " + SI.PEN.drop + " · 회전율 " + SI.TURN_HIGH + "%↑ 높음 = 표시) · 재료(오늘 관련 기사 건수 = 이름 든·시황 아닌 기사(검색기 재료 기준) · 0건 = 재료 확인 필요(공시 미집계)) · 수급(외인·기관 · 외국계 추정 매도 우위 = 감점 " + SI.PEN.fsell + " · 프로그램 확인 필요) · 감점 = D칸 ★·후보 10 총점만 · 기록 중(20거래일 뒤 확정)", mkt: { kosdaq: kq, at: kq === null ? null : lv.at || null }, risk: siRisk(kq), req: itReq, map: Object.fromEntries([...IT.entries()]) };
  if (slot === "15:20") { const pr = siLogPut(itLog, { date, at: hm, slot, savedAt: Date.now(), kosdaq: kq, items: Object.fromEntries([...IT.entries()].map(([c, it]) => [c, siLogItem(it)])), d: b2Two ? { show: B2_SORT, ...b2Two } : null }); if (pr.put) itFile = pr.file; out.items.logPut = pr.put; }
} catch (e) { out.items = { v: 1, date, at: hm, map: {}, none: "계산 실패: " + (e.message || e) }; }
console.log("234-6 종목 항목: " + Object.keys((out.items && out.items.map) || {}).length + "종목 · 새 요청 " + itReq + " · 감점 " + Object.values((out.items && out.items.map) || {}).filter((x) => x.penPt > 0).length + "종목" + (b2Two ? " · D 안1 ★ " + (b2Two.s1 || []).map((t) => t.star || "없음").join(",") + " / 안2 ★ " + (b2Two.s2 || []).map((t) => t.star || "없음").join(",") : "") + (slot === "15:20" ? " · 기록 " + (itFile ? "넣음" : "안 넣음(오늘 줄 있음/실패)") : ""));
console.log("234-4 주도주 후보 10(검증 전): " + ((out.cand10.top || []).map((r, i) => `${i + 1}.${r.name} 총${r.total}${r.penPt ? "(감점" + r.penPt + ")" : ""}${r.check || r.heatCheck ? "·확인필요" : ""}`).join(" ") || out.cand10.none) + (out.cand10.upper && out.cand10.upper.length ? " · 상한가 대장 " + out.cand10.upper.map((r) => r.name).join(",") : "") + (slot === "15:20" ? " · 기록 " + (c10File ? "넣음" : "안 넣음(오늘 줄 있음/실패)") : ""));
console.log("234-8 메인 칸: " + String((out.mainAB && out.mainAB.col) || "a").toUpperCase() + (out.mainAB && out.mainAB.a ? ` · A ${out.mainAB.a.pct}%(${out.mainAB.a.d}일) · B ${out.mainAB.b.pct}%(${out.mainAB.b.d}일) · 연속 ${out.mainAB.streak}/${out.mainAB.need}` : " · 기록 없음"));
if (errors.length) console.log("참고(일부 실패):", errors.slice(0, 8).join(" / "));
if (args.dry) { console.log("(--dry: 저장 안 함)"); process.exit(0); }
writeJson("auto/picks.json", out); if (!isLive) writeJson("auto/observe/picks-log.json", log);
if (slot === "15:20") writeJson("auto/observe/picks-1520.json", rec1520Of({ date, at: hm, obMin: r.obMin, obRatio: r.obRatio, stocks, thin: r.thin })); // 게이트 r1 2: 19:30 이 읽을 15:20 호가 기록(하나만 · date 칸으로 같은 날 확인)
writeJson("auto/observe/picker-codes.json", codeCache);
if (slot === "15:20" && t1520 && t1520.days && t1520.days.length) writeJson("auto/observe/picks-themes-1520.json", t1520); // 9.29-189 15:20 주도 테마 날짜별 기록
if (itNewsPut) { try { writeJson("auto/observe/items-news.json", { app: "jangjeon-cockpit", kind: "items-news", v: 1, date, rule: "종목 항목 재료용 뉴스(같은 날 · 30분 · 검색기 뉴스 캐시와 따로) · 매 회차 덮음", news: itNews }); } catch (e) { console.log("234-6 항목 뉴스 저장 실패: " + (e.message || e)); } }
if (itFile) { try { writeJson("auto/observe/items-log.json", itFile); } catch (e) { console.log("234-6 기록 저장 실패: " + (e.message || e)); } } // 234-6 종목 항목 + D칸 안1·안2 15:20 기록(하루 1번)
if (c10File) { try { writeJson("auto/observe/cand10-log.json", c10File); } catch (e) { console.log("234-4 기록 저장 실패: " + (e.message || e)); } } // 234-4 주도주 후보 10 15:20 기록(하루 1번)
if (m3File) writeJson("auto/observe/main3-shadow.json", m3File); // 209 R1~R5·칸 혼자·검색기 기존 날짜별 그림자 채점(15:20·19:30 회차만)
if (!isLive) { writeJson("auto/observe/track-picks.json", trk); writeJson("auto/observe/track-lead4.json", tl4); }
if (ob3Put1 && ob3File) writeJson("auto/observe/track-ob3.json", ob3File); // 9.29-194 호가 확인 3번(15:00·15:05 수시 · 15:20 판정 회차 · 날짜별) // 9.29-193 검색기 A·B · ④ 대장 수익률 추적(15:20·19:30 회차만)
writeJson("auto/observe/picks-themes.json", tRec); // 9.29-187 A7: 회차별 본 종목·테마별 개수(검증용 · 지난 날 요약만) // 게이트 185 r2: 주석 안으로 들어가 저장 안 되던 것 되돌림(모든 회차 저장)
console.log("저장: auto/picks.json · auto/observe/picks-log.json" + (slot === "15:20" ? " · auto/observe/picks-1520.json" : ""));
