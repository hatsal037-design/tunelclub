/* 참가자 웹 tunel.kr/1ndcapp/me/ — 참가만 하는 가벼운 사람용(2026-10-06 단계 8). 앱 참가 공간(ios/1NDCAPP/Screens/Play)을 떼어 온 판.
   서버는 공통 참가자 모듈(core/participant.js)로만 부른다. 진행 코어(1.5MB)는 올리지 않는다 — 자료는 library/(빌드 때 뽑은 JSON).
   결은 시안 v2(iOS 기본 부품) — 웹 진행 화면과 같은 app.css·ui.js 부품. 광고 칸은 자리만(애드센스 연결 뒤 채움). */
import { html, render, Component, useState, useEffect, useMemo, useRef, useContext, createContext } from '../lib/preact-htm.js?v=f55687dd0c';
import { mountCards, setBriefTr, saveFiles } from '../js/briefing.js?v=f55687dd0c';
import { Icon } from '../js/icons.js?v=f55687dd0c';
import { NavStack, useNav, Back, backPush, backDrop } from '../js/nav.js?v=f55687dd0c';
import { Page, LargeTitle, Section, Row, RowLabel, Labeled, Primary, Segmented, Toggle, Search, RoleArt, ActionSheet, Alert, Empty, NavButton, Sheet, HoldButton, Cover } from '../js/ui.js?v=f55687dd0c';
import { QrScanner } from '../js/qrscan.js?v=f55687dd0c';
import { APC, APF, CUR, SIDEC, josa, ico, geo } from '../js/screen_v5.js?v=f55687dd0c';   // 지금 판 = 큰 화면 v5 를 세로로 접은 판(2026-10-26 v6d) — 순환 표시·기호·자리 배치는 큰 화면 것을 그대로

const URL_ = 'https://yguvfogtzazoawtclqvf.supabase.co', KEY = 'sb_publishable_KeezD9hmEnxSTEWA_w8x-A_Tgk3roUf';
/* 답 없는 연결은 15초에 끊는다 — 신호가 약한 곳에서 걸린 요청이 쌓여 화면이 옛 판에 멈춰 있지 않게(2026-12-24) */
const sb = window.supabase.createClient(URL_, KEY, { global: { fetch: (u, o = {}) => fetch(u, o.signal || !AbortSignal.timeout ? o : { ...o, signal: AbortSignal.timeout(15000) }) } });
const P = window.Participant.create({ net: async (fn, args) => { const { data, error } = await sb.schema('dangsan').rpc(fn, args || {}); if (error) throw error; return data; } });
let ko = {}, dict = {}, DATA = null, dataTr = null;   /* DATA — 게임 자료 영어(한국어 원문 → 영어, i18n/data/en.json). 없으면 한국어 그대로 */
const T = (k, v) => window.Participant.text(dict, k, v, ko);
const D = t => (t && dataTr ? dataTr(t) : t);   // 게임 자료 글 — 앱(CoreText)과 같은 사전으로. 자료 사전만 보던 때는 편 이름 «마을주민(선)»·«준비 중» 판 이름이 한국어로 남았다(2026-12-23)
const tr = t => !!(DATA && t && DATA[t]);
const rows = r => Array.isArray(r) ? r : (r && (r.rows || r.value)) || [];   // 모듈이 state 에 담고 배열을 그대로 돌려주는 것(joined·inbox·notices)도 — 예전엔 늘 빈 목록(반증 검토 2026-10-25)
const msgOf = r => r && !r.ok ? (r.code === 'legacy' ? r.legacy : T('err.' + r.code)) : null;
const photoURL = p => URL_ + '/storage/v1/object/public/' + p;
const LANGS = [['ko', '한국어'], ['en', 'English'], ['ja', '日本語'], ['es', 'Español'], ['zh-Hans', '简体中文'], ['zh-Hant', '繁體中文'], ['th', 'ไทย'], ['vi', 'Tiếng Việt'], ['id', 'Bahasa Indonesia'], ['pt-BR', 'Português (Brasil)'], ['de', 'Deutsch'], ['fr', 'Français']];
const DEMO = /[?&]demo=1/.test(location.search);
/* 고르실 것(2026-11-24 다듬기 시안) — 기본은 전부 지금 동작. 정해지면 여기 값만 바꾼다. 시안 찍을 때만 window.__ME_OPT 로 덮는다(주소로는 못 바꾼다)
   gate: 'after' 체크인 먼저·가입 칸은 뒤(«나중에» 됨) | 'nick' 닉네임·아이디·동의를 받고 바로 들어감(«나중에» 없음 · 2026-12-04 아이디도 필수로)
   closedNote: 진행자가 광장을 닫으면 «모임이 끝났어요» 한 줄   ·   lateNote: 판 중에 들어와 내 자리가 없으면 한 줄 */
const OPT = Object.assign({ gate: 'nick', closedNote: true, lateNote: false },   // 2026-11-25 햇살님 «추천안으로»: 닉네임과 동의만 · 광장 닫힘 한 줄 · 늦게 온 사람 줄은 안 띄움(손으로 앉힌 사람에게도 떠서)
  (typeof window !== 'undefined' && window.__ME_OPT) || {});   /* 시안 확인용 — 로그인 없이 화면만 */

const auth = { user: null, subs: new Set(),
  async init() { const { data } = await sb.auth.getSession(); this.user = data?.session?.user || null;
    try { const q = location.search + '&' + location.hash.replace(/^#/, '');   // 카카오 동의 화면에서 취소·오류로 돌아오면 주소에 error 가 붙는다 — 읽고 주소에서 지운다(참가 코드 ?j= 는 남김)
      if (!this.user && /(^|[?&])error(_code|_description)?=/.test(q)) { this.fail = true; const u = new URL(location.href); ['error', 'error_code', 'error_description'].forEach(k => u.searchParams.delete(k)); history.replaceState(null, '', u.pathname + u.search); } } catch (e) { globalThis.드러냄?.('auth.init.error', e); }   // 주소를 못 읽으면 그냥 로그인 줄만
    sb.auth.onAuthStateChange((_e, s) => { const u = s?.user || null; if ((u && u.id) !== (this.user && this.user.id)) { this.user = u; this.subs.forEach(f => f()); } }); },
  fail: null,   // 로그인하지 못했을 때 한 줄(전엔 말없이 로그인 줄만 다시 보였다)
  async login(provider = 'kakao') { const back = location.origin + location.pathname + location.search; this.fail = null;
    try { const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: back } }); if (error) throw error; } catch (e) { this.fail = true; this.subs.forEach(f => f()); } },
  async logout() { await sb.auth.signOut({ scope: 'local' }); this.user = null;   /* 이 브라우저만 — 기본값(global)은 같은 사람의 모든 기기(진행 중인 폰 앱까지)를 끊는다 */
    this.subs.forEach(f => f()); },
};
function useAuth() { const [, f] = useState(0); useEffect(() => { const g = () => f(x => x + 1); auth.subs.add(g); return () => auth.subs.delete(g); }, []); return DEMO || !!auth.user; }
const PROVIDERS = ['kakao'];   /* 구글·애플은 키 연결 뒤 ['apple','google','kakao'] — 앱 Account.providers 와 같이 */
const LoginRows = () => { useAuth(); return html`<${Section} footer=${auth.fail ? T('login.failed') : null}>${PROVIDERS.map(p => html`<${Row} onClick=${() => auth.login(p)} tint>${T('login.' + p)}<//>`)}<//>`; };

function Avatar({ r = {}, size = 40 }) {
  const st = `width:${size}px;height:${size}px`;
  if (r.photo) return html`<img class="avatar" src=${photoURL(r.photo)} style=${st} alt="" loading="lazy" decoding="async" />`;
  if ((r.avatar || '').startsWith('icon:')) return html`<span class="avatar" style=${st}><${RoleArt} r=${{ icon: r.avatar.slice(5) }} size=${Math.round(size * 0.7)} /></span>`;
  return html`<span class="avatar sec" style=${st}><${Icon} name="personCircle" size=${size} /></span>`;
}
const PersonRow = ({ r, onClick }) => html`<${Row} onClick=${onClick} chevron><${Avatar} r=${r} size=${36} /><${RowLabel} title=${r.nick} text=${r.handle && '@' + r.handle} /><//>`;
const Ad = () => null;   // 광고 당분간 없음(정함 6, 2026-10-06) — 붙일 때 옛 칸: html`<div class="ad" aria-label=${T('ad.label')}>${T('ad.label')}</div>`
function Stats({ s }) {
  const w = s.wins || 0, l = s.losses || 0;
  return html`<div class="stats"><div><span>${T('profile.games')}</span><b>${s.games || 0}</b></div>
    <div><span>${T('profile.rate')}</span><b>${w + l ? (w * 100 / (w + l)).toFixed(1) + '%' : '—'}</b></div>
    <div><span>${T('profile.grade')}</span><b>${s.grade ? T('tier', { n: s.grade }) : '—'}</b></div></div>`;
}
function Loading({ v, children }) { return v === undefined ? html`<div class="boot">…</div>` : children; }

/* ── 광장 ── */
/* 실시간 판 정보(2026-10-25 햇살님 «참가한 광장에 내가 하고 있는 게임 정보를 실시간으로» → «+ 내 역할까지» → «과정이 좀 끊어지는 게 아쉽네» → «지금 판» 한 화면)
   광장 탭과 «지금 판»이 같은 현황(live)을 본다. 진행자가 올린 광장 현황(0320·0327)을 보고 있는 동안 5초마다 다시 읽는다.
   자리판은 큰 화면과 같은 공개 값, 내 직업은 넘길 때 본 카드(본인만 읽음) */
const LIVE_MS = 5000;
const live = { joined: [], status: {}, people: {}, skew: 0, ready: false, subs: new Set(), on: false,
  near: true,   // 지금 판·광장 탭을 보고 있나(App 이 적는다) — 피드·자료실을 보는 동안은 30초마다만 묻는다(2026-12-24)
  miss: 0, last: 0, seen: '',   // miss — 잇달아 끊긴 횟수(그만큼 뜸하게 묻는다)
  emit() { this.subs.forEach(f => f()); },
  tell() { const s = JSON.stringify([this.ready, this.joined, this.status, this.people, this.closed]); if (s !== this.seen) { this.seen = s; this.emit(); } },   // 값이 그대로면 다시 그리지 않는다
  async refresh(full) { const t = this.busy = Date.now(); this.seq = (this.seq || 0) + 1; try { await this.load(full, this.seq); } finally { if (this.busy === t) this.busy = 0; } },
  async load(full, my) {   // my — 이 읽기의 번호. 늦게 끝난 앞 읽기가 뒤 읽기(체크인 직후)의 결과를 빈 목록으로 덮지 않게, 끝날 때 번호가 바뀌어 있으면 버린다(2026-11-24)
    const stale = () => my && this.seq !== my;   // 망이 한 번 끊겨도(ok:false) 직전 광장·명단·현황을 그대로 둔다 — 비우면 폴링까지 멈췄다(반증 검토 2026-10-25)
    if (DEMO) { demoPlaza(this); this.ready = true; return this.emit(); }
    if (!auth.user) { this.joined = []; this.status = {}; this.ready = true; return this.emit(); }
    let net = false; const cut = r => { if (r && r.ok === false && r.code === 'net') net = true; return r; };
    if (full || !this.ready) { const jr = cut(await P.joined()); if (stale()) return; if (!(jr && jr.ok === false)) this.joined = rows(jr); }
    /* 광장마다 명단과 현황을 한꺼번에 — 하나씩 기다리면 느린 망에서 첫 화면이 왕복 수만큼 늦었다(2026-12-24) */
    const [P1, S1] = await Promise.all([full || !Object.keys(this.people).length ? Promise.all(this.joined.map(x => P.plazaPeople(x.plaza).then(cut))) : null, Promise.all(this.joined.map(x => P.plazaStatus(x.plaza).then(cut)))]); if (stale()) return;
    if (P1) this.people = Object.fromEntries(this.joined.map((x, i) => [x.plaza, P1[i] && P1[i].ok === false ? (this.people[x.plaza] || []) : rows(P1[i])]));
    this.miss = net ? this.miss + 1 : 0; this.last = Date.now();
    const st = {}; for (const [i, x] of this.joined.entries()) { const r = S1[i]; if (r && r.ok) { st[x.plaza] = { ...(r.state || {}), mine: r.mine || null, epoch: r.epoch || null }; if (r.now) this.skew = r.now - Date.now(); } else if (r && r.code === 'net' && this.status[x.plaza]) st[x.plaza] = this.status[x.plaza]; else if (r && r.code === 'closed') this.closed = x.host || true; }   // 진행자가 광장을 닫음 — 고르실 것 closedNote
    this.status = st; this.ready = true; this.tell(); },
  slow() { return this.busy && Date.now() - this.busy < 20000; },
  due() { return !document.hidden && !DEMO && !this.slow() && Date.now() - this.last >= Math.min(60000, LIVE_MS * 2 ** this.miss) - 500; },   // 끊기면 10·20·40·60초로 뜸하게 — 돌아오면(online) 바로
  start() { if (this.on) return; this.on = true;   // 보고 있는 동안만 — 다른 탭·화면 꺼짐이면 쉰다
    setInterval(() => { if (this.near && this.joined.length && this.due()) this.refresh(); }, LIVE_MS);   // 앞 읽기가 안 끝났으면 건너뜀 — 느린 망에서 겹쳐 쌓이지 않게(20초 넘게 안 오면 걸린 것으로 보고 다시)
    setInterval(() => { if ((this.joined.length || auth.user) && this.due()) this.refresh(true); }, LIVE_MS * 6);   // 체크인 명단·나간 광장은 30초마다
    addEventListener('online', () => { this.miss = 0; if (!DEMO && auth.user) this.refresh(true); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.joined.length) this.refresh(); }); } };
/* 자리표 메모(2026-11-14 햇살님 «참가자 웹에도 메모» — 앱 SeatNotes.swift 와 같은 일, 서버 0333). 판 중엔 내 것만, 판 끝나면 그 판 사람 모두(복기) */
const notes = { plaza: null, epoch: null, m: {}, err: null, subs: new Set(), emit() { this.subs.forEach(f => f()); },
  async load(plaza) {
    if (DEMO) { if (!Object.keys(this.m).length) this.m = { 6: { claim: 'om_detective', guess: 'om_mafia', lean: 'evil', body: '수사관이라는데 말이 너무 빠름', phase: 'd2', first: 'n1' }, 4: { lean: 'unknown' }, 1: { claim: 'om_doctor', lean: 'good' } }; this.plaza = plaza; return this.emit(); }   // 시안 확인용
    const r = await P.noteMine(plaza); if (!r || r.ok === false) return;
    const m = {}; (r.notes || []).forEach(n => { m[n.seat] = n; }); this.m = m; this.epoch = r.epoch || null; this.plaza = plaza; this.emit(); },
  async put(plaza, seat, n) { const old = this.m[seat]; this.m = { ...this.m, [seat]: n }; this.emit(); if (DEMO) return;   // 화면엔 바로, 거절되면 되돌린다
    const r = await P.notePut(plaza, seat, n);
    if (r && r.ok) this.m = { ...this.m, [seat]: { ...n, phase: r.phase, first: (old && old.first) || r.phase } };
    else { const m = { ...this.m }; if (old) m[seat] = old; else delete m[seat]; this.m = m; this.err = T({ ended: 'note.ended', no_game: 'note.no_game', forbidden: 'note.forbidden', closed: 'note.forbidden', too_many: 'note.too_many' }[r && r.code] || 'note.fail'); }
    this.emit(); } };
