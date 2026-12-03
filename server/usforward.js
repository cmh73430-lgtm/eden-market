// 미국장 테마 전진 기록 수집 — 9.29-105 원장 [2132] ③ (scripts/collect-auto.mjs 확정 close run 이 날짜 파일·latest 저장 「뒤」에 부른다 · 실패해도 날짜 파일 저장·종료 코드 무영향)
// 1) 오늘 아침 기록(morning.us · morning.signals.spx)으로 신호 한 줄을 넣고(fwdSignals · 같은 날짜 한 줄)
// 2) 신호가 있는 테마의 한국 대표 종목(FWD_KR) 오늘 일봉(네이버 chartUrl · 확정 run 이 C 등급에 쓰는 같은 주소)을 받아 시가 갭·시가→종가를 채운다
//    지난 줄(최근 5줄)에 빈 칸이 있으면 같이 채움(그날 일봉도 같은 응답 안에 있음) · 한 run 요청 상한 max · 전체 시간 상한 deadline(넘으면 남은 칸은 다음 run)
// 게이트 [2153] ①: 받은 파일(file)은 고치지 않는다(깊은 복사 뒤 작업) → 부르는 쪽이 「전 글자 ≠ 새 글자」로 저장을 정함(fwdShouldSave)
import { AUTO_DIR, chartUrl, candleRows } from "./auto.js";
import { regRows, scRegUrl, SC_EVENING_FROM } from "./scorecard.js";
import { fwdSignals, fwdAddRow, fwdPending, fwdBar, fwdKr, fwdSummary, fwdLine, FWD_KR } from "../shared/us-forward.js";
export const FWD_FILE = AUTO_DIR + "/observe/us-forward.json";
export const FWD_MAX = 30, FWD_BUDGET_MS = 60000;
// 일봉 줄의 종가만 정규장 종가로(저녁장 시작일 뒤 · 모르면 c = null)
export function regCandles(rows, reg) { const m = new Map((reg || []).map((r) => [r.date, r.close])); return (rows || []).map((r) => (r.date < SC_EVENING_FROM ? r : Object.assign({}, r, { c: m.get(r.date) ?? null }))); }
// 그 날 봉은 있는데 그 날이나 전날 정규장 종가를 모르는 종목이 있나
export const regMissing = (codes, bars, date) => codes.some((c) => { const xs = bars[c] || [], i = xs.findIndex((r) => r.date === date); return i >= 1 && (xs[i].c === null || xs[i - 1].c === null); });
export async function collectForward({ get, regGet = null, date, morning, themes, file, max = FWD_MAX, deadline = Infinity, now = () => Date.now() }) {
  const errors = []; let requests = 0, regReq = 0;
  const base = file ? JSON.parse(JSON.stringify(file)) : null; // 원본 무변경
  const row = morning ? fwdSignals(date, morning, themes) : null;
  const { file: f, added } = fwdAddRow(base, row);
  /* 201 다음 날 재확인: 당일 저녁에 채운 칸(px "eve")은 다음 거래일 run 이 같은 식으로 다시 계산 → 다르면 고치고 was(고치기 전) · px "reg" · 아직 모르면 그대로 두고 다음 run */
  const redo = f.rows.slice(-5).filter((r) => r.date < date).flatMap((r) => (r.themes || []).filter((t) => t && t.st && t.kr && t.px === "eve").map((t) => ({ date: r.date, k: t.k })));
  const need = [...redo, ...fwdPending(f)];
  const codes = [...new Set(need.flatMap((x) => FWD_KR[x.k] || []))];
  const bars = {}; // 코드 → 일봉 줄
  for (const c of codes) {
    if (requests >= max) { errors.push("요청 상한 " + max); break; }
    if (now() > deadline) { errors.push("시간 상한 — 남은 칸은 다음 run"); break; }
    /* 티켓 201: 일봉 종가는 저녁 값 → 시가만 쓰고 종가는 정규장 종가로 바꿈(모르면 null = 그 테마는 이번에 안 채움 → 다음 run) · 종목마다 요청 +1(상한 max 는 종목 수) */
    try { requests++; const raw = candleRows(await get(chartUrl(c, date)), 400); let reg = null; if (need.some((x) => x.date >= SC_EVENING_FROM)) { if (now() > deadline) throw new Error("시간 상한"); regReq++; reg = regRows(await (regGet || get)(scRegUrl(c))); } bars[c] = regCandles(raw, reg); } catch (e) { errors.push(c + ": " + String((e && e.message) || e).slice(0, 40)); }
  }
  let filled = 0, unknown = 0;
  for (const r of f.rows) {
    if (!need.some((x) => x.date === r.date)) continue;
    r.themes = (r.themes || []).map((t) => {
      const again = !!(t && t.kr && redo.some((x) => x.date === r.date && x.k === t.k)); if (!t || !t.st || (t.kr && !again)) return t;
      if ((FWD_KR[t.k] || []).some((c) => !bars[c]) || regMissing(FWD_KR[t.k] || [], bars, r.date)) { unknown++; return t; } // 대표 종목 하나라도 정규장 종가를 모르면 모름 → 다음 run
      const b = {}; for (const c of FWD_KR[t.k] || []) if (bars[c]) { const x = fwdBar(bars[c], r.date); if (x) b[c] = x; }
      const kr = fwdKr(t.k, b); if (!kr) return t; filled++; return Object.assign({}, t, { kr, px: r.date < date || r.date < SC_EVENING_FROM ? "reg" : "eve" }, again && JSON.stringify(kr) !== JSON.stringify(t.kr) ? { was: t.was || t.kr } : {});
    });
  }
  return { file: f, added, filled, requests, regReq, unknown, errors: errors.slice(0, 5), noMorning: !row };
}
// 저장할지: 새 줄이나 채운 칸이 있고, 부르기 전 파일 글자(oldText = JSON.stringify(받은 파일))와 다를 때만
export const fwdShouldSave = (r, oldText) => !!(r && (r.added || r.filled) && JSON.stringify(r.file) !== oldText);
export function fwdText(r) {
  if (!r) return "전진 기록 없음";
  return `전진 기록(미국장 테마): 새 줄 ${r.added}${r.noMorning ? "(오늘 아침 미국 값 없음)" : ""} · 한국 결과 채움 ${r.filled} · 요청 ${r.requests + (r.regReq || 0)}회${r.unknown ? " · 정규장 종가 모름 " + r.unknown + "칸(다음에)" : ""} · 줄 ${r.file.rows.length}` + (r.errors.length ? " · 참고 " + r.errors.join(" / ") : "") + " · " + (fwdLine(fwdSummary(r.file)) || "요약 없음");
}
