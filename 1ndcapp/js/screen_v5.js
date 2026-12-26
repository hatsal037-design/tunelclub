/* 큰 화면 v5 — 애플 결(2026-10-25 햇살님 확정, 시안 시안/자리판_20261025/v2/큰화면_v5m). 받은 공개 정보(display.public)만으로 그린다 — 판정하지 않는다.
   · 자리: 경우마다 손으로 맞춘 배치표(screen_table.js) · 산 자리 흰 동그라미, 죽으면 번호 자리에 죽은 까닭 기호(밤 = 달 · 처형 = ✕), 공개된 편은 얇은 색 테, 지명은 투표 색 고리
   · 오른쪽 정보 칸: 순환 표시(링 | 카드 — 진행자 설정 p.cycle) + 숫자 셋(살아 있음·죽음·유령표) + 판 흐름(최근 낮·밤부터, 남는 높이에 맞춰 오래된 것부터 접음)
   · 가운데: 토론은 «잠금 화면» 결 시계(작은 머리글 + 큰 숫자 + 남은 시간 막대), 그 밖 장면은 머리글 + 큰 이름 + 한 줄
   · 무대는 1080 점 높이 · 폭 = 창 비율(4:3~21:9) × 1080, 통째로 줄여 맞춘다. 안전 여백 위아래 60 · 양옆 80
   같은 그림을 아이폰 AirPlay(ExternalPublicView.swift)가 SwiftUI 로 그린다 — 이 파일을 고치면 거기도 */
import { TABLE } from './screen_table.js?v=f55687dd0c';   // 참가 웹 «지금 판»(me/me.js)도 여기 APC·CUR·josa·ico·cycle·geo 를 가져다 쓴다(2026-10-26 v6d — 같은 그림을 복제하지 않는다)
import { narrTr } from './i18n_dom.js?v=f55687dd0c';   // 다른 말이면 순환 표시 글을 재기 전에 바꾼다(반증 검토 2026-10-25 — 영어 «Morning announcement» 가 칸 밖으로)

const PH = ['밤', '아침', '토론', '지명', '투표', '처형'];
const PHK = i => i === 1 ? '아침 발표' : PH[i];   // 1 = 아침(번호로, 2026-11-04)
export const APC = { day: ['#5856D6', '#FF9500', '#32ADE6', '#007AFF', '#30B0C7', '#AF52DE'], night: ['#5E5CE6', '#FF9F0A', '#64D2FF', '#0A84FF', '#40C8E0', '#BF5AF2'] };
export const APF = [.2, .08, .34, .13, .14, .11], APCUM = APF.reduce((a, f) => (a.push(a[a.length - 1] + f), a), [0]);
const TEAL = '#30B0C7', RED = '#ff3b30', BLUE = '#007aff';
export const SIDEC = { good: '#007aff', evil: '#ff3b30', neutral: '#34c759' };
export const josa = (w, a, b) => { w = String(w || ''); const c = w.charCodeAt(w.length - 1); return w + (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? a : b); };   // 받침 있으면 «이»
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ctx = document.createElement('canvas').getContext('2d');
const tw = (t, fs, wt = 500) => { ctx.font = wt + ' ' + fs + 'px -apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif'; return ctx.measureText(t).width; };

/* 장면 → 순환 칸(밤 0 · 아침 1 · 토론 2 · 지명 3 · 투표 4 · 처형 5), 순환이 없는 장면은 null */
export const CUR = { night: 0, dawn: 1, discussion: 2, nomination: 3, voting: 4, confirmed: 4, execution: 5 };
const curOf = p => ({ pick: 3, repick: 3, defense: 3, vote: 4, saved: 4 })[p.mafiaStep] ?? CUR[p.scene];   // 오리지널 마피아 걸음(2026-11-25, 아이폰 PV5.cur 와 같게)
/* 이 파일이 그리는 장면 — 대기·직업 공개·복기·이번 판 안내 룰 설명·안내 천이 있는 준비는 옛 그림(따로 확정한 디자인) */
export function usesV5(p) {
  if (!p || !p.seats || !p.seats.length) return false;
  if (p.scene === 'waiting') return false;
  if (p.scene === 'ended') return !p.endReplay;   // 직업 공개도 이 자리판에(이름 옆 직업 아이콘·이름, 2026-10-25) — 날짜별 복기만 옛 그림
  if (p.scene === 'prep') return !p.briefing;
  return p.scene in CUR;
}

