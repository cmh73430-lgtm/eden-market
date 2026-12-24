// 235 정시 깨우기(클라우드) — 집 PC 가 꺼져도 수집이 제 시각에 돌게 하는 GitHub Actions 안의 「시계」.
//  근본 원인: GitHub 예약(schedule)은 실측 3~10시간 늦게 돈다 → 지금까지 집 PC 예약 작업(EdenCockpitWake · dispatch.ps1)이 5분마다 직접 깨웠다 → PC 꺼짐·절전·업데이트 재부팅이면 장중 칸이 늦거나 빔(12-16 장중 회차 62/80 · 장중 09:32 칸 5~6시간 늦음).
//  해결: 이 스크립트가 공개 저장소(eden-market · Actions 무료)의 작업 하나 안에서 1분마다 시계를 보고, 예약표 시각이 되면 수집 작업을 workflow_dispatch 로 바로 부른다.
//        GITHUB_TOKEN 으로 부른 workflow_dispatch 는 새 실행을 만든다(GitHub 규칙의 예외) → 열쇠·유료 서비스 0.
//        한 실행은 최대 6시간이라 5시간 45분 뒤 자기 자신을 다시 불러 이어 간다 + keeper.yml 예약(매시 11분·41분)이 끊겼을 때 다시 살림.
//  중복 0: 부르기 전에 같은 작업·같은 이름의 실행이 그 분(직전 90초)에 이미 있으면(집 PC 깨우기가 먼저 부름) 건너뜀 → PC 깨우기를 그대로 둬도 두 번 돌지 않음.
//  같은 실패 반복 0: 부르기 실패는 그 칸만 건너뛰고 로그 · 연속 30번 실패면 멈추고 실패로 끝냄(다음 keeper.yml 예약이 새로 시작 · 이슈 점검이 잡음).
//  242 부르는 곳 = 이 표 하나(주인) · eden/collect·picker·usmap.yml 의 GitHub 예약은 없앰(몇 시간 늦게 와서 제때 값을 덮거나 대기 자리를 빼앗음) · 집 PC 는 이 표(JOBS)를 그대로 가져다 빠진 칸만 부르는 예비.
//  사용: node scripts/keeper.mjs [--minutes=345] [--dry]  (환경 GITHUB_TOKEN · GITHUB_REPOSITORY)
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

