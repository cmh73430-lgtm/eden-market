// 9.29-177 주도주 선별기(검색기) 수집 — 15:20(정규장 종배) · 19:30(NXT 종배) · 수동 실행. 계산 = shared/picker.js
// 결과: auto/picks.json(지금 회차 · 앱 「검색기」 탭이 읽음) + auto/observe/picks-log.json(회차 기록 · 다음 거래일 시가·고가·종가 붙임 = 성과 추적)
// 사용: node scripts/pick-leaders.mjs [--dir=<eden-market 경로 · 기본 현재 폴더>] [--slot=15:20|19:30] [--date=YYYY-MM-DD] [--dry] [--force]
// 쓰기는 로컬 파일만(커밋·푸시는 eden/picker.yml 이 함). 자동 주문 0 · 투자 권유 아님 · 실행 중 LLM 0 · 키·토큰 0(네이버 공개 주소만).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { pick, fillNext, orderbookOf, obMinOf, marketToday, regularizeBars, curveFrac, SHAPE_CURVE, rec1520Of, apply1520, PICK } from "../shared/picker.js";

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

let cfg = { themes: {}, index: [] }; try { cfg = JSON.parse(readFileSync(new URL("../config/picker-themes.json", import.meta.url), "utf8")); } catch (e) { errors.push("관심 테마 설정 못 읽음: " + (e.message || e)); } // 설정 = 이 스크립트 옆 config(eden-market 에도 같은 자리로 복사)
const map = readJson("auto/observe/theme-map.json");
const isExcluded = (s) => { const t = String(s.stockEndType || ""), n = String(s.stockName || ""); return /etf|etn/i.test(t) || /스팩|기업인수목적/.test(n); }; // 우선주는 넣음(짝꿍 대한항공우 같은 경우)