/* ── 기호(SF Symbols 를 닮게 — 24 격자) ── */
function apIc(i, x, y, sz, c, bg = 'var(--bg)') { let b = '';
  if (i === 0) b = `<path d="M14 2A10 10 0 1 0 22 15.5A8 8 0 0 1 14 2Z" fill="${c}"/>`;
  if (i === 1) b = `<path d="M5 16A7 7 0 0 1 19 16Z" fill="${c}"/><rect x="2" y="17.5" width="20" height="2.4" rx="1.2" fill="${c}"/><g stroke="${c}" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="6"/><line x1="4.6" y1="7.6" x2="6.7" y2="9.7"/><line x1="19.4" y1="7.6" x2="17.3" y2="9.7"/></g>`;
  if (i === 2) b = `<path d="M3 3h11a2.5 2.5 0 0 1 2.5 2.5v5A2.5 2.5 0 0 1 14 13H7l-3.5 3v-3A2.5 2.5 0 0 1 .5 10.5v-5A2.5 2.5 0 0 1 3 3Z" fill="${c}" opacity=".55"/><path d="M10 9h11a2.5 2.5 0 0 1 2.5 2.5v5A2.5 2.5 0 0 1 21 19h-.5v3L17 19h-7a2.5 2.5 0 0 1-2.5-2.5v-5A2.5 2.5 0 0 1 10 9Z" fill="${c}"/>`;
  if (i === 3) b = `<circle cx="12" cy="12" r="8.6" fill="none" stroke="${c}" stroke-width="2.6"/><circle cx="12" cy="12" r="3.4" fill="${c}"/><g stroke="${c}" stroke-width="2.6" stroke-linecap="round"><line x1="12" y1="1" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="23"/><line x1="1" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="23" y2="12"/></g>`;
  if (i === 4) b = `<rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="${c}"/><path d="M7 12.4l3.4 3.4L17.2 8.6" fill="none" stroke="${bg}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (i === 5) b = `<circle cx="12" cy="12" r="10.5" fill="${c}"/><path d="M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6" stroke="${bg}" stroke-width="2.6" stroke-linecap="round"/>`;
  if (i === 'flag') b = `<path d="M5 2.5v19" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/><path d="M6 3.5h13l-3 4.5 3 4.5H6Z" fill="${c}"/>`;
  if (i === 'pause') b = `<rect x="5" y="4" width="5" height="16" rx="1.5" fill="${c}"/><rect x="14" y="4" width="5" height="16" rx="1.5" fill="${c}"/>`;
  return `<g transform="translate(${x - sz / 2},${y - sz / 2}) scale(${sz / 24})">${b}</g>`; }
export const ico = (k, sz, c, bg) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" style="flex:none;overflow:visible">${apIc(k, 12, 12, 24, c, bg)}</svg>`;

/* ── 순환 표시 ── */
function stad(hw, r) { const q = Math.PI * r / 2, L = 4 * hw + 2 * Math.PI * r, d = `M${-hw - r},0 A${r},${r} 0 0 1 ${-hw},${-r} H${hw} A${r},${r} 0 0 1 ${hw},${r} H${-hw} A${r},${r} 0 0 1 ${-hw - r},0`;
  const pt = t => { t = ((t % L) + L) % L; let a; if (t < q) { a = Math.PI + t / r; return [-hw + r * Math.cos(a), r * Math.sin(a)]; } t -= q; if (t < 2 * hw) return [-hw + t, -r]; t -= 2 * hw;
    if (t < Math.PI * r) { a = -Math.PI / 2 + t / r; return [hw + r * Math.cos(a), r * Math.sin(a)]; } t -= Math.PI * r; if (t < 2 * hw) return [hw - t, r]; t -= 2 * hw; a = Math.PI / 2 + t / r; return [-hw + r * Math.cos(a), r * Math.sin(a)]; };
  const seg = (a, b, attr) => { if (b <= a) return ''; if (b <= 0) { a += L; b += L; } const dash = (s, e) => `<path d="${d}" fill="none" stroke-dasharray="${e - s} ${L * 2}" stroke-dashoffset="${-s}" ${attr}/>`; return a < 0 ? dash(L + a, L) + dash(0, b) : dash(a, b); };
  const nrm = (x, y) => { if (Math.abs(x) <= hw) return [0, Math.sign(y)]; const c = Math.sign(x) * hw, dd = Math.hypot(x - c, y); return [(x - c) / dd, y / dd]; };
  return { L, pt, seg, nrm }; }
/* g0 = 지금 칸 게이지(0~1, 잴 수 없는 구간은 null) */
export function cycle(kind, cur, g0, night, L) { const C = APC[night ? 'night' : 'day'], phN = i => L ? L.ph[i] : narrTr(PHK(i)), nm = phN(cur);   // L = {ph:[6], next} — 참가 웹은 자기 화면 말(i18n)로 넘긴다(2026-11-15 영어 화면에 «토론»이 남음)
  if (kind !== 'card') { const T = stad(106, 54), L = T.L, sA = x => (x - .1) * L, w = 18, gap = 13; let g = '';
    PH.forEach((p, i) => { if (i !== cur) g += T.seg(sA(APCUM[i]) + gap, sA(APCUM[i + 1]) - gap, `stroke="${i < cur ? 'var(--g2)' : 'var(--g5)'}" stroke-width="${w}" stroke-linecap="round"`); });
    const a = sA(APCUM[cur]) + gap, b = sA(APCUM[cur + 1]) - gap;
    g += g0 == null ? T.seg(a, b, `stroke="${C[cur]}" stroke-width="${w}" stroke-linecap="round"`) : T.seg(a, b, `stroke="${C[cur]}" stroke-opacity=".25" stroke-width="${w}" stroke-linecap="round"`) + T.seg(a, a + (b - a) * Math.max(.02, g0), `stroke="${C[cur]}" stroke-width="${w}" stroke-linecap="round"`);
    PH.forEach((p, i) => { const [x, y] = T.pt(sA(APCUM[i] + APF[i] / 2)), [nx, ny] = T.nrm(x, y); g += apIc(i, x + nx * 36, y + ny * 36, i === cur ? 32 : 26, i === cur ? C[cur] : i < cur ? 'var(--g2)' : 'var(--sec)'); });
    const t0 = tw(nm, 57, 700), fs = t0 > 240 ? 57 * 240 / t0 : 57, t = t0 * fs / 57, x0 = -(t + 56) / 2; g += apIc(cur, x0 + 22, 0, 44, C[cur]) + `<text x="${x0 + 56}" y="${fs * .35}" font-size="${fs}" font-weight="700" fill="var(--fg)">${esc(nm)}</text>`;   // 링 안쪽 폭을 넘는 말(영어)만 줄인다
    return `<svg class="cyc" width="440" height="224" viewBox="-220 -112 440 224">${g}</svg>`; }
  const W = 380, x0 = -190; let g = `<rect x="-218" y="-98" width="436" height="196" rx="34" fill="var(--mat)" stroke="var(--matl)" stroke-width="1.5"/>`;
  { const t0 = tw(nm, 57, 700), fs = t0 > 330 ? 57 * 330 / t0 : 57; g += apIc(cur, -170, -40, 48, C[cur]) + `<text x="-136" y="${-40 + fs * .37}" font-size="${fs}" font-weight="700" fill="var(--fg)">${esc(nm)}</text>`; }
  PH.forEach((p, i) => { const a = x0 + APCUM[i] * W + (i ? 2.5 : 0), b = x0 + APCUM[i + 1] * W - (i < 5 ? 2.5 : 0), w = b - a, y = 14, h = 14;
    if (i !== cur) g += `<rect x="${a}" y="${y}" width="${w}" height="${h}" rx="7" fill="${i < cur ? 'var(--g2)' : 'var(--g5)'}"/>`;
    else if (g0 == null) g += `<rect x="${a}" y="${y}" width="${w}" height="${h}" rx="7" fill="${C[i]}"/>`;
    else g += `<rect x="${a}" y="${y}" width="${w}" height="${h}" rx="7" fill="${C[i]}" opacity=".25"/><rect x="${a}" y="${y}" width="${Math.max(h, w * g0)}" height="${h}" rx="7" fill="${C[i]}"/>`; });
  const n = (cur + 1) % 6; g += `<text x="-190" y="72" font-size="27" fill="var(--sec)">${esc(L ? L.next : narrTr('다음'))}</text>` + apIc(n, -120, 63, 26, 'var(--sec)', 'var(--mat)') + `<text x="-100" y="72" font-size="27" font-weight="600" fill="var(--sec)">${esc(phN(n))}</text>`;
  return `<svg class="cyc" width="440" height="210" viewBox="-220 -105 440 210" style="overflow:visible">${g}</svg>`; }

/* ── 시계(토론) — 남은 시간·막대는 tick 이 1초마다 고친다 ── */
export function timerLeft(tm, now = Date.now()) { if (!tm) return null; return tm.state === 'paused' ? (tm.leftMs || 0) : tm.state === 'elapsed' ? 0 : Math.max(0, (tm.endsAt || 0) - now); }
const mmss = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
/* 낮밤 회차는 가운데 머리 글에(2026-10-26 햇살님 아침 선택 1-1 = R3, 시안/승리조건_회차_20261026/찍은것_v2/R3_*.png) — 토론 시계 위 작은 글 «낮 2 · 토론», 밤엔 비어 있는 판 가운데 «밤 2». 글은 코어 사전 «낮 {n}»·«밤 {n}»·«토론» 조각으로 옮겨진다 */
const dayHead = p => p.dayNumber != null ? '낮 ' + p.dayNumber + ' · ' : '';
function clockHtml(tm, k, night) { const C = APC[night ? 'night' : 'day'][2], W = 300;
  return `<div style="width:${300 * k}px;height:${210 * k}px"><div style="width:300px;transform:scale(${k});transform-origin:0 0">
    <div class="t25 v5hd" id="v5tlab" style="justify-content:center;font-weight:600"></div><div class="v5tm" id="v5time"></div>
    <svg width="${W}" height="10" viewBox="0 0 ${W} 10" style="display:block;margin:6px auto 0"><rect width="${W}" height="10" rx="5" fill="var(--g5)"/><rect id="v5bar" width="0" height="10" rx="5" fill="${C}"/></svg></div></div>`; }
export function tickV5(host, p, now = Date.now()) {
  const el = host && host.querySelector('#v5time'), tm = p && p.timer; if (!el || !tm) return;
  const left = timerLeft(tm, now), dur = tm.durationMs || 0, warn = left <= 60000, C = APC.day[2];
  const now1 = mmss(left); if (el.textContent !== now1) el.textContent = now1; el.style.color = warn ? RED : '';   // 0.25초마다 불린다 — 글자가 바뀔 때만 고친다(2026-12-24)
  const bar = host.querySelector('#v5bar'); if (bar) { bar.setAttribute('width', dur ? Math.max(0, Math.min(1, left / dur)) * 300 : 0); bar.setAttribute('fill', warn ? RED : C); }
  const lab = host.querySelector('#v5tlab'); if (lab) { const dn = dayHead(p), h = tm.state === 'paused' ? ico('pause', 24, 'var(--sec)') + dn + '일시정지' : left <= 0 ? ico(2, 24, RED) + dn + '토론 시간 끝' : ico(2, 24, C) + dn + '토론'; if (lab._h !== h) lab.innerHTML = lab._h = h; }
  const g = dur ? 1 - left / dur : null, cy = host.querySelector('#v5cyc');   // 순환 표시의 토론 게이지도 같이(1초에 한 번이면 충분)
  if (cy && g != null && Math.abs((+cy.dataset.g || 0) - g) > .004) { cy.dataset.g = g; cy.innerHTML = cycle(p.cycle, 2, g, false); }
}

/* ── 자리 배치 — 원형 c<인원> · 사각 r<가로>x<세로>(진행자가 고른 칸 그대로) ── */
const CX = 720, CY = 545;   // 판을 그리는 상자 가운데(그린 뒤 짜임이 옮긴다)
export function geo(p) { const n = p.seats.length, names = p.seats.map(s => s.name || s.number + '번');
  if (p.shape !== 'rect') { const keys = Object.keys(TABLE.circle).map(k => +k.slice(1)), nn = keys.reduce((a, b) => Math.abs(b - n) < Math.abs(a - n) ? b : a), h = TABLE.circle['c' + nn], seats = [], labels = [];
    for (let i = 0; i < n; i++) { const a = (-90 + i * 360 / n) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), x = CX + h.R * co, y = CY + h.R * si;
      seats.push({ x, y }); const mid = Math.abs(co) < .08 ? (si < 0 ? -1 : 1) : 0, side = co > 1e-6 || (Math.abs(co) <= 1e-6 && si < 0) ? 1 : -1, lead = h.d * .5 + 34;
      labels.push({ mid, side, ex: x + co * h.d * .5, ey: y + si * h.d * .5, kx: x + co * lead, ky: y + si * lead, x, y }); }
    const lh = h.fs * 1.2 + 34;
    [1, -1].forEach(sd => { const L = labels.filter(l => l.side === sd && !l.mid).sort((a, b) => a.ky - b.ky);
      for (let it = 0; it < 8; it++) for (let k = 1; k < L.length; k++) if (L[k].ky - L[k - 1].ky < lh) { const m = (lh - (L[k].ky - L[k - 1].ky)) / 2; L[k].ky += m; L[k - 1].ky -= m; } });
    labels.forEach(l => { l.tx = l.kx + l.side * 28; });
    return { kind: 'c', h, seats, labels, gaps: [], cx: CX, cy: CY + (h.midDy || 0), names }; }
  const b = p.board || {}, cells = b.cells || [];
  let c = b.cols, r = b.rows, at = p.seats.map(s => cells.find(k => k.seatId === s.id));
  if (!(c >= 1 && r >= 1) || at.some(x => !x)) {   // 칸 정보가 없으면 둘레에 차례로
    r = n <= 8 ? 2 : n <= 14 ? 3 : 4; c = Math.max(2, Math.ceil((n + 4) / 2) - r); const per = []; for (let i = 0; i < c; i++) per.push([i, 0]); for (let j = 1; j < r; j++) per.push([c - 1, j]); for (let i = c - 2; i >= 0; i--) per.push([i, r - 1]); for (let j = r - 2; j >= 1; j--) per.push([0, j]);
    at = p.seats.map((s, i) => ({ col: per[i % per.length][0], row: per[i % per.length][1] })); }
  const h = TABLE.rect['r' + c + 'x' + r] || (() => { const d = n > 14 ? 64 : 76; return { sx: Math.min(260, 1100 / Math.max(1, c - 1)), sy: Math.min(220, 760 / Math.max(1, r - 1)), d, fs: d > 70 ? 31 : 29, lay: r > c ? { mode: 'stack' } : c >= 7 && r <= 4 ? { mode: 'row' } : null }; })();
  const w = h.sx * (c - 1), hh = h.sy * (r - 1), x0 = CX + (h.dx || 0) - w / 2, y0 = CY + (h.dy || 0) - hh / 2;
  const NM = { top: 'above', bottom: 'below', left: 'left', right: 'right', ...(h.nm || {}) };
  const out = (i, j, dflt) => i === 0 ? 'left' : i === c - 1 ? 'right' : dflt;
  const side = (i, j) => { const v = j === 0 ? NM.top : j === r - 1 ? NM.bottom : i === 0 ? NM.left : i === c - 1 ? NM.right : 'below'; return v === 'out' ? out(i, j, j === 0 ? 'above' : 'below') : v; };
  const gaps = cells.filter(k => !k.seatId).map(k => ({ x: x0 + k.col * h.sx, y: y0 + k.row * h.sy }));
  return { kind: 'r', h, seats: at.map(k => ({ x: x0 + k.col * h.sx, y: y0 + k.row * h.sy, nm: side(k.col, k.row), c: k.col, r: k.row })), gaps, cx: x0 + w / 2, cy: y0 + hh / 2, names, rows: r, cols: c }; }
