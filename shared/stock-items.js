// 234-6 [4124][4125][4131] 디렉터 「수급이랑 재료, 모멘텀도 항목에 넣어」 + 「이건 모든 테마 통일」: 종목 항목 공통 함수(계산만 · 순수 · 네트워크 0 · 실행 중 LLM 0 · 주문 0)
// 받는 쪽 = scripts/pick-leaders.mjs(picks.json items · 15:20 = auto/observe/items-log.json) · 화면 = standalone/app.js siHtml(주도테마 A·B·C·D 칸 · 메인 TOP3 · 주도주 후보 10 같은 모양·같은 순서)
// 근거 = 5인 패널 합의(원장 [4124] · 바로 넣을 것 ①밀림·윗꼬리 감점 ②회전율 「높음」 표시·기록 ③「재료 없는 급등」 표시 + 재료 기록) · 가중치·기준선 확정 = 20거래일 기록 뒤(지금 = 기록 중)
// 자료 없는 값 = null → 「확인 필요」(지어내지 않음)
export const SI = {
  DROP: 5,          // 모멘텀 감점 ①: 장중 고점 대비 5%↑ 밀림(picker.js fromHigh 와 같은 셈 = (현재가 ÷ 오늘 고가 − 1) × 100)
  WICK: 0.5,        //   또는 윗꼬리 김 = (고가 − max(현재가, 시가)) ÷ (고가 − 저가) ≥ 0.5 (picker.js chart.longWick 과 같은 셈)
  TURN_HIGH: 50,    // 회전율(당일 거래대금 ÷ 시총 × 100) 「높음」 = 50%↑(패널 수급 전문가: 하루에 시총 절반↑ 손바뀜) · 점수 X · 표시·기록만
  SURGE: 10,        // 급등 = 등락률 +10%↑(A칸 급등주 기준과 같은 값) · 관련 기사 0건 + 급등 = 「재료 확인 필요(관련 기사 0 · 공시 미집계)」(게이트 r1: 공시 안 세므로 「재료 없는」 단정 0) · 점수 X
  PEN: { drop: 1, fsell: 1 }, // ▶감점(점) 지금 두 개만◀ ①밀림·윗꼬리 ②외국계 창구 추정 매도 우위 · 반영 = D칸 ★ 고르기 · 후보 10 총점(1점 = (2N−2)/10 칸)만
  KEEP_DAYS: 60,    // 기록 보관 = 최근 60거래일(20거래일 검증 + 여유)
  NEWS_CAP: 5,      // 기사 건수 = 오늘 기사 최대 5건까지 셈(받는 함수가 5건까지만 남김 · 5 = 「5건↑」)
};
export const SI_RISK = "다음날 코스닥 오르면 대장 오름 63.4% · 내리면 24.0%(패널 실측)"; // 시장 위험 근거 문구(표시만)
export const SI_NOTE = "참고 · 기록 중(가중치·기준선은 20거래일 기록 뒤)";

const siN = (x) => typeof x === "number" && Number.isFinite(x);
const siR1 = (x) => (siN(x) ? Math.round(x * 10) / 10 : null);

// 오늘 봉 하나 → 고점 대비 %·윗꼬리 · bar = { o, h, l, c } · 고가 모름 = null
export function siMom(bar) {
  const b = bar || {}, o = b.o, h = b.h, l = b.l, c = b.c;
  if (!(siN(h) && h > 0 && siN(c) && c > 0)) return { fromHigh: null, wick: null };
  const fromHigh = siR1(Math.min(0, (c / h - 1) * 100)), rng = siN(l) && l > 0 ? h - l : null;
  const wick = rng !== null && rng > 0 && siN(o) && o > 0 ? (h - Math.max(c, o)) / rng >= SI.WICK : rng === 0 ? false : null;
  return { fromHigh, wick };
}
// 회전율 % = 거래대금(억) ÷ 시총(억) × 100
export const siTurn = (value, cap) => (siN(value) && value >= 0 && siN(cap) && cap > 0 ? siR1((value / cap) * 100) : null);

// 게이트 r1 ①: 재료 기사 = 기존 재료 기준(picker.js newsPick: 제목에 종목 이름 + 나쁜 기사·시황(「인기 검색」 등) 거름 + 오름·테마 낱말) 통과 기사만 셈 · pick = newsPick(넘겨 받음 · 이 파일은 화면에도 들어가 import 0) · 기사 목록 모름 = null
export function siNewsCount(items, name, theme, pick) {
  if (!Array.isArray(items) || typeof pick !== "function") return { n: null, title: null };
  const ok = items.filter((it) => it && typeof it.title === "string" && pick([it], [name], theme));
  return { n: ok.length, title: ok[0] ? ok[0].title : null };
}
// 앞 기록에서 이 종목 재료 이어진 날 수(오늘 뺌) · log = items-log 파일 · 같은 날 줄 = 안 셈
export function siMatPrev(log, code, date) {
  const rows = (log && Array.isArray(log.rows) ? log.rows : []).filter((r) => r && r.date && r.date < date).sort((a, b) => (a.date < b.date ? 1 : -1));
  let k = 0;
  for (const r of rows) { const x = r.items && r.items[code]; if (x && siN(x.news) && x.news > 0) k++; else break; }
  return k;
}