// ---- 예약표 (UTC cron · KST = UTC+9) — 수집·검색기·업종 지도를 부르는 시각은 여기 한 곳뿐(242) · 고정 칸(inputs.cron)은 server/slot.js SLOTS 와 같은 글자(test/owner242 가 대조) ----
//  inputs 는 집 PC 깨우기와 같은 꼴로(when=live 등) → 실행 이름이 같아 중복 검사가 맞음
//  fill = 이 칸이 빠졌을 때 늦게라도 부를 분(예비 깨우기가 씀 · 없으면 늦게 부르지 않음 · 칸 창(slot.js until · 검색기 PICK_WIN) 안쪽으로만)
export const JOBS = [
  { wf: "collect.yml", cron: "10 21 * * 0-4", inputs: { when: "morning" }, fill: 120 }, // 06:10 아침(미국장 마감 뒤 · 173)
  { wf: "collect.yml", cron: "35 21 * * 0-4", inputs: { cron: "35 21 * * 0-4" } },    // 06:35 아침 칸
  { wf: "collect.yml", cron: "5 22 * * 0-4", inputs: { cron: "5 22 * * 0-4" } },      // 07:05 아침 칸
  { wf: "collect.yml", cron: "10 22 * * 0-4", inputs: { when: "morning" } },          // 07:10 아침(173)
  { wf: "collect.yml", cron: "5 23 * * 0-4", inputs: { cron: "5 23 * * 0-4" }, fill: 35 }, // 08:05 아침 칸
  { wf: "collect.yml", cron: "20 23 * * 0-4", inputs: { cron: "5 23 * * 0-4" } },     // 08:20 아침 최종 한 번 더(08:05 칸으로 · 242: 예전엔 집 PC 만 부름)
  { wf: "collect.yml", cron: "*/5 23 * * 0-4", inputs: { when: "prelive" } },         // 08:00~08:55 프리장
  { wf: "collect.yml", cron: "32 0 * * 1-5", inputs: { cron: "32 0 * * 1-5" } },      // 09:32 장중 칸
  { wf: "collect.yml", cron: "*/5 0-6 * * 1-5", inputs: { when: "live" } },           // 09:00~15:55 장중 실시간(창 밖은 수집기가 건너뜀)
  { wf: "collect.yml", cron: "0 7 * * 1-5", inputs: { cron: "0 7 * * 1-5" } },        // 16:00 오후 4시 기준
  { wf: "collect.yml", cron: "20 7 * * 1-5", inputs: { cron: "20 7 * * 1-5" } },      // 16:20 마감
  { wf: "collect.yml", cron: "*/5 7-10 * * 1-5", inputs: { when: "afterlive" } },     // 16:00~19:55 애프터 실시간
  { wf: "collect.yml", cron: "0,5 11 * * 1-5", inputs: { when: "afterlive" } },       // 20:00·20:05
  { wf: "collect.yml", cron: "45 10 * * 1-5", inputs: { cron: "45 10 * * 1-5" } },    // 19:45 마감
  { wf: "collect.yml", cron: "20 11 * * 1-5", inputs: { cron: "20 11 * * 1-5" }, fill: 695 }, // 20:20 마감 확정
  { wf: "collect.yml", cron: "0 14 * * 1-5", inputs: { cron: "20 11 * * 1-5" } },     // 23:00 마감 보충(20:20 칸으로 · 종목 수급이 늦게 올라와 20:20 에는 close.full 이 안 생김 · 242: 예전엔 늦게 온 GitHub 예약이 우연히 채움)
  { wf: "collect.yml", cron: "0 17 * * 1-5", inputs: { cron: "20 11 * * 1-5" } },     // 02:00 마감 보충 한 번 더(이미 close.full 이면 수집기가 저장 0)
  { wf: "collect.yml", cron: "*/5 7-22 * * 1-5", inputs: { when: "night" } },        // 16:00~07:55 야간 지표(따로 묶음 collect-night · 15:45~07:55 밖은 수집기가 건너뜀)
  { wf: "picker.yml", cron: "5-55/5 0 * * 1-5", inputs: {} },                          // 09:05~ 검색기 수시
  { wf: "picker.yml", cron: "*/5 1-5 * * 1-5", inputs: {} },
  { wf: "picker.yml", cron: "0,5 6 * * 1-5", inputs: {} },                             // ~15:05
  { wf: "picker.yml", cron: "20 6 * * 1-5", inputs: { slot: "15:20" }, fill: 15 },     // 15:20 정규장 종배
  { wf: "picker.yml", cron: "30 10 * * 1-5", inputs: { slot: "19:30" }, fill: 30 },    // 19:30 NXT 종배
  { wf: "usmap.yml", cron: "20 21 * * 0-4", inputs: {}, fill: 130 },                   // 06:20 미국 업종 지도
  { wf: "usmap.yml", cron: "20 22 * * 0-4", inputs: {} },                              // 07:20
];

