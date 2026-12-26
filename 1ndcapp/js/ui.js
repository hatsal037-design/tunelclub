// 기준 부품 — 폰 앱 NativeUI(주 행동·보조·목록·시트·확인창)를 웹으로. 모양은 iOS 기본 목록(insetGrouped)을 따른다.
import { html, render, useState, useEffect, useRef } from '../lib/preact-htm.js?v=f55687dd0c';
import { Icon } from './icons.js?v=f55687dd0c';
import { store } from './store.js?v=f55687dd0c';

/* 밤·낮 이름 — 폰 앱 NativeName 과 같은 말(2026-11-11 햇살님): 기록 표기 «새벽 · 밤 1», 진행 말투 «첫 번째 밤» */
const ORD = ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
export const NightName = {
  pot: () => (store.home && store.home.potKo) || '광장',
  title: n => (n || 1) <= 1 ? NightName.pot() + '의 새벽' : '밤 ' + (n - 1),
  spoken: n => { const k = (n || 1) - 1; return k >= 1 && k <= ORD.length ? ORD[k - 1] + ' 번째 밤' : NightName.title(n); },
  spokenDay: d => (d || 1) <= ORD.length ? ORD[(d || 1) - 1] + ' 번째 낮' : '낮 ' + d,
};
export const cx = (...a) => a.filter(Boolean).join(' ');

/** 화면 뼈대 — 위 막대(가운데 제목·좌우 단추) · 본문 스크롤 · 아래 막대(주 행동) */
export function Page({ title, left, right, top, bottom, children, bg = 'grouped', scrollRef, noScroll }) {
  return html`<div class=${'page bg-' + bg}>
    ${(title !== undefined || left || right) && html`<header class="navbar"><div class="nb-l">${left}</div><div class="nb-t">${title}</div><div class="nb-r">${right}</div></header>`}
    ${top && html`<div class="bar top">${top}</div>`}
    <main class=${noScroll ? 'body noscroll' : 'body'} ref=${scrollRef}>${children}</main>
    ${bottom && html`<footer class="bar bottom">${bottom}</footer>`}
  </div>`;
}
export const NavButton = ({ onClick, label, icon, disabled, bold }) => html`<button class=${cx('nbtn', bold && 'bold')} onClick=${onClick} disabled=${disabled} aria-label=${label}>${icon ? html`<${Icon} name=${icon} size=${24} />` : label}</button>`;

export const LargeTitle = ({ children, sub }) => html`<div class="ltitle"><h1>${children}</h1>${sub && html`<p class="sec">${sub}</p>`}</div>`;

export function Section({ header, footer, children, plain, cls }) {
  return html`<section class=${cx('sect', plain && 'plain', cls)}>
    ${header && html`<div class="sh">${header}</div>`}
    ${plain ? children : html`<div class="card">${children}</div>`}
    ${footer && html`<div class="sf">${footer}</div>`}
  </section>`;
}

/** 목록 한 줄 — onClick 이 있으면 버튼. chevron 은 밀어 들어가는 행 */
export function Row({ children, onClick, chevron, disabled, danger, tint, cls, sel }) {
  const inner = html`<div class="rc">${children}</div>${chevron && html`<span class="chev"><${Icon} name="chevronRight" size=${16} stroke=${2.4} /></span>`}`;
  if (!onClick) return html`<div class=${cx('row', cls)}>${inner}</div>`;
  return html`<button class=${cx('row', 'tap', danger && 'danger', tint && 'tint', cls)} onClick=${onClick} disabled=${disabled} aria-pressed=${sel === undefined ? undefined : !!sel}>${inner}</button>`;
}
export const RowLabel = ({ title, text }) => html`<div class="rl"><div>${title}</div>${text && html`<div class="sub">${text}</div>`}</div>`;
export const Labeled = ({ label, value, strong }) => html`<div class="lab"><span>${label}</span><span class=${strong ? 'lv strong' : 'lv'}>${value}</span></div>`;
export function CheckRow({ title, sub, on, onClick, art, disabled }) {
  return html`<${Row} onClick=${onClick} disabled=${disabled} sel=${on}>
    ${art !== undefined && html`<${RoleArt} r=${art} size=${28} />`}
    <div class="grow"><div>${title}</div>${sub && html`<div class="sub">${sub}</div>`}</div>
    ${on && html`<span class="blue"><${Icon} name="check" size=${20} stroke=${2.4} /></span>`}
  <//>`;
}