// 종목 하나: x = { code, name, rate, value(억), cap(억), bar{o,h,l,c}, news(오늘 기사 건수 | null), title, flow{date, frgn, inst, today}(외인·기관 순매수 주 · 네이버), fEst{net, at}(외국계 창구 추정 주), prevMat(앞 재료 이어진 날) }
export function siItem(x) {
  const X = x || {}, m = siMom(X.bar), rate = siN(X.rate) ? X.rate : null;
  const drop = m.fromHigh === null && m.wick === null ? null : (siN(m.fromHigh) && m.fromHigh <= -SI.DROP) || m.wick === true;
  const turn = siTurn(X.value, X.cap), news = siN(X.news) ? Math.min(X.news, SI.NEWS_CAP) : null;
  const mat = news === null ? null : news > 0 ? "있음" : rate !== null && rate >= SI.SURGE ? "기사 없는 급등" : "기사 없음"; // 기사 0 = 재료 확인 필요(공시 미집계)
  const fl = X.flow && (siN(X.flow.frgn) || siN(X.flow.inst)) ? X.flow : null, fe = X.fEst && siN(X.fEst.net) ? X.fEst : null;
  const fsell = fe ? fe.net < 0 : null, pen = { drop: drop === true ? SI.PEN.drop : 0, fsell: fsell === true ? SI.PEN.fsell : 0 };
  const it = { code: X.code ? String(X.code) : null, name: X.name || null, rate,
    mom: { fromHigh: m.fromHigh, wick: m.wick, drop, turn, turnHigh: turn === null ? null : turn >= SI.TURN_HIGH },
    mat: { news, state: mat, title: news > 0 && typeof X.title === "string" ? X.title.slice(0, 60) : null, days: news > 0 ? (siN(X.prevMat) ? X.prevMat : 0) + 1 : news === 0 ? 0 : null },
    sup: { frgn: fl && siN(fl.frgn) ? fl.frgn : null, inst: fl && siN(fl.inst) ? fl.inst : null, fd: fl ? fl.date || null : null, today: fl ? fl.today === true : null, fEst: fe ? fe.net : null, fAt: fe ? fe.at || null : null, fsell, prog: null },
    pen, penPt: pen.drop + pen.fsell };
  it.check = [it.mom.drop === null ? "밀림" : "", turn === null ? "회전율" : "", mat === null ? "재료" : "", fl ? "" : "외인·기관", fe ? "" : "외국계", "프로그램"].filter(Boolean);
  return it;
}
// 여러 종목 → { code: item } · 감점 표(code → 점)
export function siItems(xs) { const o = {}; for (const x of Array.isArray(xs) ? xs : []) if (x && x.code) o[String(x.code)] = siItem(x); return o; }
export const siPen = (items) => Object.fromEntries(Object.entries(items || {}).map(([c, it]) => [c, it && siN(it.penPt) ? it.penPt : 0]));