function useNotes() { const [, f] = useState(0); useEffect(() => { const g = () => f(x => x + 1); notes.subs.add(g); return () => notes.subs.delete(g); }, []); return notes; }
const notePhase = p => { const m = /^([nd])(\d+)$/.exec(p || ''); return m ? T(m[1] === 'n' ? 'gnow.night' : 'gnow.day', { n: +m[2] }) : ''; };
let MODE_ROLES = {}; const modeRoles = async id => MODE_ROLES[id] || (MODE_ROLES[id] = await fetch(`library/modes/${id}.json?v=f55687dd0c`).then(r => r.ok ? r.json() : null).then(m => (m && m.roles) || []).catch(() => []));
function useModeRoles(id) { const [r, setR] = useState(MODE_ROLES[id] || []); useEffect(() => { if (id) modeRoles(id).then(setR); }, [id]); return r; }
function useLive() { const [, f] = useState(0); useEffect(() => { const g = () => f(x => x + 1); live.subs.add(g); live.start(); return () => live.subs.delete(g); }, []); return live; }
/* 매초 다시 그리기 — 타이머가 실제로 줄고 있을 때만(전엔 광장 탭과 지금 판이 늘 초마다 통째로 다시 그려졌다, 2026-12-24) */
function useTick(on) { const [, f] = useState(0); useEffect(() => { if (!on) return; const t = setInterval(() => f(x => x + 1), 1000); return () => clearInterval(t); }, [on]); }
const ticking = st => !!(st && st.timer && st.timer.state === 'running');
const phaseText = st => !st ? '' : st.night ? T('live.night', { n: st.night }) : st.day ? T('live.day', { n: st.day }) : st.scene === 'ended' ? T('live.ended') : T('live.prep');
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function timerLeft(tm, skew) { if (!tm) return null; if (tm.state === 'running' && tm.endsAt) return tm.endsAt - (Date.now() + skew); if (tm.state === 'paused' && tm.leftMs != null) return tm.leftMs; if (tm.state === 'elapsed' || tm.state === 'done') return 0; return null; }
const liveText = (st, skew) => { if (!st || !st.scene) return ''; const l = timerLeft(st.timer, skew); return [phaseText(st), l != null ? mmss(l) : ''].filter(Boolean).join(' · '); };
/* 시안 확인용(?demo=1) — 로그인 없이 진행 중인 판 하나를 보여 준다. ?demo=1&wait=1 이면 대기 중 */
function demoPlaza(L) {
  const names = ['햇살', '지수', '민수', '영희', '철수', '수아', '도윤', '하린', '서준', '유나', '태오', '나래'], wait = /[?&]wait=1/.test(location.search);
  L.joined = [{ plaza: 'demo', host: '햇살', ends_at: '2026-10-25T21:00' }];
  L.people = { demo: names.slice(0, 8).map(n => ({ nick: n })) };
  if (window.__demoStatus) { L.status = { demo: window.__demoStatus }; return; }   // 화면 확인용 — 헤드리스가 실제 현황 꼴을 넣어 찍는다(2026-10-26 v6d)
  L.status = { demo: wait ? { scene: 'prep' } : { scene: 'discussion', mode: '베이직 확장 No.1', modeId: 'om_ext', brief: window.__demoBrief || undefined, day: 2, timer: { state: 'running', endsAt: Date.now() + 83000 },
    seats: names.map((n, i) => ({ n: i + 1, name: n, dead: i === 2 || i === 6, rv: i === 2 ? 'criminal' : undefined })),
    mine: { id: 'om_detective', history: [{ n: 1, lines: [] }, { n: 2, lines: [] }, { n: 3, lines: ['고른 사람: 9번 서준', '받은 답: 시민'] }, { n: 4, lines: ['고른 사람: 3번 민수', '받은 답: 범죄 조직'] }], role: '수사관', team: '시민 편 (선)', side: 'good', ab: '매밤: 한 명을 조사해 범죄자 그룹인지 확인한다. 브로커가 있으면 브로커는 시민으로 보인다.', rule: '처형되면 «시민»으로 공개' } } };
}
const openGame = () => window.dispatchEvent(new Event('me-game'));
/* 광장 «까지» 시각 — 서버 값(UTC)을 이 기기 시각으로. 전엔 글자를 잘라 그대로 보여 9시간 어긋났다 */
const untilText = t => { const d = t ? new Date(t) : null; if (!d || isNaN(d)) return ''; const p = n => String(n).padStart(2, '0'); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
function PlazaTab() {
  const on = useAuth(), nav = useNav(), L = useLive(); useTick(L.joined.some(x => ticking(L.status[x.plaza])));
  const [code, setCode] = useState(''), [msg, setMsg] = useState(null), [scan, setScan] = useState(false), [going, setGoing] = useState(false), [bye, setBye] = useState(null);
  const pending = !on && window.Participant.codeFrom(location.href);   // QR 로 들어왔는데 아직 로그인 전
  const checkin = async c => { if (going) return; setGoing(true); let r; try { r = await P.checkin(c); } catch (e) { r = { ok: false, code: 'net' }; } const bad = msgOf(r) || (r && r.error);
    if (bad) { setGoing(false); setCode(c); setMsg(bad); return; }   // 못 들어갔으면 코드를 칸에 남긴다 — QR 을 다시 안 찍고 «참가»만 누르면 되게
    window.dispatchEvent(new Event('me-reload'));   // 처음 온 사람은 체크인 때 계정이 생긴다(0323) — 다시 읽어야 빈 칸 채우기가 뜬다
    await live.refresh(true); try { sessionStorage.removeItem('me.game.closed'); } catch {} setGoing(false); openGame(); window.dispatchEvent(new Event('me-a2hs')); };   // 알림 창 없이 바로 «지금 판»
  useEffect(() => { live.refresh(true); }, [on]);
  useEffect(() => { const c = window.Participant.codeFrom(location.href); if (c && on && !DEMO) { history.replaceState(null, '', location.pathname); checkin(c); } }, [on]);
  return html`<${Page} ...${useShell()}>
    <${LargeTitle}>${T('tab.plaza')}<//>
    ${!on ? html`${pending && html`<${Section}><${Row}><${Icon} name="house" size=${22} /><${RowLabel} title=${T('plaza.login_to_join')} text=${T('plaza.code_is', { c: pending })} /><//><//>`}<${LoginRows} />` : html`
      ${going ? html`<${Section}><${Row}><span class="sec">${T('plaza.joining')}</span><//><//>` : L.ready && !L.joined.length && html`<${Section}><${Row}><span class="sec">${T('empty.plaza')}</span><//><//>`}
      ${(() => { const j = L.joined[0], st = j && L.status[j.plaza]; if (!st || !st.scene || st.scene === 'ended' || !(st.day || st.night)) return null; const l = timerLeft(st.timer, L.skew);   // 지금 판 승차권 띠(2026-11-15 햇살님 시안 ③) — 판 화면을 닫아도 맨 위에서 한 번에
        return html`<button type="button" class="gband" onClick=${openGame}><span class="l"><small>${T('game.now')} · ${T('plaza.host_place', { host: j.host, place: T('place.plaza') })}</small><b>${phaseText(st)}</b></span>${l != null ? html`<span class="r">${mmss(l)}<em>›</em></span>` : html`<span class="r"><em>›</em></span>`}</button>`; })()}
      ${L.joined.map(j => { const st = L.status[j.plaza], pp = L.people[j.plaza] || [];
        return html`<${Section} header=${T('plaza.joined')}>
        <${Row}><${Icon} name="house" size=${22} /><${RowLabel} title=${T('plaza.host_place', { host: j.host, place: T('place.plaza') })} text=${T('plaza.until', { t: untilText(j.ends_at) })} /><//>
        ${!(st && st.scene && st.scene !== 'ended' && (st.day || st.night)) && html`<${Row} chevron onClick=${openGame}><${RowLabel} title=${T('game.now')} /><span class="sec">${liveText(st, L.skew) || phaseText(st || {})}</span><//>`}
        ${pp.length > 0 && html`<${Row} chevron onClick=${() => nav.push(html`<${PeopleList} title=${T('plaza.people')} load=${async () => rows(await P.plazaPeople(j.plaza))} />`)}>
          <span style="display:flex;gap:4px">${pp.slice(0, 5).map(r => html`<${Avatar} r=${r} size=${28} />`)}</span><span class="sec">${T('plaza.count', { n: pp.length })}</span><//>`}
        <${Row} danger onClick=${() => setBye(j.plaza)}>${T('plaza.leave')}<//><//>`; })}
      <${Section} header=${T('plaza.code')}>
        <div class="row"><input class="textin grow" id="me-code" value=${code} placeholder=${T('plaza.code_ph')} autocapitalize="characters" onInput=${e => setCode(e.currentTarget.value.trim())} />
        <button class="blink" aria-label=${T('plaza.qr')} onClick=${() => setScan(true)}><${Icon} name="qrcode" size=${22} /></button>
        <button class="blink" disabled=${!window.Participant.codeFrom(code)} onClick=${() => checkin(window.Participant.codeFrom(code))}>${T('plaza.join')}</button></div><//>`}
    ${scan && html`<${QrScanner} title=${T('plaza.scan')} noCam=${T('plaza.no_cam')} closeLabel=${T('ui.close')} parse=${t => window.Participant.codeFrom(t)} onClose=${() => setScan(false)} onCode=${c => { setScan(false); checkin(c); }} />`}
    <${ActionSheet} open=${!!bye} title=${T('plaza.leave_ask')} cancel=${T('ui.cancel')} onClose=${() => setBye(null)} actions=${[{ label: T('plaza.leave'), role: 'destructive', onClick: async () => { await P.leave(bye); live.refresh(true); } }]} />
    <${Alert} open=${!!msg} title=${msg} ok=${T('ui.ok')} onClose=${() => setMsg(null)} />
  <//>`;
}

/* 지금 판 — 체크인한 광장의 판을 한 화면으로(2026-10-25 햇살님 «원활하게 게임에 참여하고 내가 하는 게임 정보를 알 수 있게»).
   대기(진행자 준비 중·체크인 수) → 안내 → 내 직업 → 밤·낮·타이머·자리판 → 끝까지 현황만 보고 스스로 바뀐다. 역할 받기는 진행자 폰(정함) */
/* 지금 판 v6d(2026-10-26 햇살님 «큰 화면 표기와 같은 스타일로» → «자리 모양 그대로» → «내 직업이랑 자리표 위치 바꾸고 마무리», 시안 시안/참가웹_지금판_20261026_v6/v6d)
   순서: 머리 글(낮 n · 장면 + 시계 / 큰 이름) → 순환 표시 + 숫자 셋 → 자리(접힘 줄 · 펼치면 큰 화면 배치표 그대로) → 내 직업 → 판 흐름 → 밑줄 링크.
   낮 = 밝은 회색 · 밤 = 남색(큰 화면처럼 장면이 바탕을 정함). 서버 값은 전부 글자로만 그린다(htm 이 이스케이프 — innerHTML 은 큰 화면 기호 SVG 뿐, 그 안엔 서버 값이 없다).
   자리 이름: 12명까지 번호 + 이름 전체 작게 · 13명부터 번호만(누르면 자리 줄에 이름) · 판 끝은 늘 펼침(직업 공개가 자리판에만 있다) */
const RED = '#ff3b30', BLUE = '#007aff';
const artOk = i => typeof i === 'string' && /^[\w-]{1,60}$/.test(i);
const Svg = ({ s, cls }) => html`<span class=${cls} dangerouslySetInnerHTML=${{ __html: s }}></span>`;   // 큰 화면 기호·순환 표시(고정 글만 — 서버 값 없음)
const tw5 = (() => { let c; return (t, fs) => { c = c || document.createElement('canvas').getContext('2d'); c.font = '600 ' + fs + 'px -apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif'; return c.measureText(String(t)).width; }; })();
function GnowHead({ st, nameOf, left, narrow }) {
  const s = st.scene, n = (st.seats || []).length, alive = (st.seats || []).filter(x => !x.dead).length, hd = (i, t, c) => html`<div class="g5hd">${i != null && html`<${Svg} s=${ico(i, 18, c || 'var(--sec)', 'var(--bg)')} />`}${t}</div>`;
  const big = t => { const M = narrow ? 200 : 340, w = tw5(t, 34), fs = w > M ? Math.max(20, Math.floor(34 * M / w)) : 34; return html`<div class="g5big" style=${'font-size:' + fs + 'px'}>${t}</div>`; };
  const sub = t => html`<div class="g5sub">${t}</div>`, dn = st.day ? T('gnow.day', { n: st.day }) + ' · ' : '';
  const ko = (document.documentElement.lang || 'ko') === 'ko', by = id => ko ? josa(nameOf(id), '이', '가') : nameOf(id);
  if (s === 'wrap') return big(T('gnow.wrap'));   // 마무리 — 큰 화면과 같은 말(전엔 제목만 남은 빈 화면)
  if (!n && (!s || s === 'idle' || s === 'waiting' || s === 'prep')) return html`${big(T('live.prep'))}${sub(T('game.wait', { n: st.checkin || 0 }))}`;
  if (s === 'night') return st.night ? big(T('gnow.night', { n: st.night })) : null;
  if (s === 'discussion') { if (!st.timer || left == null) return html`${hd(2, dn + T('gnow.disc'), APC.day[2])}${big(T('gnow.free'))}`;
    const warn = left <= 60000, C = warn ? RED : APC.day[2], dur = st.timer.durationMs || 0, sec = Math.max(0, Math.ceil(left / 1000));
    const lab = st.timer.state === 'paused' ? html`<${Svg} s=${ico('pause', 18, 'var(--sec)')} />${dn}${T('gnow.paused')}` : left <= 0 ? html`<${Svg} s=${ico(2, 18, RED)} />${dn}${T('gnow.time_up')}` : html`<${Svg} s=${ico(2, 18, C)} />${dn}${T('gnow.disc')}`;
    return html`<div class="g5hd" style="font-weight:600">${lab}</div><div class="g5tm" style=${warn ? 'color:' + RED : ''}>${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</div>
      <div class="g5bar"><i style=${'width:' + (dur ? Math.max(0, Math.min(1, left / dur)) * 100 : 0) + '%;background:' + C}></i></div>`; }
  if ((s === 'nomination' || s === 'voting' || s === 'confirmed') && st.nom) { const x = st.nom;
    return html`${hd(3, x.by ? T('gnow.nom_by', { p: by(x.by) }) : T('gnow.nom'))}${big(nameOf(x.t))}${sub(s === 'confirmed' && x.v != null ? T('gnow.result', { x: x.v, v: x.need }) + (x.status ? ' · ' + T('gnow.st.' + x.status) : '') : T('gnow.need', { v: x.need, a: alive }))}`; }
  if (s === 'execution' && st.exec) { const x = (st.seats || []).find(q => q.n === st.exec.t);
    return html`${hd(5, T('gnow.exec'), APC.day[5])}${big(nameOf(st.exec.t))}${sub(html`${st.exec.died ? T('live.dead') : T('gnow.survived')}${x && x.rv ? html`<span style=${'color:' + (x.rv === 'criminal' ? RED : BLUE)}> · ${T('rv.' + x.rv)}</span>` : ''}`)}`; }
  if (s === 'dawn') { const ds = st.morning || [];
    return ds.length ? html`${hd(0, T('gnow.last_night'), APC.day[0])}${big(ds.map(nameOf).join(' · '))}${sub(T('live.dead'))}` : html`${hd(1, T('gnow.morning'), APC.day[1])}${big(T('gnow.morning_big'))}`; }
  if (s === 'prep') { const H = st.handoff;
    if (H && H.total) return H.t ? html`${hd(null, T('gnow.handoff', { k: H.seen, n: H.total }))}${big(nameOf(H.t))}${sub(T('gnow.turn'))}` : html`${hd(null, T('gnow.handoff', { k: H.total, n: H.total }))}${big(T('gnow.all_seen'))}`;
    if (st.briefStage) return html`${hd(null, T('plaza.game_info'))}${big(D(st.mode || ''))}`;
    return big(T('gnow.seat_check')); }
  if (s === 'ended') return html`${hd('flag', T('gnow.ended'))}${big(st.win || T('gnow.ended'))}`;
  if (st.day) return hd(null, dn.replace(/ · $/, ''));
  return null;
}
/* 지금 판 위쪽 C2(2026-11-15 햇살님 «C2 시계 칸 넓게 + 세로선», 시안 시안/참가웹_지금판_압축_20261115/시안_C균형_v3.png)
   왼쪽 넓은 칸 = 머리 글(시계·이름) · 세로선 · 오른쪽 = 살아 있음·죽음(·유령표) → 아래 가로 띠(여섯 단계, 지금 칸에 남은 시간 게이지). 숫자가 없는 장면(밤)은 머리 글만 가운데 */
const PHL = () => [T('gnow.ph.night'), T('gnow.morning'), T('gnow.disc'), T('gnow.nom'), T('gnow.ph.vote'), T('gnow.exec')];   // 단계 이름 — 화면 말로(영어 화면에 «토론»이 남던 것)
function strip(cur, g0, night) { const C = APC[night ? 'night' : 'day'], W = 358, ph = PHL(); let x = 0, g = '';
  APF.forEach((f, i) => { const a = x * W + (i ? 2 : 0), w = f * W - (i && i < 5 ? 4 : 2), cx = a + w / 2, past = i < cur, now = i === cur;
    g += `<g transform="translate(${cx - 9},0) scale(.75)">${ico(i, 24, now ? C[i] : past ? 'var(--g2)' : 'var(--sec)', 'var(--bg)').replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`;
    if (now) { g += g0 == null ? `<rect x="${a}" y="26" width="${w}" height="8" rx="4" fill="${C[i]}"/>` : `<rect x="${a}" y="26" width="${w}" height="8" rx="4" fill="${C[i]}" opacity=".25"/><rect x="${a}" y="26" width="${Math.max(8, w * g0)}" height="8" rx="4" fill="${C[i]}"/>`;
      const lab = String(ph[i]).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), lx = Math.max(40, Math.min(W - 40, cx));
      g += `<text x="${lx}" y="52" font-size="12" font-weight="600" text-anchor="middle" fill="${C[i]}">${lab}</text>`; }
    else g += `<rect x="${a}" y="26" width="${w}" height="8" rx="4" fill="${past ? 'var(--g2)' : 'var(--g5)'}"/>`;
    x += f; });
  return `<svg viewBox="0 0 ${W} 56" width="100%" style="display:block;overflow:visible">${g}</svg>`; }
function GnowTop({ st, nameOf, left }) {
  const cur = CUR[st.scene], night = st.scene === 'night', n = (st.seats || []).length, alive = (st.seats || []).filter(x => !x.dead).length, hasG = (st.seats || []).some(x => x.ghost);
  const g0 = cur === 0 ? (typeof st.np === 'number' ? st.np : null) : cur === 2 && st.timer && st.timer.durationMs && left != null ? 1 - left / st.timer.durationMs : null;
  const num = (v, l, dim) => html`<div><b style=${dim ? 'color:var(--sec)' : ''}>${v}</b><span>${l}</span></div>`;
  const nums = !night && n > 0 && (cur != null || st.scene === 'ended');
  return html`${nums ? html`<div class="g5split"><div class="g5mid g5l"><${GnowHead} st=${st} nameOf=${nameOf} left=${left} narrow /></div><i class="g5vl"></i>
      <div class="g5nums g5r">${num(alive, T('gnow.alive'))}${num(n - alive, T('gnow.dead'), true)}${hasG && num((st.seats || []).filter(x => x.dead && x.ghost).length, T('gnow.ghost'), true)}</div></div>`
    : html`<div class="g5mid"><${GnowHead} st=${st} nameOf=${nameOf} left=${left} /></div>`}
    ${cur != null && html`<${Svg} cls="g5strip" s=${strip(cur, g0, night)} />`}`;
}
/* 자리판 — 큰 화면 geo()(배치표 screen_table.js)로 1080 무대에 놓고 폭에 맞춰 통째로 줄인다 */
function GnowBoard({ st, mineN, onTap, memo = {}, roleKo = {} }) {
  const seats = st.seats, n = seats.length, full = n <= 12, rv = st.scene === 'ended' && Array.isArray(st.reveal) ? Object.fromEntries(st.reveal.map(r => [r.n, r])) : null;
  const rect = st.shape === 'rect' && st.board && Array.isArray(st.board.cells);
  const p = { seats: seats.map(x => ({ id: 's' + x.n, number: x.n, name: x.name })), shape: rect ? 'rect' : 'round',
    board: rect ? { cols: st.board.cols, rows: st.board.rows, cells: st.board.cells.map(c => ({ col: c.c, row: c.r, seatId: c.n ? 's' + c.n : null })) } : null };
  const L = geo(p), h = L.h, W = Math.max(280, Math.min(480, (window.innerWidth || 390) - 32));
  const two = !!rv, fsT = h.fs * (two ? 2.5 : 1.3) + 8;
  let box; if (L.kind === 'c') { const lead = h.d * .3 + 6, band = full ? lead + h.fs * 4 + 16 : 0, tl = full ? fsT - 2 : 0, R = h.R; box = { x: L.seats.reduce((a, q) => a + q.x, 0) / n - (R + h.d / 2 + band), y: L.seats.reduce((a, q) => a + q.y, 0) / n - (R + h.d / 2 + tl), w: 2 * (R + h.d / 2 + band), h: 2 * (R + h.d / 2 + tl) }; }
  else { const xs = L.seats.concat(L.gaps).map(q => q.x), ys = L.seats.concat(L.gaps).map(q => q.y), sb = full ? h.fs * 4 + 16 : 0, tb = full ? fsT : 0;
    box = { x: Math.min(...xs) - h.d / 2 - sb, y: Math.min(...ys) - h.d / 2 - tb, w: Math.max(...xs) - Math.min(...xs) + h.d + 2 * sb, h: Math.max(...ys) - Math.min(...ys) + h.d + 2 * tb }; }
  const k = W / box.w, d = Math.round(h.d * k), fs = Math.max(9, Math.round(h.fs * k * 10) / 10), H = Math.round(box.h * k), X = x => (x - box.x) * k, Y = y => (y - box.y) * k, nomT = st.nom && /^(nomination|voting|confirmed)$/.test(st.scene) ? st.nom.t : null, turn = st.handoff && st.scene === 'prep' ? st.handoff.t : null;
  const R0 = L.kind === 'c' ? h.R : 0, CX = L.kind === 'c' ? L.seats.reduce((a, q) => a + q.x, 0) / n : 0, CY = L.kind === 'c' ? L.seats.reduce((a, q) => a + q.y, 0) / n : 0;   // 원의 가운데(geo 의 cy 는 가운데 글 자리라 midDy 만큼 다르다)
  return html`<div class="g5board" style=${'width:' + W + 'px;height:' + H + 'px'}>
    ${L.gaps.map(g => html`<div class="st gp" style=${`left:${X(g.x)}px;top:${Y(g.y)}px;width:${d * .55}px;height:${d * .55}px`}></div>`)}
    ${seats.map((x, i) => { const pt = L.seats[i]; if (!pt) return null; const r = rv && rv[x.n], cls = 'st' + (x.dead ? ' dead' : '') + (r ? ' rev' : '') + (x.rv === 'criminal' ? ' ring-e' : x.rv === 'citizen' ? ' ring-c' : !r && memo[x.n] && memo[x.n].lean === 'evil' ? ' ring-ne' : !r && memo[x.n] && memo[x.n].lean === 'good' ? ' ring-ng' : !r && memo[x.n] && memo[x.n].lean === 'unknown' ? ' ring-nu' : '') + (x.n === nomT ? ' nom' : x.n === turn ? ' turn' : '');   /* 메모 의심 테두리 — 처형 공개가 먼저 */
      const tg = !r && memo[x.n] && memo[x.n].claim ? html`<span class="ntag" style=${`left:${X(pt.x)}px;top:${Y(pt.y) - d / 2 - 2}px;font-size:${Math.max(9, Math.round(d * .22))}px`}>${D(roleKo[memo[x.n].claim] || memo[x.n].claim)}</span>` : null;
      const seat = html`<button type="button" class=${cls} data-k=${r ? '' : x.dead ? (x.cause === 'exec' ? 'x' : x.cause ? 'm' : '') : ''} aria-label=${x.n + ' ' + x.name + (x.dead ? ' · ' + T('live.dead') : '') + (r ? ' · ' + D(r.role) : '')} onClick=${() => onTap(x.n)}
        style=${`left:${X(pt.x)}px;top:${Y(pt.y)}px;width:${d}px;height:${d}px;font-size:${Math.round(d * .43)}px`}>${r ? (artOk(r.icon) ? html`<img class="ri" src=${'art/' + r.icon + '.webp'} alt="" />` : html`<span class="ri">${Array.from(D(r.role || ''))[0] || ''}</span>`) : x.n}${x.dead && x.ghost && html`<span class="gh"></span>`}</button>`;
      if (!full) return html`${seat}${tg}`;
      let pos, inl; const g0 = d / 2 + 4;
      if (L.kind === 'c') { const co = (pt.x - CX) / R0, si = (pt.y - CY) / R0, side = Math.abs(co) >= .3, g = side ? g0 + d * .3 : g0, ax = X(pt.x) + co * g, ay = Y(pt.y) + si * g; inl = side;
        if (!side) { const mw = Math.max(24, 2 * R0 * k * Math.sin(Math.PI / n) * .96); pos = `left:${ax - mw / 2}px;width:${mw}px;text-align:center;` + (si < 0 ? `bottom:${H - ay + 2}px` : `top:${ay + 2}px`); }
        else if (co > 0) pos = `left:${ax + 2}px;width:${W - ax - 1}px;text-align:left;top:${ay - fs * .6}px`; else pos = `left:0;width:${ax - 1}px;text-align:right;top:${ay - fs * .6}px`; }
      else { const px = X(pt.x), py = Y(pt.y), mw = h.sx * k - 4; inl = pt.nm === 'left' || pt.nm === 'right';
        pos = pt.nm === 'above' ? `left:${px - mw / 2}px;width:${mw}px;text-align:center;bottom:${H - (py - g0) + 2}px` : pt.nm === 'below' ? `left:${px - mw / 2}px;width:${mw}px;text-align:center;top:${py + g0}px`
          : pt.nm === 'left' ? `left:0;width:${px - g0 - 1}px;text-align:right;top:${py - fs * .6}px` : `left:${px + g0}px;width:${W - (px + g0) - 1}px;text-align:left;top:${py - fs * .6}px`; }
      return html`${seat}<div class=${'g5lb' + (x.dead ? ' dead' : '') + (inl ? ' inl' : '')} style=${'font-size:' + fs + 'px;' + pos}>${x.name}${mineN === x.n && html`<span class="my">${T('gnow.me')}</span>`}${!r && memo[x.n] && memo[x.n].claim && html`<span class="ntagi">${D(roleKo[memo[x.n].claim] || memo[x.n].claim)}</span>`}${r && html`<span class="rl" style=${'color:' + (SIDEC[r.side] || 'var(--sec)')}>${D(r.role)}</span>`}</div>`; })}
  </div>`;
}
function GameNow({ close }) {
  const nav = useNav(), L = useLive(), N = useNotes(), [peek, setPeek] = useState(false), [tap, setTap] = useState(null), [noteN, setNoteN] = useState(null), [myOpen, setMyOpen] = useState(false);
  const j = L.joined[0], st0 = j && L.status[j.plaza]; useTick(ticking(st0)); const pp = j ? (L.people[j.plaza] || []) : [];
  const roles = useModeRoles(st0 && st0.modeId), roleKo = Object.fromEntries(roles.map(r => [r.id, r.ko]));   // 훅은 일찍 돌아가기 전에(조건부 훅 금지)
  useEffect(() => { if (j && st0 && st0.scene && st0.scene !== 'prep') notes.load(j.plaza); }, [j && j.plaza, st0 && st0.epoch]);   // 판이 바뀌면 그 판 메모로
  if (!j) return html`<${Page} title=${T('game.now')} left=${html`<${NavButton} icon="xmark" label=${T('ui.close')} onClick=${close} />`}><${Section}><${Row}><span class="sec">${OPT.closedNote && live.closed ? T('gnow.closed') : T('empty.plaza')}</span><//><//><//>`;
  /* 광장을 연 직후(자리 잡기 전)의 공개 값엔 이름 없는 기본 자리 8개가 실려 온다 — 대기·마무리 장면은 자리를 그리지 않는다(2026-11-24: 머리 글이 비고 «자리 8 · 살아 있음 8»이 떴다) */
  const noSeats = !st0 || !st0.scene || st0.scene === 'idle' || st0.scene === 'waiting' || st0.scene === 'wrap';
  const st = { ...(st0 || {}), seats: (!noSeats && Array.isArray(st0.seats)) ? st0.seats : [], checkin: pp.length }, left = timerLeft(st.timer, L.skew), night = st.scene === 'night';
  const nameOf = n => { const x = st.seats.find(q => q.n === n); return x ? x.name || n + '번' : ''; };
  const guide = st.brief && (st.brief.groups || []).length, ended = st.scene === 'ended', mineN = st.mine && st.mine.n;
  const began = !!(st.night || st.day);   // 자리 메모는 첫 밤부터 — 준비 때 적으면 서버가 «판이 아직 시작되지 않았어요»로 버렸다
  const me = mineN ? st.seats.find(q => q.n === mineN) : null, alive = st.seats.filter(q => !q.dead).length;
  const memo = DEMO || N.epoch === st.epoch ? N.m : {};
  const sum = tap && st.seats.length > 12 ? tap + ' · ' + nameOf(tap) : ended ? T('gnow.reveal') : me ? T('gnow.my_seat', { n: me.n, s: me.dead ? T('gnow.dead') : T('gnow.alive') }) : T('gnow.seats_sum', { n: st.seats.length, a: alive });
  return html`<${Page} bg=${night ? 'g5n' : 'g5'} title=${T('plaza.host_place', { host: j.host, place: T('place.plaza') })} left=${html`<${NavButton} icon="xmark" label=${T('ui.close')} onClick=${close} />`}>
    <div class="g5">
      <${GnowTop} st=${st} nameOf=${nameOf} left=${left} />
      ${st.seats.length > 0 && html`<div class="g5row"><span class="lab">${T('gnow.seats')}</span><span class="val">${sum}</span></div>
        ${!ended && began && html`<div class="g5hint">${T('note.hint')}</div>`}
        ${html`<${GnowBoard} st=${st} mineN=${mineN} memo=${memo} roleKo=${roleKo} onTap=${n => { setTap(tap === n ? null : n); if (!ended && began) setNoteN(n); }} />`}`}
      ${OPT.lateNote && began && !ended && !mineN && st.seats.length > 0 && html`<div class="g5hint">${T('gnow.late')}</div>`}
      ${ended && st.epoch && html`<div class="g5flow"><div class="cap">${T('note.replay')}</div><${NoteReplay} plaza=${j.plaza} epoch=${st.epoch} roleKo=${roleKo} /></div>`}
      <${NoteSheet} open=${noteN != null} plaza=${j.plaza} seat=${noteN} name=${noteN != null ? nameOf(noteN) : ''} roles=${roles} cur=${noteN != null ? memo[noteN] : null} onClose=${() => setNoteN(null)} />
      <${Alert} open=${!!N.err} title=${N.err || ''} onClose=${() => { notes.err = null; notes.emit(); }} />
      ${''/* 내 직업 한 줄(2026-12-13 햇살님 A안 · «•••»는 뺌 · «설명 ›»은 «보기»로 합침 — 보기 화면에 직업·블러프(누르는 동안)와 영상·특징·팁) */}
      ${st.mine && html`<div class="g5row g5me"><span class="lab">${T('plaza.my_role')}</span>
        <button type="button" class="g5show" onClick=${() => nav.push(html`<${RoleDetail} card=${st.mine} brief=${st.brief} modeId=${st.modeId} mine=${true} />`)}>${T('plaza.hold')}</button>
        ${(st.mine.history || []).some(h => (h.lines || []).length) && html`<button type="button" class="g5show g5ans" onClick=${() => setMyOpen('ans')}>${T('mine.answers')}</button>`}</div>`}
      ${st.mine && html`<${MyRoleCover} open=${myOpen === 'ans'} only="ans" card=${st.mine} onClose=${() => setMyOpen(false)} />`}
      ${st.seats.length > 0 && html`<${RoleStrip} st=${st} roles=${roles} />`}
      ${!night && Array.isArray(st.flow) && st.flow.length > 0 && html`<${GnowFlow} st=${st} nameOf=${nameOf} />`}
      ${(st.brief || st.modeId) && html`<div class="g5links">${st.brief && html`<button type="button" class="g5lnk" onClick=${() => nav.push(html`<${BriefView} b=${st.brief} modeId=${st.modeId} />`)}>${T('plaza.game_info')}</button>`}
        ${!st.seats.length && html`<button type="button" class="g5lnk" onClick=${() => nav.push(guide ? html`<${RoleGuide} b=${st.brief} modeId=${st.modeId} />` : html`<${ModeView} id=${st.modeId} />`)}>${T(guide ? 'role.inplay' : 'role.mode_all')}</button>`}</div>`}
    </div>
  <//>`;
}
/* 그 판 직업을 바로(2026-11-15 햇살님 «더 직관적으로») — 안내가 있으면 이번 판(편 순서), 없으면 이 모드. 누르면 직업 자세히, 머리 «자세히»는 능력 글까지 */
function RoleStrip({ st, roles }) {
  const nav = useNav(), art = useArt(), guide = st.brief && (st.brief.groups || []).length;
  const list = guide ? st.brief.groups.flatMap(g => (g.roles || []).map(r => ({ card: { id: r.id, role: r.name, team: g.name, side: gSide(g), ab: r.ability }, side: gSide(g), count: r.count || 1 })))
    : roles.map(r => { const ev = ['minion', 'demon', 'mafia'].includes(r.team); return { card: { id: r.id, role: r.ko, team: r.teamKo, side: ev ? 'evil' : 'good', ab: r.ab }, side: ev ? 'evil' : null, count: 1, art: r }; });
  if (!list.length) return null;
  return html`<div class="g5roles"><div class="cap"><span>${T(guide ? 'role.inplay' : 'role.mode_all')}</span>
      <button type="button" class="g5lnk g5chev" onClick=${() => nav.push(guide ? html`<${RoleGuide} b=${st.brief} modeId=${st.modeId} />` : html`<${ModeView} id=${st.modeId} />`)}>${T('role.all')}</button></div>
    <div class="strip">${list.map(x => html`<button type="button" class="rc" onClick=${() => nav.push(html`<${RoleDetail} card=${x.card} brief=${st.brief} modeId=${st.modeId} />`)}>
      <${RoleArt} r=${x.art || artOf(art, x.card.role, x.card.id)} size=${40} /><span class=${x.side === 'evil' ? 'e' : ''}>${D(x.card.role)}</span>${x.count > 1 && html`<small>×${x.count}</small>`}</button>`)}</div></div>`;
}
/* 내 직업 팝업(2026-11-15 햇살님 «한 번 더 팝업에 들어가서 누르면 보기로») — 앱 MyRoleCover·진행자 «역할 다시 보여주기»와 같은 틀: 누르는 동안 카드 + 블러프 + 밤마다 고른 사람·받은 답(서버 0334) */
/* only='ans' — 받은 답만 따로(2026-12-13 햇살님 «내가 받은 답만 바로 보는 버튼»): 지금 판 «받은 답 보기» → 누르는 동안 최근 밤부터 */
function MyRoleCover({ open, card, onClose, only }) {
  const [on, setOn] = useState(false), art = useArt();
  useEffect(() => { if (!open) setOn(false); }, [open]);
  const night = n => n <= 1 ? T('mine.dawn', { p: T('place.plaza') }) : T('gnow.night', { n: n - 1 });
  return html`<${Cover} open=${open}><div class="mycov">
    <header class="navbar"><div class="nb-l"><button class="nbtn" onClick=${onClose}>${T('ui.close')}</button></div><div class="nb-t">${T(only ? 'mine.answers' : 'plaza.my_role')}</div><div class="nb-r"></div></header>
    <div class="body">${on && only ? html`<div class="card1">${(card.history || []).slice().reverse().map(h => html`<div class="blk"><div class="t">${night(h.n)}</div>${(h.lines || []).length ? h.lines.map(l => html`<div>${l}</div>`) : html`<div class="blur" aria-hidden="true"><span></span><span></span></div>`}</div>`)}</div>`
      : on ? html`<div class="card1">
        <${RoleArt} r=${artOf(art, card.role, card.id)} size=${88} /><h2>${D(card.role)}</h2><div class="tm"><span class=${'sidechip s-' + (card.side || 'none')}>${D(card.team || '')}</span></div>
        <p>${D(card.ab || '')}</p>${card.rule && html`<div class="sub">${D(card.rule)}</div>`}
        ${Array.isArray(card.bluffs) && card.bluffs.length > 0 && html`<div class="blk"><div class="t">${T('mine.bluffs')}</div><div>${card.bluffs.map(D).join(' · ')}</div></div>`}
        ${(card.history || []).map(h => html`<div class="blk"><div class="t">${night(h.n)}</div>${(h.lines || []).length ? h.lines.map(l => html`<div>${l}</div>`) : html`<div class="blur" aria-hidden="true"><span></span><span></span></div>`}</div>`)}</div>`
      : html`<div class="hid" aria-label=${T('mine.hold_long')}><${Icon} name="eyeSlash" size=${44} /></div>`}</div>
    <div class="foot"><${HoldButton} label=${T('mine.hold_long')} onChange=${setOn} /></div></div><//>`;
}
/* 메모 칸 — 자리를 누르면 아래에서(시안 A 2번). 직업은 이번 모드 전체에서 편별로(판에 누가 있는지는 안 알려 준다) */
/* 직업 고르기 — 직업 목록이 바뀔 때만 다시 그린다. 위 화면이 1초마다 다시 그려질 때 Preact 가 option 의 value 를 매번 다시 써서(2.6초에 232번) 아이폰이 열린 목록을 맨 위로 되돌렸다(2026-12-04 햇살님 «주장한 직업이랑 추측 직업 스크롤창이 자꾸 위로 올라가») */
class RolePick extends Component {
  shouldComponentUpdate(p) { return p.roles !== this.props.roles; }
  render({ roles, sel, onPick }) {
    const teams = roles.reduce((a, r) => { (a[r.teamKo] = a[r.teamKo] || []).push(r); return a; }, {});
    return html`<select ref=${sel} onChange=${e => onPick(e.target.value || null)}>
      <option value="">${T('note.pick')}</option>${Object.keys(teams).map(t => html`<optgroup label=${D(t)}>${teams[t].map(r => html`<option value=${r.id}>${D(r.ko)}</option>`)}</optgroup>`)}</select>`;
  }
}
function NoteSheet({ open, plaza, seat, name, roles, cur, onClose }) {
  const [n, setN] = useState({}), sel = { claim: useRef(null), guess: useRef(null) };
  useEffect(() => { if (open) setN({ ...(cur || {}) }); }, [open, seat]);
  useEffect(() => { if (!open) return; const c = cur || {}; ['claim', 'guess'].forEach(k => { if (sel[k].current) sel[k].current.value = c[k] || ''; }); }, [open, seat, roles]);   // 고른 값은 열 때(와 직업 목록이 늦게 올 때)만 넣는다
  const pick = (k, label) => html`<label class="nrow"><span>${label}</span><${RolePick} roles=${roles} sel=${sel[k]} onPick=${v => setN(m => ({ ...m, [k]: v }))} /></label>`;
  const same = JSON.stringify([n.claim || null, n.guess || null, n.lean || null, n.body || '']) === JSON.stringify([(cur || {}).claim || null, (cur || {}).guess || null, (cur || {}).lean || null, (cur || {}).body || '']);
  return html`<${Sheet} open=${open} onClose=${onClose} detent="medium" label=${seat + ' ' + name}>
    <header class="navbar"><div class="nb-l"><button class="nbtn" onClick=${onClose}>${T('ui.cancel')}</button></div><div class="nb-t">${seat} ${name}</div>
      <div class="nb-r"><button class="nbtn b" disabled=${same} onClick=${() => { notes.put(plaza, seat, { claim: n.claim || null, guess: n.guess || null, lean: n.lean || null, body: (n.body || '').slice(0, 200) }); onClose(); }}>${T('note.done')}</button></div></header>
    <div class="nsheet">
      <${Section}>${pick('claim', T('note.claim'))}${pick('guess', T('note.guess'))}<//>
      <${Section} header=${T('note.lean')}><div class="nseg"><${Segmented} value=${n.lean || ''} onChange=${v => setN(m => ({ ...m, lean: v }))} options=${[['evil', T('note.evil')], ['unknown', T('note.unknown')], ['good', T('note.good')]]} /></div><//>
      <${Section} header=${T('note.body')} footer=${n.first ? [T('note.first', { p: notePhase(n.first) }), n.phase ? T('note.last', { p: notePhase(n.phase) }) : ''].filter(Boolean).join(' · ') : ''}>
        <textarea class="nbody" maxlength="200" rows="3" value=${n.body || ''} onInput=${e => { const v = e.target.value; setN(m => ({ ...m, body: v })); }} aria-label=${T('note.body')}></textarea><//>
    </div>
  <//>`;
}
/* 판 끝난 뒤 — 누가 언제 누구를 어떻게 봤나(시안 A 3번). 진행자 앱이 판 기록을 올릴 때까지 잠깐 기다린다 */
function NoteReplay({ plaza, epoch, roleKo }) {
  const [rows, setRows] = useState(null), [st, setSt] = useState('loading');
  useEffect(() => { let live = true; (async () => { for (let i = 0; i < 6 && live; i++) {
    const r = DEMO ? { ok: true, rows: [{ by: 1, byName: '햇살', seat: 6, name: '수아', lean: 'unknown', phase: 'n1' }, { by: 1, byName: '햇살', seat: 6, name: '수아', lean: 'evil', guess: 'om_mafia', phase: 'd2' }] } : await P.noteGame(plaza, epoch);
    if (r && r.ok) { setRows(r.rows || []); setSt('ok'); return; } if (!r || r.code !== 'not_ended') { setSt('none'); return; } setSt('wait'); await new Promise(f => setTimeout(f, 10000)); } })(); return () => { live = false; }; }, [plaza, epoch]);
  if (st === 'wait' || st === 'loading') return html`<div class="ev sec">${st === 'wait' ? T('note.wait') : '…'}</div>`;
  if (st !== 'ok') return null;
  if (!rows.length) return html`<div class="ev sec">${T('note.none')}</div>`;
  const phases = [...new Set(rows.map(r => r.phase || ''))], lean = { evil: [T('note.evil'), RED], good: [T('note.good'), BLUE], unknown: [T('note.unknown'), 'var(--sec)'] };
  return html`<div class="nrep">${phases.map(ph => html`<div class="pg"><div class="per">${notePhase(ph)}</div>${rows.filter(r => (r.phase || '') === ph).map(r => html`<div class="ev">
    <span>${r.by} ${r.byName} → ${r.seat} ${r.name || ''}</span>
    <span class="r" style=${r.lean ? 'color:' + lean[r.lean][1] : ''}>${[r.lean && lean[r.lean][0], r.claim && T('note.claim_s', { r: D(roleKo[r.claim] || r.claim) }), r.guess && T('note.guess_s', { r: D(roleKo[r.guess] || r.guess) }), r.body && '«' + r.body + '»'].filter(Boolean).join(' · ')}</span></div>`)}</div>`)}</div>`;
}
function GnowFlow({ st, nameOf }) {
  const inDay = /^(dawn|discussion|nomination|voting|confirmed|execution)$/.test(st.scene), cur = CUR[st.scene];
  const rvOf = n => { const x = st.seats.find(q => q.n === n); return x && x.rv ? [' · ' + T('rv.' + x.rv), x.rv === 'criminal' ? RED : BLUE] : ['', null]; };
  const ev = (a, b, c) => html`<div class="ev"><span>${a}</span><span class="r" style=${c ? 'color:' + c : ''}>${b}</span></div>`;
  /* 채팅처럼(2026-10-26 햇살님 «늘어나면 위로 올라가게, 올라가면 투명해지게») — 오래된 것 위·새 것 아래, 칸 높이를 넘으면 위로 잘리며 위쪽 1/3 이 흐려진다. 줄이 늘 때만 위로 미끄러짐 */
  const ref = useRef(null), cnt = st.flow.reduce((a, f) => a + 1 + (f.ev || []).length, 0), last = useRef(cnt), up = cnt > last.current;
  useEffect(() => { last.current = cnt; const w = ref.current, t = w && w.firstElementChild; if (w && t) w.classList.toggle('clip', t.offsetHeight > w.clientHeight + 1); });   // 아래 붙임(flex-end)이라 넘친 위쪽은 scrollHeight 에 안 잡힌다 — 안쪽 높이로 잰다
  return html`<div class="g5flow"><div class="cap">${T('gnow.flow')}</div><div class="tlw" ref=${ref}><div key=${cnt} class=${'tl' + (up ? ' up' : '')} style=${'--pc:' + APC.day[cur == null ? 2 : cur]}>
    ${st.flow.map((f, i) => { const now = i === st.flow.length - 1 && ((f.k === 'day' && inDay && f.n === st.day) || (f.k === 'night' && st.scene === 'night'));
      return html`<div class="pg"><div class=${'per' + (now ? ' now' : '')}>${f.k === 'night' ? T('gnow.night', { n: f.n }) : T('gnow.day', { n: f.n })}${now ? ' · ' + T('gnow.now') : ''}</div>
        ${(f.ev || []).map(e => e.w === 'nom' ? ev((e.by ? nameOf(e.by) + ' → ' : '') + nameOf(e.t), e.v == null ? T('gnow.nom') : T('gnow.nom') + ' · ' + T('gnow.votes', { v: e.v }) + (e.need != null && e.v < e.need ? ' ' + T('gnow.short') : ''))
          : e.w === 'death' ? (([t, c]) => ev(nameOf(e.t), T('live.dead') + t, c))(rvOf(e.t)) : e.w === 'exec' ? (([t, c]) => ev(nameOf(e.t), T('gnow.exec') + t, c || RED))(rvOf(e.t)) : e.w === 'survived' ? ev(nameOf(e.t), T('gnow.exec') + ' · ' + T('gnow.survived')) : null)}
        ${!(f.ev || []).length && f.k === 'night' && html`<div class="ev sec">${T('gnow.nobody')}</div>`}</div>`; })}</div></div></div>`;
}

/* 직업 자세히(2026-10-25 햇살님 «내 직업에 대한 자세한 설명 — 팁이나 특징») — 능력 글 + 특징·팁(library/tips.json, 오리지널부터).
   내 직업이면 사망 공개 줄과 «이번 판 직업»(오리지널은 원작 인원표가 공개라 판에 있는 직업만, 다른 계열은 모드 전체 자료실) */
let TIPS = null; const tipsMap = async () => TIPS || (TIPS = await fetch('library/tips.json?v=f55687dd0c').then(r => r.ok ? r.json() : {}).catch(() => ({})));
/* 직업 소개 영상(2026-12-03 햇살님 «내 직업 정해졌을 때 영상으로 · 내 판 직업 설명도») — 맥에서 뽑은 세로 영상, 슈퍼베이스 저장소 공개 칸. 짝 표 library/videos.json(tools/자료_빌드.cjs)
   한국어만(목소리·글이 한국어) · 소리는 꺼진 채 시작(옆 사람이 들으면 직업이 드러난다) · 단추만, 저절로 안 띄운다 · 영상이 없는 직업은 단추도 없다 */
let VIDS = null; const vidsMap = async () => VIDS || (VIDS = await fetch('library/videos.json?v=f55687dd0c').then(r => r.ok ? r.json() : {}).catch(() => ({})));
function useVids() { const [m, setM] = useState(VIDS || {}); useEffect(() => { vidsMap().then(setM); }, []); return m; }
/* 오리지널 마피아(om_)는 om 영상, 클래식(botc-)은 클래식 영상 — 같은 이름이 두 계열에 있다(대부). 모드를 모르면 안내 묶음이 있는 판(오리지널)만 */
const vidOf = (v, card, modeId, brief) => {
  if ((document.documentElement.lang || 'ko') !== 'ko' || !v || !v.base || !card || !card.role) return null;
  const fam = modeId ? (modeId.startsWith('om_') ? 'om' : modeId.startsWith('botc-') ? 'classic' : null) : (brief && brief.groups ? 'om' : null);
  const f = fam && v[fam] && v[fam][String(card.role).replace(/\s/g, '')];
  return f ? v.base + f : null;
};
/* 열면: 위에 «소리 켜기·접기» 줄, 영상은 화면 높이 50% 안 + 열 때 화면 안으로 끌어옴(조작줄이 보이게), 못 받으면 까닭과 «다시»(2026-12-03 다듬기 P3·P4·P5) */
function RoleVideo({ src }) {
  const [open, setOpen] = useState(false), [muted, setMuted] = useState(true), [fail, setFail] = useState(false), [n, setN] = useState(0), ref = useRef(null);
  useEffect(() => { if (open && ref.current) ref.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [open, n]);   // 열면 영상과 조작줄이 화면 안에 들게
  const sound = () => { const v = ref.current, m = !muted; setMuted(m); if (v) { v.muted = m; if (!m && v.paused) v.play().catch(() => {}); } };
  if (!open) return html`<${Section}><${Row} chevron onClick=${() => { setOpen(true); setMuted(true); setFail(false); }}><span><${Icon} name="play" size=${15} /> ${T('role.video')}</span><//><//>`;
  return html`<${Section}><div class="row" style="padding:10px 16px;gap:8px;justify-content:space-between">
      ${fail ? html`<span class="sec">${T('role.video_fail')}</span>` : html`<button type="button" class="g5lnk" aria-pressed=${!muted} onClick=${sound}>${muted ? T('role.video_sound') : T('role.video_mute')}</button>`}
      <button type="button" class="g5lnk" onClick=${() => { const v = ref.current; if (v) v.pause(); setOpen(false); }}>${T('role.video_close')}</button></div>
    ${fail ? html`<${Row} chevron onClick=${() => { setFail(false); setN(n + 1); }}>${T('role.video_retry')}<//>`
      : html`<div class="row" style="padding:0 16px 12px;justify-content:center"><video key=${n} ref=${ref} src=${src} controls playsinline muted autoplay preload="metadata" onError=${() => setFail(true)}
        style="height:50vh;max-height:520px;max-width:100%;aspect-ratio:9/16;background:#000;border-radius:12px"></video></div>`}<//>`;
}
function useTips() { const [m, setM] = useState(TIPS || {}); useEffect(() => { tipsMap().then(setM); }, []); return m; }
const gSide = g => g.key === 'good' ? 'good' : g.key === 'solo' ? null : 'evil';   // 안내 묶음 key(good·mafia·triad·crook·solo) → 글자 색
const briefRoles = b => b && b.groups ? b.groups.flatMap(g => (g.roles || []).map(r => ({ ...r, group: g.name, side: gSide(g) }))) : [];
function useArt() { const [a, setA] = useState(ART || {}); useEffect(() => { artMap().then(setA); }, []); return a; }
function RoleDetail({ card, brief, modeId, mine }) {
  /* 내 직업이면 «보기»와 같은 가림(2026-12-03 다듬기 P7 — «자세히»가 누르자마자 직업을 크게 띄워 «보기»의 가림을 비켜 갔다, 햇살님 «권한 대로»).
     위 칸은 누르는 동안만, 영상·특징·팁은 한 번 눌러 본 뒤부터(그 칸 글도 직업을 드러낸다) */
  const [hold, setHold] = useState(false), [seen, setSeen] = useState(false), show = !mine || hold, more = !mine || seen;
  const nav = useNav(), art = useArt(), tips = useTips(), tp = (document.documentElement.lang || 'ko') === 'ko' && card.id ? tips[card.id] : null;   // 팁은 한국어부터(번역은 검토 뒤) · card.id 는 코어 plaza.cards 가 준 «보이는(믿는) 직업» id — 취객·신들린이류는 믿는 직업의 팁이 나오고 진짜 직업은 오지 않는다(3-0 ①, 2026-10-26). 팁 없는 직업은 칸을 안 그린다
  const others = briefRoles(brief), vids = useVids(), vsrc = vidOf(vids, card, modeId, brief);   // 영상은 card.role(믿는 직업 — 취객류는 믿는 직업 영상)
  return html`<${Page} title=${mine ? T('plaza.my_role') : D(card.role)} left=${html`<${Back} />`}>
    <${Section}><div class="row" style="flex-direction:column;align-items:center;gap:6px;padding:20px 16px;text-align:center">
      ${show ? html`<${RoleArt} r=${artOf(art, card.role, card.id)} size=${72} /><div style="font-size:22px;font-weight:700">${D(card.role)}</div>
      ${card.team && html`<div class=${'sidechip s-' + (card.side || 'none')}>${D(card.team)}</div>`}
      <div>${D(card.ab)}</div>${card.rule && html`<div class="sec" style="font-size:14px">${card.rule}</div>`}
      ${mine && Array.isArray(card.bluffs) && card.bluffs.length > 0 && html`<div class="sec" style="font-size:14px">${T('mine.bluffs')} · ${card.bluffs.map(D).join(' · ')}</div>`}`
      : html`<div class="sec" style="min-height:150px;display:flex;align-items:center" aria-label=${T('mine.hold_long')}><${Icon} name="eyeSlash" size=${44} /></div>`}
      ${mine && html`<${HoldButton} label=${T('mine.hold_long')} onChange=${v => { setHold(v); if (v) setSeen(true); }} />`}</div><//>
    ${more && vsrc && html`<${RoleVideo} key=${vsrc} src=${vsrc} />`}
    ${more && tp && (tp.feat || []).length > 0 && html`<${Section} header=${T('role.feat')}>${tp.feat.map(s => html`<${Row}><span>${s}</span><//>`)}<//>`}
    ${more && tp && (tp.tip || []).length > 0 && html`<${Section} header=${T('role.tip')}>${tp.tip.map(s => html`<${Row}><span>${s}</span><//>`)}<//>`}
    ${mine && (others.length ? html`<${Section} header=${T('role.inplay')}>${others.map(r => html`<${Row} chevron onClick=${() => nav.push(html`<${RoleDetail} card=${{ id: r.id, role: r.name, team: r.group, side: r.side, ab: r.ability }} brief=${brief} modeId=${modeId} />`)}>
        <${RoleArt} r=${r.icon ? r : artOf(art, r.name, r.id)} size=${32} /><${RowLabel} title=${D(r.name) + (r.count > 1 ? ' ×' + r.count : '')} text=${D(r.group || '')} /><//>`)}<//>`
      : modeId && html`<${Section}><${Row} chevron onClick=${() => nav.push(html`<${ModeView} id=${modeId} />`)}>${T('role.mode_all')}<//><//>`)}
  <//>`;
}
/* 이번 판 직업 설명서 — 오리지널(안내가 있는 판)은 판에 있는 직업만, 누르면 자세히 */
function RoleGuide({ b, modeId }) {
  const nav = useNav(), art = useArt();
  return html`<${Page} title=${T('role.inplay')} left=${html`<${Back} />`}>
    ${(b.groups || []).filter(g => (g.roles || []).length).map(g => html`<${Section} header=${D(g.name)}>${g.roles.map(r => html`<${Row} chevron onClick=${() => nav.push(html`<${RoleDetail} card=${{ id: r.id, role: r.name, team: g.name, side: gSide(g), ab: r.ability }}  brief=${b} modeId=${modeId} />`)}>
      <${RoleArt} r=${r.icon ? r : artOf(art, r.name, r.id)} size=${36} /><div class="rl"><div><b>${D(r.name)}</b>${r.count > 1 ? html` <span class="sec">×${r.count}</span>` : null}</div><div class="sub">${D(r.ability)}</div></div><//>`)}<//>`)}
  <//>`;
}

/* 이번 판 안내(2026-10-24) — 진행자가 올린 광장 현황의 brief 를 공유 장(시안 K)과 같은 장으로 세로로. 모드 자료는 위 단추로(«이번 판 자료» 줄 하나를 같이 쓴다) */
function BriefView({ b, modeId }) {
  const nav = useNav(), ref = useRef(null);
  useEffect(() => { if (ref.current) mountCards(ref.current, b, { seam: true }); }, [b]);
  /* 큰 화면과 같은 무드 — 페이지 전체가 먹색 천, 장은 틈 없이 이어 붙인다(2026-10-24 햇살님). 모드 자료 단추는 머리줄 오른쪽에 끼운다(새 줄 안 만듦) */
  return html`<${Page} bg="felt" title=${T('plaza.game_info')} left=${html`<${Back} />`}
      right=${(b.groups || []).length ? html`<button class="nbtn" onClick=${() => nav.push(html`<${RoleGuide} b=${b} modeId=${modeId} />`)}>${T('role.inplay')}</button>` : modeId && html`<button class="nbtn" onClick=${() => nav.push(html`<${ModeView} id=${modeId} />`)}>${T('tab.library')}</button>`}>
    <div ref=${ref} style="padding:0 0 24px"></div>
  <//>`;
}

/* ── 자료실 ── */
let LIB = null;
async function lib() { if (!LIB) { const v = await (await fetch('library/index.json?v=f55687dd0c')).json(); LIB = v; } return LIB; }
function LibraryTab() {
  const nav = useNav();
  const [L, setL] = useState(), [hub, setHub] = useState('당산나무'), [q, setQ] = useState('');
  useEffect(() => { lib().then(setL); }, []);
  const H = L && L.hubs.find(h => h.name === hub), modes = H ? H.modes.filter(m => !q || (m.name + D(m.name)).toLowerCase().includes(q.toLowerCase()) || (m.roleNames || []).some(n => (n + D(n)).toLowerCase().includes(q.toLowerCase()))) : [];
  const hubKo = { '당산나무': 'family.dangsan', '클래식': 'family.classic', '오리지널 마피아': 'family.mafia' };
  return html`<${Page} ...${useShell()}>
    <${LargeTitle}>${T('tab.library')}<//>
    <${Loading} v=${L}>${L && html`
      <div style="padding:0 16px 12px"><${Segmented} options=${L.hubs.map(h => [h.name, hubKo[h.name] ? T(hubKo[h.name]) : D(h.name)])} value=${hub} onChange=${v => { setHub(v); setQ(''); }} /></div>
      <div style="padding:0 16px 12px"><${Search} value=${q} onInput=${setQ} placeholder=${T('lib.search')} /></div>
      <${Section}>${modes.map(m => html`<${Row} chevron onClick=${() => nav.push(html`<${ModeView} id=${m.id} />`)}><${RowLabel} title=${m.parent && !q ? '  ' + D(m.name) : D(m.name)} text=${[m.players && T('lib.players', { r: m.players.replace('명', '') }), T('lib.roles_n', { n: m.roles })].filter(Boolean).join(' · ')} /><//>`)}<//>
      <${Ad} />`}<//>
  <//>`;
}
function ModeView({ id }) {
  const nav = useNav(), on = useAuth();
  const [m, setM] = useState(), [q, setQ] = useState(''), [ad, setAd] = useState(false), [msg, setMsg] = useState(null);
  useEffect(() => { fetch(`library/modes/${id}.json?v=f55687dd0c`).then(r => r.json()).then(setM); }, [id]);
  const roles = m ? m.roles.filter(r => !q || (r.ko + D(r.ko) + (r.ab || '') + D(r.ab || '')).toLowerCase().includes(q.toLowerCase())) : [];
  const save = async () => { if (!on) { setMsg(T('err.not_logged_in')); return; } setAd(true); };
  /* 아이폰 사파리는 공유 시트 «이미지 저장»으로 사진 앱에, 안 되면 내려받기(2026-10-26 — 예전엔 내려받기만이라 파일 앱으로 갔다) */
  const download = async () => { setAd(false); const name = T('lib.sheet_file', { name: D(m.name) }); await saveFiles((await sheets(m)).map((blob, i) => new File([blob], `${name}${i ? '_' + (i + 1) : ''}.png`, { type: 'image/png' })), D(m.name)); };
  return html`<${Page} title=${m ? D(m.name) : ''} left=${html`<${Back} />`}>
    <${Loading} v=${m}>${m && html`
      <div style="display:flex;gap:10px;padding:12px 16px"><button class="bsec grow" onClick=${() => nav.push(html`<${Rulebook} m=${m} />`)}>${T('lib.rulebook')}</button><button class="bsec grow" onClick=${save}>${T('lib.download')}</button></div>
      ${DATA && html`<div class="sec" style="padding:0 16px 8px;font-size:12px">${tr(m.name) ? T('data.mt') : T('data.ko')}</div>`}
      <${Ad} />
      <div style="padding:0 16px 12px"><${Search} value=${q} onInput=${setQ} placeholder=${T('lib.search_roles')} /></div>
      <${Section}>${roles.map(r => html`<${Row}><${RoleArt} r=${r} size=${40} /><div class="rl"><div><b>${D(r.ko)}</b> <span class="sec">${D(r.teamKo)}</span></div><div class="sub">${D(r.ab)}</div></div><//>`)}<//>`}<//>
    ${ad && html`<div class="ad full" role="dialog" aria-label=${T('ad.label')}>${T('ad.label')}<button class="bsec" onClick=${download}>${T('ad.close_download')}</button></div>`}
    <${Alert} open=${!!msg} title=${msg} onClose=${() => setMsg(null)} />
  <//>`;
}
const Rulebook = ({ m }) => html`<${Page} title=${T('lib.rulebook')} left=${html`<${Back} />`}>
  ${(m.rules || []).map(b => html`<${Section} header=${D(b.ph)}>${b.steps.map(s => html`<${Row}><span>${D(s)}</span><//>`)}<//>`)}
  ${(m.tips || []).length > 0 && html`<${Section} header=${T('lib.tips')}>${m.tips.map(s => html`<${Row}><span>${D(s)}</span><//>`)}<//>`}
<//>`;

/* 직업표 A4 PNG — 앱(RoleSheet)과 같은 꼴: 2480×3508, 편별 두 칸, 40개 넘으면 다음 장 */
async function sheets(m) {
  const W = 2480, H = 3508, K = 2, PER = 40, out = [];
  const img = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  for (let p = 0; p * PER < m.roles.length; p++) {
    const part = m.roles.slice(p * PER, (p + 1) * PER), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), F = '-apple-system,"Apple SD Gothic Neo","Pretendard",system-ui,sans-serif';
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#1c1c1e';
    g.font = `700 ${34 * K}px ${F}`; g.fillText(D(m.name), 48 * K, 90 * K);
    g.font = `${16 * K}px ${F}`; g.fillStyle = '#8e8e93'; const pg = `${T('lib.roles_n', { n: m.roles.length })}${m.roles.length > PER ? ` · ${p + 1}/${Math.ceil(m.roles.length / PER)}` : ''}`; g.fillText(pg, W - 48 * K - g.measureText(pg).width, 90 * K);
    let y = 130 * K; const colW = (W - 96 * K - 24 * K) / 2;
    const wrap = (t, w) => { const out = []; let line = ''; for (const ch of String(t)) { if (g.measureText(line + ch).width > w && line) { out.push(line); line = ch; } else line += ch; } if (line) out.push(line); return out; };
    const teams = [...new Set(part.map(r => r.teamKo))];   /* 그리는 글은 D() — 영어 기기면 영어 */
    for (const team of teams) {
      g.font = `600 ${15 * K}px ${F}`; g.fillStyle = '#8e8e93'; g.fillText(D(team), 48 * K, y + 16 * K); y += 30 * K;
      const list = part.filter(r => r.teamKo === team);
      for (let i = 0; i < list.length; i += 2) {
        let h = 44 * K;
        for (let c = 0; c < 2 && list[i + c]; c++) {
          const r = list[i + c], x = 48 * K + c * (colW + 24 * K);
          if (r.icon) { const im = await img(`art/${r.icon}.webp`); if (im) g.drawImage(im, x, y, 44 * K, 44 * K); }
          g.fillStyle = '#1c1c1e'; g.font = `600 ${17 * K}px ${F}`; g.fillText(D(r.ko), x + 54 * K, y + 18 * K);
          g.font = `${13 * K}px ${F}`; const L = wrap(D(r.ab || ''), colW - 54 * K); L.forEach((t, k) => g.fillText(t, x + 54 * K, y + (40 + k * 18) * K));
          h = Math.max(h, (30 + L.length * 18) * K);
        }
        y += h + 14 * K;
      }
    }
    g.fillStyle = '#8e8e93'; g.font = `${12 * K}px ${F}`; g.fillText('1ND Club', 48 * K, H - 40 * K);
    out.push(await new Promise(res => cv.toBlob(res, 'image/png')));
  }
  return out;
}

/* ── 피드(0294) — 한 장 = 사람 한 명 × 광장 하나: 판마다 직업·승패, 좋아요. 앱 소셜 공간 SocialSpace.swift 와 같다(2026-10-07) ── */
const day = s => { const d = new Date(s || ''); return isNaN(d) ? (s || '').slice(0, 10) : d.toLocaleDateString(document.documentElement.lang || 'ko', { month: 'long', day: 'numeric', weekday: 'short' }); };
/* 그림 찾기 — #코드 먼저, 다음 «모드 이름|직업 이름», 마지막 이름(이름은 모드를 넘어 겹친다, 2026-11-20) */
const artOf = (art, role, id, mode) => (art && ((id && art['#' + id]) || (mode && art[mode + '|' + role]) || art[role])) || {};
let ART = null; const artMap = async () => ART || (ART = await fetch('library/art.json?v=f55687dd0c').then(r => r.json()).catch(() => ({})));   // 직업 그림 이름표(자료_빌드.cjs)
const plazaLine = p => T('plaza.host_place', { host: p.host || '', place: T('place.plaza') }) + (p.title ? ' · ' + p.title : '');
/* 장 그리기 — 공용 엔진(core/postcard.js)이 준 그리기 목록을 비율대로 그리기만 한다(2026-10-07 «어느 시스템에 심어도 같은 결과»).
   좌표는 1000×1250 기준 → 1 = 0.1cqw. 배치·색·크기·효과를 여기서 정하지 않는다 — 바꾸려면 엔진을 고친다(앱 CardView.swift 와 같은 짝) */
const PC = window.Postcard, TN = s => PC.titleName(s);   // TN — 칭호 이름을 보는 사람 언어로
/* 글꼴 폭 표(200KB) — 엔진이 줄을 나눌 때 본다(D). 첫 화면을 붙잡지 않게 따로 받고, 장은 표가 온 뒤에 그린다(2026-12-24) */
let metricsOn = false; const metrics = fetch('core/postcard_metrics.json?v=f55687dd0c').then(r => r.json()).catch(() => ({})).then(m => { PC.setMetrics(m); metricsOn = true; });
function useMetrics() { const [on, set] = useState(metricsOn); useEffect(() => { if (!on) metrics.then(() => set(true)); }, []); return on; }
fetch('library/role_names.json?v=f55687dd0c').then(r => r.json()).then(m => PC.setRoles(m)).catch(() => {});   // 직업 코드 → 지금 이름(0308)
const ordOf = n => PC.ord(n);
const FX = PC.FX;
const rgba = c => c ? `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${c[3] == null ? 1 : c[3]})` : 'transparent';
const u = n => (n / 10) + 'cqw';
function Layers({ list }) {
  const g = list.filter(x => x.t !== 'tex'), tex = list.find(x => x.t === 'tex');
  return html`${g.length > 0 && html`<svg class="cl" viewBox="0 0 1000 1250" preserveAspectRatio="none" aria-hidden="true">
    ${g.map((x, k) => x.t === 'grad' ? html`<defs><linearGradient id=${'g' + k} x1="0" y1="0" x2="0" y2="1">${x.stops.map(s => html`<stop offset=${s[0]} stop-color=${rgba([s[1][0], s[1][1], s[1][2], 1])} stop-opacity=${s[1][3]} />`)}</linearGradient></defs><rect width="1000" height="1250" fill=${`url(#g${k})`} />`
      : x.t === 'line' ? html`<line x1=${x.x1} y1=${x.y1} x2=${x.x2} y2=${x.y2} stroke=${rgba(x.c)} stroke-width=${x.w} />`
      : x.t === 'poly' ? html`<polyline points=${x.pts.map(p => p.join(',')).join(' ')} fill="none" stroke=${rgba(x.c)} stroke-width=${x.w} />`
      : x.t === 'circle' ? html`<circle cx=${x.x} cy=${x.y} r=${x.r} fill=${rgba(x.c)} />` : null)}</svg>`}
    ${tex && html`<div class="cl tex" style=${`background:url(me/tex/${tex.name}.webp) 0 0 / ${u(tex.tile)} auto;opacity:${tex.a}`}></div>`}`;
}
/* 줄 찍기(D) — 엔진이 나눈 줄을 그대로. 줄마다 기준선(by)에 맞춰 놓고 다시 줄바꿈·줄이기를 하지 않는다(앱 CardView laidText 와 같은 짝) */
function CardLines({ it, interactive }) {
  const nav = useNav(), fam = 'pc-' + it.face.key, top = ln => ln.by - it.asc - (it.size - it.asc - it.dsc) / 2;   // line-height 1em 일 때 기준선 = 위 + 반여백 + asc
  const go = l => e => { e.preventDefault(); e.stopPropagation(); if (l.kind === 'egg') { P.eggTap(l.v, 7).catch(() => {}); return; } nav.push(l.kind === 'tag' ? html`<${TagFeed} tag=${l.v} />` : l.kind === 'more' ? html`<${Page} title=${T('feed.more')} left=${html`<${Back} />`}><div style="padding:20px;white-space:pre-wrap;font-size:16px;line-height:1.6"><${Cap} text=${l.v} /></div><//>` : html`<${Profile} handle=${l.v} />`); };
  return html`${it.bg && html`<div class="cbg" style=${`left:${u(it.x)};top:${u(it.y)};width:${u(it.w)};height:${u(it.h)};background:${rgba(it.bg)};border-radius:${u(it.radius)}`}></div>`}
    ${it.L.map((ln, n) => html`<div key=${n} class="cl2" style=${`left:${u(ln.x)};top:${u(top(ln))};font-family:'${fam}';font-size:${u(it.size)};color:${rgba(it.color)}`}>${ln.runs.map(r => r.link && interactive
      ? html`<a class="mention" href="#" style=${r.color ? 'color:' + rgba(r.color) : ''} onClick=${go(r.link)}>${r.s}</a>` : html`<span style=${r.color ? 'color:' + rgba(r.color) : ''}>${r.s}</span>`)}</div>`)}`;
}
function CardText({ it, interactive }) {
  if (it.L) return html`<${CardLines} it=${it} interactive=${interactive} />`;
  const nav = useNav(), clamp = it.lines > 1 ? `-webkit-line-clamp:${it.lines};display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;` : 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
  const box = it.bg ? `background:${rgba(it.bg)};border-radius:${u(it.radius)};padding:${u(it.pad * 0.5)} ${u(it.pad)};width:fit-content;max-width:${u(it.w)};margin:0 auto;` : '';
  return html`<div class="ct" style=${`left:${u(it.x)};top:${u(it.y)};width:${u(it.w)};font-size:${u(it.size)};font-weight:${it.weight};color:${rgba(it.color)};text-align:${it.align}`}>
    <div style=${clamp + box}>${it.runs.map(r => r.link && interactive ? html`<a class="mention" href="#" style=${r.color ? 'color:' + rgba(r.color) : ''} onClick=${e => { e.preventDefault(); e.stopPropagation(); nav.push(r.link.kind === 'tag' ? html`<${TagFeed} tag=${r.link.v} />` : html`<${Profile} handle=${r.link.v} />`); }}>${r.s}</a>`
      : html`<span style=${r.color ? 'color:' + rgba(r.color) : ''}>${r.s}</span>`)}</div></div>`;
}
/* 얼굴 — 한 번 누르면 @말풍선, 말풍선을 누르면 프로필(인스타 태그) */
function CardFace({ it, tag, setTag, interactive }) {
  const nav = useNav(), on = interactive && it.handle && tag === it.handle;
  return html`<div class="cf" style=${`left:${u(it.x)};top:${u(it.y)};width:${u(it.d)};height:${u(it.d)};border:${u(it.ring)} solid ${rgba([it.color[0], it.color[1], it.color[2], 0.9])}`} onClick=${() => interactive && it.handle && setTag(on ? null : it.handle)}>
    ${it.photo || (it.avatar || '').startsWith('icon:') ? html`<${Avatar} r=${it} size=${100} />` : html`<span class="noface"><${Icon} name="person" size=${40} /></span>`}
    ${it.host && html`<span class="mask"><${Icon} name="theater" size=${14} /></span>`}
    ${on && html`<button class="bubble" onClick=${e => { e.stopPropagation(); nav.push(html`<${Profile} handle=${it.handle} />`); }}>@${it.handle}</button>`}</div>`;
}
function CardPage({ page, interactive = true }) {
  const [art, setArt] = useState(ART), [tag, setTag] = useState(null); useEffect(() => { artMap().then(setArt); }, []);
  const b = page.bg.base;
  return html`<div class="card pc">
    <div class="cl" style=${b.kind === 'image' ? 'background:#221a40 url(screen/night.jpg) center / cover' : 'background:' + rgba(b.rgb)}></div>
    <${Layers} list=${page.bg.layers} />
    ${page.items.map((it, k) => it.t === 'text' ? html`<${CardText} key=${k} it=${it} interactive=${interactive} />`
      : it.t === 'grad' ? html`<${Layers} key=${k} list=${[it]} />`
      : it.t === 'rect' ? html`<div key=${k} class="cr" style=${`left:${u(it.x)};top:${u(it.y)};width:${u(it.w)};height:${u(it.h)};background:${rgba(it.c)}`}></div>`
      : it.t === 'art' ? html`<div key=${k} class="ca" style=${`left:${u(it.x)};top:${u(it.y)};width:${u(it.size)};height:${u(it.size)};color:${rgba(it.color)}`}>${(() => { const a = artOf(art, it.role, null, it.mode); return a && a.icon ? html`<${RoleArt} r=${a} size=${200} />` : html`<span>${(a && a.e) || ''}</span>`; })()}</div>`
      : it.t === 'icon' && it.name === 'theater' ? html`<div key=${k} class="ca" style=${`left:${u(it.x)};top:${u(it.y)};width:${u(it.size)};height:${u(it.size)};color:${rgba(it.color)}`}><${Icon} name="theater" size=${200} stroke=${1.2} /></div>`
      : it.t === 'face' ? html`<${CardFace} key=${k} it=${it} tag=${tag} setTag=${setTag} interactive=${interactive} />`
      : it.t === 'sub' ? html`<div key=${k} class="cs" style=${`left:${u(it.x)};top:${u(it.y)};width:${u(it.w)};height:${u(it.h)};border-radius:${u(it.radius)}`}><${CardPage} page=${it.page} interactive=${interactive} /></div>` : null)}
  </div>`;
}
const Swatch = ({ bg }) => html`<${CardPage} page=${PC.swatch(bg)} interactive=${false} />`;
function Slides({ p, setPage }) {
  const ready = useMetrics(), specs = useMemo(() => PC.specs(p), [p]), pages = useMemo(() => ready ? specs.map((sp, i) => PC.page(p, sp, i, specs.length)) : [], [p, ready]);   // 장 배치 계산은 글이 바뀔 때만 — «더 보기»·장 넘김마다 모든 글을 다시 계산했다(2026-12-24)
  const story = specs.some(sp => sp.k === 'story') && specs.length >= 3;   // 숨은 장치 «끝까지 넘긴» — 판 넘겨 보기를 끝까지 갔다가 처음으로
  return html`<div class="slides" onScroll=${e => { const el = e.currentTarget, i = Math.round(el.scrollLeft / el.clientWidth); setPage && setPage(i);
      if (story) { if (i === specs.length - 1) el._end = 1; else if (i === 0 && el._end) { el._end = 0; P.egg('story_back').catch(() => {}); } } }}>
    ${specs.map((sp, i) => html`<div class="pg" key=${i}>${pages[i] ? html`<${CardPage} page=${pages[i]} />` : html`<div class="card pc"></div>`}</div>`)}</div>`;
}
/* 설명 글 — #태그는 태그 모아 보기, @아이디는 프로필로 */
function Cap({ text }) {
  const nav = useNav(), out = [], re = /#([\p{L}\p{N}_]{1,30})|@([A-Za-z0-9_.]{2,30})/gu; let last = 0, m;   // 엔진 tokens() 와 같은 규칙(0307)
  const s = String(text || '');
  while ((m = re.exec(s))) { if (m.index > last) out.push(s.slice(last, m.index)); const all = m[0], mk = m[1] ? '#' : '@', w = m[1] || m[2];
    out.push(html`<a class="mention" href="#" onClick=${e => { e.preventDefault(); e.stopPropagation(); nav.push(mk === '#' ? html`<${TagFeed} tag=${w} />` : html`<${Profile} handle=${w} />`); }}>${all}</a>`); last = m.index + all.length; }
  out.push(s.slice(last)); return html`<span>${out}</span>`;
}
function useLike(p0) {
  const [p, setP] = useState(p0), [busy, setBusy] = useState(false);
  useEffect(() => setP(p0), [p0]);
  const like = async () => { const was = !!p.liked, n = p.likes || 0; setP({ ...p, liked: !was, likes: n + (was ? -1 : 1) }); setBusy(true);   /* 바로 바꾸고, 서버가 거절하면 되돌린다 */
    const r = DEMO ? { ok: true, likes: n + (was ? -1 : 1) } : await P.like(p.handle, p.post, !was); setBusy(false); setP(q => r && r.ok ? { ...q, likes: r.likes } : { ...q, liked: was, likes: n }); };
  return [p, busy, like];
}
const Who = ({ p, nav }) => html`<button class="who" onClick=${() => nav.push(html`<${Profile} handle=${p.handle} />`)}><${Avatar} r=${p} size=${34} /><span>${p.ptitle && html`<small class=${'tc' + (p.tc || 0)} style="font-weight:600">${TN(p.ptitle)}</small>`}<b>${p.nick}</b><small>@${p.handle}</small></span></button>`;
/* 글 공유(2026-12-13 햇살님 «피드 올린 거 공유하기 — 링크로») — 그 글로 바로 가는 주소. 받는 사람은 로그인·볼 수 있는 사람이어야 열린다(서버 feed_one 그대로) */
const postUrl = p => 'https://tunel.kr/1ndcapp/me/?h=' + encodeURIComponent(p.handle) + '&p=' + encodeURIComponent(p.post);
async function sharePost(p, copied) {
  const url = postUrl(p);
  if (navigator.share) { try { await navigator.share({ url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); copied(); } catch { window.prompt && window.prompt('', url); }
}
function ShareBtn({ p, size }) {
  const [ok, setOk] = useState(false);
  return html`<button class="icon" aria-label=${T('feed.share')} onClick=${() => sharePost(p, () => setOk(true))}><${Icon} name="share" size=${size} /></button>
    <${Alert} open=${ok} title=${T('feed.link_copied')} onClose=${() => setOk(false)} />`;
}
function PostCard({ p: p0, removed }) {
  const nav = useNav(), [p, busy, like] = useLike(p0), [page, setPage] = useState(0), [menu, setMenu] = useState(false), n = useMemo(() => PC.specs(p).length, [p]);
  return html`<article class="post">
    <div class="post-head"><${Who} p=${p} nav=${nav} /></div>
    <${Slides} p=${p} setPage=${setPage} />
    <div class="post-bar"><button class="icon" aria-label=${T('likes.title')} aria-pressed=${!!p.liked} disabled=${busy} onClick=${like} style=${p.liked ? 'color:var(--red)' : ''}><${Icon} name="heart" fill=${!!p.liked} size=${26} /></button><${ShareBtn} p=${p} size=${24} />
      <span class="dots" aria-hidden="true">${n > 1 && Array.from({ length: n }, (_, i) => html`<i class=${i === page ? 'on' : ''}></i>`)}</span>
      <span class="sec tally">${T('feed.tally', { n: p.n || 0, w: p.won || 0 })}</span></div>
    ${p.likes > 0 && html`<button class="likes" onClick=${() => nav.push(html`<${PeopleList} title=${T('likes.title')} load=${async () => rows(await P.likers(p.handle, p.post))} />`)}>${T('feed.likes_n', { n: p.likes })}</button>`}
    ${p.caption && html`<div class="caption"><b>${p.nick}</b> <${Cap} text=${p.caption} /></div>`}
    <button class="likes sec" style="font-weight:400" onClick=${() => nav.push(html`<${Comments} handle=${p.handle} post=${p.post} />`)}>${p.comments > 0 ? T('comments.n', { n: p.comments }) : T('comments.ph')}</button>
  </article>`;
}
/* 글 한 장(0303) — X·스레드처럼 */
function NoteCard({ p: p0, removed }) {
  const nav = useNav(), [p, busy, like] = useLike(p0), [menu, setMenu] = useState(false);
  return html`<article class="note">
    <button class="av" onClick=${() => nav.push(html`<${Profile} handle=${p.handle} />`)}><${Avatar} r=${p} size=${38} /></button>
    <div class="grow"><div class="nh">${p.ptitle && html`<small class=${'tc' + (p.tc || 0)} style="font-weight:600">${TN(p.ptitle)}</small>`}<b>${p.nick}</b><small class="sec">@${p.handle} · ${day(p.at)}</small>
</div>
      <div class="nt"><${Cap} text=${p.caption} /></div>
      <div class="nb"><button class="icon" aria-pressed=${!!p.liked} disabled=${busy} onClick=${like} style=${p.liked ? 'color:var(--red)' : ''}><${Icon} name="heart" fill=${!!p.liked} size=${18} /> ${p.likes || 0}</button>
        <button class="icon" onClick=${() => nav.push(html`<${Comments} handle=${p.handle} post=${p.post} />`)}><${Icon} name="bubble" size=${18} /> ${p.comments || 0}</button><${ShareBtn} p=${p} size=${18} /></div></div>
  </article>`;
}
const FeedItem = ({ p, removed }) => p.kind === 'note' ? html`<${NoteCard} p=${p} removed=${removed} />` : html`<${PostCard} p=${p} removed=${removed} />`;
/* 댓글(0296) — 지우기는 쓴 사람·장 주인 */
function Comments({ handle, post }) {
  const [l, setL] = useState(), [t, setT] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null);
  const load = async () => setL(DEMO ? [] : rows(await P.comments(handle, post)));
  useEffect(() => { load(); }, []);
  const send = async () => { setBusy(true); const r = await P.comment(handle, post, t); setBusy(false); if (r && r.ok) { setT(''); load(); } else setMsg(msgOf(r)); };
  return html`<${Page} title=${T('comments.title')} left=${html`<${Back} />`} bottom=${html`<div class="cbar"><textarea id="cm" rows="1" maxlength="300" placeholder=${T('comments.ph')} value=${t} onInput=${e => setT(e.currentTarget.value)}></textarea>
      <button class="bprim" disabled=${busy || !t.trim()} onClick=${send}>${T('feed.post')}</button></div>`}>
    <${Loading} v=${l}>${l && (l.length ? html`<${Section}>${l.map(c => html`<${Row}><${Avatar} r=${c} size=${32} /><div class="grow"><b>${c.nick}</b> <small class="sec">${day(c.at)}</small><div><${Cap} text=${c.body} /></div></div>
      ${c.can_delete && html`<button class="sec" style="background:none;border:0;font:inherit;min-height:44px" onClick=${async () => { await P.uncomment(c.id); load(); }}>${T('ui.delete')}</button>`}<//>`)}<//>` : html`<div class="cempty">${T('comments.empty')}</div>`)}<//>
    <${Alert} open=${!!msg} title=${msg} onClose=${() => setMsg(null)} />
  <//>`;
}
/* 요약 — 이번 달·분기·해(0297) */
function Summary({ handle }) {
  const [s, setS] = useState(null); useEffect(() => { if (!DEMO) P.summary(handle).then(setS); }, [handle]);
  if (!s || s.ok === false) return null;
  return html`<${Section}><div class="sum">${[['month', 'sum.month'], ['quarter', 'sum.quarter'], ['year', 'sum.year']].map(([k, t]) => { const x = s[k] || {};
      return html`<div><span>${T(t)}</span><b>${T('sum.games', { n: x.games || 0, w: x.won || 0 })}</b>${x.role && html`<small>${D(x.role)}</small>`}</div>`; })}</div>
    ${s.streak > 0 && html`<div class="row orange" style="font-weight:600">${T('sum.streak', { n: s.streak })}</div>`}<//>`;
}
const DEMO_FEED = [   /* 시안 확인용(?demo=1) — 실제 사람 아님 */
  { handle: 'sample_a', nick: '보기1', post: 'x:1', at: '2026-10-10T05:00:00Z', host: '햇살', title: '8회', n: 2, won: 1, likes: 4, liked: true, mine: true, ptitle: '양심에 털이 난', tc: 2, bg: 'p161.focus',
    caption: '오늘 최고의 판 #레전드 @sample_b', earned: [{ name: '흐름을 탄', tier: 1 }, { name: '노련한 무당', tier: 2 }],
    people: ['햇살', '치즈', '에이치', '지수', '준', '하루', '망고', '커피', '리단'].map((nick, k) => ({ nick, handle: k ? 'p' + k : 'hatsal', host: !k })),
    pages: [{ k: 'people', em: '9명이 모인 밤' }, { k: 'text', tx: '세 번 지목 끝에 드디어 잡았다 #레전드', em: '오늘의 한 줄' }, { k: 'game', id: 'g1' }, { k: 'story', id: 'g1', ph: 'd1', em: '산군 잡았다', cap: '세 번 지목 끝에 #첫승', lines: ['새우 → 채채 지명', '채채 10표', '⚖ 채채(주홍여인) 처형'] }, { k: 'titles' }, { k: 'group', em: '오늘 요약', parts: [{ k: 'game', id: 'g1' }, { k: 'people' }, { k: 'text', tx: '세 번 지목 끝에 #레전드' }] }],
    games: [{ game: 'g1', mode: '당산나무 마을', role: '무당', won: true, nights: 3 }, { game: 'g2', mode: '클래식', host: true }] },
  { kind: 'note', handle: 'sample_b', nick: '보기2', post: 'note:1', at: '2026-10-09T05:00:00Z', caption: '오늘 처음 산군 해 봤는데 첫밤부터 손이 떨렸어요 #마피아 @sample_a', likes: 2, comments: 1 },
  { handle: 'sample_b', nick: '보기2', post: 'x:2', at: '2026-10-03T05:00:00Z', host: '햇살', title: '7회', n: 1, won: 1, likes: 0, bg: 'p30.linen', games: [{ game: 'g3', mode: '오리지널 마피아', role: '대부', won: true, nights: 4 }] }];
function FeedTab() {
  const on = useAuth(), nav = useNav();
  const [l, setL] = useState(), [more, setMore] = useState(false);
  const load = async () => { if (DEMO) { setL(DEMO_FEED); return; } if (!on) { setL([]); return; } const r = rows(await P.feed()); setL(r); setMore(r.length >= 20); };
  const next = async () => { const z = l[l.length - 1], r = rows(await P.feed(z.at, z.handle + '|' + z.post)); setL([...l, ...r]); setMore(r.length >= 20); };   // 같은 시각도 안 겹치게(0307)
  useEffect(() => { load(); }, [on]);
  useEffect(() => { const q = new URLSearchParams(location.search), h = q.get('h'), po = q.get('p'); if (h && po && on) { history.replaceState(null, '', location.pathname); nav.push(html`<${PostOne} handle=${h} post=${po} />`); } }, [on]);   /* 공유한 글 주소(…/me/?h=아이디&p=글) — 로그인 전이면 로그인 뒤(돌아오는 주소에 그대로 남는다) */
  /* 웹은 보기만 — 올리기·글 쓰기는 앱에서만(2026-10-07 햇살님) */
  return html`<${Page} ...${useShell()}>
    <${LargeTitle}>${T('tab.feed')}<//>
    ${!on ? html`<${LoginRows} />` : html`<${Loading} v=${l}>${l && html`
      ${!l.length && html`<${Section}><${Row}><span class="sec">${T('feed.empty')}</span><//><//>`}
      <div class="feed">${l.map(p => html`<${FeedItem} key=${p.handle + '|' + p.post} p=${p} removed=${load} />`)}</div>
      ${more && html`<${Section}><${Row} tint onClick=${next}>${T('ui.more')}<//><//>`}`}<//>`}
  <//>`;
}
function TagFeed({ tag }) {
  const [l, setL] = useState(); useEffect(() => { DEMO ? setL(DEMO_FEED) : P.tag(tag).then(r => setL(rows(r))); }, [tag]);
  return html`<${Page} title=${'#' + tag} left=${html`<${Back} />`}><${Loading} v=${l}>${l && html`<div class="feed">${l.length ? l.map(p => html`<${FeedItem} key=${p.handle + '|' + p.post} p=${p} />`) : html`<${Section}><${Row}><span class="sec">${T('feed.empty')}</span><//><//>`}</div>`}<//><//>`;
}
/* ── 사람 ── */
function PeopleTab() {
  const on = useAuth(), nav = useNav();
  const [me, setMe] = useState({}), [which, setWhich] = useState('following'), [list, setList] = useState([]), [q, setQ] = useState(''), [found, setFound] = useState([]);
  useEffect(() => { if (!on || DEMO) return; P.me().then(m => { const v = m.value || m; setMe(v); if (v.handle) P[which](v.handle).then(r => setList(rows(r))); }); }, [on, which]);
  useEffect(() => { const t = setTimeout(async () => setFound(rows(await P.search(q))), 300); return () => clearTimeout(t); }, [q]);
  const open = r => nav.push(html`<${Profile} handle=${r.handle} />`);
  useEffect(() => { const u = new URLSearchParams(location.search).get('u'); if (u && on) { history.replaceState(null, '', location.pathname); open({ handle: u }); } }, [on]);   /* 프로필 QR(…/me/?u=아이디) */
  return html`<${Page} ...${useShell()}>
    <${LargeTitle}>${T('tab.people')}<//>
    ${!on ? html`<${LoginRows} />` : html`
      <div style="padding:0 16px 12px"><${Search} value=${q} onInput=${v => { setQ(v); if (String(v).trim().toLowerCase() === '1ndc') P.egg('search_1ndc').catch(() => {}); }} placeholder=${T('people.search')} /></div>
      ${q ? html`<${Section}>${found.length ? found.map(r => html`<${PersonRow} r=${r} onClick=${() => open(r)} />`) : html`<${Row}><span class="sec">${T('empty.search')}</span><//>`}<//>` : html`
        <div style="padding:0 16px 12px"><${Segmented} options=${[['following', `${T('profile.following')} ${me.following || 0}`], ['followers', `${T('profile.followers')} ${me.followers || 0}`]]} value=${which} onChange=${setWhich} /></div>
        <${Section}>${list.length ? list.map(r => html`<${PersonRow} r=${r} onClick=${() => open(r)} />`) : html`<${Row}><span class="sec">${which === 'following' ? T('empty.following') : T('empty.followers')}</span><//>`}<//>
        <${Section} header=${T('people.find')}><${Row} chevron onClick=${() => nav.push(html`<${PeopleList} title=${T('people.played')} load=${async () => rows(await P.playedWith())} />`)}>${T('people.played')}<//><//>`}`}
  <//>`;
}
function PeopleList({ title, load }) {
  const nav = useNav(); const [l, setL] = useState();
  useEffect(() => { load().then(setL); }, []);
  return html`<${Page} title=${title} left=${html`<${Back} />`}><${Loading} v=${l}>${l && html`<${Section}>${l.length ? l.map(r => html`<${PersonRow} r=${r} onClick=${() => nav.push(html`<${Profile} handle=${r.handle} />`)} />`) : html`<${Row}><span class="sec">${T('empty.nobody')}</span><//>`}<//>`}<//><//>`;
}
function Requests() {
  const [l, setL] = useState(); const load = async () => setL(rows(await P.inbox()));
  useEffect(() => { load(); }, []);
  return html`<${Page} title=${T('requests.title')} left=${html`<${Back} />`}><${Loading} v=${l}>${l && html`<${Section}>${l.length ? l.filter(i => i.kind === 'follow').map(i => html`<${Row}><${Avatar} r=${i.from} size=${36} /><${RowLabel} title=${i.from?.nick} text=${'@' + (i.from?.handle || '')} />
    <button class="bprim" style="min-height:32px;padding:0 12px" onClick=${async () => { await P.answer(i.from.handle, true); load(); }}>${T('ui.ok')}</button>
    <button class="bsec" style="min-height:32px;padding:0 12px" onClick=${async () => { await P.answer(i.from.handle, false); load(); }}>${T('ui.delete')}</button><//>`) : html`<${Row}><span class="sec">${T('empty.requests')}</span><//>`}<//>`}<//><//>`;
}
function Notices() {
  const W = { followed: T('notice.followed'), follow_accepted: T('notice.follow_accepted'), fix_accepted: T('notice.fix_accepted'), fix_rejected: T('notice.fix_rejected'), amend: T('notice.amend'), photo_hidden: T('notice.photo_hidden'), liked: T('notice.liked'), commented: T('notice.commented'), title: T('notice.title_new'), tagged: T('notice.tagged') };
  const nav = useNav();
  /* 누르면 그 글로(0318, 2026-10-08) — 좋아요·댓글·태그는 그 장(owner 의 post), 칭호는 내 칭호 목록, 팔로우는 그 사람 */
  const go = n => ['liked', 'commented', 'tagged'].includes(n.kind) && n.post && n.owner ? () => nav.push(html`<${PostOne} handle=${n.owner} post=${n.post} />`)
    : n.kind === 'title' ? () => nav.push(html`<${MyTitles} />`) : ['followed', 'follow_accepted'].includes(n.kind) && n.from && n.from.handle ? () => nav.push(html`<${Profile} handle=${n.from.handle} />`) : null;
  const on = useAuth(), [reqs, setReqs] = useState(0);
  const [l, setL] = useState(); useEffect(() => { if (!on || DEMO) { setL([]); return; } P.notices().then(r => { setL(rows(r)); P.readNotices(); }); P.me().then(m => setReqs((m.value || m).requests || 0)); }, [on]);
  return html`<${Page} ...${useShell()}><${LargeTitle}>${T('notice.title')}<//>${!on ? html`<${LoginRows} />` : html`<${Loading} v=${l}>${l && html`<${Section}><${Row} chevron onClick=${() => nav.push(html`<${Requests} />`)}><${Labeled} label=${T('requests.title')} value=${reqs} /><//><//><${Section}>${l.length ? l.map(n => html`<${Row} chevron=${!!go(n)} onClick=${go(n)}><${Avatar} r=${n.from || {}} size=${32} /><${RowLabel} title=${(n.from?.nick || '') + (W[n.kind] || '')} text=${(n.at || '').slice(0, 10)} /><//>`) : html`<${Row}><span class="sec">${T('empty.notices')}</span><//>`}<//>`}<//>`}<//>`;
}
/* 장 하나 — 알림에서 열 때(feed_one) */
function PostOne({ handle, post }) {
  const [p, setP] = useState(), [gone, setGone] = useState(false);
  useEffect(() => { P.one(handle, post).then(r => { const x = rows(r)[0]; if (x) setP(x); else setGone(true); }); }, [handle, post]);
  return html`<${Page} title="" left=${html`<${Back} />`}>${p ? html`<div class="feed"><${FeedItem} p=${p} removed=${() => { setP(null); setGone(true); }} /></div>` : gone ? html`<${Empty} icon="eyeSlash" title=${T('feed.empty')} />` : html`<${Loading} v=${null} />`}<//>`;
}
/* 내 칭호 목록 — 알림(칭호 얻음)에서 */
function MyTitles() {
  const [h, setH] = useState();
  useEffect(() => { P.me().then(m => { const me = (m && m.value) || m || {}; setH(me.handle || null); }); }, []);
  return h ? html`<${Titles} handle=${h} mine=${true} />` : html`<${Page} title="" left=${html`<${Back} />`}><${Loading} v=${null} /><//>`;
}
function Profile({ handle }) {
  const nav = useNav(); const [p, setP] = useState(), [menu, setMenu] = useState(false), [msg, setMsg] = useState(null), [posts, setPosts] = useState([]), [tl, setTl] = useState({}), [codex, setCodex] = useState([]), ready = useMetrics();
  const load = async () => { const v = await P.profile(handle); setP(v); if (v && v.open) { const [a, b, c] = await Promise.all([P.posts(handle), P.titles(handle), P.codex(handle)]); setPosts(rows(a)); setTl(b); setCodex(rows(c)); } else { setPosts([]); setTl({}); setCodex([]); } };   // 장·칭호·직업 도감(0294·0298)
  const tname = ((tl.owned || []).find(o => o.id === tl.equipped) || {}).name && TN(((tl.owned || []).find(o => o.id === tl.equipped) || {}).name);
  useEffect(() => { load(); }, [handle]);
  const act = async f => { await f(); load(); };
  const follow = !p ? null : p.follow === 'accepted' ? [T('follow.following'), () => act(() => P.unfollow(handle)), 'bsec'] : p.follow === 'requested' ? [T('requests.title'), () => act(() => P.unfollow(handle)), 'bsec'] : [p.private && !p.open ? T('follow.request') : T('follow.do'), () => act(() => P.follow(handle)), 'bprim'];
  return html`<${Page} title=${T('profile.title')} left=${html`<${Back} />`} right=${p && p.ok && !p.me && html`<${NavButton} icon="ellipsisCircle" label=${T('ui.more')} onClick=${() => setMenu(true)} />`}>
    <${Loading} v=${p}>${p && (!p.ok ? html`<${Empty} icon="person" title=${msgOf(p)} />` : html`
      <${Section}><div class="head"><${Avatar} r=${p} size=${60} /><div>${tname && html`<div class=${'tc' + (tl.tc || 0)} style="font-size:13px;font-weight:600">${tname}</div>`}<div style="font-size:20px;font-weight:600">${p.nick}</div><div class="sec">@${handle}</div>${p.name && html`<div>${p.name}</div>`}</div></div>
        ${p.bio && html`<${Row}><span>${p.bio}</span><//>`}
        <${Row}><span>${T('profile.followers')} <b>${p.followers}</b></span><span style="margin-left:16px">${T('profile.following')} <b>${p.following}</b></span><//>
        ${!p.me && html`<div style="padding:8px 16px 12px"><button class=${follow[2] + ' grow'} style="width:100%" onClick=${follow[1]}>${follow[0]}</button></div>`}<//>
      ${p.open && p.stats ? html`<${Summary} handle=${handle} /><${Section}><${Stats} s=${p.stats} /><//>${p.stats.hosted > 0 && html`<${Section}><${Labeled} label=${T('space.host')} value=${T('profile.hosted', { n: p.stats.hosted })} /><//>`}<${Ad} />
        ${(tl.owned || []).length > 0 && html`<${Section} header=${T('title.shelf')}><div class="tts">${tl.owned.slice(0, 6).map(o => html`<span class=${'tt t' + o.tier}>${TN(o.name)}</span>`)}</div>
          <${Row} chevron onClick=${() => nav.push(html`<${Titles} handle=${handle} mine=${!!p.me} reload=${load} />`)}>${T('title.all', { n: tl.owned.length })}<//><//>`}
        ${codex.length > 0 && html`<${Codex} rows=${codex} />`}
        ${posts.some(x => x.kind === 'note') && html`<${Section} header=${T('note.list')}><div class="feed">${posts.filter(x => x.kind === 'note').map(x => html`<${NoteCard} key=${x.post} p=${x} removed=${load} />`)}</div><//>`}
        ${posts.some(x => x.kind !== 'note') && html`<${Section} header=${T('posts.title')}><div class="pgrid">${posts.filter(x => x.kind !== 'note').map(x => html`<button key=${x.post} onClick=${() => nav.push(html`<${Page} title="" left=${html`<${Back} />`}><div class="feed"><${PostCard} p=${x} removed=${load} /></div><//>`)}>
          ${ready ? html`<${CardPage} page=${PC.page(x, PC.specs(x)[0] || {}, 0, 1)} interactive=${false} />` : html`<div class="card pc"></div>`}</button>`)}</div><//>`}`
        : html`<${Section}><div style="text-align:center;padding:20px"><${Icon} name="eyeSlash" size=${26} /><div style="font-weight:600;margin-top:6px">${T('profile.private')}</div></div><//>`}`)}<//>
    <${ActionSheet} open=${menu} title=${'@' + handle} onClose=${() => setMenu(false)} actions=${[
      ...(p && p.follows_me ? [{ label: T('follow.remove'), onClick: () => act(() => P.removeFollower(handle)) }] : []),
      ...(p && p.photo ? [{ label: T('avatar.report'), onClick: async () => { await P.photoReport(handle); setMsg(T('avatar.reported')); } }] : []),
      { label: T('block.do'), role: 'destructive', onClick: () => act(() => P.block(handle)) }]} />
    <${Alert} open=${!!msg} title=${msg} onClose=${() => setMsg(null)} />
  <//>`;
}

/* 칭호 모두 보기 — 내 것이면 이름 위에 달기·다음 문턱(0298) */
function Titles({ handle, mine, reload }) {
  const [t, setT] = useState(); const load = async () => setT(await P.titles(handle));
  useEffect(() => { load(); }, []);
  const equip = async id => { await P.equip(id); await load(); reload && reload(); };
  return html`<${Page} title=${T('title.shelf')} left=${html`<${Back} />`}><${Loading} v=${t}>${t && html`
    <${Section}>${(t.owned || []).map(o => html`<${Row}><span class=${'tt t' + o.tier}>${TN(o.name)}</span><span class="grow"></span>
      ${mine && html`<button class="sec" style="background:none;border:0;font:inherit;min-height:44px" onClick=${() => equip(t.equipped === o.id ? null : o.id)}>${t.equipped === o.id ? T('title.unequip') : T('title.equip')}</button>`}<//>`)}<//>
    ${mine && (t.next || []).length > 0 && html`<${Section} header=${T('title.next')}>${t.next.map(x => html`<${Row}><div class="grow"><div class=${'t' + x.tier}>${TN(x.name)}</div><progress max=${x.at} value=${Math.min(x.n, x.at)} style="width:100%"></progress></div><span class="sec" style="font-variant-numeric:tabular-nums">${x.n} / ${x.at}</span><//>`)}<//>`}
    ${mine && t.hidden_left > 0 && html`<${Section} header=${T('title.hidden')}><button class="row" style="width:100%;background:none;border:0;font:inherit;min-height:44px;justify-content:space-between" onClick=${() => P.eggTap('qqq100', 100).catch(() => {})}><span class="sec">???</span><span class="sec" style="font-variant-numeric:tabular-nums">× ${t.hidden_left}</span></button><//>`}
    ${mine && html`<div style="height:160px" onPointerDown=${e => { e.currentTarget._t = setTimeout(() => P.egg('long_blank').catch(() => {}), 1500); }} onPointerUp=${e => clearTimeout(e.currentTarget._t)} onPointerLeave=${e => clearTimeout(e.currentTarget._t)}></div>`}`}<//><//>`;
}
/* 직업 도감 — 해 본 직업 그림, 이긴 직업은 진하게 */
function Codex({ rows: l }) {
  const [art, setArt] = useState(ART); useEffect(() => { artMap().then(setArt); }, []);
  return html`<${Section} header=${T('codex.title') + ' · ' + l.length}><div class="codex">${l.map(r => { const a = (art || {})[r.role];
    return html`<div class=${r.won > 0 ? '' : 'dim'}>${a && a.icon ? html`<${RoleArt} r=${a} size=${40} />` : html`<span style="font-size:30px;height:40px;display:block">${(a && a.e) || '·'}</span>`}<small>${D(r.role)}</small></div>`; })}</div><//>`;
}

/* ── 계정 ── */
function AccountTab({ close }) {
  const on = useAuth(), nav = useNav();
  const [me, setMe] = useState({}), [st, setSt] = useState({}), [ask, setAsk] = useState(false), [fail, setFail] = useState(null);   // 탈퇴는 계정 화면에서 바로(2026-10-24 햇살님 «탈퇴 한 번에 가능한 버튼») — 설정 안 줄도 그대로 둔다
  const load = async () => { if (!on || DEMO) return; const m = await P.me(); const v = m.value || m; setMe(v); setSt(await P.status()); setLang(v.lang); if ((v.needs || []).length && !seen()) { seen(true); nav.push(html`<${Signup} me=${v} done=${load} quick=${OPT.gate === 'nick' && ['nick', 'handle'].some(k => (v.needs || []).includes(k))} />`); window.dispatchEvent(new Event('me-fill')); } };   // 처음 한 번·로그인했을 때만(2026-10-06 «나중에»)   // 빠진 칸(0250) — 계정 탭으로 넘겨 채우게
  useEffect(() => { load(); }, [on]);
  useEffect(() => { const f = () => load(); window.addEventListener('me-reload', f); return () => window.removeEventListener('me-reload', f); }, [on]);
  return html`<${Page} left=${close && html`<${NavButton} icon="xmark" label=${T('ui.close')} onClick=${close} />`}>
    <${LargeTitle}>${T('tab.account')}<//>
    ${!on ? html`<${LoginRows} />` : html`
      ${st.status === 'leaving' && html`<${Section} footer=${T('leave.until', { t: (st.leave_until || '').slice(0, 10) })}><${Row} tint onClick=${async () => { await P.accountReturn(); load(); }}>${T('leave.undo')}<//><//>`}
      <${Section}><div class="head"><${Avatar} r=${me} size=${60} /><div><div style="font-size:20px;font-weight:600">${me.nick}</div>
          ${me.handle ? html`<div class="sec">@${me.handle}</div>` : html`<div class="orange">${T('profile.need_handle')}</div>`}${me.private && html`<div class="sec" style="font-size:13px">${T('profile.private')}</div>`}</div></div>
        ${me.bio && html`<${Row}><span>${me.bio}</span><//>`}
        <${Row}><span>${T('profile.followers')} <b>${me.followers || 0}</b></span><span style="margin-left:16px">${T('profile.following')} <b>${me.following || 0}</b></span><//>
        <${Row} chevron onClick=${() => nav.push(html`<${EditProfile} me=${me} done=${load} />`)}>${T('profile.edit')}<//><//>
      ${me.stats && html`<${Section}><${Stats} s=${me.stats} /><//>
        <${Section}><${Labeled} label=${T('space.host')} value=${T('profile.hosted', { n: me.stats.hosted || 0 })} /><${Row} chevron onClick=${() => nav.push(html`<${Seated} />`)}>${T('games.mine')}<//><//>`}
      <${Ad} />
      <${Section}><div class="row" style="padding-top:0;padding-bottom:0"><div class="rc">
        <button class="blink" style="flex:1;justify-content:flex-start;color:inherit" onClick=${() => nav.push(html`<${Settings} me=${me} done=${load} />`)}>${T('account.settings')}</button></div></div><//>
      ${st.status !== 'leaving' && html`<${Section}><${Row} danger onClick=${() => setAsk(true)}>${T('leave.do')}<//><//>`}`}
    <${ActionSheet} open=${ask} title=${T('leave.ask')} message=${T('leave.note')} onClose=${() => setAsk(false)} actions=${[{ label: T('leave.ok'), role: 'destructive', onClick: async () => { const r = await P.accountLeave(); if (r && r.ok === false) setFail(msgOf(r)); load(); } }]} />
    <${Alert} open=${!!fail} title=${fail} onClose=${() => setFail(null)} />
  <//>`;
}
function Seated() {
  const [l, setL] = useState(); const load = async () => setL(rows(await P.seated(50)));
  useEffect(() => { load(); }, []);
  const S = { pending: T('requests.title'), accepted: T('fix.accepted'), rejected: T('fix.rejected') };
  return html`<${Page} title=${T('games.mine')} left=${html`<${Back} />`}><${Loading} v=${l}>${l && html`<${Section}>${l.length ? l.map(g => html`<${Row}><${RowLabel} title=${T('games.row', { host: g.host, mode: g.mode || '' })} text=${(g.at || '').slice(0, 10)} />
    ${g.role === 'host' ? html`<span class="sec">${T('games.hosted')}</span>` : g.request ? html`<span class="sec">${S[g.request]}</span>` : html`<button class="blink" onClick=${async () => { await P.fixRequest(g.game); load(); }}>${T('fix.request')}</button>`}<//>`) : html`<${Row}><span class="sec">${T('empty.games')}</span><//>`}<//>`}<//><//>`;
}
function useNameCheck(kind, value, orig) {
  const [n, setN] = useState(null);
  useEffect(() => { if (!value || value === orig) { setN(null); return; } const p = window.Participant.problem(kind, value); if (p) { setN([false, T('err.' + p)]); return; }
    const t = setTimeout(async () => { const r = await P.nameCheck(kind, value); setN(r.ok ? [true, T('ok.available')] : [false, msgOf(r)]); }, 400); return () => clearTimeout(t); }, [value]);
  return n;
}
const Note = ({ n }) => n && html`<div class=${n[0] ? 'green' : 'red'} style="font-size:13px;padding:0 16px 8px">${n[1]}</div>`;
const seen = v => { try { if (v) sessionStorage.setItem('me.welcomed', '1'); return !!sessionStorage.getItem('me.welcomed'); } catch { return false; } };
function Signup({ me, done, quick }) {   // quick — QR 입장(gate:'nick'): 닉네임·아이디·동의(2026-12-04 햇살님 «닉네임 아이디 입력 강제로 · 빈 칸에 필수 흐린 글자 · 둘 다 안 하면 확인 안 눌리게» — 아이디를 안 넣는 사람이 많아서). 이름만 계정 화면에서 나중에
  const need = k => (me.needs || ['nick', 'handle', 'agree']).includes(k);
  const nav = useNav(); const [nick, setNick] = useState(me.nick || ''), [handle, setHandle] = useState(me.handle || ''), [nm, setNm] = useState(me.display_name || ''), [agree, setAgree] = useState(false), [busy, setBusy] = useState(false), [fail, setFail] = useState({});
  const nn = useNameCheck('nick', nick, me.nick), hn = useNameCheck('handle', handle, me.handle || '');
  const ok = (agree || !need('agree')) && handle.trim() && nick.trim() && !(nn && !nn[0]) && !(hn && !hn[0]);
  const save = async () => { setBusy(true); const ch = {}; if (need('agree')) ch.agreed = true; if (handle !== (me.handle || '')) ch.handle = handle; if (nick !== me.nick) ch.nick = nick; if (nm !== (me.display_name || '')) ch.name = nm; const r = await P.setProfile(ch); setBusy(false); if (r.ok) { nav.pop(); done(); window.dispatchEvent(new Event('me-filled')); } else setFail(r.failed || {}); };   // 채우고 나면 계정 화면에 머물지 않고 보던 곳(지금 판)으로
  return html`<${Page} title=${T('signup.title')} left=${!quick && html`<${NavButton} label=${T('signup.later')} onClick=${() => { nav.pop(); window.dispatchEvent(new Event('me-filled')); }} />`} right=${html`<${NavButton} label=${T('signup.go')} bold disabled=${!ok || busy} onClick=${save} />`}>
    <${Section}><div class="row" style="white-space:pre-line">${T(me.from_tunel ? 'signup.intro.tunel' : 'signup.intro')}</div><//>
    ${html`<${Section} header=${T('profile.nick')} footer=${T('signup.nick.help') + (me.from_tunel ? ' ' + T('signup.nick.tunel') : '')}><div class="row"><input class="textin grow" id="su-nick" value=${nick} placeholder=${T('signup.required')} onInput=${e => setNick(e.currentTarget.value)} /></div><//><${Note} n=${fail.nick ? [false, T('err.' + fail.nick)] : nn} />`}
    ${html`<${Section} header=${T('profile.handle')} footer=${T('signup.handle.help')}><div class="row"><span class="sec">@</span><input class="textin grow" id="su-handle" value=${handle} placeholder=${T('signup.required')} autocapitalize="off" autocomplete="off" spellcheck="false" onInput=${e => setHandle(e.currentTarget.value)} /></div><//><${Note} n=${fail.handle ? [false, T('err.' + fail.handle)] : hn} />`}
    ${!quick && html`<${Section} header=${T('profile.name')} footer=${T('signup.name.help')}><div class="row"><input class="textin grow" id="su-name" value=${nm} onInput=${e => setNm(e.currentTarget.value)} /></div><//><${Note} n=${fail.name ? [false, T('err.' + fail.name)] : null} />`}
    ${need('agree') && html`<${Section} footer=${T('signup.easy')}><${Toggle} checked=${agree} onChange=${setAgree}>${T('signup.agree')}<//>
      <${Row} chevron onClick=${() => open('terms.html')}>${T('signup.terms')}<//><${Row} chevron onClick=${() => open('privacy.html')}>${T('signup.privacy')}<//><//>`}
  <//>`;
}
function EditProfile({ me, done }) {
  const nav = useNav(), orig = k => (k === 'name' ? me.display_name : me[k]) || '';
  const [f, setF] = useState({ nick: orig('nick'), handle: orig('handle'), name: orig('name'), bio: orig('bio') }), [ask, setAsk] = useState(null), [fail, setFail] = useState({}), [busy, setBusy] = useState(false);
  const ch = Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== orig(k)));
  const nn = useNameCheck('nick', f.nick, orig('nick')), hn = useNameCheck('handle', f.handle, orig('handle'));
  const local = k => { const p = (f[k] !== orig(k)) && window.Participant.problem(k, f[k]); return p ? [false, T('err.' + p)] : null; };
  const bad = [nn, hn, local('name'), local('bio')].some(n => n && !n[0]);
  const save = async () => { setBusy(true); const r = await P.setProfile(ch); setBusy(false); if (r.ok) { nav.pop(); done(); } else setFail(r.failed || {}); };
  const set = k => e => setF({ ...f, [k]: e.currentTarget.value });
  return html`<${Page} title=${T('profile.edit')}
      left=${html`<${NavButton} icon="chevronLeft" label=${T('ui.back')} onClick=${() => Object.keys(ch).length ? setAsk('discard') : nav.pop()} />`}
      right=${html`<${NavButton} icon="check" label=${T('edit.done')} disabled=${!Object.keys(ch).length || busy || bad} onClick=${() => ch.handle && orig('handle') ? setAsk('handle') : save()} />`}>
    <${Section} header=${T('profile.nick')}><div class="row"><input class="textin grow" id="ep-nick" value=${f.nick} onInput=${set('nick')} /></div><//><${Note} n=${fail.nick ? [false, T('err.' + fail.nick)] : nn} />
    <${Section} header=${T('profile.handle')} footer=${me.handle_left !== undefined && T('edit.left', { n: me.handle_left })}><div class="row"><span class="sec">@</span><input class="textin grow" id="ep-handle" value=${f.handle} autocapitalize="off" autocomplete="off" spellcheck="false" onInput=${set('handle')} /></div><//><${Note} n=${fail.handle ? [false, T('err.' + fail.handle)] : hn} />
    <${Section} header=${T('profile.name')} footer=${me.name_left !== undefined && T('edit.left', { n: me.name_left })}><div class="row"><input class="textin grow" id="ep-name" value=${f.name} onInput=${set('name')} /></div><//><${Note} n=${fail.name ? [false, T('err.' + fail.name)] : local('name')} />
    <${Section} header=${T('profile.bio')}><div class="row"><textarea class="textin grow" id="ep-bio" rows="3" maxlength="150" onInput=${set('bio')}>${f.bio}</textarea></div><//><${Note} n=${local('bio')} />
    ${(me.revert || []).filter(x => x && x.old).map(x => html`<${Section}><${Row} tint onClick=${async () => { await P.revert(x.kind); nav.pop(); done(); }}>${T('revert.to', { old: (x.kind === 'handle' ? '@' : '') + x.old })}<//><//>`)}
    <${ActionSheet} open=${ask === 'handle'} title=${T('edit.handle_confirm', { old: orig('handle') })} onClose=${() => setAsk(null)} actions=${[{ label: T('ui.change'), onClick: save }]} />
    <${ActionSheet} open=${ask === 'discard'} title=${T('edit.discard')} onClose=${() => setAsk(null)} actions=${[{ label: T('ui.discard'), role: 'destructive', onClick: () => nav.pop() }]} />
  <//>`;
}
function Settings({ me, done, close }) {
  const nav = useNav(); const [priv, setPriv] = useState(me.private !== false), [lang, setL] = useState(me.lang || ''), [ask, setAsk] = useState(false);
  return html`<${Page} title=${T('account.settings')} left=${close ? html`<${NavButton} icon="xmark" label=${T('ui.close')} onClick=${close} />` : html`<${Back} />`}>
    <${Section}><${Toggle} checked=${priv} onChange=${async v => { setPriv(v); await P.setProfile({ private: v }); done(); }}>${T('profile.private')}<//><//>
    <${Section} header=${T('lang.title')}><div class="row"><select class="textin grow" id="me-lang" value=${lang} onChange=${async e => { const v = e.currentTarget.value; setL(v); await setLang(v || null); await P.setProfile({ lang: v || null }); draw(); }}>
      <option value="">${T('lang.device')}</option>${LANGS.map(([c, n]) => html`<option value=${c}>${n}</option>`)}</select></div><//>
    <${Section}><${Row} chevron onClick=${() => nav.push(html`<${PeopleList} title=${T('block.list')} load=${async () => rows(await P.blocked())} />`)}>${T('block.list')}<//><//>
    <${Section}><${Row} danger onClick=${() => auth.logout()}>${T('account.logout')}<//><//>
    <${Section} footer=${T('leave.note')}><${Row} danger onClick=${() => setAsk(true)}>${T('leave.do')}<//><//>
    <${ActionSheet} open=${ask} title=${T('leave.ask')} onClose=${() => setAsk(false)} actions=${[{ label: T('leave.ok'), role: 'destructive', onClick: async () => { await P.accountLeave(); nav.pop(); done(); } }]} />
  <//>`;
}

/* ── 틀 ── */
let langNo = 0;
async function setLang(account) {
  const l = window.Participant.lang(account, navigator.language), my = ++langNo, get = (u, none) => fetch(u).then(r => r.ok ? r.json() : none).catch(() => none);
  P.eggLang(l).catch(() => {});   // 숨은 장치 «바벨탑» — 언어를 10개 다 바꿔 보면
  /* 화면 글 · 자료(한국어 원문 → 그 말) · 코어 글 틀 · 칭호 · 틀 풀이를 한꺼번에 받는다 — 하나씩 기다려 외국어 첫 화면이 왕복 다섯 번만큼 늦었다(2026-12-24) */
  const [ui, data, C, titles] = l === 'ko' ? [ko, null, null, {}] : await Promise.all([get(`i18n/${l}.json?v=f55687dd0c`, ko), get(`i18n/data/${l}.json?v=f55687dd0c`, null), get(`i18n/data/코어_${l}.json?v=f55687dd0c`, {}), get(`i18n/titles/${l}.json?v=f55687dd0c`, {}),
    window.CoreText || new Promise(r => { const e = document.createElement('script'); e.src = 'core/coretext.js?v=f55687dd0c'; e.onload = e.onerror = r; document.head.appendChild(e); })]);
  if (my !== langNo) return;   // 받는 사이 또 바꿨으면 나중 것이 이긴다
  dict = ui; DATA = data;
  dataTr = l === 'ko' ? null : window.CoreText ? window.CoreText.make(C, DATA || {}) : (t => C[t] || (DATA && DATA[t]) || t); setBriefTr(dataTr);   // 이번 판 안내(섀도 루트)도 진행 화면과 같은 사전으로 (2026-10-24)
  document.documentElement.lang = l;
  window.Postcard.setText(dict, ko, DATA || {}, l);   // 장 그리기 엔진도 같은 말로
  window.Postcard.setTitles(titles);   // 칭호 이름(2026-10-07)
}
/* 활동 둘(2026-10-10 햇살님 «참가/피드/응») — 위쪽 «설정 · 참가⌄/피드⌄ · 계정», 아래는 활동 안 기능만(참가: 광장·자료실 / 피드: 피드·사람).
   첫 진입: ?j= 면 참가 › 광장, ?u= 면 피드 › 사람, 그 밖엔 마지막 활동(처음이면 참가). 활동마다 마지막 탭을 기억한다. 계정·설정은 닫으면 보던 탭으로. */
const SPACES = { play: [['plaza', 'tab.plaza', 'house', PlazaTab], ['library', 'tab.library', 'books', LibraryTab], ['notices', 'notice.title', 'bell', Notices]],
                 feed: [['feed', 'tab.feed', 'stack', FeedTab], ['people', 'tab.people', 'person', PeopleTab], ['notices', 'notice.title', 'bell', Notices]] };
/* 홈 화면에 두기 안내(2026-11-15 햇살님 시안 ① · «로그인 한 줄도») — 처음 체크인한 뒤 한 번, 브라우저로 열었을 때만.
   홈 화면 앱은 주소창이 없어 탭바가 흔들리지 않고, 아이콘을 누르면 체크인한 판이 바로 열린다(Shell 이 «지금 판»을 저절로 연다). 안드로이드는 설치 단추 하나 */
const standalone = () => { try { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; } catch { return false; } };
let installEv = null; window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e; });
function A2hs({ open, onClose }) {
  const done = () => { ls('me.a2hs', '1'); onClose(); };
  const step = (k, t) => html`<div class="a2st"><span class="k">${k}</span><span>${t}</span></div>`;
  return html`<${Sheet} open=${open} onClose=${done} detent="medium" label=${T('a2hs.title')}><div class="a2hs">
    <img class="ic" src="icons/apple-touch-icon.png" alt="" width="64" height="64" />
    <h3>${T('a2hs.title')}</h3><div class="s">${T('a2hs.sub')}</div>
    ${installEv ? html`<div class="a2gap"></div><${Primary} title=${T('a2hs.install')} onClick=${async () => { const e = installEv; installEv = null; try { await e.prompt(); } catch (x) { globalThis.드러냄?.('a2hs.prompt', x); } done(); }} />`
      : html`<div class="a2steps">${/KAKAOTALK/i.test(navigator.userAgent) ? step('⋯', T('a2hs.kakao')) : ''}${step('⬆︎', T('a2hs.s1'))}${step('＋', T('a2hs.s2'))}${step('✓', T('a2hs.s3'))}</div>`}
    <div class="lg">${T('a2hs.login')}</div>
    ${!installEv && html`<${Primary} title=${T('a2hs.ok')} onClick=${done} />`}
    <button type="button" class="blink later" onClick=${done}>${T('a2hs.later')}</button></div><//>`;
}
const ls = (k, v) => { try { if (v !== undefined) localStorage.setItem(k, v); return localStorage.getItem(k); } catch { return null; } };
const ShellCtx = createContext(null);
export function useShell(extra) {   // 활동 첫 화면 머리 — Page 에 펼쳐 넣는다
  const sh = useContext(ShellCtx);
  if (!sh) return {};
  return { left: html`<${NavButton} icon="gear" label=${T('account.settings')} onClick=${() => sh.open('settings')} />`,
    title: html`<button class="nbtn bold" aria-label=${T('space.current')} onClick=${() => sh.pick(true)}>${T(sh.space === 'feed' ? 'space.social' : 'space.play')} ⌄</button>`,
    right: html`<span style="display:flex;gap:4px">${extra}<${NavButton} icon="personCircle" label=${T('tab.account')} onClick=${() => sh.open('account')} /></span>` };
}
function App() {
  const q = location.search;
  const [space, setSpace] = useState(() => /[?&]j=/.test(q) ? 'play' : /[?&](u|h)=/.test(q) ? 'feed' : (ls('me.space') === 'feed' ? 'feed' : 'play'));
  const [tabs, setTabs] = useState(() => ({ play: /[?&]j=/.test(q) ? 'plaza' : (ls('me.tab.play') || 'plaza'), feed: /[?&]u=/.test(q) ? 'people' : /[?&]h=/.test(q) ? 'feed' : (ls('me.tab.feed') || 'feed') }));
  const [over, setOver] = useState(null);   // 'account' | 'settings' — 닫으면 보던 탭
  const [picking, setPicking] = useState(false);
  const go = (sp, t) => { setSpace(sp); ls('me.space', sp); if (t) { setTabs(x => ({ ...x, [sp]: t })); ls('me.tab.' + sp, t); } setOver(null); };
  useEffect(() => { const f = () => setOver('account'); window.addEventListener('me-fill', f); return () => window.removeEventListener('me-fill', f); }, []);
  /* «지금 판»(2026-10-25) — 체크인한 광장이 있으면 들어올 때·체크인한 뒤·빈 칸을 채운(또는 «나중에») 뒤 저절로 연다. 닫으면 이번 방문 동안은 광장 탭 «지금 판» 줄로만.
     참가자 화면은 다 선택이다(햇살님 «개인 화면은 다 옵션, 게임 진행에 관여하지 않아») — 진행은 이 화면을 기다리지 않고, 여기서 실패해도 판은 그대로 */
  const closedKey = 'me.game.closed', L = useLive();
  useEffect(() => { const g = () => setOver(o => o === 'account' ? o : 'game'), f = () => setOver(o => o === 'account' ? null : o);
    window.addEventListener('me-game', g); window.addEventListener('me-filled', f); return () => { window.removeEventListener('me-game', g); window.removeEventListener('me-filled', f); }; }, []);
  useEffect(() => { const j = L.joined[0]; let closed = null; try { closed = sessionStorage.getItem(closedKey); } catch {}
    if (!over && j && closed !== j.plaza) setOver('game'); }, [L.joined.length && L.joined[0].plaza, over]);
  const closeGame = () => { try { if (L.joined[0]) sessionStorage.setItem(closedKey, L.joined[0].plaza); } catch {} setOver(null); };
  const [a2, setA2] = useState(false);
  /* 홈 화면 안내 — 가입 칸이 떠 있는 동안은 미뤘다가 채운 뒤(me-filled)에(2026-11-24: 처음 온 사람에게 가입 칸·안내 시트·지금 판이 한꺼번에 겹쳤다) */
  useEffect(() => { let want = false, filling = false;
    const show = () => { want = false; if (!standalone() && (!DEMO || /[?&]a2hs=1/.test(location.search)) && ls('me.a2hs') !== '1') setTimeout(() => { if (!filling) setA2(true); else want = true; }, 800); };
    const f = () => { if (filling) want = true; else show(); }, fill = () => { filling = true; setA2(false); }, filled = () => { filling = false; if (want) show(); };
    window.addEventListener('me-a2hs', f); window.addEventListener('me-fill', fill); window.addEventListener('me-filled', filled);
    return () => { window.removeEventListener('me-a2hs', f); window.removeEventListener('me-fill', fill); window.removeEventListener('me-filled', filled); }; }, []);
  /* 브라우저 뒤로 = 덮은 화면(지금 판·계정·설정) 닫기 */
  useEffect(() => { if (!over) return; let popped = false; const f = () => { popped = true; if (over === 'game') closeGame(); else setOver(null); }; backPush(f); return () => { if (!popped) backDrop(f); }; }, [over]);
  const sh = { space, open: setOver, pick: setPicking };
  const cur = tabs[space], near = over === 'game' || (!over && space === 'play' && cur === 'plaza');
  useEffect(() => { live.near = near; if (near && live.joined.length && Date.now() - live.last > LIVE_MS) live.refresh(); }, [near]);   // 광장·지금 판을 보고 있을 때만 5초마다, 돌아오면 바로 한 번
  const all = [...SPACES.play.map(t => ['play', ...t]), ...SPACES.feed.map(t => ['feed', ...t])];
  return html`<${ShellCtx.Provider} value=${sh}><div class="shell">
    ${all.map(([sp, id, , , C]) => html`<div class="tabpage" key=${sp + '.' + id} style=${!over && space === sp && cur === id ? '' : 'display:none'}><${NavStack} root=${html`<${C} />`} /></div>`)}
    <div class="tabpage full" key="account" style=${over === 'account' ? '' : 'display:none'}><${NavStack} root=${html`<${AccountTab} close=${() => setOver(null)} />`} /></div>
    ${over === 'game' && html`<div class="tabpage full" key="game"><${NavStack} root=${html`<${GameNow} close=${closeGame} />`} /></div>`}
    ${over === 'settings' && html`<div class="tabpage full" key="settings"><${NavStack} root=${html`<${WebSettings} close=${() => setOver(null)} />`} /></div>`}
    ${!over && html`<nav class="tabs">${SPACES[space].map(([id, k, ic]) => html`<button class=${cur === id ? 'on' : ''} aria-current=${cur === id ? 'page' : undefined} onClick=${() => go(space, id)}><${Icon} name=${ic} size=${24} />${T(k)}</button>`)}</nav>`}
    <${A2hs} open=${a2} onClose=${() => setA2(false)} />
    <${ActionSheet} open=${picking} title=${T('space.pick')} onClose=${() => setPicking(false)}
      actions=${[{ label: (space === 'play' ? '✓ ' : '') + T('space.play.long'), onClick: () => go('play') }, { label: (space === 'feed' ? '✓ ' : '') + T('space.social.long'), onClick: () => go('feed') }]} />
  </div><//>`;
}
/* 왼쪽 위 설정 — 로그인했으면 계정 설정 전부, 아니면 언어만 */
function WebSettings({ close }) {
  const on = useAuth(); const [me, setMe] = useState(null);
  useEffect(() => { if (on && !DEMO) P.me().then(m => setMe(m.value || m)); }, [on]);
  if (on && me) return html`<${Settings} me=${me} done=${() => P.me().then(m => setMe(m.value || m))} close=${close} />`;
  return html`<${Page} title=${T('account.settings')} left=${html`<${NavButton} icon="xmark" label=${T('ui.close')} onClick=${close} />`}>
    <${Section} header=${T('lang.title')}><div class="row"><select class="textin grow" id="me-lang-guest" onChange=${async e => { await setLang(e.currentTarget.value || null); draw(); }}>
      <option value="">${T('lang.device')}</option>${LANGS.map(([c, n]) => html`<option value=${c}>${n}</option>`)}</select></div><//>
  <//>`;
}
function draw() { render(html`<${App} key=${document.documentElement.lang} />`, document.getElementById('app')); }
/* 첫 화면을 받다 끊기면 제목만 뜬 채 멈췄다 — 한 줄과 «다시» 단추를 그린다(화면 글을 아직 못 받았을 수 있어 글은 여기 박아 둔다) */
(async function boot() {
  try {
    [ko] = await Promise.all([fetch('i18n/ko.json?v=f55687dd0c').then(r => r.json()), auth.init()]);
    await setLang(null);
    draw();
  } catch (e) {
    const el = document.getElementById('app'), en = !/^ko/i.test(navigator.language || 'ko');
    el.innerHTML = '<div style="padding:28vh 24px 0;text-align:center;font:17px -apple-system,sans-serif"><div>' + (en ? 'Can’t connect' : '연결이 안 돼요') + '</div><button type="button" id="me-retry" style="margin-top:16px;font:inherit;color:#007aff;background:none;border:0;padding:12px 24px">' + (en ? 'Try again' : '다시') + '</button></div>';
    document.getElementById('me-retry').onclick = () => { el.innerHTML = ''; boot(); };
  }
})();