export const primaryTap = { last: 0 };   // 화면이 바뀌면 버튼이 새로 생겨 막기가 풀린다 — 모든 주 버튼이 마지막 탭을 같이 본다(2바퀴 망가뜨림)
export function Primary({ title, enabled = true, loading, onClick, cls }) {
  /* 연타 막기 — 글자가 바뀐 직후·저장이 끝난 직후 0.4초 동안 탭을 버린다(폰 앱 NativePrimaryAction 과 같음, 2026-11-11 폴리싱 2) */
  const at = useRef(0), was = useRef([title, loading]);
  if (was.current[0] !== title || (was.current[1] && !loading)) at.current = Date.now();
  was.current = [title, loading];
  return html`<button class=${cx('bprim', cls)} disabled=${!enabled || loading} onClick=${e => { const now = Date.now(); if (now - at.current >= 400 && now - primaryTap.last >= 400) { primaryTap.last = now; onClick && onClick(e); } }} aria-label=${loading ? '저장 중' : title}>
    ${loading && html`<span class="spin"></span>`}<span>${loading ? '저장 중…' : title}</span></button>`;
}
export const Secondary = ({ title, enabled = true, onClick, danger }) => html`<button class=${cx('bsec', danger && 'danger')} disabled=${!enabled} onClick=${onClick}>${title}</button>`;
export const Link = ({ children, onClick, danger, disabled, icon }) => html`<button class=${cx('blink', danger && 'danger')} onClick=${onClick} disabled=${disabled}>${icon && html`<${Icon} name=${icon} size=${20} />`}${children}</button>`;

export function Stepper({ value, min = 0, max = 99, onChange, children }) {
  return html`<div class="row"><div class="rc">${children}</div>
    <div class="stepper"><button disabled=${value <= min} onClick=${() => onChange(value - 1)} aria-label="줄이기"><${Icon} name="minus" size=${18} stroke=${2.2} /></button><i></i>
    <button disabled=${value >= max} onClick=${() => onChange(value + 1)} aria-label="늘리기"><${Icon} name="plus" size=${18} stroke=${2.2} /></button></div></div>`;
}
export function Segmented({ options, value, onChange, disabled }) {
  return html`<div class=${cx('seg', disabled && 'dis')} role="tablist">${options.map(([v, t]) =>
    html`<button role="tab" aria-selected=${v === value} class=${v === value ? 'on' : ''} disabled=${disabled} onClick=${() => v !== value && onChange(v)}>${t}</button>`)}</div>`;
}
export function Toggle({ checked, onChange, children }) {
  return html`<label class="row"><div class="rc">${children}</div><input type="checkbox" class="switch" checked=${checked} onChange=${e => onChange(e.currentTarget.checked)} /></label>`;
}
export function Disclosure({ label, children, open: o0 = false }) {
  const [o, set] = useState(o0);
  return html`<button class="row tap disc" onClick=${() => set(!o)} aria-expanded=${o}><div class="rc">${label}</div><span class=${cx('dchev', o && 'open')}><${Icon} name="chevronRight" size=${16} stroke=${2.4} /></span></button>
    ${o && html`<div class="row dbody"><div class="rc">${children}</div></div>`}`;
}
export function Search({ value, onInput, placeholder }) {
  return html`<div class="search"><${Icon} name="search" size=${17} /><input type="search" value=${value} placeholder=${placeholder} onInput=${e => onInput(e.currentTarget.value)} />${value && html`<button onClick=${() => onInput('')} aria-label="지우기"><${Icon} name="xmark" size=${14} stroke=${2.4} /></button>`}</div>`;
}

/** 직업 그림 — job_* 는 검은 모양이라 글자색으로 칠하고(마스크 — 2026-12-24 뒤로는 옛 판 앱이 보낸 자료에만), 코인·스킨은 그대로, 없으면 이모지 */
export function RoleArt({ r, size = 40 }) {
  const a = typeof r === 'string' ? store.artOf(r) : r;
  const st = `width:${size}px;height:${size}px`;
  if (a && a.icon) {
    const url = `art/${a.icon}.webp`;
    if (a.icon.startsWith('job_')) return html`<span class="art mask" style=${st + `;-webkit-mask-image:url(${url});mask-image:url(${url})`} aria-hidden="true"></span>`;
    return html`<img class="art" src=${url} style=${st} alt="" loading="lazy" />`;
  }
  if (a && a.e) return html`<span class="art emo" style=${st + `;font-size:${Math.round(size * 0.62)}px`} aria-hidden="true">${a.e}</span>`;
  return html`<span class="art" style=${st}></span>`;
}

