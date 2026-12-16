// 코스피200 야간선물 — 키 없이 받는 길 (2026-09-27 확인).
//   ① 네이버 코스피200 선물(FUT): 전날 낮 시장 마감가(15:45)와 지금 최근월물(예: "26.12.")
//   ② TradingView 공개 스캐너(scanner.tradingview.com/futures/scan): 같은 월물(KRX:K2IZ2026)의 마지막 가격 (20분 지연)
// 한국거래소 규칙(2025-06-09~): 야간 18:00~다음 날 06:00 (17:50~18:00 시가 단일가, 05:50~06:00 종가 단일가), 거래일은 다음 날(T+1),
// 기준가는 전날 정규장 기준가(정산가 = 보통 15:45 종가), 주가지수 상품 가격제한 ±8%.
// TradingView의 KRX 선물 세션은 "1800F-0600,0845-1546" — 야간장을 다음 거래일 막대의 앞부분으로 넣는다(2026-09-23 막대로 확인:
// 시가 1110.20·고가 1143.75가 그날 주간 범위 1115.65~1141.20 밖). 그래서 06:00~08:45 사이 마지막 가격 = 야간 종가다.
// 자기 점검: ②가 ①과 똑같으면 야간 거래를 못 잡은 것(휴장 다음 날이거나 TradingView에 야간이 안 들어옴)으로 보고
// 실패로 던진다 → 앱은 0%를 넣지 않고 손 입력 칸으로 남긴다.
// 어댑터 규약: quote(symbol) → { price, prevClose, time }  (prevClose = 전날 낮 마감가 → kind "pct"로 앱과 같은 값)

const M = "https://m.stock.naver.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128 Safari/537.36";
const MONTH = { 1: "F", 2: "G", 3: "H", 4: "J", 5: "K", 6: "M", 7: "N", 8: "Q", 9: "U", 10: "V", 11: "X", 12: "Z" };
const num = (s) => { const n = Number(String(s ?? "").replace(/,/g, "")); return s === null || s === undefined || s === "" || !Number.isFinite(n) ? null : n; };

// "26.12." → "K2IZ2026"
export function tvContract(month) {
  const m = /^(\d{2})\.(\d{1,2})/.exec(String(month || ""));
  if (!m || !MONTH[+m[2]]) throw new Error("tradingview: 월물 해석 실패 " + month);
  return "K2I" + MONTH[+m[2]] + "20" + m[1];
}

// 225 월물 교체일: 코스피200 선물 만기 = 그 달 둘째 목요일(휴장이면 앞 거래일로 당겨짐 — 늦춰지는 일은 없음) → 둘째 목요일 「다음 날」부터는 언제나 다음 분기 월물이 최근월물
//  12-11 실측: 만기(12-10) 다음 날 아침 네이버 integration.month 가 아직 「26.12.」 → 끝난 월물 가격(= 낮 마감가)을 받아 「못 잡음」 · 그 시각 TradingView 는 K2IH2027 만 값을 줌
export function secondThursday(yy, mm) { const y = 2000 + Number(yy), first = new Date(Date.UTC(y, Number(mm) - 1, 1)).getUTCDay(), day = 1 + ((4 - first + 7) % 7) + 7; return `${y}-${String(mm).padStart(2, "0")}-${String(day).padStart(2, "0")}`; }
// 네이버 월물 글자 + 오늘(KST 날짜) → { month, roll } · 만기 지난 월물이면 3달 뒤 분기 월물(3·6·9·12)
export function rollMonth(month, today) {
  const m = /^(\d{2})\.(\d{1,2})/.exec(String(month || "")); if (!m || !/^\d{4}-\d{2}-\d{2}$/.test(String(today || ""))) return { month, roll: false };
  if (today <= secondThursday(m[1], m[2])) return { month, roll: false };
  let y = Number(m[1]), mo = Number(m[2]) + 3; if (mo > 12) { mo -= 12; y += 1; }
  return { month: `${String(y).padStart(2, "0")}.${String(mo).padStart(2, "0")}.`, roll: true };
}

