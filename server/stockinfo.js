// 226 종목 상세 수집 (표시용 · 선정·채점 무관): 네이버 증권 휴대폰 API(이미 쓰는 자료원 · 키·유료 0)
//  live run 에서 상위 종목(거래대금·상승률·테마 대장 합쳐 최대 MAX 개)만 · 시세(basic+integration)는 회차마다 · 실적(finance/annual)은 하루 1번 · 뉴스는 30분마다
//  결과 = live.stk { 코드: { n 이름 · p 현재가 · c 전일대비 · r 등락률 · at 시각 · i {전일·시가…} · f 실적 · ne 뉴스 · fd 실적 받은 날 · nt 뉴스 받은 ms } }
const BASE = "https://m.stock.naver.com/api";
export const MAX = 20;
export const REQ_CAP = 70; // 회차당 요청 하드 상한(넘으면 뒤(순위 낮은) 종목부터 건너뜀)
const UA = { "user-agent": "Mozilla/5.0 (eden-cockpit)", accept: "application/json" };
const KEYS = ["전일", "시가", "고가", "저가", "거래량", "대금", "시총", "외인소진율", "52주 최고", "52주 최저", "PER", "EPS", "PBR", "BPS", "배당수익률", "주당배당금"];
async function getJson(url, fetchImpl, timeoutMs) {
  const r = await fetchImpl(url, { headers: UA, signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw new Error("stockinfo " + r.status);
  return r.json();
}
export function pickCodes(live, max = MAX) {
  const top = ((live && live.rankB && live.rankB.top) || []).filter((r) => r && /^[0-9A-Z]{6}$/.test(r.code));
  const byVal = top.slice().sort((a, b) => b.value - a.value).slice(0, 10).map((r) => r.code);
  const nm = {}; top.forEach((r) => { nm[r.code] = r.name; });
  const u = (((live && live.rankN) || {}).raw || {}).u || [];
  const byRate = [...top.map((r) => [r.code, r.rate]), ...u.filter((x) => nm[x[0]] === undefined || true).map((x) => [x[0], x[1]])].sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 14);
  const leads = ((live && live.themes) || []).slice(0, 3).map((t) => t && t.lead && t.lead.code).filter(Boolean);
  return [...new Set([...leads, ...byVal, ...byRate])].filter((c) => /^[0-9A-Z]{6}$/.test(c)).slice(0, max);
}
export function parseQuote(basic, integ) {
  const num = (s) => Number(String(s || "").replace(/,/g, ""));
  const i = {}; ((integ && integ.totalInfos) || []).forEach((x) => { if (KEYS.includes(x.key)) i[x.key] = x.value + (x.valueDesc && /PER|EPS|PBR|BPS|배당/.test(x.key) ? " (" + x.valueDesc + ")" : ""); });
  const mkn = basic && basic.stockExchangeType && basic.stockExchangeType.nameKor;
  return { n: (basic && basic.stockName) || (integ && integ.stockName) || "", mk: mkn || "", p: num(basic && basic.closePrice), c: num(basic && basic.compareToPreviousClosePrice) * (basic && basic.compareToPreviousPrice && /FALL|LOWER/.test(basic.compareToPreviousPrice.name) ? -1 : 1), r: num(basic && basic.fluctuationsRatio), at: basic && basic.localTradedAt ? String(basic.localTradedAt).slice(11, 16) : "", i, ind: integ && integ.industryCode || "" };
}
export function parseFin(j) {
  const fi = j && j.financeInfo; if (!fi) return null;
  const cols = (fi.trTitleList || []).filter((t) => t.isConsensus === "N").slice(-3);
  const row = (t) => { const r = (fi.rowList || []).find((x) => x.title === t); return r ? cols.map((c) => { const v = r.columns && r.columns[c.key]; return v ? { v: v.value, m: v.cx === "minus" } : null; }) : []; };
  const last = (t) => { const r = row(t).slice(-1)[0]; return r ? r.v : ""; };
  return { y: cols.map((c) => c.title), rev: row("매출액"), op: row("영업이익"), ni: row("당기순이익"), roe: last("ROE"), debt: last("부채비율") };
}
export function parseNews(j) {
  const items = Array.isArray(j) && j[0] && Array.isArray(j[0].items) ? j[0].items : [];
  return items.slice(0, 5).map((x) => ({ t: x.titleFull || x.title, o: x.officeName, dt: x.datetime, oid: x.officeId, aid: x.articleId }));
}
export async function collectStk(live, prev, { fetchImpl = fetch, timeoutMs = 8000, now = Date.now(), date = "", max = MAX, cap = REQ_CAP, log = console.log } = {}) {
  const old = (prev && prev.stk && prev.date === live.date) ? prev.stk : {};
  const codes = pickCodes(live, max), out = {};
  let req = 0, skipped = 0;
  const call = async (url) => { if (req >= cap) throw new Error("요청 상한"); req++; return getJson(url, fetchImpl, timeoutMs); }; // 실패한 요청도 셈
  const one = async (code) => {
    const o = old[code] || {};
    if (req + 2 > cap) { skipped++; if (o && o.n) out[code] = o; return; }
    try {
      const [b, g] = await Promise.all([call(`${BASE}/stock/${code}/basic`), call(`${BASE}/stock/${code}/integration`)]);
      const e = Object.assign({}, o, parseQuote(b, g));
      if ((o.fd !== (date || live.date) || !o.f) && req < cap) { try { e.f = parseFin(await call(`${BASE}/stock/${code}/finance/annual`)); e.fd = date || live.date; } catch (x) { /* 실적 못 받음 = 빈칸 */ } }
      if ((!o.nt || now - o.nt > 30 * 60000) && req < cap) { try { e.ne = parseNews(await call(`${BASE}/news/stock/${code}?pageSize=5&page=1`)); e.nt = now; } catch (x) { /* 뉴스 못 받음 */ } }
      out[code] = e;
    } catch (e) { if (o && o.n) out[code] = o; /* 실패 = 직전 값 유지(없으면 빈칸) */ }
  };
  for (let k = 0; k < codes.length; k += 4) await Promise.all(codes.slice(k, k + 4).map(one));
  if (skipped) log(`종목 상세 요청 상한 ${cap} 도달 — ${skipped}개 종목 건너뜀(직전 값 유지)`);
  return { stk: out, req, skipped };
}