// cron 한 칸: * · */n · a · a-b · a-b/n · 쉼표 목록
export function fieldMatch(expr, v) {
  return String(expr).split(",").some((part) => {
    const m = /^(\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/.exec(part.trim()); if (!m) return false;
    const step = m[4] ? Number(m[4]) : 1, lo = m[1] === "*" ? 0 : Number(m[2]), hi = m[1] === "*" ? 99 : m[3] !== undefined ? Number(m[3]) : m[4] ? 99 : lo;
    return v >= lo && v <= hi && (v - lo) % step === 0;
  });
}
export function cronMatch(cron, d) {
  const [mi, h, dom, mon, dow] = String(cron).trim().split(/\s+/);
  return fieldMatch(mi, d.getUTCMinutes()) && fieldMatch(h, d.getUTCHours()) && fieldMatch(dom, d.getUTCDate()) && fieldMatch(mon, d.getUTCMonth() + 1) && fieldMatch(dow, d.getUTCDay());
}
// 그 분(UTC)에 부를 작업 — 같은 작업·같은 inputs 는 하나로
export function dueJobs(d, jobs = JOBS) {
  const seen = new Set(), out = [];
  for (const j of jobs) { if (!cronMatch(j.cron, d)) continue; const k = j.wf + JSON.stringify(j.inputs); if (seen.has(k)) continue; seen.add(k); out.push(j); }
  // 같은 묶음(collect)은 「돌고 있는 1 + 기다리는 1」만 남고 더 새 대기가 옛 대기를 취소한다 → 실시간(when) 먼저, 칸 고정(cron·slot) 마지막에 불러 칸 실행이 취소되지 않게
  return out.sort((a, b) => (a.inputs.when ? 0 : 1) - (b.inputs.when ? 0 : 1));
}
// 실행 이름(run-name) — eden/*.yml 의 run-name 과 같은 꼴: 「작업이름 + 첫 입력값(when → cron → slot) 또는 예약 글자」
export const WF_NAME = { "collect.yml": "collect", "picker.yml": "picker", "usmap.yml": "usmap" };
export function runTitle(j) { const i = j.inputs || {}; return (WF_NAME[j.wf] + " " + (i.when || i.cron || i.slot || "")).trim(); }
// 이미 누가 불렀나: 같은 작업 · 같은 이름 · fromMs 뒤에 만든 실행 (예약 실행은 이름이 예약 글자라 다름 → 늦게 온 예약과는 안 겹침 · 수집기가 칸 창으로 걸러 냄)
export function alreadyRun(runs, title, fromMs) { return (runs || []).some((r) => String(r.display_title || "").trim() === title && Date.parse(r.created_at) >= fromMs); }

// ---- 실행 ----
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith("--" + k + "=")); return a ? a.slice(k.length + 3) : d; };
const DRY = process.argv.includes("--dry");
const REPO = process.env.GITHUB_REPOSITORY || "cmh73430-lgtm/eden-market";
async function gh(path, opt = {}) {
  const r = await fetch("https://api.github.com/" + path, { ...opt, signal: AbortSignal.timeout(20000), headers: { authorization: "Bearer " + process.env.GITHUB_TOKEN, accept: "application/vnd.github+json", "content-type": "application/json" } });
  if (!r.ok) throw new Error("GitHub " + r.status + " " + path.split("?")[0]);
  return r.status === 204 ? null : r.json();
}
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const kst = (d) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(5, 16).replace("T", " ");
async function fire(j, minuteMs) {
  const title = runTitle(j);
  try {
    const runs = await gh(`repos/${REPO}/actions/workflows/${j.wf}/runs?event=workflow_dispatch&per_page=30`);
    if (alreadyRun(runs && runs.workflow_runs, title, minuteMs - 90e3)) { console.log(kst(new Date(minuteMs)), "이미 실행됨(다른 깨우기) —", title); return true; }
    if (DRY) { console.log(kst(new Date(minuteMs)), "[dry] 부름", title); return true; }
    await gh(`repos/${REPO}/actions/workflows/${j.wf}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main", inputs: j.inputs }) });
    console.log(kst(new Date(minuteMs)), "부름", title); return true;
  } catch (e) { console.log(kst(new Date(minuteMs)), "부르기 실패", title, e.message); return false; }
}
async function main() {
  const limitMs = Number(arg("minutes", "345")) * 60e3, start = Date.now(); let fails = 0, lastMin = Math.floor(Date.now() / 60e3) - 1;
  console.log("정시 깨우기 시작", kst(new Date()), "KST ·", REPO, DRY ? "(dry)" : "");
  while (Date.now() - start < limitMs) {
    const nowMin = Math.floor(Date.now() / 60e3);
    for (let m = lastMin + 1; m <= nowMin; m++) { // 밀린 분도 차례로(한 분도 안 빠짐) · 단 5분 넘게 밀린 분은 버림(늦은 값 0)
      if (nowMin - m > 5) continue;
      const d = new Date(m * 60e3);
      for (const j of dueJobs(d)) { const ok = await fire(j, m * 60e3); fails = ok ? 0 : fails + 1; if (fails >= 30) { console.log("연속 30번 실패 — 멈춤(다음 keeper.yml 예약이 새로 시작)"); process.exit(1); } }
    }
    lastMin = nowMin;
    // 다음 분 시작 + 40초(집 PC 깨우기가 먼저 부를 틈) 까지 대기
    const next = Math.min((nowMin + 1) * 60e3 + 40e3, start + limitMs); await sleep(Math.max(1000, next - Date.now()));
  }
  if (!DRY) { try { await gh(`repos/${REPO}/actions/workflows/keeper.yml/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main" }) }); console.log("다음 정시 깨우기 불러 둠"); } catch (e) { console.log("이어 부르기 실패(다음 keeper.yml 예약이 다시 살림):", e.message); } }
}
// 242 직접 실행인지: 실제 경로로 비교(윈도 「file:///E:/…」 꼴 · 연결 폴더 E:→D: 에서도 맞음 — 예전 글자 비교는 윈도에서 늘 거짓이라 출력 0·끝 번호 0 으로 조용히 끝났음)
const _isMain = (() => { try { return !!process.argv[1] && realpathSync(fileURLToPath(import.meta.url)).toLowerCase() === realpathSync(process.argv[1]).toLowerCase(); } catch (e) { return false; } })();
if (_isMain) main().catch((e) => { console.error(e); process.exit(1); });