const layOf = (h, p) => { const L = h.lay || {}; return { mode: L.mode || (p.shape !== 'rect' ? 'in' : 'in'), vy: L.vy || 550 }; };

/* ── 정보 칸(애플 스포츠 «경기 흐름» 결) ── */
function poll(name, votes, need, alive, by, big) { const W = 396, C = TEAL, mx = Math.max(alive, need || 1, votes || 0);
  return `<div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px"><span class="t31" style="font-weight:600">${esc(name)}</span><span style="white-space:nowrap">${votes == null ? '' : `<span class="${big ? 't48' : 't38'}" style="font-weight:600;color:${C}">${votes}</span>`}<span class="t25" style="color:var(--sec)"> ${votes == null ? '' : '/ '}필요 ${need}</span></span></div>
  <svg width="${W}" height="34" viewBox="0 0 ${W} 34" style="display:block;margin-top:6px"><rect x="0" y="6" width="${W}" height="14" rx="7" fill="var(--g5)"/>${votes ? `<rect x="0" y="6" width="${W * Math.min(1, votes / mx)}" height="14" rx="7" fill="${C}"/>` : ''}<line x1="${W * need / mx}" y1="0" x2="${W * need / mx}" y2="26" stroke="var(--fg)" stroke-width="2.5"/></svg>
  <div class="t23" style="color:var(--sec)">${by ? esc(josa(by, '이', '가')) + ' 지명 · ' : ''}${votes == null ? '투표 중' : '투표 확정'}</div>`; }