/** 아래서 올라오는 시트 — 위 막대(취소/제목/완료) + 본문. detent 'medium' 이면 반만 */
export function Sheet({ open, onClose, children, detent = 'large', lock, label }) {
  const [shown, setShown] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    if (!open || !label) return;
    const trigger = document.activeElement;
    const frame = requestAnimationFrame(() => dialog.current?.querySelector('button, input, select, [tabindex="0"]')?.focus());
    return () => { cancelAnimationFrame(frame); if (trigger?.isConnected) trigger.focus(); };
  }, [open, label]);
  const keyDown = e => {
    if (!label) return;
    if (e.key === 'Escape' && !lock) { e.preventDefault(); e.stopPropagation(); onClose?.(); }
    if (e.key === 'Tab') {
      const items = [...dialog.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]')];
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    }
  };
  useEffect(() => { if (open) requestAnimationFrame(() => setShown(true)); else setShown(false); }, [open]);
  /* 키보드가 올라오면 시트를 보이는 화면(visualViewport)에 맞춘다. 안 맞추면 아이폰이 시트 안을 밀어 올려 메모 칸이 잘렸다(2026-12-12 햇살님 «메모칸이 이렇게 올라가서 불편») */
  const wrap = useRef(null);
  useEffect(() => {
    const vv = window.visualViewport; if (!open || !vv) return;
    const fit = () => { const w = wrap.current; if (!w) return; const kb = innerHeight - vv.height > 120;
      w.style.top = vv.offsetTop + 'px'; w.style.height = vv.height + 'px'; w.style.bottom = 'auto'; w.classList.toggle('kb', kb);
      if (kb) document.activeElement?.scrollIntoView?.({ block: 'nearest' }); };
    fit(); vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); };
  }, [open]);
  if (!open) return null;
  return html`<div ref=${wrap} class=${cx('sheet-wrap', shown && 'on')}>
    <div class="scrim" onClick=${() => !lock && onClose && onClose()}></div>
    <div ref=${dialog} onKeyDown=${keyDown} class=${cx('sheet', detent)} role="dialog" aria-modal="true" aria-label=${label}>${children}</div></div>`;
}
/** 불투명 전면 — 참가자에게 보여 주는 화면(진행자 화면을 완전히 가린다) */
export function Cover({ open, children, clear }) {
  if (!open) return null;
  return html`<div class=${cx('cover', clear && 'clear')} role="dialog" aria-modal="true">${children}</div>`;
}
/** 확인창(액션 시트) — 제목·설명·단추들·취소 */
export function ActionSheet({ open, title, message, actions = [], onClose, cancel = '취소' }) {
  if (!open) return null;
  return html`<div class="sheet-wrap on"><div class="scrim" onClick=${onClose}></div>
    <div class="asheet" role="alertdialog">
      <div class="ag">${(title || message) && html`<div class="ah">${title && html`<b>${title}</b>`}${message && html`<span>${message}</span>`}</div>`}
        ${actions.map(a => html`<button class=${cx('ab', a.role === 'destructive' && 'danger')} onClick=${() => { onClose(); a.onClick && a.onClick(); }}>${a.label}</button>`)}</div>
      <button class="ab cancel" onClick=${onClose}>${cancel}</button></div></div>`;
}
export function Alert({ open, title, message, onClose, ok = '확인' }) {
  if (!open) return null;
  return html`<div class="sheet-wrap on center"><div class="scrim"></div>
    <div class="alert" role="alertdialog"><div class="ah"><b>${title}</b>${message && html`<span>${message}</span>`}</div>
    <button class="ab" onClick=${onClose}>${ok}</button></div></div>`;
}
/** 명령 응답 알림 — 거절만 표준 알림으로(낡은 화면에서 한 번 더 누른 것은 조용히 무시) */
export function ReplyAlert({ reply, clear }) {
  const show = reply && reply.rejected && reply.code !== 'staleRevision';
  return html`<${Alert} open=${show} title="처리하지 못했어요" message=${show ? reply.recovery : ''} onClose=${clear} />`;
}
/** 메뉴 — 누르면 항목 목록(액션 시트 모양) */
export function Menu({ label, items, cls, disabled, aria }) {
  const [o, set] = useState(false);
  return html`<button class=${cls || 'nbtn'} disabled=${disabled} aria-label=${aria} onClick=${() => set(true)}>${label}</button>
    <${Portal}><${ActionSheet} open=${o} actions=${items} onClose=${() => set(false)} /><//>`;
}
/* 위 막대(backdrop-filter)는 fixed 자식의 기준 상자가 돼 메뉴 시트가 막대 높이에 잘렸다 — #app 바로 아래에 그린다(2026-11-03) */
function Portal({ children }) {
  const box = useRef(null);
  useEffect(() => { const d = document.createElement('div'); (document.getElementById('app') || document.body).appendChild(d); box.current = d; return () => { render(null, d); d.remove(); }; }, []);
  useEffect(() => { if (box.current) render(children, box.current); });
  return null;
}