export function pickClose(json, ticker) {
  const row = json && Array.isArray(json.data) ? json.data.find((d) => d.s === ticker) : null;
  const close = row && Array.isArray(row.d) ? num(row.d[0]) : null;
  if (close === null) throw new Error("tradingview: " + ticker + " 가격 없음");
  return close;
}

async function getJson(url, opts, fetchImpl, timeoutMs) {
  const res = await fetchImpl(url, { ...opts, headers: { "User-Agent": UA, Accept: "application/json", ...(opts.headers || {}) }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error("HTTP " + res.status + " " + url.split("/")[2]);
  return res.json();
}

// TradingView의 전날 기준가 = 마지막 가격 - 전일 대비
export function pickBase(json, ticker) {
  const row = json && Array.isArray(json.data) ? json.data.find((d) => d.s === ticker) : null;
  const close = row ? num(row.d[0]) : null, chg = row ? num(row.d[2]) : null;
  return close !== null && chg !== null ? Math.round((close - chg) * 100) / 100 : null;
}
// 야간 종가가 확정된 뒤·주간장 시작 전(KST 06:00~08:45)에만 믿는다. 그 밖에는 진행 중인 야간값이나 주간값일 수 있다.
export function inNightWindow(now = new Date()) {
  const k = new Date(now.getTime() + 9 * 3600 * 1000), m = k.getUTCHours() * 60 + k.getUTCMinutes();
  return m >= 6 * 60 && m < 8 * 60 + 45;
}

// 228-4 야간장 진행 중 값(K200_NIGHT_LIVE · 18:00~06:00 KST · 화면 「야간」 칸 전용 · 아침 판정은 K200_NIGHT 확정값 그대로)
//  TradingView 공개 스캐너 update_mode = delayed_streaming_1200(20분 지연) · 기준가 = 네이버 FUT 오늘 낮 마감가 · 같은 값이면(야간 체결 아직 없음) 실패로 던짐 · ±8.5% 밖 실패
export function inNightSession(now = new Date()) { const k = new Date(now.getTime() + 9 * 3600 * 1000), m = k.getUTCHours() * 60 + k.getUTCMinutes(); return m >= 18 * 60 || m < 6 * 60; }
async function quoteLive({ fetchImpl, timeoutMs, now }) {
  if (!inNightSession(now)) throw new Error("야간장 시간 아님(18:00~06:00)");
  const nh = { headers: { Referer: M + "/" } };
  const [basic, integ] = await Promise.all([getJson(M + "/api/index/FUT/basic", nh, fetchImpl, timeoutMs), getJson(M + "/api/index/FUT/integration", nh, fetchImpl, timeoutMs)]);
  const dayClose = num(basic.closePrice); if (dayClose === null) throw new Error("네이버 선물 마감가 없음");
  const kst = new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10), ticker = "KRX:" + tvContract(rollMonth(integ.month, kst).month);
  const tv = await getJson("https://scanner.tradingview.com/futures/scan", { method: "POST", headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com", Referer: "https://www.tradingview.com/" }, body: JSON.stringify({ symbols: { tickers: [ticker] }, columns: ["close", "update_mode", "change_abs"] }) }, fetchImpl, timeoutMs);
  const night = pickClose(tv, ticker), row = tv.data.find((d) => d.s === ticker), mode = row && row.d ? String(row.d[1] || "") : "";
  if (Math.abs(night - dayClose) < 1e-9) throw new Error("야간 체결 값 아직 없음 (" + ticker + " = 낮 마감가 " + dayClose + ")");
  const pct = (night / dayClose - 1) * 100; if (Math.abs(pct) > 8.5) throw new Error("가격제한(±8%) 밖 값 " + pct.toFixed(2) + "%");
  const dl = /_(\d+)$/.exec(mode), delayMin = dl ? Math.round(Number(dl[1]) / 60) : null;
  return { price: night, prevClose: dayClose, time: null, detail: { ticker, night, dayClose, live: 1, delayMin, mode } };
}

export async function quote(symbol, { fetchImpl = fetch, timeoutMs = 10000, now = new Date() } = {}) {
  if (symbol === "K200_NIGHT_LIVE") return quoteLive({ fetchImpl, timeoutMs, now });
  if (symbol !== "K200_NIGHT") throw new Error("tradingview: 지원하지 않는 심볼 " + symbol);
  if (!inNightWindow(now)) throw new Error("야간선물은 아침 06:00~08:45 사이에만 확정값 — 손 입력");
  const nh = { headers: { Referer: M + "/" } };
  const [basic, integ] = await Promise.all([
    getJson(M + "/api/index/FUT/basic", nh, fetchImpl, timeoutMs),
    getJson(M + "/api/index/FUT/integration", nh, fetchImpl, timeoutMs),
  ]);
  const dayClose = num(basic.closePrice);
  if (dayClose === null) throw new Error("네이버 선물 마감가 없음");
  const kst = new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10), rl = rollMonth(integ.month, kst); /* 225 만기 다음 날 = 다음 월물 */
  const ticker = "KRX:" + tvContract(rl.month);
  const tv = await getJson("https://scanner.tradingview.com/futures/scan", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "https://www.tradingview.com", Referer: "https://www.tradingview.com/" },
    body: JSON.stringify({ symbols: { tickers: [ticker] }, columns: ["close", "update_mode", "change_abs"] }),
  }, fetchImpl, timeoutMs);
  const night = pickClose(tv, ticker), tvBase = pickBase(tv, ticker);
  if (rl.roll) {
    // 225 교체일: 네이버 낮 마감가 = 끝난 월물 값이라 기준가 = TradingView 새 월물 기준가(마지막 가격 − 전일 대비) · 두 월물 차(베이시스)라 0.3% 대신 2% 안만 믿음 · ±8.5% 검사 그대로
    if (tvBase === null) throw new Error("월물 교체일 기준가 없음 (" + ticker + ") — 손 입력");
    if (Math.abs(night - tvBase) < 1e-9) throw new Error("야간 거래를 못 잡음 (" + ticker + " = 기준가 " + tvBase + " · 월물 교체일) — 손 입력");
    if (Math.abs(tvBase / dayClose - 1) > 0.02) throw new Error("월물 교체일 기준가 차이 큼 (TradingView " + tvBase + " vs 네이버 " + dayClose + ") — 손 입력");
    const rp = (night / tvBase - 1) * 100;
    if (Math.abs(rp) > 8.5) throw new Error("가격제한(±8%) 밖 값 " + rp.toFixed(2) + "% — 손 입력");
    return { price: night, prevClose: tvBase, time: basic.localTradedAt || null, detail: { ticker, night, dayClose, tvBase, roll: true } };
  }
  if (Math.abs(night - dayClose) < 1e-9) throw new Error("야간 거래를 못 잡음 (" + ticker + " = 낮 마감가 " + dayClose + ") — 손 입력");
  // TradingView가 스스로 보는 전날 기준가와 네이버 낮 마감가가 0.3% 넘게 다르면(월물 교체·갱신 지연) 믿지 않는다
  if (tvBase !== null && Math.abs(tvBase / dayClose - 1) > 0.003) throw new Error("기준가 불일치 (TradingView " + tvBase + " vs 네이버 " + dayClose + ") — 손 입력");
  const pct = (night / dayClose - 1) * 100;
  if (Math.abs(pct) > 8.5) throw new Error("가격제한(±8%) 밖 값 " + pct.toFixed(2) + "% — 손 입력");
  return { price: night, prevClose: dayClose, time: basic.localTradedAt || null, detail: { ticker, night, dayClose, tvBase } };
}

export default { name: "tradingview", quote };