function infoBlock(p, nameOf, EVW = 410) {   // EVW — 흐름 줄 폭(넓은 판 가로 줄 배치는 .isec 400 − 줄 들여쓰기 = 370)
 const n = p.seats.length, alive = p.seats.filter(s => !s.dead).length, ghost = p.seats.filter(s => s.dead && s.ghost).length, inDay = /^(dawn|discussion|nomination|voting|confirmed|execution)$/.test(p.scene);
  const st = (v, l, c = 'var(--fg)') => `<div><span class="t76" style="font-weight:600;color:${c};line-height:80px">${v}</span><span class="t23" style="color:var(--sec)">${l}</span></div>`;
  const plain = x => String(x).replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const ev = (a, b, c) => tw(narrTr(plain(a)), 29, 500) + 16 + tw(narrTr(plain(b)), 25, 500) <= EVW - 6   // 한 줄에 안 들면 상태 글을 아래 줄로(아이폰 evFits 와 같게, 반증 검토)
    ? `<div class="ev t29"><span>${a}</span><span class="t25" style="color:${c || 'var(--sec)'};white-space:nowrap">${b}</span></div>`
    : (() => { const fa = k => { const w = tw(narrTr(plain(k)), 29, 500); return w > EVW - 6 ? `font-size:${(29 * Math.max(.72, (EVW - 6) / w)).toFixed(1)}px;` : ''; }, fb = k => { const w = tw(narrTr(plain(k)), 25, 500); return w > EVW - 6 ? `font-size:${(25 * Math.max(.72, (EVW - 6) / w)).toFixed(1)}px;` : ''; };   // px 로 — em 은 부모 줄(29px) 기준이라 상태 줄이 오히려 커졌다   // 줄마다 넘으면 0.72배까지 줄이고(아이폰 minimumScaleFactor 와 같게) 그래도 넘으면 줄임표
      return `<div class="ev t29" style="display:block"><div style="${fa(a)}white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${a}</div><div class="t25" style="${fb(b)}color:${c || 'var(--sec)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${b}</div></div>`; })();
  const rv = id => { const s = p.seats.find(x => x.id === id); return s && s.reveal ? (s.reveal === 'criminal' ? [' · 범죄 조직', RED] : [' · 시민', BLUE]) : ['', null]; };
  const voteT = p.nomination && /^(voting|confirmed)$/.test(p.scene) ? p.nomination.targetId : null;
  const F = (p.flow || []).slice();   // 채팅처럼 — 오래된 것이 위, 새 것이 아래(2026-10-26 햇살님 «늘어나면 위로 올라가게, 올라가면 투명해지게»)
  let g = '';
  F.forEach((f, k) => { const now = k === F.length - 1 && ((f.kind === 'day' && inDay && f.n === p.dayNumber) || (f.kind === 'night' && p.scene === 'night'));   // 아침(발표 전)의 맨 위는 지난 낮 — «지금» 아님
    let rows = '';
    if (now && voteT) { const r = (p.results || []).find(x => x.targetId === voteT), v = p.scene === 'confirmed' && r ? r.votes : null;
      rows += `<div style="margin-top:6px">${poll(nameOf(voteT), v, p.neededVotes, alive, p.nomination.byId ? nameOf(p.nomination.byId) : null, false)}</div>`; }
    f.events.forEach(e => {
      if (e.what === 'nom') { if (now && e.targetId === voteT) return; rows += ev((e.byId ? esc(nameOf(e.byId)) + ' → ' : '') + esc(nameOf(e.targetId)), e.votes == null ? '지명' : '지명 · ' + e.votes + '표' + (e.need != null && e.votes < e.need ? ' 미달' : '')); }
      else if (e.what === 'death') { const [t, c] = rv(e.targetId); rows += ev(esc(nameOf(e.targetId)), '사망' + t, c); }
      else if (e.what === 'exec') { const [t, c] = rv(e.targetId); rows += ev(esc(nameOf(e.targetId)), '처형' + t, c || RED); }
      else if (e.what === 'survived') rows += ev(esc(nameOf(e.targetId)), '처형 · 살았어요');
      else if (e.what === 'exileNom') { if (now && e.targetId === voteT) return; rows += ev(esc(nameOf(e.targetId)), e.votes == null ? '추방 지명' : '추방 · ' + e.votes + '표'); }   /* 추방 투표(여행자, 2026-12-05) */
      else if (e.what === 'exile') rows += ev(esc(nameOf(e.targetId)), '추방'); });
    if (!f.events.length && f.kind === 'night') rows += `<div class="ev t25" style="color:var(--sec)">아무도 죽지 않았어요</div>`;
    g += `<div class="pg"><div class="per${now ? ' now' : ''}">${f.kind === 'night' ? '밤 ' + f.n : '낮 ' + f.n}${now ? ' · 지금' : ''}</div>${rows}</div>`; });
  return `<div class="isec"><div class="sc">${st(alive, '살아 있음')}${st(n - alive, '죽음', 'var(--g2)')}${st(ghost, '유령표', 'var(--g2)')}</div></div>`
    + (g ? `<div class="isec"><div class="cap t25">판 흐름</div><div class="tlw"><div class="tl${flowGrew(F) ? ' up' : ''}" style="--pc:${APC.day[curOf(p) == null ? 2 : curOf(p)]}">${g}</div></div></div>` : ''); }
let flowN = -1;   // 판 흐름 줄 수 — 늘었을 때만 위로 미끄러지는 움직임(같은 내용으로 다시 그릴 땐 안 움직임)
const flowGrew = F => { const n = F.reduce((a, f) => a + 1 + f.events.length, 0), up = flowN >= 0 && n > flowN; flowN = n; return up; };