/** 누르는 동안만 보기 — 손 떼기·단추 밖·탭 전환에서 즉시 가린다 */
export function HoldButton({ onChange, label = '누르는 동안 보기' }) {
  const on = useRef(false);
  const set = v => { if (on.current !== v) { on.current = v; onChange(v); } };
  useEffect(() => { const h = () => document.hidden && set(false); document.addEventListener('visibilitychange', h); window.addEventListener('blur', h); return () => { document.removeEventListener('visibilitychange', h); window.removeEventListener('blur', h); }; }, []);
  return html`<button class="hold" onPointerDown=${e => { e.preventDefault(); e.currentTarget.setPointerCapture && e.currentTarget.setPointerCapture(e.pointerId); set(true); }}
    onPointerUp=${() => set(false)} onPointerCancel=${() => set(false)} onLostPointerCapture=${() => set(false)}
    onPointerMove=${e => { if (!on.current) return; const r = e.currentTarget.getBoundingClientRect(); if (e.clientX < r.left - 24 || e.clientX > r.right + 24 || e.clientY < r.top - 24 || e.clientY > r.bottom + 24) set(false); }}
    onKeyDown=${e => (e.key === ' ' || e.key === 'Enter') && set(true)} onKeyUp=${() => set(false)} onBlur=${() => set(false)}
    onContextMenu=${e => e.preventDefault()}>${label}</button>`;
}

/** 누르는 동안 보기 전면 — 넘기기·역할 다시 보기·답 보여주기가 함께 쓰는 틀(iOS HoldCover, 2026-11-03). 가림 규칙은 HoldButton 하나.
 *  content·covered 는 함수 — 보일 때만 그린다 */
export function HoldCover({ title, subtitle, close, far, reveal, content, covered, footer, scroll }) {
  const [on, setOn] = useState(false);
  const set = v => { setOn(v); reveal && reveal(v); };
  return html`<div class="reveal-page">
    ${close && html`<button class="blink" style="position:absolute;top:calc(4px + var(--safe-t));left:16px" onClick=${() => { set(false); close(); }}>닫기</button>`}
    <div class="who"><div class="title2">${title}</div>${subtitle && html`<div class="sub">${subtitle}</div>`}</div>
    ${far && html`<button class="farb" aria-label="멀리서 보기" onClick=${far}><${Icon} name="expand" size=${22} /></button>`}
    <div class=${cx('mid', scroll && 'scroll')}>${on ? content() : covered ? covered() : html`<span class="hid" aria-label="가려져 있어요"><${Icon} name="eyeSlash" size=${44} stroke=${1.5} /></span>`}</div>
    <div class="acts"><${HoldButton} onChange=${set} />${footer}</div>
  </div>`;
}
/** 역할 카드 — 그림·이름·편(색)·능력·공개 규칙(iOS RoleCardView). children 은 카드 아래 덧붙임(밤 기록) */
export const RoleCard = ({ c, children }) => html`<div class="pcard"><${RoleArt} r=${c.roleName} size=${96} /><div class="rn">${c.roleName}</div>
  <div class=${cx('tn', c.side === 'evil' ? 'red' : c.side === 'good' ? 'blue' : 'sec')}>${c.teamName}</div><div class="ab2">${c.ability}</div>${c.revealRule ? html`<div class="ab2 sub">${c.revealRule}</div>` : null}${children}</div>`;

/** 한 번 누르면 되는 명령을 도는 동안 잠그는 도우미 */
export function useRun() {
  const [busy, setBusy] = useState(false), [reply, setReply] = useState(null);
  const run = async (type, payload, after) => {
    setBusy(true); const r = await store.dispatch(type, payload); setBusy(false);
    if (r.rejected) setReply(r); else if (after) after(r);
    return r;
  };
  return { busy, reply, setReply, run, alert: html`<${ReplyAlert} reply=${reply} clear=${() => setReply(null)} />` };
}

/** 두 번 톡 — 되돌리기 동작(사용함·보여줌) */
export function DoubleTap({ onDouble, children, cls }) {
  const last = useRef(0);
  return html`<div class=${cls} role="button" tabindex="0" onClick=${() => { const t = Date.now(); if (t - last.current < 350) { last.current = 0; onDouble(); } else last.current = t; }}
    onKeyDown=${e => e.key === 'Enter' && onDouble()}>${children}</div>`;
}

export function Empty({ icon, title, text }) {
  return html`<div class="empty">${icon && html`<${Icon} name=${icon} size=${44} stroke=${1.5} />`}<b>${title}</b>${text && html`<span>${text}</span>`}</div>`;
}
export const Warn = ({ children }) => html`<div class="warn"><span class="orange"><${Icon} name="warn" size=${18} /></span><span>${children}</span></div>`;