// 글(화면·시험 같은 함수) · 순서 = 모멘텀 → 재료 → 수급 늘 같음
const siSg = (v) => (v > 0 ? "+" : "") + Math.round(v).toLocaleString("ko-KR");
const siMd = (d) => (typeof d === "string" && d.length >= 10 ? Number(d.slice(5, 7)) + "-" + Number(d.slice(8, 10)) : "");
export function siShort(it) {
  if (!it) return "항목 확인 필요";
  const m = it.mom || {}, t = it.mat || {}, s = it.sup || {};
  const a = m.drop === true ? "밀림·꼬리 감점" : m.drop === false ? "밀림 없음" : "모멘텀 확인 필요";
  const b = t.state === "있음" ? "재료 있음" : t.state === "기사 없는 급등" ? "급등·재료 확인 필요" : "재료 확인 필요";
  const c = s.fsell === true ? "외국계 매도 감점" : s.fsell === false ? "외국계 매수" : "수급 확인 필요";
  return [a + (m.turnHigh ? " · 회전 높음" : ""), b, c].join(" · ");
}
// 기사 = 오늘 네이버 종목 뉴스 중 종목 이름이 들고 시황·나쁜 기사 아닌 것(picker.js newsPick 기준) · 공시는 안 셈
export function siFull(it) {
  if (!it) return ["모멘텀: 확인 필요", "재료: 확인 필요", "수급: 확인 필요"];
  const m = it.mom || {}, t = it.mat || {}, s = it.sup || {};
  const mom = "모멘텀: " + [siN(m.fromHigh) ? (m.fromHigh < 0 ? "고점 대비 " + m.fromHigh + "%" : "오늘 고점") : "고점 대비 확인 필요", m.wick === true ? "윗꼬리 김" : m.wick === false ? "" : "윗꼬리 확인 필요", m.drop === true ? "감점 " + SI.PEN.drop : "",
    siN(m.turn) ? "회전율 " + m.turn + "%" + (m.turnHigh ? " 높음" : "") + "(" + SI.TURN_HIGH + "%↑ = 높음 · 점수 X)" : "회전율 확인 필요"].filter(Boolean).join(" · ");
  const mat = "재료: " + (t.state === null || t.state === undefined ? "확인 필요" : t.state === "있음" ? "있음 · 관련 기사 " + (t.news >= SI.NEWS_CAP ? SI.NEWS_CAP + "건↑" : t.news + "건") + (t.days >= 2 ? " · " + t.days + "일째" : "") + (t.title ? " · " + t.title : "") : t.state === "기사 없는 급등" ? "확인 필요(+" + SI.SURGE + "%↑ 급등 · 관련 기사 0건 · 공시 미집계)" : "확인 필요(관련 기사 0건 · 공시 미집계)") + " · 점수 X";
  const sup = "수급: " + [s.frgn === null && s.inst === null ? "외인·기관 확인 필요" : "외인 " + (siN(s.frgn) ? siSg(s.frgn) + "주" : "—") + " · 기관 " + (siN(s.inst) ? siSg(s.inst) + "주" : "—") + (s.fd ? "(" + siMd(s.fd) + (s.today ? "" : " · 그날 값은 장 마감 뒤") + ")" : ""),
    siN(s.fEst) ? "외국계 추정 " + siSg(s.fEst) + "주" + (s.fsell ? " 매도 우위 · 감점 " + SI.PEN.fsell : " 매수 우위") : "외국계 확인 필요", "프로그램 확인 필요"].join(" · ");
  return [mom, mat, sup];
}
// 시장 위험 한 줄(표시만) · k = 코스닥 등락률(%) | null
export function siRisk(k) { return "시장 위험: 코스닥 " + (siN(k) ? (k > 0 ? "+" : "") + k + "%" + (k > 0 ? "(오름)" : k < 0 ? "(내림)" : "(보합)") : "확인 필요") + " · " + SI_RISK + " · 표시만"; }

// 15:20 기록(하루 1번 · 그날 첫 15:20 · 같은 날 안 덮음 · 최근 KEEP_DAYS) · row = { date, at, slot, items{code: 줄}, d{s1, s2}(D칸 두 안) }
export function siLogPut(old, row, keep = SI.KEEP_DAYS) {
  const f = old && Array.isArray(old.rows) ? { ...old, rows: old.rows.slice() } : { app: "jangjeon-cockpit", kind: "items-log", v: 1, rows: [] };
  f.rule = "하루 1번(그날 첫 15:20 회차) · 같은 날 다시 돌아도 안 덮음 · 최근 " + keep + "거래일 보관 · 종목 항목(모멘텀·재료·수급) + D칸 안1·안2 순서·★ · 20거래일 검증용";
  if (!row || !row.date || f.rows.some((x) => x && x.date === row.date)) return { file: f, put: false };
  f.rows = f.rows.concat([row]).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-keep); f.updatedAt = row.savedAt || null;
  return { file: f, put: true };
}
// 기록 한 종목(짧게) · 재료 제목 = 며칠째 같은 재료인지 볼 수 있게
export const siLogItem = (it) => ({ name: it.name, rate: it.rate, fromHigh: it.mom.fromHigh, wick: it.mom.wick, drop: it.mom.drop, turn: it.mom.turn, turnHigh: it.mom.turnHigh, news: it.mat.news, mat: it.mat.state, title: it.mat.title, matDays: it.mat.days, frgn: it.sup.frgn, inst: it.sup.inst, fd: it.sup.fd, fEst: it.sup.fEst, fsell: it.sup.fsell, pen: it.pen, penPt: it.penPt });
// D칸 한 안 → 기록(테마마다 종목 순서 코드 · ★)
export const siLogD = (R) => (R && Array.isArray(R.themes) ? R.themes.map((t) => ({ name: t.name, order: (t.stocks || []).map((s) => s.code), star: t.lead ? t.lead.code : null })) : null);