/* ── 가운데 글 ── */
function midHtml(p, nameOf, night, clockK, inW, cap = Infinity) { const alive = p.seats.filter(s => !s.dead).length;
  const fit25 = (t, extra) => { const w = tw(narrTr(String(t).replace(/<[^>]*>/g, '')), 25, 500) + extra; return w > cap ? `font-size:${(25 * Math.max(.6, cap / w)).toFixed(1)}px;` : ''; };   // 머리·아래 줄도 칸(cap) 안에서 0.6배까지(아이폰 minimumScaleFactor 와 같게)
  const hd = (i, t, c = 'var(--sec)') => `<div class="t25 v5hd" style="${fit25(t, i == null ? 0 : 32)}color:var(--sec)">${i == null ? '' : ico(i, 24, c, 'var(--bg)')}${t}</div>`;
  const big = t => { const f0 = tw(t, 57, 700) > 560 ? 44 : 57, w = tw(narrTr(t), f0, 700);   // 판 안이면 판 안 폭(cap) 안에서 줄인다 — 아침 발표 사망자 둘이 3·9시 자리를 덮었다(반증 검토)
    return `<div class="v5name" style="font-size:${w > cap ? Math.max(Math.floor(f0 * (cap === 520 ? .5 : .4)), Math.floor(f0 * cap / w)) : f0}px">${esc(t)}</div>`; }, sub = t => `<div class="t25" style="${fit25(t, 0)}color:var(--sec)">${t}</div>`;
  const s = p.scene;
  if (s === 'night') { if (!p.nightNumber) return ''; const t = '밤 ' + p.nightNumber, w = tw(narrTr(t), 57, 700);   // 판 안 폭(inW, 자리 사이)을 넘는 말(영어 «Night 2» · 2열 사각 판)만 줄인다
    return `<div class="v5name" style="font-size:${w > inW ? Math.floor(57 * inW / w) : 57}px">${esc(t)}</div>`; }
  if (s === 'discussion' && p.mafiaStep === 'pick') return hd(3, dayHead(p) + '지목') + big('처형할 사람을 가리켜 주세요');   // 오리지널 마피아 낮 걸음(2026-11-25, 아이폰 PV5Mid 와 같게)
  if (s === 'discussion' && p.mafiaStep === 'tieVoid') return hd(3, '동수') + big('오늘은 처형 없음');   // 2026-12-03 전 옛 낮
  if (s === 'discussion' && p.mafiaStep === 'repick') return hd(3, dayHead(p) + '동수') + big((p.mafiaTie || []).map(nameOf).join(' · ')) + sub('다시 가리켜 주세요');   // 동률 — 동률자만 두고 다시 지목(2026-12-03 결정 3, 아이폰 PV5Mid 와 같게)
  const tally = p.mafiaTally ? '찬성 ' + p.mafiaTally.yes + '표 · 과반 ' + p.mafiaTally.need + '표 · ' + (p.mafiaTally.judges ? '판사 ' + p.mafiaTally.of + '명' : '생존 ' + p.mafiaTally.of + '명') + ' · ' : '';   // 찬반 비율(결정 6)
  if (s === 'nomination' && p.mafiaStep && p.nomination) { const ms = p.mafiaStep;   // 표 문턱 없음 — 최후 변론 · 찬반 · 찬반 결과(살림)
    return hd(ms === 'defense' ? 3 : 4, ms === 'defense' ? '최후 변론' : ms === 'vote' ? '찬반' : '찬반 결과') + big(nameOf(p.nomination.targetId)) + (ms === 'vote' ? sub(p.judgeVote ? '판사님, 찬성하면 손을 들어 주세요' : '찬성하면 손을 들어 주세요') : ms === 'saved' ? sub(tally + '살았어요') : ''); }
  if (s === 'discussion') return p.timer ? clockHtml(p.timer, clockK, night) : hd(2, dayHead(p) + '토론', APC.day[2]) + big('자유롭게 이야기하세요');
  if ((s === 'nomination' || s === 'voting' || s === 'confirmed') && p.nomination) { const t = p.nomination.targetId, by = p.nomination.byId, r = (p.results || []).find(x => x.targetId === t);
    if (p.nomination.kind === 'exile') return hd(3, '추방') + big(nameOf(t)) + sub(s === 'confirmed' && r ? r.votes + '표 · 필요 ' + p.neededVotes + '표 · ' + ({ qualified: '기준 충족', below: '기준 미달' }[r.status] || '') : '필요 ' + p.neededVotes + '표');   /* 여행자 추방 — 같은 틀, 머리글만. 문턱은 전원의 절반 */
    return hd(3, by ? esc(josa(nameOf(by), '이', '가')) + ' 지명' : '지명') + big(nameOf(t)) + sub(s === 'confirmed' && r ? r.votes + '표 · 필요 ' + p.neededVotes + '표 · ' + ({ leading: '유력', tied: '공동 최다', qualified: '기준 충족', below: '기준 미달' }[r.status] || '') : '필요 ' + p.neededVotes + '표 · 생존 ' + alive + '명'); }
  if (s === 'execution' && p.execution) { const t = p.execution.targetId, x = p.seats.find(q => q.id === t), rvT = x && x.reveal ? (x.reveal === 'criminal' ? `<span style="color:${RED}"> · 범죄 조직 (악)</span>` : `<span style="color:${BLUE}"> · 시민</span>`) : '';
    return hd(5, '처형', APC.day[5]) + big(nameOf(t)) + sub(tally + (p.execution.died ? '사망' : '살았어요') + rvT); }
  if (s === 'dawn') { const ds = (p.morningAnnouncement && p.morningAnnouncement.deaths) || [];
    return ds.length ? hd(0, '어젯밤', APC.day[0]) + big(ds.map(nameOf).join(' · ')) + sub('사망') : hd(1, '아침 발표', APC.day[1]) + big('아침이 밝았어요'); }
  if (s === 'prep') { const H = p.handoff; if (H) return H.seatId ? hd(null, '역할 확인 ' + H.seen + ' / ' + H.total) + big(nameOf(H.seatId)) + sub('차례예요') : hd(null, '역할 확인 ' + H.total + ' / ' + H.total) + big('모두 확인했어요');
    return big('자리 확인'); }
  if (s === 'ended') return hd('flag', '게임 종료') + big(p.ending && p.ending.winnerLabel ? p.ending.winnerLabel : '게임 종료');
  return ''; }

/* 지명 화살표 — 사각은 판 안쪽으로 휘는 곡선(직선이면 같은 줄 사람을 가로지른다, 2026-10-25 햇살님 «이전처럼 곡선»), 원형은 원 안으로만 지나가 직선 */
function nomArrow(a, b, L, d) { const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; let c = { x: mx, y: my };
  if (L.kind === 'r') { let nx = -dy / len, ny = dx / len; if ((L.cx - mx) * nx + (L.cy - my) * ny < 0) { nx = -nx; ny = -ny; } const bend = Math.max(d * 1.9, len * .32); c = { x: mx + nx * bend, y: my + ny * bend }; }
  const u = (p, q) => { const l = Math.hypot(q.x - p.x, q.y - p.y) || 1; return { x: (q.x - p.x) / l, y: (q.y - p.y) / l }; }, off = d * .62;
  const ua = u(a, c), ub = u(b, c), st = { x: a.x + ua.x * off, y: a.y + ua.y * off }, e = { x: b.x + ub.x * off, y: b.y + ub.y * off }, t = u(c, e), bx = e.x - t.x * 16, by = e.y - t.y * 16;
  return `<path d="M${st.x},${st.y} Q${c.x},${c.y} ${bx},${by}" fill="none" stroke="${TEAL}" stroke-width="3" stroke-opacity=".6" stroke-linecap="round"/><path d="M${e.x},${e.y} L${bx - t.y * 9},${by + t.x * 9} L${bx + t.y * 9},${by - t.x * 9}Z" fill="${TEAL}" fill-opacity=".85"/>`; }