// R1 거래대금 상위: 코스피 2쪽 + 코스닥 1쪽(각 100) → ETF·ETN·스팩 빼고 거래대금 순 상위 100
// 9.29-185 경미: 코스피 1쪽은 ETF·ETN 이 45개쯤(전수검사 실측) → 빼고 나면 주식이 모자람 → 코스피 2쪽까지(요청 +1)
const top = new Map();
for (const [mkt, page] of [["KOSPI", 1], ["KOSPI", 2], ["KOSDAQ", 1]]) {
  try {
    const j = await get(`https://m.stock.naver.com/api/stocks/priceTop/${mkt}?page=${page}&pageSize=100`);
    for (const s of (j && j.stocks) || []) {
      if (!s || !s.itemCode || isExcluded(s)) continue;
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
async function trendOf(code) {
  const j = await get(`https://stock.naver.com/api/stockSecurity/investor-trend/v2/domestic/${code}?exchangeType=krx&size=${TREND_N}`, { tries: 2 });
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
  if (!bars.some((b) => b[0] === date) && s.price > 0 && s.vol >= 0 && String(s.tradedAt || "").slice(0, 10) === date) bars.push([date, s.price, s.price, s.price, s.price, s.vol]); // 그 종목 체결 날짜가 오늘일 때만
  // 9.29-185 보통6: 장중 수시 회차 = 오늘 배수를 실측 곡선(SHAPE_CURVE)으로 하루치 환산(그 종목 체결 시각 기준) · 15:20·19:30 = 환산 안 함(판정 기준 그대로)
  const frac = isLiveSlot && live ? curveFrac(String(s.tradedAt).slice(11, 16) || hm, SHAPE_CURVE) : null;
  stocks.push({ code: s.code, name: s.name, market: s.market || null, cap: s.cap, bars, trend, from, inTop: !s.extra, live: { value: s.value, rate: s.rate, nxtPrice: slot === "19:30" ? s.nxtPrice : null, nxtRate: s.nxtRate, frac, upper: s.upper === true } });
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
const lv = readJson("auto/live.json"), lvOk = lv && lv.kospi && lv.kosdaq && lv.kospi.amount > 0 && lv.kosdaq.amount > 0;
const mt = marketToday({ date, hm, closeAmt, live: lvOk ? { date: lv.date, at: typeof lv.kospi.time === "string" ? lv.kospi.time.slice(11, 16) : null, amount: lv.kospi.amount + lv.kosdaq.amount } : null }); // kospi.time "2026-11-25T12:25:23+09:00" → 12:25
const todayAmt = mt.amount, mins = mt.elapsed * 390;
if (todayAmt === null) errors.push(`호가 기준 = 1억 그대로(오늘 시장 거래대금 ${mt.src})`);
const ob = obMinOf(todayAmt, hist.length >= 10 ? hist.reduce((a, x) => a + x, 0) / hist.length : null, mins / 390);
if (ob.ratio === null) errors.push(`호가 기준 = 1억 그대로(시장 거래대금 자료 부족 · 오늘 ${todayAmt ?? "없음"} · 평균 ${hist.length}일)`);
const first = pick(stocks, { date, slot, interest: cfg.themes, map, indexNames: cfg.index, nasdaq, obMin: ob.min, aliases: cfg.aliases });
// 9.29-185 중대5 + 게이트 r1: 19:30 = 장 끝난 호가판(잔량 거의 빔)이라 15:20 결과가 뒤집힘 → 15:20 회차가 따로 남긴 auto/observe/picks-1520.json(같은 날 · 호가·호가 기준·얇아 뺀 목록) 그대로 · 15:20 에서 뺀 종목은 19:30 에도 뺌 · 없으면 호가 검사 보류
// picks.json 은 안 봄(늦게 온 예약·수시가 덮어도 영향 0)
const a1520 = slot === "19:30" ? apply1520(stocks, readJson("auto/observe/picks-1520.json"), date) : null;
const obSrc = a1520 ? a1520.src : "지금 호가";
if (a1520 && !a1520.ok) errors.push("19:30 " + a1520.src);
for (const p of slot === "19:30" ? [] : first.picks.slice(0, 40)) {
  try { let ob = null; try { ob = orderbookOf(await get(`https://stock.naver.com/api/stockSecurity/items/v2/domestic/${p.code}/order-book?depth=10`, { tries: 2 })); } catch (e) {} if (!ob) ob = orderbookOf(await get(`https://m.stock.naver.com/api/stock/${p.code}/askingPrice`)); const s = stocks.find((x) => x.code === p.code); if (ob && s) s.ob = Object.assign(ob, { at: hm }); } catch (e) { errors.push(`호가 ${p.name}: ${e.message || e}`); }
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
const r = pick(stocks, { date, slot, interest: cfg.themes, map, indexNames: cfg.index, nasdaq, obMin: obMinUse, aliases: cfg.aliases }); r.obSrc = obSrc; r.obRatio = ob.ratio; r.marketAmt = todayAmt; r.marketAvg20 = hist.length ? Math.round(hist.reduce((a, x) => a + x, 0) / hist.length) : null;
// 9.29-183 디렉터 「종목옆에 어디지수소속인지」: 상위 100 = 받은 시장 · 관심 종목(시장 모름)만 네이버 basic 의 stockExchangeType 으로(후보만 · 최대 20)
for (const p of r.picks.filter((x) => !x.market).slice(0, 20)) { try { const b = await get(`https://m.stock.naver.com/api/stock/${p.code}/basic`); const t = b && b.stockExchangeType && (b.stockExchangeType.nameKor || b.stockExchangeType.code); p.market = /코스닥|KOSDAQ|KQ/i.test(String(t)) ? "코스닥" : /코스피|유가|KOSPI|KS/i.test(String(t)) ? "코스피" : t ? String(t) : null; } catch (e) { errors.push(`시장 ${p.name}: ${e.message || e}`); } await sleep(120); }
const out = { app: "jangjeon-cockpit", kind: "picks", v: 1, date, slot, at: hm, ...r, pool: { top: top100.length, interest: pool.size - top100.length }, requests, errors: errors.slice(0, 30), note: "후보 표시 도구 · 자동 주문 0 · 투자 권유 아님 · 호가 10단계(R5) 1억 미만 = 탈락 · 못 받은 종목 = 보류", updatedAt: Date.now() };

// 성과 기록: 같은 날·같은 회차는 그 줄만 바꿈 · 지난 줄에 다음 거래일 값 붙임(그 종목 일봉 다시 받음 · 최대 40종목)
// 9.29-183 디렉터 「5분마다」: 장중 수시(5분마다) 결과는 picks.json 만 바꿈 · 성과 기록(picks-log)은 15:20·19:30 만(수시 줄이 하루 70여 줄 쌓여 400줄 한도로 옛 기록을 밀어내지 않게)
const isLive = String(slot).startsWith("수시");
const log = readJson("auto/observe/picks-log.json", { app: "jangjeon-cockpit", kind: "picks-log", v: 1, rows: [] });
const row = { date, slot, at: hm, picks: r.picks.slice(0, 20).map((p) => ({ code: p.code, name: p.name, score: p.score, role: p.role, theme: p.theme, flags: p.flags, nature: p.nature, close: p.close, ...(slot === "19:30" && p.nxtPrice > 0 ? { base: p.nxtPrice } : {}) })) }; // 9.29-185 경미 + 게이트 r1 3: 19:30 줄만 base = 그 회차 NXT 가격 · 15:20 줄은 base 없음 → fillNext 가 그날 정규장 종가(옛 줄과 같은 기준)를 씀
if (!isLive) log.rows = log.rows.filter((x) => !(x.date === date && x.slot === slot)).concat([row]).slice(-400);
// 9.29-185 중대2·경미: 확정(final) 안 된 줄만 · 40일 넘은 줄은 건너뜀 표시(한도 40종목을 영영 못 채우는 옛 줄이 차지하지 않게)
const old40 = addDays(date, -40);
if (!isLive) for (const x of log.rows) if (x.date < old40) for (const p of x.picks || []) if (!(p.next && p.next.final) && !p.nextSkip) p.nextSkip = "40일 넘음";
const need = isLive ? [] : [...new Set(log.rows.filter((x) => x.date < date && x.date >= old40).flatMap((x) => x.picks.filter((p) => !(p.next && p.next.final) && !p.nextSkip).map((p) => p.code)))].slice(0, 40);
const barsByCode = Object.fromEntries(stocks.map((s) => [s.code, s.bars]));
for (const c of need) { if (barsByCode[c]) continue; try { const b = parseSise(await get(`https://api.finance.naver.com/siseJson.naver?symbol=${c}&requestType=1&startTime=${d8(addDays(date, -45))}&endTime=${d8(date)}&timeframe=day`, { json: false })); let reg = null; try { reg = (await trendOf(c)).reg; } catch (e) { errors.push(`성과 정규장 종가 ${c}: ${e.message || e}`); } if (reg) barsByCode[c] = regularizeBars(b, reg); } catch (e) { errors.push(`성과 일봉 ${c}: ${e.message || e}`); } await sleep(120); } // 정규장 종가 못 받은 종목 = 이번엔 안 채움(다음 회차에 다시)
const filled = isLive ? 0 : fillNext(log.rows, barsByCode, { runDate: date }); log.updatedAt = Date.now();

console.log(`호가 기준 ${Math.round(r.obMin / 1e6) / 100}억(시장 ×${r.obRatio ?? "—"} · 오늘 ${r.marketAmt ?? "—"}억 · 쌓인 비율 ${Math.round(mt.elapsed * 1000) / 1000}(${mt.src}) · 평균 ${r.marketAvg20 ?? "—"}억 · ${obSrc})`); console.log(`검색기 ${date} ${slot}(${hm}) · 본 종목 ${r.scanned}(상위 ${top100.length} + 관심 ${pool.size - top100.length}) · 후보 ${r.picks.length} · 요청 ${requests} · 성과 채움 ${filled}`);
for (const p of r.picks.slice(0, 10)) console.log(`  ${p.score} ${p.name} [${p.theme}${p.role ? " " + p.role : ""}] ${p.rate}%${p.upper ? "(상한)" : ""} · 배수 ${p.mult}${p.multLive ? "(장중 환산)" : ""}/${p.prevMult} · ${p.nature}${p.orderbook ? ` · 호가 ${Math.round(p.orderbook.sell / 1e6) / 100}/${Math.round(p.orderbook.buy / 1e6) / 100}억` : ""}${p.fEst ? " · 외국계 " + p.fEst.net : ""}${p.flags.length ? " · " + p.flags.join(" ") : ""}`);
console.log("주도 테마(쏠림×상승): " + r.topThemes.map((t) => `${t.name} ${t.share}%·${t.rate}%`).join(" / ") + (r.thin.length ? " · 호가 얇아 뺌: " + r.thin.map((x) => x.name).join(",") : ""));
if (errors.length) console.log("참고(일부 실패):", errors.slice(0, 8).join(" / "));
if (args.dry) { console.log("(--dry: 저장 안 함)"); process.exit(0); }
writeJson("auto/picks.json", out); if (!isLive) writeJson("auto/observe/picks-log.json", log);
if (slot === "15:20") writeJson("auto/observe/picks-1520.json", rec1520Of({ date, at: hm, obMin: r.obMin, obRatio: r.obRatio, stocks, thin: r.thin })); // 게이트 r1 2: 19:30 이 읽을 15:20 호가 기록(하나만 · date 칸으로 같은 날 확인)
writeJson("auto/observe/picker-codes.json", codeCache); // 게이트 185 r2: 주석 안으로 들어가 저장 안 되던 것 되돌림(모든 회차 저장)
console.log("저장: auto/picks.json · auto/observe/picks-log.json" + (slot === "15:20" ? " · auto/observe/picks-1520.json" : ""));