/* ── 무대 그리기 ── */
export function stageW(vw, vh) { return Math.round(1080 * Math.min(21 / 9, Math.max(4 / 3, vw / vh))); }
export function drawV5(host, p, vw, vh) {
  const W = stageW(vw, vh), k = Math.min(vw / W, vh / 1080), night = p.scene === 'night', L = geo(p), h = L.h, lay = layOf(h, p);
  const nameOf = id => { const s = p.seats.find(x => x.id === id); return s ? s.name || s.number + '번' : ''; };
  const cur = curOf(p), hasInfo = cur != null || p.scene === 'ended';
  let svg = '', bo = '';
  L.gaps.forEach(g => { bo += `<div class="st gp" style="left:${g.x}px;top:${g.y}px;width:${h.d * .55}px;height:${h.d * .55}px"></div>`; });
  const nomT = p.nomination && /^(nomination|voting|confirmed)$/.test(p.scene) ? p.nomination.targetId : null, turn = p.handoff && p.handoff.seatId;
  // 지그재그(2026-11-16 햇살님 «지그재그로», 아이폰 PV5Layout 과 같게) — 사각 위·아래 줄에 옆 칸을 넘는 이름·직업 줄이 있으면 그 줄은 홀수 칸을 한 층 바깥에, 가는 선으로 잇는다
  const rrOf = s => p.scene === 'ended' ? (p.endReveal || []).find(x => x.seatId === s.id) : null, zig = new Set();
  const edge = pt => L.kind !== 'c' && (pt.r === 0 || pt.r === L.rows - 1);   // 지그재그는 맨 위·맨 아래 줄만 — 가운데 줄 옆 자리(r8x4 below)에 걸면 아래 자리 원 밑에 깔렸다(반증 검토)
  const roleW = (r0, fs) => fs * .82 * 1.35 + tw(narrTr(r0.role), fs * .82, 600);   // 그려지는 글(번역)로 잰다 — 원문으로 재면 영어 «Washerwoman»이 겹쳤다(반증 검토)
  if (L.kind !== 'c') L.seats.forEach((pt, i) => { const r0 = rrOf(p.seats[i]); if ((pt.nm === 'above' || pt.nm === 'below') && edge(pt) && (tw(narrTr(L.names[i]), h.fs, 600) > h.sx - 16 || (r0 && roleW(r0, h.fs) > h.sx - 16))) zig.add(pt.r); });
  L.seats.forEach((pt, i) => { const s = p.seats[i], cs = s.dead ? (s.cause === 'night' ? 'm' : 'x') : '', rv = s.reveal === 'criminal' ? ' ring-e' : s.reveal === 'citizen' ? ' ring-c' : '';
    const rr = p.scene === 'ended' ? (p.endReveal || []).find(x => x.seatId === s.id) : null;   // 끝난 판 직업 공개 — 자리엔 번호 대신 직업 그림(없으면 머리글자 한 자), 이름 옆엔 직업 아이콘·이름(편 색). 죽은 자리는 그림을 옅게(2026-10-26 햇살님 «자리표에 숫자 없어지고 거기에 직업 아이콘»)
    const art = rr ? (rr.icon && /^[\w-]+$/.test(rr.icon) ? `<img class="ri" src="../art/${encodeURIComponent(rr.icon)}.webp" alt="">` : `<span class="ri">${esc(Array.from(String(rr.role || ''))[0] || '')}</span>`) : '';
    bo += `<div class="st${s.dead ? ' dead' : ''}${rr ? ' rev' : ''}${rv}${s.id === nomT ? ' nom' : s.id === turn ? ' turn' : ''}" data-k="${rr ? '' : cs}" style="left:${pt.x}px;top:${pt.y}px;width:${h.d}px;height:${h.d}px;font-size:${Math.round(h.d * .43)}px">${rr ? art : s.dead ? '' : s.number}${s.dead && s.ghost ? '<span class="gh"></span>' : ''}</div>`;
    const cls = 'lb' + (s.dead ? ' dead' : ''), fs = h.fs; let pos, al, inl = false;
    if (L.kind === 'c') { const l = L.labels[i];
      if (l.mid) { al = 'al-c' + (l.mid < 0 ? ' up' : ''); pos = `left:${l.x}px;${l.mid < 0 ? `bottom:${1080 - (l.y - h.d / 2 - 18)}px` : `top:${l.y + h.d / 2 + 10}px`};transform:translateX(-50%)`; }
      else { svg += `<path class="ld" d="M${l.ex},${l.ey} L${l.kx},${l.ky} L${l.tx},${l.ky}"/>`; al = l.side > 0 ? 'al-l' : 'al-r'; pos = `top:${l.ky - fs * .6}px;` + (l.side > 0 ? `left:${l.tx + 8}px` : `right:${1920 - l.tx + 8}px`); } }
    else { const g = h.d / 2 + 12, outer = edge(pt) && zig.has(pt.r) && pt.c % 2 === 1, ex = outer ? Math.round(fs * 1.24) * (rr ? 2 : 1) + 6 : 0;
      inl = !edge(pt) && (pt.nm === 'below' || pt.nm === 'above') && rr && g + Math.round(fs * 1.24) * 2 > h.sy - h.d / 2 - 4;   // 가운데 줄 옆 자리 «이름 · 직업» 한 줄(r7x3·r8x4 끝난 판)
      if (pt.nm === 'above') { al = 'al-c up'; pos = `left:${pt.x}px;bottom:${1080 - (pt.y - g - 8 - ex)}px;transform:translateX(-50%)`; if (outer) svg += `<path class="ld" d="M${pt.x},${pt.y - h.d / 2 - 4} L${pt.x},${pt.y - g - 8 - ex + 2}"/>`; }
      else if (pt.nm === 'below') { al = 'al-c'; pos = `left:${pt.x}px;top:${pt.y + g + ex}px;transform:translateX(-50%)`; if (outer) svg += `<path class="ld" d="M${pt.x},${pt.y + h.d / 2 + 4} L${pt.x},${pt.y + g + ex - 2}"/>`; }
      else if (pt.nm === 'left') { al = 'al-r'; pos = `right:${1920 - (pt.x - g)}px;top:${pt.y - fs * .6}px`; }
      else { al = 'al-l'; pos = `left:${pt.x + g}px;top:${pt.y - fs * .6}px`; } }
    const fit = rr && edge(pt) && al.startsWith('al-c') ? (() => { const av = (zig.has(pt.r) ? 2 * h.sx : h.sx) - 16, w0 = roleW(rr, fs); return w0 > av ? `;font-size:${Math.max(.62, .82 * av / w0).toFixed(3)}em;max-width:${av}px;overflow:hidden;text-overflow:ellipsis` : ''; })() : '';   // 사각 위·아래 줄 — 직업 줄이 옆 칸을 넘으면 줄이고 끝은 줄임표(반증 2026-10-25, 20명 사각)
    const rl = rr ? `<span class="rl" style="color:${SIDEC[rr.side] || 'var(--sec)'}${fit}">${rr.icon && /^[\w-]+$/.test(rr.icon) ? `<img src="../art/${encodeURIComponent(rr.icon)}.webp" alt="">` : ''}${esc(rr.role)}</span>` : '';
    const nf = edge(pt) && al.startsWith('al-c') ? (() => { const av = (zig.has(pt.r) ? 2 * h.sx : h.sx) - 16, w0 = tw(narrTr(L.names[i]), fs, 600); return w0 > av ? ` style="font-size:${Math.max(.62, av * .96 / w0).toFixed(3)}em;max-width:${av}px;overflow:hidden;text-overflow:ellipsis"` : ''; })() : '';   // 사각 위·아래 줄 이름도 직업 줄과 같은 규칙 — 옆 칸을 넘으면 줄이고(최소 0.62) 끝은 줄임표(2026-11-16 큰 화면 글자 점검, 아이폰 PV5Layout 과 같게)
    bo += `<div class="${cls} ${al}" style="font-size:${fs}px;line-height:${Math.round(fs * 1.24)}px;${pos}"><span class="nm"${inl ? ' style="flex-direction:row;align-items:baseline;gap:.4em"' : ''}>${nf ? `<span class="nn"${nf}>${esc(L.names[i])}</span>` : esc(L.names[i])}${rl}</span></div>`; });
  if (nomT && p.nomination.byId) { const a = L.seats[p.seats.findIndex(s => s.id === p.nomination.byId)], b = L.seats[p.seats.findIndex(s => s.id === nomT)]; if (a && b) svg += nomArrow(a, b, L, h.d); }
  const inB = lay.mode === 'in' || lay.mode === 'row', rin = Math.min(...L.seats.map(q => Math.hypot(q.x - L.cx, q.y - L.cy))) - h.d / 2 - 30, clockK = inB ? Math.max(.62, Math.min(1, rin / 183)) : 1;
  const midH = midHtml(p, nameOf, night, clockK, 2 * (rin + 14), inB ? (L.kind === 'c' ? 2 * (rin + 14) : (L.cols - 1) * h.sx - h.d - 32) : 520)   /* 판 밖(세로로 긴 판 옆 칸)은 상한 520 — 긴 이름이 4:3 화면 밖으로(아이폰과 같게) */, inMid = (inB || night) && midH;   // 밤 «밤 2»(R3)는 세로로 긴 사각 판(stack)도 판 가운데 — 밤엔 판 안이 비어 있다. 시계·글만 옆 칸으로
  let o = `<div id="bw" style="position:absolute;left:0;top:0;width:1920px;height:1080px"><svg class="ov">${svg}</svg>${bo}${inMid ? `<div class="mid" style="left:${L.cx}px;top:${L.cy}px">${midH}</div>` : ''}</div>`;
  if (midH && !inMid) o += `<div id="ck" class="blk" style="position:absolute"><div class="mid" style="position:static;transform:none">${midH}</div></div>`;
  const g0 = cur === 0 ? (p.nightProgress == null ? null : p.nightProgress) : cur === 2 && p.timer && p.timer.durationMs ? 1 - timerLeft(p.timer) / p.timer.durationMs : null;
  if (hasInfo) o += `<div id="inf" class="blk${lay.mode === 'row' ? ' row' : ''}" style="position:absolute;width:440px">${cur != null ? `<div class="isec" id="v5cyc" style="text-align:center" data-g="${g0 == null ? '' : g0}">${cycle(p.cycle, cur, g0, night)}</div>` : ''}${night ? '' : infoBlock(p, nameOf, lay.mode === 'row' ? 370 : 410)}</div>`;
  o += `<button class="v5leave t23" type="button">연결 끊기</button>`;
  host.innerHTML = `<div class="v5tv${night ? ' night' : ''}" style="width:${W}px;transform:translate(${(vw - W * k) / 2}px,${(vh - 1080 * k) / 2}px) scale(${k})">${o}</div>`;
  if (window.__i18nFix) window.__i18nFix(host);   // 재기 전에 바꾼다(재고 나서 바뀌면 폭이 어긋난다)
  place(host, lay, W, hasInfo);
  tickV5(host, p);
}
/* 판 흐름 접기(2026-10-26 채팅처럼) — 칸 높이를 줄여 옛것이 위로 밀려 나가게 한다. 아래 끝(지금)은 늘 보이고, 잘린 위쪽 1/3 은 흐려진다(.tlw.clip). 한 줄 높이(44)는 남긴다 */
function fold(inf, tooTall) { const w = inf.querySelector('.tlw'); if (!w) return; let h = w.offsetHeight; while (tooTall() && h > 44) { h -= 8; w.style.height = h + 'px'; w.classList.add('clip'); } }
/* 짜임 — 자리판·시계·정보 칸을 실제 크기로 재서 안전 여백 안에 놓는다(시안 place 와 같은 규칙) */
function place(host, lay, W, hasInfo) {
  const tv = host.querySelector('.v5tv'), R = tv.getBoundingClientRect(), sc = R.height / 1080;
  const box = els => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; els.forEach(e => { const q = e.getBoundingClientRect(); if (!q.width) return; x0 = Math.min(x0, (q.left - R.left) / sc); y0 = Math.min(y0, (q.top - R.top) / sc); x1 = Math.max(x1, (q.right - R.left) / sc); y1 = Math.max(y1, (q.bottom - R.top) / sc); }); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
  const bw = tv.querySelector('#bw'), ck = tv.querySelector('#ck'), inf = tv.querySelector('#inf');
  const B = box([...bw.querySelectorAll('.st,.lb .nm,.mid')]), T = ck ? box([ck]) : null;
  if (!hasInfo) {   // 정보 칸 없는 장면(준비) — 판(과 시계)을 가운데로
    const ex = T ? T.w + 80 : 0, bk = Math.min(1, Math.max(.3, (W - 160 - ex) / B.w), 960 / B.h), x = (W - (B.w * bk + ex)) / 2;   // 옆 가운데 글 칸을 먼저 빼고 판 배율(아이폰과 같게, 4:3 화면 오른쪽 밖으로 나가던 것)
    bw.style.transformOrigin = `${B.x}px ${B.y}px`; bw.style.transform = `translate(${x - B.x}px,${540 - B.h * bk / 2 - B.y}px) scale(${bk})`;
    if (ck) { ck.style.left = (x + B.w * bk + 80) + 'px'; ck.style.top = (540 - T.h / 2) + 'px'; } return; }
  let I = box([inf]);
  { const top0 = (60 + (lay.vy - B.h / 2)) / 2, maxH = lay.mode === 'row' ? 960 - B.h - 120 : lay.mode === 'stack' && T ? 975 - (top0 + T.h + 36) : 975 - top0;
    fold(inf, () => box([inf]).h > maxH); I = box([inf]); }
  if (lay.mode === 'row') {
    const rk = Math.min(1, (W - 160) / B.w), Bw = B.w * rk, Bh = B.h * rk, ik = Math.min(1, (W - 160) / I.w), Iw = I.w * ik, Ih = I.h * ik;
    const e = (960 - Bh - Ih) / 3, yB = 60 + e, yI = yB + Bh + e, M = W / 2;
    inf.style.transformOrigin = '0 0'; inf.style.transform = ik < 1 ? `scale(${ik})` : '';
    bw.style.transformOrigin = `${B.x}px ${B.y}px`; bw.style.transform = `translate(${M - Bw / 2 - B.x}px,${yB - B.y}px) scale(${rk})`; inf.style.left = (M - Iw / 2) + 'px'; inf.style.top = yI + 'px'; return; }
  let blocks = [{ k: 'B', w: B.w, h: B.h }];
  if (lay.mode === 'col' && T) blocks.push({ k: 'T', w: T.w, h: T.h });
  if (lay.mode === 'stack' && T) blocks.push({ k: 'S', w: Math.max(T.w, I.w), h: T.h + 36 + I.h }); else blocks.push({ k: 'I', w: I.w, h: I.h });
  let bk = 1; { const need = blocks.reduce((a, b) => a + b.w, 0) + 40 * (blocks.length + 1); if (need > W - 160 + 80) { bk = Math.max(.5, (W - 80 - 40 * (blocks.length + 1) - blocks.slice(1).reduce((a, b) => a + b.w, 0)) / B.w); blocks[0].w = B.w * bk; blocks[0].h = B.h * bk; } }
  if (B.h * bk > 940) { bk = Math.max(.6, 940 / B.h); blocks[0].w = B.w * bk; blocks[0].h = B.h * bk; }   // 높이로도 — 지그재그 두 층·직업 줄로 판이 길어지면 위아래 안전 여백을 넘었다(아이폰과 같게, 반증 검토)
  const free = (W - 160) - blocks.reduce((a, b) => a + b.w, 0), k = blocks.length, RW = .4;   // 오른쪽 끝 여백 = 왼쪽의 40%(2026-10-25 햇살님 «우측 여백을 좀 줄이자»)
  let edge = free / (k + RW), gap = edge; if (edge < 40) { edge = 0; gap = free / (k - 1); }
  let x = 80 + edge; const pos = {}; blocks.forEach(b => { pos[b.k] = { x, w: b.w, h: b.h }; x += b.w + gap; });
  const vy = lay.vy, pb = pos.B; bw.style.transformOrigin = `${B.x}px ${B.y}px`; bw.style.transform = `translate(${pb.x - B.x}px,${vy - B.h * bk / 2 - B.y}px) scale(${bk})`;
  if (pos.T) { ck.style.left = pos.T.x + 'px'; ck.style.top = (vy - T.h / 2) + 'px'; }
  const topB = (60 + (vy - B.h * bk / 2)) / 2;   // 정보 칸 윗선 = 위 안전 여백과 판 윗선의 가운데
  if (pos.S) { const s = pos.S; ck.style.left = (s.x + (s.w - T.w) / 2) + 'px'; ck.style.top = topB + 'px'; inf.style.left = s.x + 'px'; inf.style.top = (topB + T.h + 36) + 'px'; }
  if (pos.I) { inf.style.left = pos.I.x + 'px'; inf.style.top = topB + 'px'; }
  { const it = parseFloat(inf.style.top); fold(inf, () => it + box([inf]).h > 975); }
}

/* ── 판 사이 «지금 고른 모드»(2026-10-26 햇살님 아침 선택 1-4 메모, 확정 시안 시안/큰화면_모드정보_20261026/시안_v2) — 받은 p.mode 만 그린다.
   가운데 위 계열(작게) · 모드 이름(크게) · «n~m명 · 직업 k» · 모드 한 줄 / 가운데 편 무리(이름 (선/악) + 수, 직업 그림 원 줄) / 아래 승리 결론(꼬리표 + 큰 결론, 가운데 세로선). 낮 결만 */
const MI_CLS = { good: 'g', evil: 'e', neutral: 'n', traveler: 't' }, MI_SD = { good: '선', evil: '악' };
const TROPHY = 'M7.5 4h9v4.5a4.5 4.5 0 0 1-9 0ZM7.5 6H4.5v1a3 3 0 0 0 3 3M16.5 6h3v1a3 3 0 0 1-3 3M12 13v3.5M8.5 20.5h7M9.5 16.5h5v4h-5z';   // icons.js trophy
export function drawMode(host, m, vw, vh) {
  const W = stageW(vw, vh), k = Math.min(vw / W, vh / 1080), mx = Math.max(1, ...m.groups.map(g => g.roles.length)), cs = Math.round(19.2 * Math.max(3.3, Math.min(6.6, 60 / (1.3 * mx))));   // 직업 그림 크기 — 한 줄이 길수록 작게(시안 --cs)
  const coin = r => r.icon && /^[\w-]+$/.test(r.icon) ? `<span class="mc${r.band ? ' band' : ''}"><img alt="${esc(r.e)}" src="../art/${encodeURIComponent(r.icon)}.webp"${r.band ? ` style="background:${/^#[0-9a-f]{3,8}$/i.test(r.band) ? r.band : ''}"` : ''}></span>` : `<span class="mc emo">${esc(r.e)}</span>`;
  const sub = (m.range ? m.range[0] + '~' + m.range[1] + '명 · ' : '') + '직업 ' + m.roleCount;
  /* 승리 결론 — 둘이면 한 줄, 셋 이상(오리지널 확장: 조직·중립마다)이면 셋씩 줄을 나눈다. 줄마다 «연결 끊기»(오른쪽 아래)와 안 겹치게 양옆 260 을 비우고, 넘치면 글을 줄인다 */
  const many = m.wins.length > 2, rows = []; for (let i = 0; i < m.wins.length; i += many ? 3 : 2) rows.push(m.wins.slice(i, i + (many ? 3 : 2)));
  const pad = many ? 40 : 65, top = many ? 36 : 48, wfs = Math.min(top, ...rows.map(r => top * (W - 520 - r.length * 2 * pad) / r.reduce((a, w) => a + Math.max(tw(w[1], top, 700), tw(w[0] + ' 승리', 22, 600) + 30), 0)));
  host.innerHTML = `<div class="v5tv mi${many ? ' many' : ''}" style="width:${W}px;transform:translate(${(vw - W * k) / 2}px,${(vh - 1080 * k) / 2}px) scale(${k})">
    <div class="mik">${esc(m.hub)}</div>
    <div class="mih"><b>${esc(m.title)}</b><span class="sub">${esc(sub)}</span>${m.tagline ? `<span class="tag">${esc(m.tagline)}</span>` : ''}</div>
    <div class="mim"><div class="mig" style="--cs:${cs}px">${m.groups.map(g => `<div class="grp"><div class="gl ${MI_CLS[g.side] || 'n'}"><span>${esc(g.name)}</span>${MI_SD[g.side] ? ` (<span>${MI_SD[g.side]}</span>)` : ''}<i>${g.roles.length}</i></div><div class="coins">${g.roles.map(coin).join('')}</div></div>`).join('')}</div></div>
    <div class="miw" style="--wf:${wfs.toFixed(1)}px;--wp:${pad}px">${rows.map(r => `<div class="wr">${r.map(w => `<div class="win"><div class="wh"><svg viewBox="0 0 24 24"><path d="${TROPHY}"/></svg><span>${esc(w[0] + ' 승리')}</span></div><div class="wb">${esc(w[1])}</div></div>`).join('')}</div>`).join('')}</div>
    <button class="v5leave t23" type="button">연결 끊기</button></div>`;
  host.querySelectorAll('.mc img').forEach(i => { i.onerror = () => { const s = i.parentNode; s.className = 'mc emo'; s.textContent = i.alt; }; });   // 그림 파일이 없는 직업은 이모지
  if (window.__i18nFix) window.__i18nFix(host);
  const mid = host.querySelector('.mim'), g = host.querySelector('.mig'), sc = Math.min(1, mid.clientHeight / g.offsetHeight, mid.clientWidth / g.offsetWidth);   // 무리가 넘치면(직업이 아주 많은 판) 통째로 줄인다
  if (sc < 1) g.style.transform = `scale(${sc})`;
}
