var 드러냄 = /** @type {any} */ (globalThis).드러냄 || (/** @type {any} */ (globalThis).드러냄 = function (곳, e) { var g = /** @type {any} */ (globalThis), L = g.__드러냄 || (g.__드러냄 = []); L.push(String(곳) + ': ' + String((e && e.message) || e)); if (L.length > 200) L.shift(); });   // P1 없는 것도 보이게 — 삼킨 오류는 여기 남는다(docs/원칙.md)
/* NativeCore — 스위프트가 부르는 유일한 창구 (2026-09-28 iOS 3단계, 설계 03 §3 제안 API 의 첫 구현).
   규칙은 전부 기존 앱 함수(build/app.js)가 한다. 여기는 읽기 모델로 옮기고, 명령을 기존 함수에 잇고, 저장 경계를 긋는 일만.
   · query(name, args) — 순수 읽기. 상태를 바꾸지 않는다(wzNightList 처럼 바꾸는 함수는 쓰지 않는다 — nightListOf 를 쓴다).
   · dispatch(cmd) — {commandId, expectedRevision, type, payload}. 같은 commandId 는 처음 응답을 그대로(중복 탭), 낡은 revision 은 거부.
   · 응답·조회는 순수 JSON 문자열. 아직 명령에 잇지 못한 것은 notConnected 로 거부한다 — 성공한 척하지 않는다. */
var NativeCore = (function () {
  var revision = 0, replies = {}, lastImport = null, lastNote = '';
  var lastMerged = 0;
  var lastBig = {}, scr = {};   // scr — 화면에 마지막으로 보낸 칸 글(screen)
  var undoTgt, TGT_KEY = 'dangsan_undo_pick', UNDO_KEEP = { 'night.advance': 1, 'night.previous': 1 };   // 직전 대상 확정 되돌리기(2026-10-05 햇살님) — 확정 직전 판 상태. 다른 명령이 성공하면 사라진다(그 차례에서만)   // exportSplit — 마지막으로 파일에 쓴 판 기록·마당 요약 글(같으면 다시 안 쓴다)   // 서버에서 내려받아 합친 판 수(sync.merge 결과)
  // 배분 참고값은 이번 판의 진행자 입력이다. 승률·자동 실력값으로 환산하지 않는다.
  var EXPERIENCE_MIN = 20, experienceRecords = {};   // 앱 TILT.SKILL_MIN 과 같은 값 — 둘을 함께 바꾼다 (2026-09-30 «20판으로 통일»)
  function experienceOf(member, manual) {
    var n = member ? experienceRecords[member] : null;
    if (member && n === undefined) {
      try { var saved = JSON.parse(localStorage.getItem('preparation_experience_locks') || '{}'); n = saved[member]; } catch (e) { 드러냄('native_core.experienceOf', e); }
    }
    var grade = null; try { grade = member && JSON.parse(localStorage.getItem('preparation_experience_grades') || '{}')[member] || null; } catch (e) { 드러냄('native_core.experienceOf', e); }
    /* 잠금 = 20판 + 서버가 자동 판정을 줌(등급 있음). 서버 숙련 판이 100판 전이면 등급이 안 와서 20판 넘어도 손 단계를 고른다(0120, 2026-10-03 «표본이 서버에 일정 이상 모이면 그때부터 자동») */
    var locked = Number.isInteger(n) && n >= EXPERIENCE_MIN && grade != null;
    if (!locked) grade = null;
    return { source: locked ? 'records' : member && !Number.isInteger(n) ? 'unknown' : 'manual', grade: grade,
      manual: !locked && Number.isInteger(manual) && manual >= 1 && manual <= 5 ? manual : null, threshold: EXPERIENCE_MIN };
  }
  var J = function (o) { return JSON.stringify(o); }, dispLang = 'ko';   // dispLang — 화면 조회 때 쓰는 말(setLang)
  /* 계열 말 — 화면으로 나가는 글의 «흉수»를 그 계열의 말로(클래식 악마 · 오리지널 마피아 범죄 조직, 등록부 team.demon 표기). 2026-10-02 햇살님 «클래식 테마에선 악마».
     앱 글 수백 줄이 당산나무 말로 적혀 있어, 글마다 고치지 않고 출구(query·dispatch 답) 한 곳에서 바꾼다. 열쇠는 안 건드리고 글자 값만.
     ponytail: 닉네임에 «흉수»가 들어 있으면 그것도 바뀐다 — 문제 되면 name 열쇠를 건너뛴다. 조사 도구 tools/테마말/전수조사.cjs */
  var outHub = null;   // 조회가 «다른 계열 것을 보는 중»이면 그 계열(자료실 모드 등) — 없으면 지금 고른 계열
  var JOSA = { '가': '이', '를': '을', '는': '은', '와': '과', '로': '으로', '라': '이라', '면': '이면', '다': '이다', '예': '이에', '였': '이었' };
  var JOB_WORD = /캐릭터([»'"]?)(가|를|는|와|로|라|면|다|예|였)?/g;   // 진행 글 스물두 줄이 클래식 말 «캐릭터»로 적혀 있다 — 당산나무 다섯 판에선 «직업»(2026-12-23)
  function themeWords(o) {
    var hub = outHub; outHub = null;
    if (!hub) { try { hub = hubRep(); } catch (e) { 드러냄('native_core.themeWords', e); hub = 'dangsan'; } }
    if (hub === 'dangsan') {   // 당산나무 — 글에 섞인 클래식 말을 걷는다(2026-10-02 햇살님 «응 흉수로 바꾸고»)
      var DS = [['흉수(악마)', '흉수'], ['객귀(악마)', '객귀'], ['악마가 죽으면 주민 승', '흉수가 죽으면 마을 승']];
      var fixD = function (s) { if (s.indexOf('악마') >= 0) DS.forEach(function (p) { s = s.split(p[0]).join(p[1]); }); return s.replace(JOB_WORD, function (_, q, j) { return '직업' + q + (j ? JOSA[j] : ''); }); };
      var walkD = function (v) { if (typeof v === 'string') return fixD(v); if (Array.isArray(v)) return v.map(walkD);
        if (v && typeof v === 'object') { var r = {}; Object.keys(v).forEach(function (k) { r[k] = walkD(v[k]); }); return r; } return v; };
      return walkD(o); }
    var demon = KO('team', 'demon', hub), tail = /[가-힣]$/.test(demon) && (demon.charCodeAt(demon.length - 1) - 0xAC00) % 28 !== 0;   // 받침으로 끝나면 조사를 맞춘다(범죄 조직이·을)
    var fix = function (s) { if (s.indexOf('흉수') < 0 && s.indexOf('역당') < 0) return s;
      s = s.replace(/흉수\(악마\)/g, '흉수').replace(/하수인\(역당\)/g, KO('team', 'minion', hub));
      return s.replace(/흉수(가|를|는|와|로|라|면|다|예|였)?/g, function (_, j) { return demon + (j ? (tail && JOSA[j] ? JOSA[j] : j) : ''); }); };
    var walk = function (v) { if (typeof v === 'string') return fix(v); if (Array.isArray(v)) return v.map(walk);
      if (v && typeof v === 'object') { var r = {}; Object.keys(v).forEach(function (k) { r[k] = walk(v[k]); }); return r; } return v; };
    return walk(o);
  }
  var JT = function (o) { return JSON.stringify(themeWords(o)); };
  var cm = function () { return CMAP(); };
  var rejected = function (code, recovery) { return { status: 'rejected', code: code, revision: revision, recovery: recovery || '' }; };
  /** @template T @param {() => T} f 화면에만 뜨는 글(거절·알림)은 기기 언어로 만든다 — 기록은 늘 한국어 @returns {T} */
  var inDisp = function (f) { var CT = /** @type {any} */ (globalThis).CoreText, was = CT.lang; CT.lang = dispLang; try { return f(); } finally { CT.lang = was; } };
  var rej = function (code, k, v) { return inDisp(function () { return rejected(code, SAY('rej.' + k, v)); }); };   // 거절 글은 화면에만 — 기기 언어로(2026-11-04)   // 거절 글은 말 장치 팩 rej.<코드> (2026-11-04 7단계)

  /* 연습판 — 오늘 화면에서 고른 «다음 판은 연습»을 배정 때까지 들고 있다(웹 ngPractice 는 메모리라 앱을 껐다 켜면 사라진다). 판에 들어가면 state.practice 가 잇는다 */
  var PRACTICE_KEY = 'dangsan_practice_next';
  /* 광장(그릇) — 그날 모임. 화면 말은 계열 말(PKO). 새 화면엔 없던 것을 다시 들인다(2026-10-05 햇살님 «오늘 화면에 광장 칸») */
  function potView() {
    var p = potNow(); if (!p) return null;   /* 조회는 순수하게 — 닫기는 명령(preparation.enter·pot.*)과 앱을 열 때만. 여기선 24시간 지난 광장을 «없음»으로만 보인다 */
    if (Date.now() >= potEndsAt(p) && !(state.log && state.log.potId === p.id && !state.practice && !gameEnded())) return null;
    return { id: p.id, title: p.title || '', practice: !!p.practice, openedAt: p.openedAt, endsAt: potEndsAt(p), games: (p.gameIds || []).length, note: p.note || null, wrap: !!p.wrap };   // wrap — 진행자가 «마무리»를 눌렀나(2026-11-16 큰 화면 6단계)
  }
  function home() {
    var h = homeState(), ed = ED();
    var dest = h === 'play' ? 'resumeGame' : h === 'draft' ? 'resumePreparation' : 'newPreparation';
    var n = (state.seats || []).filter(function (s) { return s && (s.name || s.char); }).length;
    var summary = h === 'play' ? (state.phase === 'day' ? SAY('ui.dayN', { n: state.nights || 1 }) : nightTitle(state.nights))   /* 낮 1 을 «첫밤»으로 적던 것(폴리싱 7번) */ + ' · ' + SAY('ui.players', { n: n })
      : h === 'draft' ? SAY('ui.preparing', { n: n }) : null;
    return { destination: dest, ruleFamily: curShelf(), modeName: ed.name || null, modeId: ed.id || null, subHost: (state.log && state.log.subHost && state.log.subHost.name) || null,   /* 이번 판만 대신 진행한 사람(2026-10-29) — 진행 화면 부제 */ demonKo: CoreText.word(KO('team', 'demon', hubRep())),   /* 화면 글(지금 말) */ potKo: PKO('그릇'), pot: potView(),   /* 그날 모임·낮 다 같이 이야기 자리의 계열 말 — 당산나무 마당·클래식 광장·오리지널 구역(2026-10-05 햇살님 «테마 따라 이름, 낮에도») */ skillOff: hubRep() === 'mafia',   // 숙련도 안 쓰는 계열(오리지널 마피아) — 준비 화면이 경험 단계를 숨긴다   // 화면 글이 쓰는 계열 말(흉수·악마·범죄 조직)
      summary: summary, hasRecords: (localStorage.getItem('botc_logs') || '[]').length > 2,   // 원문 길이로 — 홈을 그릴 때마다 기록 전체를 펴던 것(앱구조점검, 2026-10-05)
      practice: h === 'play' ? !!state.practice : localStorage.getItem(PRACTICE_KEY) === '1',
      practiceBot: botSet(),   // 연습판 가상 참가자 설정(2026-12-05) — 인원 화면 켜기·고르는 방식
      prepStep: h !== 'draft' ? null : hasRoles() ? 'handoff' : n >= 5 ? 'seats' : 'people' };   // 준비 이어 하기 — 역할을 나눴으면 넘기기부터(앱을 껐다 켜도 하던 자리로)
  }

  /* 좌석 화면 id — 명단 pid 가 없는 사람도 끼워 넣기 전후로 같은 id 여야 화면이 «누가 어디로 갔는지»를 안다.
     자리 번호로 id 를 만들면 순서가 바뀌어도 id 가 그대로라 화면이 옛 미리보기를 붙들고 있었다(2026-09-29 «덜덜·두 칸씩»).
     저장하지 않는 표식이라 좌석 객체에 약한 참조로만 붙인다(웹 저장 모양은 그대로). */
  var seatKeys = new WeakMap(), seatKeyN = 0;
  function seatKey(s, i) { if (!s || typeof s !== 'object') return 'seat-' + i; if (s.pid) return s.pid; if (!seatKeys.has(s)) seatKeys.set(s, 'p' + (++seatKeyN)); return seatKeys.get(s); }

  /* 오늘 밤 죽은 사람 — 아침 발표 전까지 참가자 화면엔 산 사람으로(보이기·고르기 둘 다). 원작도 밤 죽음은 아침까지 비밀 (2026-09-29 햇살님 확정) */
  function diedTonight(s) { return !!(s && s.dead) && state.phase !== 'day' && s.cause !== 'exec' && s.cause !== 'day' && (s.causeN || 0) === (state.nights || 1); }
  function pickDis(x, R) { var tn = diedTonight(x.s), dead = pubDead(x.s); if (R.dead === 'any') return false; return R.dead === 'dead' ? (!dead || tn) : (dead && !tn); }   /* 죽은 척하는 자리(좀부울)는 죽은 사람으로 — 산 사람만 고르는 능력(악마의 대변인)은 못 고르고, 죽은 사람을 고르는 능력(교수)은 고를 수 있다(2026-12-05) */   // 부활류는 죽은 사람만 — 오늘 밤 죽은 사람은 산 사람 취급
  function board() {
    var rect = state.layout === 'rect', seats = (state.seats || []).map(function (s, i) {
      /* 진행자 판 — 죽음·유령표·표식을 칸 위에 바로(웹 renderSquare 의 사망 흑백·표식 딱지). status 는 명단 줄 한 줄 요약 */
      var rem = (s.rem || []).filter(function (t) { return t !== '유령표'; }), dead = !!s.dead;
      var causeKo = causeKoMap();
      var tokens = rem.map(function (t) { return TK(t); });
      var rc = s.char ? CMAP()[s.char] : null;
      return { id: seatKey(s, i), index: i, number: i + 1, name: s.name || '', role: rc ? rc.ko : null, evil: rc ? realEvil(s) : false, member: (function () { var w = s.pid ? personById(s.pid) : null; return (w && (w.tunelId || (w.accountId ? 'a:' + w.accountId : null))) || null; })(), dead: dead, tonight: diedTonight(s), ghost: dead && (s.rem || []).indexOf('유령표') >= 0, pdead: dead || (function () { var f = fakeAt(i); return !!f && !(state.phase !== 'day' && f.n === (state.nights || 1) && f.ph !== 'day'); })(),   /* 참가자 판의 생사 — 죽은 척은 발표된 뒤부터 사망(2026-10-05 «죽은 사람처럼») */ tokens: tokens,
        manualExperience: s.manualExperience || null,
        status: [dead ? SAY('ui.dead') + (s.cause && causeKo[s.cause] ? ' · ' + causeKo[s.cause] : '') : SAY('ui.alive')].concat(tokens).join(' · '), plain: !dead && !tokens.length };   // plain — 살아 있고 표식 없음(화면이 «생존» 글자를 비교하지 않게, 2026-11-04)
    });
    var cells = [];
    if (rect) {   // 칸 위치는 앱의 rectPositions(둘레 순서) 그대로 — 행·열로만 바꾼다
      var P = rectPositions(), c = state.cols, r = state.rows, gaps = new Set(normGaps()), order = seatCells();
      P.forEach(function (p, cell) {
        var col = c < 2 ? 0 : Math.round((p.x - 13) / 74 * (c - 1)), row = r < 2 ? 0 : Math.round((p.y - 15) / 70 * (r - 1));
        var si = gaps.has(cell) ? -1 : order.indexOf(cell);
        cells.push({ id: cell, row: row, col: col, seatID: si >= 0 && seats[si] ? seats[si].id : null });
      });
    }
    var bluffs = bluffKos();   // 진행자 판 가운데 블러프
    return { shape: rect ? 'rect' : 'round', seats: seats, cells: cells, rows: state.rows || 0, cols: state.cols || 0, canRearrange: !inGame(), bluffs: bluffs };
  }

  /* 밤 카드의 능력 종류 — pickPanel 과 같은 방식으로 act 를 읽는다. 연결한 종류만 SUPPORTED */
  var SUPPORTED = { token: 1, kill: 1, info: 1, record: 1, cure: 1, revive: 1, swap: 1, reveal: 1, killif: 1, tokenif: 1, joinif: 1, guess: 1, guesses: 1, transform: 1, madness: 1, askdie: 1, swapif: 1, transformif: 1, gamble: 1, link: 1, seat_swap: 1, expose: 1, wolf: 1, pickpocket: 1, seance: 1 };   // link·seat_swap — 아트로니아·방랑마술사(2026-11-20)   // 판정형 셋(6-20 A)
  function actOf(c) {
    var R = pickRuleOf(c) || {}, act = R.act || 'record';
    return { R: R, kind: act.split(':')[0].split('|')[0], arg: act.split('|')[0].split(':').slice(1).join(':'), opt: act.split('|')[1] || '' };
  }
  /* 경고 묶음 html(div 여러 개) → 한 줄씩 글로 */
  /* 밤 결과 코드(prk) → 지금 말 글. 여러 조각이면 잇고, 앱 전용 열쇠(app)가 있으면 그것 · 팩 글의 <b>·<div> 만 벗기고 앞 그림 문자는 뗀다(옛 HTML 긁기와 같은 모양) */
  function prText(prk) { var ps = Array.isArray(prk) ? prk : [prk]; return ps.map(function (x) { return SAY(x.app || x.k, x.v); }).join(' ').replace(/<\/?(b|div)>/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.)])/g, '$1').trim().replace(/^[^\p{L}\p{N}'"(]+/u, ''); }
  /* «지금 할 일» 한 문장 — 능력 종류·인원으로 (웹 pickHeadOf 와 같은 갈래). 긴 진행 대사(say)는 상세 안내로 보낸다 (2026-09-28 코덱스 검토 G01) */
  function doNow(a, cap, usable, resolved) {   // 글은 말 장치 팩 dn.* (2026-11-04 7단계)
    if (!usable) return SAY('dn.wakeCheck');
    if (resolved) return SAY(a.kind === 'info' ? 'dn.tellAnswer' : 'dn.checkResult');
    var many = cap > 1, K = { token: 1, kill: 1, info: 1, askdie: 1 }, k = 'dn.' + a.kind;
    if (K[a.kind]) k += (a.kind === 'info' || a.kind === 'kill') && a.opt === 'role' ? '.role' : many ? '.many' : '.one';
    var t = SAY(k, { cap: cap, t: a.arg });
    if (t.charAt(0) === '[') t = SAY('dn.default');
    /* 자기 포함·제외 — 규칙(|self)대로. 보호 직업은 늘(의사는 자기 포함, 의원·수도승은 자기 빼고 — 헷갈리기 쉬움), 그 밖은 자기도 고를 수 있을 때만(2026-11-05 햇살님 «룰에 따라 찾아 넣자») */
    var selfIn = /\|self\b/.test(a.R.act || ''), prot = a.kind === 'token' && fxNames('protect').indexOf(a.arg) >= 0;
    if (selfIn || prot) t += ' ' + SAY(selfIn ? 'dn.selfIn' : 'dn.selfOut');
    return t;
  }
  /* 자리표 답의 짝 표시 — «3번» (노신부·고리대금업자·심령 조사관: 그림과 직업 이름 옆에 누구인지) */
  function seatTag(i) { return SAY('lb.seats', { s: [i] }); }
  /* 카드 따라가기 — 처리 중 사망·둔갑·계승으로 깨울 순서가 바뀌면 보던 카드(같은 dk)의 새 자리로 옮긴다(웹 wz.lastWho 와 같은 일) */
  function follow(dk) {
    if (dk === undefined || state.phase === 'day') return;
    var list = nightListOf((state.nights || 1) === 1 ? 'fn' : 'on'), at = -1;
    for (var i = 0; i < list.length; i++) if (String(list[i].dk) === String(dk)) { at = i; break; }
    if (at >= 0) { wz.idx = at + 1; if (wz.lastWho) { wz.lastWho.len = list.length; wz.lastWho.idx = wz.idx; } }   /* 보던 카드 기억(웹 wzRender lastWho)도 같이 — 안 고치면 «다음»을 누른 뒤 옛 길이·위치를 보고 같은 카드로 되돌아갔다(찰거머리가 앞 차례를 죽인 밤에 찰거머리 카드가 두 번, 2026-10-25) */
  }
  /* 넘기기 전 «뒤에 남은 차례들» — 넘기면서 앞 차례 사람이 죽으면(저주받은 순례자의 지목 · 나자리스가 빗나갔을 때) 목록이 줄어 다음 사람을 건너뛰던 것(2026-12-23). 남은 차례 가운데 아직 있는 첫 줄로 맞춘다 */
  function restAfter() { var c = current(); return c ? c.list.slice(c.k + 1).map(function (o) { return String(o.dk); }) : null; }
  function aimAt(rest) { if (!rest) return; var L = nightListOf((state.nights || 1) === 1 ? 'fn' : 'on').map(function (o) { return String(o.dk); }), at = L.length; for (var i = 0; i < rest.length; i++) { var j = L.indexOf(rest[i]); if (j >= 0) { at = j; break; } } wz.idx = at; wz.lastWho = null; }   // 보던 카드 기억도 지운다 — 남아 있으면 목록 길이가 바뀐 것을 보고 방금 카드로 되돌아간다
  function current() {
    var key = (state.nights || 1) === 1 ? 'fn' : 'on', list = nightListOf(key);
    if (!list.length) { wz.curStep = null; return null; }
    var idx = wz.idx || 0; if (state.phase === 'day' || idx < 1 || idx > list.length) { wz.curStep = null; return null; }
    var o = list[idx - 1]; wz.curStep = { i: o.i, dk: o.dk, group: o.group || null, gained: !!o.gained };   // 조직 모의 단계의 지목 칸(pickSlot)을 가른다 — 웹 wzRenderBody 와 같은 값
    return { list: list, k: idx - 1, o: o };
  }

  /* 깨우지 않는 밤 — 옛 웹(index.html 6710·6983행)의 거름을 폰 카드에도(2026-10-01 엔진 P1 에서 발견):
     죽은 뒤에만 쓰는 능력(봉사·까마귀지기)은 그 밤에 죽었을 때만, 몸주(주홍여인)는 흉수를 이어받을 때만(그땐 흉수 카드로 뜬다) */
  /* ── 재량 슬라이드(2026-10-01 햇살님) — 코어가 후보 전체를 칸으로 묶어 두고(명령 안에서), 화면은 칸만 보고 고른다. 열거·묶기는 index.html 의 dirEnumerate·discStops ── */
  function discKey(card) { return (state.nights || 1) + '|' + card.stepKey; }
  function discOf(card) { return card ? (state.disc || {})[discKey(card)] || null : null; }
  function discAnsOf(card) { return { answer: card.answer, ansCode: card.ansCode || null, ansBoard: card.ansBoard, trueAnswer: card.trueAnswer, falseReason: card.falseReason, falseCode: card.falseCode || null, grimoire: card.boardPieces ? card.grimoire : undefined }; }   // 거짓 판은 판 자체가 답
  /* 현재 카드의 재량표를 한 번 만든다 — 답이 있는 카드만. 이미 있으면 그대로(접었다 펴도·다시 열어도 같다) */
  function discPrepare() {
    var card = nightCard(); if (!card || card.dormant || !(card.answer != null || card.falseReason)) return;
    var key = discKey(card); state.disc = state.disc || {}; if (state.disc[key]) return;
    var cur = current(), owner = cur.o.i, onlyFake = !!card.falseReason;
    var E = dirEnumerate(function () { var c = nightCardRaw(); return c && (c.answer != null || c.falseReason) ? discAnsOf(c) : null; }, owner, onlyFake), cands = E.후보;
    var bad = !E.완료 ? '한도' : E.예외 ? '예외' : E.부작용 ? '부작용' : (cands.length < 2 ? '갈래 하나' : null);   // 하나라도 실패한 길이 있으면 띠 없음(코덱스 13:03)
    var stops = bad ? null : discStops(cands);
    if (!stops) { state.disc[key] = { 없음: true, 까닭: bad || '갈래 하나' }; return; }
    /* 추천 — 칸을 먼저 고른다(2026-10-01 햇살님 A «가운데가 비등», 재량_칸쏠림_고찰.md).
       후보 하나하나를 뽑으면 후보 많은 칸이 이긴다(실측: 비등한 판에서 추천 평균 −0.43, 절반 넘게 악 끝).
       칸은 띠 위에 고르게 −1(악 끝)…+1(선 끝). 판세 기울기 T 가 목표 위치 — 두 칸 사이면 가까운 만큼의 확률로 둘 중 하나(판 열쇠 해시라 다시 물어도 같다).
       그래서 추천 위치의 평균이 곧 T 다(±0.3 이 3칸 띠에서 늘 가운데로 붙던 것 — 첫 구현 실측에서 고침).
       들통날 답(위험 1 이상 — 둘째 밤 취한 스파이의 직업 바꾸기)만 있는 칸은 자동에서 뺀다. 칸 안에선 위험 적은 답 중 판 열쇠 해시로 하나 */
    var half = (stops.length - 1) / 2, pos = stops.map(function (st, k) { return (k - half) / half; });
    var T = tiltOn() ? Math.max(-1, Math.min(1, tiltValue().T || 0)) : 0, minR = function (st) { return Math.min.apply(null, st.후보.map(function (i) { return cands[i].위험 || 0; })); };
    var elig = stops.map(function (st, k) { return k; }).filter(function (k) { return minR(stops[k]) < 1; }); if (!elig.length) elig = stops.map(function (st, k) { return k; });
    var lowK = elig.filter(function (k) { return pos[k] <= T + 1e-9; }).pop(), upK = elig.filter(function (k) { return pos[k] >= T - 1e-9; })[0], best;
    if (lowK === undefined) best = upK; else if (upK === undefined || upK === lowK) best = lowK;
    else best = (discHash(((state.log && state.log.uuid) || '') + '|' + key + '|칸') % 10000) / 10000 < (T - pos[lowK]) / (pos[upK] - pos[lowK]) ? upK : lowK;
    var seedKey = ((state.log && state.log.uuid) || '') + '|' + key, sb = stops[best];
    if (sb.뜻 !== '중간') { var m = minR(sb), low = sb.후보.filter(function (i) { return (cands[i].위험 || 0) === m; }); sb.첫 = low[discHash(seedKey) % low.length]; }
    var D = state.disc[key] = { 후보: cands.map(function (x) { return { 답: x.답, 점수: x.점수, 위험: x.위험, 메모: x.메모 }; }), 칸: stops, 추천: tiltOn() ? best : null, 현재: best, alt: 0, 잠김: false, 삭제: onlyFake ? 'fake' : 'all', 자동답: null, 위치: pos.map(function (v) { return Math.round(v * 100) / 100; }), 목표: Math.round(T * 100) / 100, 정책: 'disc-v2' };
    if (discApply(card, D)) { var c2 = nightCardRaw(); D.자동답 = c2 ? c2.answer : null;   // 추천 칸의 답을 바로 심는다 — 화면 첫 답 = 추천(보정이 꺼져도 가운데 칸 답)
      /* 판세 분석 기록 — 후보마다 뽑던 «앱 선택»은 이 카드에선 버려졌다고 표시하고, 실제로 심은 추천을 한 줄로(분석은 버림 줄을 건너뛴다) */
      if (state.log) { var N = state.nights || 1; state.log.events.forEach(function (e) { if (evType(e) === 'app_pick' && e.n === N && e.누구 === owner + 1 && !e.버림) e.버림 = '재량 추천'; });
        var bs = (c2 && c2.ansBoard && c2.ansBoard.seats) || [];
        logEvent('앱 선택', { 곳: '재량 추천', 누구: owner + 1, 고름: { 자리: bs.map(function (i) { return i + 1; }), 악: bs.filter(function (i) { return state.seats[i] && realEvil(state.seats[i]); }).length, 칸: best, 칸수: stops.length }, 후보: sb.후보.length, 확률: 1, 기울기: Math.round(T * 100) / 100, 위치: D.위치[best], 근거: 'disc-v2' }); } }
  }
  function discView(card) {
    var D = discOf(card); if (!D || D.없음) return null;
    return { 칸수: D.칸.length, 칸: D.칸.map(function (st) { return { 뜻: st.뜻, kind: ({ '악': 'evil', '선': 'good', '중간': 'mid' })[st.뜻] || 'step', 후보수: st.후보.length }; }), 추천: D.추천, 현재: D.현재, 잠김: !!D.잠김, 다른답: !D.잠김 && D.칸[D.현재].후보.length > 1 };
  }
  /* 고른 칸의 후보를 그 카드의 답으로 — state.fixed 에 열거 때 적힌 메모를 그대로 심는다(그 뒤 nightCard 가 그 답을 보인다) */
  function discApply(card, D) {
    var cur = current(), owner = cur.o.i, pick = discPickIn(D, D.현재, D.alt, ((state.log && state.log.uuid) || '') + '|' + discKey(card)); if (!pick) return false;
    state.fixed = state.fixed || {};
    Object.keys(state.fixed).forEach(function (k) { if (+k.split('#').pop() !== owner) return; if (D.삭제 === 'fake' && k.indexOf('fake:') !== 0) return; delete state.fixed[k]; });
    Object.keys(pick.메모).forEach(function (k) { state.fixed[k] = pick.메모[k]; });
    return true;
  }
  /* 확정 기록 — «정보 전달»에 붙는다. 추천 그대로면 auto, 중간 칸이면 중간, 옮겼으면 manual, 직접 고른 답이면 직접 */
  function discRecord(card, how) {
    var D = discOf(card); if (!D || D.없음) return undefined; D.잠김 = true;
    var st = D.칸[D.현재], why = how || ((D.현재 === D.추천 && !D.alt) ? 'auto' : (st.뜻 === '중간' ? '중간' : 'manual'));
    return { 칸수: D.칸.length, 칸뜻: D.칸.map(function (x) { return x.뜻; }), 추천칸: D.추천, 고른칸: D.현재, 다른답: D.alt || 0, 근거: why, 자동답: D.자동답, 정책: D.정책 };
  }
  /* 연습판 가상 참가자(2026-12-05 햇살님 «진행 연습… 어느 정도는 랜덤으로 가상 참가자가 결정», 시안 가1 나1 다2 라3).
     판을 바꾸지 않는 제안만 싣는다 — 밤 카드엔 골라 둔 대상(card.bot), 낮엔 지명·손 든 사람·발언 참(M.bot·noms[k].botVoters), 계승엔 고른 후보(botPick).
     진행자가 확정을 눌러야 판이 움직인다(나1). 같은 자리·같은 밤이면 늘 같은 제안(씨앗 + 열쇠의 해시) — 화면을 다시 그려도 안 바뀐다.
     smart(그럴듯하게): 악은 선을 노리고 선끼리 감싸며, 표는 악 쪽으로 몰린다. 아니면 고르게 무작위(다2). 설정은 기기 저장(판 기록 밖) */
  var BOT_KEY = 'dangsan_practice_bot';
  function botSet() { var o = null; try { o = JSON.parse(localStorage.getItem(BOT_KEY) || 'null'); } catch (e) { 드러냄('native_core.botSet', e); o = null; } return { on: !o || o.on !== false, smart: !o || o.smart !== false }; }   // 처음엔 켜짐·그럴듯하게
  function botOn() { return !!state.practice && botSet().on && !gameEnded(); }
  function botRnd(key) { var h = 2166136261 ^ (((state.rng && state.rng.s) || 7) >>> 0), str = String(key);   // FNV 해시 → mulberry32
    for (var k = 0; k < str.length; k++) { h ^= str.charCodeAt(k); h = Math.imul(h, 16777619); }
    var a = h >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function botEvil(i) { var x = state.seats[i]; return !!x && realEvil(x); }
  function botPickW(rnd, items, w) { var tot = 0; items.forEach(function (x) { tot += w(x); }); var r = rnd() * tot; for (var k = 0; k < items.length; k++) { r -= w(items[k]); if (r <= 0) return items[k]; } return items[items.length - 1]; }
  function botNight(card) {
    if (!botOn() || !card || !card.needsTargetsFirst || card.noWake || card.dormant) return null;
    var me = (card.seatNumber || 0) - 1, smart = botSet().smart, rnd = botRnd('n|' + (state.nights || 1) + '|' + card.stepKey + '|' + me), evil = me >= 0 && botEvil(me);
    var pool = (card.targets || []).filter(function (t) { return !t.disabledReason; }), want = Math.min(Math.max(card.minPick || 0, 1), card.pickCount || 0, pool.length), out = [];
    var w = function (t) { var j = t.index; if (j === me) return smart ? (evil ? 0.12 : 0.05) : 1;   /* 자기 자신 — 흉수는 가끔(스타패스) */ if (!smart || j < 0) return 1; return evil ? (botEvil(j) ? 0.15 : 1) : (botEvil(j) ? 1.2 : 1); };
    while (out.length < want && pool.length) { var t = botPickW(rnd, pool, w); out.push(t.id); pool = pool.filter(function (x) { return x !== t; }); }
    var role = null; if (card.roleOptions && card.roleOptions.length) role = card.roleOptions[Math.floor(rnd() * card.roleOptions.length)].id;
    var answers = null; if (card.askDie && out.length) { answers = {}; out.forEach(function (id) { var t = (card.targets || []).find(function (x) { return x.id === id; }); if (t) answers[t.index] = rnd() < 0.5 ? 'live' : 'die'; }); }
    if (!out.length && !role) return null;
    return { by: me >= 0 ? seatLabel(me).name : '', targets: out, role: role, answers: answers, tag: SAY('nc.bot.tag', { p: me >= 0 ? seatLabel(me).name : '' }) };
  }
  function botVote(rnd, smart, voter, by, t) { if (voter === by) return true;   // 지명한 사람은 손을 든다
    var x = state.seats[voter], ghost = x && pubDead(x), p = 0.5;
    if (smart) { var ve = botEvil(voter), te = botEvil(t); p = ve ? (te ? 0.12 : 0.7) : (te ? 0.62 : 0.32); }
    if (ghost) p *= 0.35;   // 유령표는 아껴 쓴다
    return rnd() < p; }
  function botDay(M, D) {
    if (!botOn() || !M.announced || M.executed || M.mday) return;
    var smart = botSet().smart, n = state.nights || 1;
    (M.noms || []).forEach(function (o) { if (o.done || (o.voters || []).length) return; var nm = D.noms[o.k]; if (!nm) return; var r = botRnd('v|' + n + '|' + o.k + '|' + nm.t);
      o.botVoters = voters(o.k).filter(function (v) { return botVote(r, smart, v.index, nm.by, nm.t); }).map(function (v) { return v.index; }); });
    (M.exiles || []).forEach(function (e) { if (e.done || (e.voters || []).length) return; var ex = (D.exiles || [])[e.k]; if (!ex) return; var r = botRnd('x|' + n + '|' + e.k + '|' + ex.t);
      e.botVoters = exileVoters().filter(function (i) { return botVote(r, smart, i, ex.by, ex.t); }); });
    var bot = { noms: [], truths: [] };
    if (!M.hostNom && (M.targets || []).length) {   /* 가상 지명 — 그날 한두 건을 미리 정해 두고, 이미 지명했거나 지명받은 사람은 뺀다 */
      var r = botRnd('d|' + n), by = (M.nominators || []).map(function (l) { return l.index; }), tg = (M.targets || []).map(function (l) { return l.index; }), want = 1 + (r() < 0.5 ? 1 : 0), used = {};
      D.noms.forEach(function (o) { if (o.by != null) used['b' + o.by] = 1; });
      for (var k = 0; k < want; k++) {
        var bs = by.filter(function (i) { return !used['b' + i]; }); if (!bs.length) break; var b = bs[Math.floor(r() * bs.length)];
        var ts = tg.filter(function (i) { return i !== b && !used['t' + i]; }); if (!ts.length) break;
        var be = botEvil(b), t = botPickW(r, ts, function (i) { if (!smart) return 1; var te = botEvil(i); return be ? (te ? 0.1 : 1) : (te ? 1.6 : 1); });
        used['b' + b] = 1; used['t' + t] = 1; bot.noms.push({ by: seatLabel(b), target: seatLabel(t) });
      } }
    (M.truths || []).forEach(function (x) { var r2 = botRnd('g|' + n + '|' + x.seat.index); bot.truths.push({ seat: x.seat, on: r2() < 0.4 }); });   /* 험담꾼·이야기꾼이 낮에 한 말이 참이었나 — 가상 참가자가 정해 둔다 */
    M.bot = bot;
  }
  function nightCard() {
    var card = nightCardRaw(); if (!card) return card;
    /* 진행자가 직접 고른 답을 보여 줬으면 카드의 «답»도 그 답 — 카드엔 앱 답(1)이, 기록엔 보여 준 답(2)이 남아 어긋나던 것(2바퀴 망가뜨림 69·71) */
    try { var nk = ((state.log && state.log.id) || '') + '|' + (state.nights || 1) + '|' + card.stepKey, nt = wz.notedText && wz.notedText[nk]; if (nt != null && nt !== '') { card.answer = nt; card.ansBoard = null; card.ansPic = null; } } catch (e) { 드러냄('native_core.nightCard.noted', e); }
    try {
      var cur = current(); if (cur) {   /* 카드를 짓는 사이 차례가 사라질 수 있다(새벽에 좌석 상세로 죽인 직후의 잠깐) — 그땐 다듬을 것이 없다. 전엔 null 을 읽어 오류를 삼켰다(2026-11-26 코어 드라이버가 봄) */
      var o = cur.o, c = o.c, s = o.s || {}, RR = fxRule(c) || {}, W = RR.when || [];   // 깨우는 때는 보이는 직업 기준 — 주정뱅이가 받은 가짜 레이븐키퍼가 살아서도 매밤 깨던 것(2026-10-05)
      var deathOnly = W.indexOf('death') >= 0 && !W.some(function (x) { return ['first', 'every', 'later', 'night', 'day'].indexOf(x) >= 0; });
      var rise = POL(c, 'riseOnce');   /* 디릴리 — 처음 죽은 뒤 처음 오는 밤 제 차례에 되살아난다(넘길 때 riseResolve) */
      var moon = POL(c, 'moonCurse');   /* 문차일드·몽달이 — 죽음을 안 낮의 다음 밤에만 열린다(2026-12-05) */
      var dormant = rise ? !(s.dead && deathAbilityOpen(o.i, c)) : moon ? !(s.dead && (deathAbilityOpen(o.i, c) || (state.deathActed || {})[o.i] === (state.nights || 1))) : ((deathOnly && !(s.dead && (diedTonight(s) || (diedThisRound(o.i) && (deathAbilityOpen(o.i, c) || (state.deathActed || {})[o.i] === (state.nights || 1)))))) ||   /* 처형·낮에 죽어도 «죽은 걸 알면» 능력(문차일드·덜렁이·몽달이)은 그 밤 카드에서 받는다 — 밤에 죽었을 때만 열려 처형 뒤엔 길이 없던 것(2026-11-26 빈틈 점검). 레이븐키퍼처럼 «밤에 죽으면»은 deathAbilityOpen 이 막는다 */
        POL(c, 'heirDormant'));
      if (dormant) {
        card.instruction = SAY(deathOnly ? 'ms.noWake.death' : 'ms.noWake.succ');
        card.targets = []; card.pickCount = 0; card.minPick = 0; card.needsTargetsFirst = false; card.answer = null; card.ansBoard = null; card.ansPic = null;
        card.trueAnswer = null; card.falseReason = null; card.falseCode = null; card.mustShow = false; card.primaryTitle = SAY('ui.nextTurn'); card.dormant = true; card.noWake = SAY('nc.noWake');   /* 화면이 «깨워요» 딱지를 떼고 «깨우지 않음»을 보이게(2026-12-05) */
      }
      if (rise && !dormant) { card.noWake = SAY('nc.noWake'); card.instruction = SAY(abilityOn(o.i, true) ? 'dn.rise' : 'dn.riseVoid'); card.primaryTitle = SAY('ui.nextTurn'); }
      if (moon && !dormant) { var md = moonDue(o.i); card.noWake = SAY('nc.noWake');   /* 죽은 사람이라 깨우지 않는다 — 낮에 받은 지목이 있으면 그대로 처리(넘길 때), 없으면 여기서 받는다 */
        if (md) { card.instruction = md.done ? SAY('dn.condKill.done') : SAY('dn.moonCurse', { s: [md.t] }); card.targets = []; card.pickCount = 0; card.minPick = 0; card.needsTargetsFirst = false; card.primaryTitle = SAY('ui.nextTurn'); } }
      if (!o.fake && c.team === 'demon') { var lp = lunaticPicksTonight().filter(function (x) { return x.i !== o.i; }); if (lp.length) card.warns = lp.map(function (x) { return SAY('cw.lunaticPicks', { r: state.seats[x.i].char, s: x.t }); }).concat(card.warns || []); }   /* 악마는 미치광이가 고른 사람을 안다(공식) — 미치광이가 먼저 깨고, 악마 카드에 그 사람을 보여 준다(2026-12-05) */
      if (POL(c, 'exorcise')) { var exHit = (pickRec(state.nights || 1)[o.i] || []).filter(function (t) { return exorcisedAt(t); }); if (exHit.length) card.warns = [SAY('cw.exorcised', { s: exHit, r: c.id })].concat(card.warns || []); }   /* 퇴마사가 악마를 골랐다 — 악마를 깨워 퇴마사를 알려 주라는 안내(2026-12-05) */
      if (!dormant && POL(c, 'condKill') && !condKillMarked(o.i) && !card.resolved) {   /* 험담꾼·이야기꾼 — 낮에 «참» 표시가 없는 밤: 고르기 없이 지나간다. 낮에 깜빡했으면 여기서 켠다(2026-12-05 햇살님 «1번 가») */
        card.instruction = SAY('dn.condKill.none'); card.targets = []; card.pickCount = 0; card.minPick = 0; card.needsTargetsFirst = false; card.primaryTitle = SAY('ui.nextTurn');
        card.actions = [{ kind: 'button', text: null, label: SAY('dn.condKill.was'), call: 'spTrue(' + o.i + ')', on: false }];
      }
      }
    } catch (e) { 드러냄('native_core.nightCard', e); }
    try { card.discretion = card.dormant ? null : discView(card); } catch (e) { 드러냄('native_core.nightCard', e); card.discretion = null; }
    try { card.bot = botNight(card); } catch (e) { card.bot = null; 드러냄('native_core.botNight', e); }   // 연습판 가상 참가자가 골라 둔 것(2026-12-05)
    return card;
  }
  /* 금줄쟁이(양귀비 재배자)가 죽은 밤의 «악팀 알려주기» 걸음(2026-10-26 햇살님 6-17 B) — nightListOf 가 끼운 가짜 걸음(o.meet, 대표 좌석은 흉수).
     글은 첫밤 인트로 meet 과 같은 evilMeetSteps(true): 할 일이 곧 지시문, 진행자 경고는 warns. 고를 것도 보여 줄 것도 없어 «다음 차례»로만 넘긴다 */
  function meetLateCard(cur) {
    var o = cur.o, s = o.s || {}, em = null; try { em = evilMeetSteps(true); } catch (e) { 드러냄('native_core.meetLateCard', e); }
    var steps = em ? em.stepsK.map(prText) : [], warn = em ? em.warnK.map(prText) : [], P = null; try { P = meetPlan(true); } catch (e) { 드러냄('native_core.meetLateCard', e); } if (P && P.steps.length) { steps = [P.title]; warn = []; }   /* 걸음 카드가 있으면 지시문은 제목만, 경고는 걸음 칸이 보여 준다(첫밤 상견례와 같은 카드, 2026-11-03) */
    return { meetPlan: P && P.steps.length ? P : null, meetDone: ((state.meetDone || {})['L' + (state.nights || 1)] || []).slice(), phaseTitle: nightTitle(state.nights), index: cur.k + 1, total: cur.list.length,
      seatNumber: o.i + 1, name: seatLabel(o.i).name, roleName: o.c.ko, roleId: o.c.id, teamName: sideKoOf(o.c),
      instruction: steps.join(' ') || meetLateNote(), pickCount: 0, minPick: 0, targets: [], primaryTitle: SAY('ui.nextTurn'), trueAnswer: null, falseReason: null, falseCode: null,
      grimoire: null, boardPieces: null, bluffs: null, warns: [meetLateNote()].concat(warn), actions: [], allies: [], needsTargetsFirst: false, canUndoTargets: false,
      detail: meetLateNote(), stepKey: String(o.dk), resolved: false, result: null, answer: null, ansBoard: null, ansPic: null, mustShow: false, onceUsed: [], roleOptions: null, roleTitle: null, either: false,
      guessMax: 0, guessSeats: null, askDie: false, chosen: [], chosenLabels: [], supported: true, unsupportedNote: null };
  }
  /* 견습생 «능력 뽑기» 걸음(2026-12-05 햇살님 «나2» · 시안/여행자_20261205/견습생_시안_v2) — nightListOf 가 첫밤 맨 앞에 끼운 걸음(o.grant).
     뽑아 둔 능력(state.apprentice)과 슬라이더 칸을 보여 주고, «능력 주기»(night.advance)가 준다. 슬라이더·다시 뽑기는 night.apprentice */
  function apprenticeCard(cur) {
    var o = cur.o, d = state.apprentice || null, cm = CMAP(), pool = apprenticePool(o.i), pick = d && pool.filter(function (c) { return c.id === d.id; })[0] || null, evil = realEvil(o.s);
    var hint = SAY(evil ? 'dn.apprentice.poolEvil' : 'dn.apprentice.poolGood');
    return { phaseTitle: nightTitle(state.nights), index: cur.k + 1, total: cur.list.length,
      seatNumber: o.i + 1, name: seatLabel(o.i).name, roleName: o.c.ko, roleId: o.c.id, teamName: sideKoOf(o.c),
      instruction: SAY('dn.apprentice') + ' ' + hint, pickCount: 0, minPick: 0, targets: [], primaryTitle: SAY('dn.apprentice.give'), trueAnswer: null, falseReason: null, falseCode: null,
      grimoire: null, boardPieces: null, bluffs: null, warns: pool.length ? [] : [SAY('dn.apprentice.none')], actions: [], allies: [], needsTargetsFirst: false, canUndoTargets: false,
      detail: o.c.ab || '', stepKey: String(o.dk), resolved: false, result: null, answer: null, ansBoard: null, ansPic: null, mustShow: false, onceUsed: [], roleOptions: null, roleTitle: null, either: false,
      guessMax: 0, guessSeats: null, askDie: false, chosen: [], chosenLabels: [], supported: true, unsupportedNote: null,
      apprentice: { level: (d && d.lv) || 3, roleId: pick ? pick.id : null, roleName: pick ? pick.ko : null, left: SAY('dn.apprentice.left'), right: SAY('dn.apprentice.right'), reroll: SAY('dn.apprentice.reroll') } };
  }
  /* 조용히 알려 주기(2026-12-23 기본판 2·2.5단계) — 그 사람만 깨워 보여 줄 것 하나. 고를 것은 없고 보여 줘야 넘어간다(폭로자 뒤 악마의 고르기만 단추).
     밤 맨 앞: 유품 정리인의 새 캐릭터 · 맑은샘지기에게 악마 캐릭터 / 밤 맨 끝: 강골 광부가 맞은 쪽 · 거울이 깨짐 · 서신 대필가가 고른 사람의 답 */
  function tellBody(T, i, c) {
    var cm = CMAP(), n = state.nights || 1, sideOf = function (x) { return ((FIXED.TEAM || {})[x.team] || {}).side || null; }, code = function (o, lk, lv) { return Object.assign({ type: 'tell', value: Object.assign({ k: T.k, d: null, char: null }, o) }, lk ? { lk: lk, lv: lv || {} } : {}); };   // lk·lv — 답 글의 말 팩 열쇠: 기록을 다른 말로 켜도 그 말로 다시 만든다(recAns)
    var lie = function (real, fake) { var why = pickFalsified(i); return why.length ? Object.assign(fake, { trueAnswer: real.answer, trueCode: real.ansCode || null, falseReason: why.join('·'), falseCode: fxCodes(i) }) : real; };
    if (T.k === 'heir') { var sc = seatActChar(i) || c; return { instruction: SAY('nc.tell.heir'), answer: SAY('nc.ans.heir', { r: sc.id }), ansBoard: { seats: [i], roles: [sc.ko], head: '', side: sideOf(sc) }, ansCode: code({ char: sc.id }, 'nc.ans.heir', { r: sc.id }) }; }
    if (T.k === 'hold') { var dir = function (d) { return { instruction: SAY('nc.tell.hold'), answer: SAY(d === 'cw' ? 'nc.ans.hold.cw' : 'nc.ans.hold.ccw'), ansPic: { kind: 'dir', v: d, about: [] }, ansCode: code({ d: d }, d === 'cw' ? 'nc.ans.hold.cw' : 'nc.ans.hold.ccw') }; }; return lie(dir(T.d), dir(T.d === 'cw' ? 'ccw' : 'cw')); }   // 광부가 그사이 취했으면 반대쪽
    if (T.k === 'mirror') return { instruction: SAY('nc.tell.mirror'), answer: SAY('nc.ans.mirror'), ansCode: code({}, 'nc.ans.mirror') };
    if (T.k === 'spring') { var demon = function (id) { return { instruction: SAY('nc.tell.spring'), answer: id ? SAY('nc.ans.spring', { r: id }) : SAY('nc.ans.none'), ansBoard: id ? { seats: [], roles: [cm[id].ko], head: '', side: 'evil' } : null, ansCode: id ? code({ char: id }, 'nc.ans.spring', { r: id }) : code({ char: id }, 'nc.ans.none') }; };
      var ds = state.seats.filter(isDemonSeat)[0], real = ds ? ds.char : null; return lie(demon(real), demon(liePick('springFake', i, CHARS().filter(function (x) { return x.team === 'demon' && x.id !== real; }).map(function (x) { return x.id; })))); }
    if (T.k === 'copy') { var evs = ((state.log && state.log.events) || []).filter(function (e) { return evType(e) === 'info_shown' && !e.cancel && e.n === n && e.phase !== 'day' && !e.종류 && e.답 != null && e.누구 !== i + 1; }), of = function (k) { return evs.filter(function (e) { return e.누구 === k + 1; }).pop() || null; };
      var show = function (e) { if (!e) return { instruction: SAY('nc.tell.copy', { p: seatText(T.t) }), answer: SAY('nc.ans.none'), ansCode: code({}, 'nc.ans.none') }; var w = e.누구 - 1, R = fxRule(seatActChar(w)) || {}, at = /\|role\b/.test(R.act || '') || (e.코드 || {}).type === 'tell' ? [] : ((state.picks || {})[n] || {})[w] || [], k = e.코드 || {}, hd = k.value && k.value.hk ? HEAD(k.value.hk, k.value.hv) : '';
        return { instruction: SAY('nc.tell.copy', { p: seatText(T.t) }), answer: copyText(at, e), ansBoard: (e.자리 || []).length || (e.직업들 || []).length ? { seats: (e.자리 || []).map(function (x) { return x - 1; }), roles: e.직업들 || [], head: hd && at.length && !at.some(function (x) { return (e.자리 || []).indexOf(x + 1) >= 0; }) ? SAY('nc.ans.copy', { s: at, a: hd }) : hd, side: e.편 || null } : null,
          ansPic: k.type === 'ox' || k.type === 'num' || k.type === 'team' || k.type === 'dir' ? { kind: k.type, v: k.value, about: at } : null, ansCode: code({ seat: w, at: at, src: e.코드 || null }) }; };
      var mine = of(T.t), others = evs.filter(function (e) { return e.누구 !== T.t + 1 && (!mine || copyText([], e) !== copyText([], mine)); }).map(function (e) { return e.누구 - 1; }).filter(function (x, k, a) { return a.indexOf(x) === k; });
      var lieAt = pickFalsified(i).length ? liePick('copyFake', i, others) : null; return lie(show(mine), show(lieAt === null ? null : of(lieAt))); }   // 취했으면 다른 사람이 받은 답 하나, 없으면 «없음»
    if (T.k === 'phrase') { var ph = (state.phrase || {}).k; return { instruction: SAY('nc.tell.phrase'), answer: ph ? '«' + SAY(ph) + '»' : null, ansCode: code({ phrase: ph }), actions: actItems([ACT('phraseRoll()', 'bt.phraseRoll')]) }; }
    if (T.k === 'nextdoor') { var nd = state.nextdoor || { side: 1 }, far = ringFrom(T.t, nd.side === 1 ? -1 : 1)[0], fc = far === undefined ? null : state.seats[far].char; return { instruction: SAY('nc.tell.nextdoor'), answer: fc ? SAY('lb.pair', { s: [far], r: fc }) : SAY('nc.ans.none'), ansBoard: fc ? { seats: [far], roles: [cm[fc].ko], head: '', side: sideOf(cm[fc]) } : null, ansCode: fc ? code({ seat: far, char: fc }, 'lb.pair', { s: [far], r: fc }) : code({ seat: far, char: fc }, 'nc.ans.none') }; }
    if (T.k === 'newRole') { var nc = cm[state.seats[i].char]; return { instruction: SAY('nc.tell.heir'), answer: SAY('nc.ans.heir', { r: nc.id }), ansBoard: { seats: [i], roles: [nc.ko], head: '', side: sideOf(nc) }, ansCode: code({ char: nc.id }, 'nc.ans.heir', { r: nc.id }) }; }
    if (T.k === 'turned') { var me = cm[state.seats[i].char], ev = evilRoster().filter(function (o) { return o.i !== i && !(state.steal && state.steal.t === o.i); }).sort(function (a, b) { return (isDemonSeat(b.s) ? 1 : 0) - (isDemonSeat(a.s) ? 1 : 0); }), pv = { seats: ev.map(function (o) { return o.i; }), chars: ev.map(function (o) { return o.s.char; }) }, own = !POL(me, 'seance'); return { instruction: SAY('nc.tell.turned'), answer: turnedText(me.id, own, pv), ansBoard: { seats: pv.seats, roles: (own ? [me.ko] : []).concat(pv.chars.map(function (r) { return cm[r].ko; })), tags: (own ? [''] : []).concat(pv.seats.map(seatTag)), head: SAY('nc.head.turned'), side: 'evil' }, ansCode: code({ char: me.id, own: own, seats: pv.seats, chars: pv.chars }) }; }
    var x = state.expose; return { instruction: SAY('nc.tell.expose', { p: seatText(x.i), r: x.role }), mustShow: false, actNow: true, actions: actItems(exposeRoles().map(function (id) { return Object.assign(ACT("exposePick('" + id + "')", 'bt.role', { r: id }), { on: id === x.role }); })) };
  }
  /* 거짓을 하나 골라 그 밤 안에서는 그대로 — 카드는 명령 안에서 먼저 한 번 그려져 여기 적히고, 조회는 읽기만 한다 */
  function liePick(key, i, list) { var k = key + (state.nights || 1), m = fixedGet(k, i); if (m && list.indexOf(m.value) >= 0) return m.value; if (!list.length) return null; var v = list[Math.floor(rand('창구.알림거짓') * list.length)]; remember(k, i, { type: 'tell', value: v }); return v; }
  function tellCard(cur) {
    var o = cur.o, i = o.i, c = CMAP()[state.seats[i].char];
    return Object.assign({ phaseTitle: nightTitle(state.nights), index: cur.k + 1, total: cur.list.length,
      seatNumber: i + 1, name: seatLabel(i).name, roleName: c.ko, roleId: c.id, teamName: sideKoOf(c), pickCount: 0, minPick: 0, targets: [], primaryTitle: SAY('ui.nextTurn'),
      answer: null, trueAnswer: null, falseReason: null, falseCode: null, ansBoard: null, ansPic: null, ansCode: null, mustShow: true,
      grimoire: null, boardPieces: null, bluffs: null, warns: [], actions: [], allies: [], needsTargetsFirst: false, canUndoTargets: false,
      detail: c.ab || '', stepKey: String(o.dk), resolved: false, result: null, onceUsed: [], roleOptions: null, roleTitle: null, either: false,
      guessMax: 0, guessSeats: null, askDie: false, chosen: [], chosenLabels: [], supported: true, unsupportedNote: null }, tellBody(o.tell, i, c));
  }
  /* 3단계(2026-12-23) — 카드 단추로 쓰는 직업: 저울 상인(어느 쪽) · 고리대금업자(지금 쓰기) · 극단장(오늘 쓸 것) · 엿보는 이웃(쪽 바꾸기) · 심령 조사관(한 명 더) */
  function stage3Acts(i, c) { var n = state.nights || 1, sc = state.seance;
    if (POL(c, 'recipe=scale')) return ['l', 'r'].map(function (x) { var H = scaleHalf(i, x), a = x === 'l' ? H[0] : H[H.length - 1], b = x === 'l' ? H[H.length - 1] : H[0]; return ACT("scalePick('" + x + "')", x === 'l' ? 'bt.scaleL' : 'bt.scaleR', { a: [a], b: [b] }, state.scale === x); });   // 어느 자리가 왼쪽·오른쪽인지 단추에(시계 방향으로 a 부터 b 까지)
    if (POL(c, 'recipe=lender')) return usedUp(i) ? [] : [ACT('lenderUse(' + i + ')', 'bt.useNow')];
    if (POL(c, 'troupe')) return myFirstNight(i) ? [] : troupeLeft().map(function (id) { return ACT("troupePick('" + id + "')", 'bt.role', { r: id }, troupeNow(i) === id); });
    if (POL(c, 'nextdoor')) return [ACT('nextdoorFlip()', 'bt.nextdoorFlip')];
    if (POL(c, 'seance') && sc && sc.i === i && sc.n === n && !sc.evil && sc.seen.length === 1 && pickGet(i).length) return [ACT('seanceMore(' + i + ')', 'bt.seanceMore')];
    return []; }
  /* 고르기 전에는 못 넘어간다 — 저울 상인(볼 쪽) · 극단장(오늘 쓸 것) */
  function stage3Must(i, c) { return POL(c, 'recipe=scale') ? !state.scale : POL(c, 'troupe') ? !myFirstNight(i) && !troupeNow(i) : false; }
  /* 쓸지 말지는 그 사람이 정한다 — 고리대금업자(지금 쓰기) · 심령 조사관(한 명 더). 단추를 접지 않고 보이기만 한다 */
  function stage3Open(i, c) { return POL(c, 'recipe=lender') ? !usedUp(i) : POL(c, 'seance') ? !!stage3Acts(i, c).length : false; }
  function stage3Say(i, c, resolved) { return POL(c, 'recipe=scale') && !state.scale ? SAY('dn.scale') : POL(c, 'recipe=lender') && !usedUp(i) ? SAY('dn.lender') : POL(c, 'troupe') && !myFirstNight(i) ? SAY(troupeNow(i) ? 'dn.troupe.done' : 'dn.troupe') : POL(c, 'pickAny') && !resolved ? SAY('dn.pickAny') : POL(c, 'seance') ? SAY(!resolved ? 'dn.seance' : stage3Open(i, c) ? 'dn.seance.more' : 'dn.checkResult') : POL(c, 'pickpocket') && !resolved ? SAY('dn.pickpocket') : POL(c, 'cureTell') && !resolved ? SAY('dn.cureTell') : POL(c, 'restoreOnce') && !resolved ? SAY('dn.restore') : null; }
  function nightCardRaw() {
    var cur = current(); if (!cur) return null;
    if (cur.o.meet) return meetLateCard(cur);
    if (cur.o.tell) return tellCard(cur);
    if (cur.o.grant) return apprenticeCard(cur);
    var o = cur.o, c = o.c, s = o.s || {}, owner = o.i, a = actOf(c), R = a.R;
    var F = filtersFor(owner);   // 이 사람에게 지금 켜진 필터 — 카드 하나에 한 번만(2026-11-03 시점 장부 3)
    var usable = R.pick > 0 && pickUsableNow(R) && R.act !== 'auto' && !(POL(c, 'noFirstKill') && (state.nights || 1) === 1);
    var lunFirst = !!(o.fake && c.team === 'demon' && (state.nights || 1) === 1 && meetFakeDemon(o.real));   // 신들린이(광인) 첫밤 가짜 흉수 카드 — 가짜 하수인·블러프를 «답»으로 보여 준다 (2026-10-26 햇살님 6-18 A)
    var cap = usable ? pickCapNow(c, R, owner) : 0, minPick = usable ? ((POL(c, 'swallow') && cap === 3) ? 3 : (a.kind === 'kill' || a.kind === 'record') ? 1 : a.kind === 'guesses' ? 0 : POL(c, 'pickAny') ? 1 : cap) : 0;   // pickAny — 인구 조사관은 한 명부터 원하는 만큼   // 조건부 살해(험담꾼·곡귀)도 1 — 조건이 안 맞으면 «고르지 않고 넘김»(skip). 0으로 두면 빈 확정이 기록 없이 남는다
    var supported = !usable || !!SUPPORTED[a.kind];
    var roleMode = a.opt === 'role';
    var missKey = (state.nights || 1) + '|' + owner, miss = (state.roleMiss || {})[missKey];   // 판에 없는 직업을 고른 기록
    var resolved = usable && (pickGet(owner).length > 0 || !!miss);
    var targets = [];
    if (usable && roleMode) {   // 직업 칸으로 고른다(술도가·처사·명두·달걀귀신) — 같은 직업의 첫 좌석이 대상(웹 pickPanel 과 같음)
      var seen = {}; pickCands(c, owner).forEach(function (x) { if (!pickDis(x, R) && !(x.s.dead && POL(c, 'ojoRandom')) && seen[x.s.char] === undefined) seen[x.s.char] = x.i; });   // 나자리스 — 죽은 사람의 캐릭터도 «판에 없는 것»처럼 다른 한 명이 죽는다
      if (POL(c, 'pickRoles')) Object.keys(seen).forEach(function (id) { targets.push({ id: 'role-' + id, index: seen[id], number: 0, name: CMAP()[id].ko, disabledReason: null }); });   // 명두(픽시)는 진행자가 판에 있는 직업을 보여 준다
      else {   // 대신·처사·달걀귀신 — 원작처럼 모드 전체에서 고른다(판에 있는지 드러나지 않게). 판에 없으면 좌석 번호 대신 음수(헛방) — 2026-09-29 햇살님
        var phil = POL(c, 'gainRole');
        CHARS().filter(function (x) { return x.team !== 'host' && x.team !== 'fabled' && (!(phil || a.kind === 'info') || x.team === 'town' || x.team === 'outsider') && !((a.kind === 'info' || POL(c, 'ojoRandom')) && x.id === c.id); })   /* 나자리스는 자기를 못 고른다 — 다른 악마와 같게(고르면 «판에 없는 것»으로 보고 딴 사람이 죽던 것) */
          .forEach(function (x, k) { targets.push({ id: 'role-' + x.id, index: seen[x.id] !== undefined ? seen[x.id] : -(k + 1), number: 0, name: x.ko, disabledReason: null }); });
      }
    } else if (usable && a.kind !== 'guesses') {
      /* 연속 지정 불가 — 어젯밤 고른 사람은 처음부터 못 고르게(모든 계열, 2026-11-05 햇살님 «처음부터 고르지 못하게»). 전엔 오리지널 마피아만 막고 나머지는 경고만 */
      var repSeats = R.noRepeat ? lastPicks(owner, c) : [];
      /* 조직의 모의 — 대표만 빠지고 다른 조직원은 후보에 남던 것(빈틈 2026-11-26). 같은 조직의 산 사람은 모두 뺀다 */
      var mates = o.group ? (o.seats || []).filter(function (m) { return m.s && !m.s.dead; }).map(function (m) { return m.i; }) : [];
      targets = pickCands(c, owner).filter(function (x) { return mates.indexOf(x.i) < 0; }).map(function (x) {
        return { id: seatKey(x.s, x.i), index: x.i, number: x.i + 1, name: seatLabel(x.i).name,
          disabledReason: x.imm ? SAY('nc.dis.immune') : pickDis(x, R) ? (R.dead === 'dead' ? SAY('nc.dis.alive') : SAY('nc.dis.dead')) : repSeats.indexOf(x.i) >= 0 ? SAY('nc.dis.repeat') : null };   // 창귀 면역(결정 16)
      });
    }
    /* 대상 말고 더 물을 것 — 직업(맞히기·둔갑·행세), 본인/대상(주모), 여러 추측(남사당), 생사 답(저승사자) */
    var roleOptions = null, roleTitle = null;
    if (usable && (a.kind === 'guess' || a.kind === 'guesses' || a.kind === 'transform' || a.kind === 'madness' || a.kind === 'gamble' || a.kind === 'transformif')) {
      var inPlay = {}; state.seats.forEach(function (x) { if (x.char) inPlay[x.char] = 1; });
      var guessy = a.kind === 'guess' || a.kind === 'guesses' || a.kind === 'gamble';
      roleOptions = CHARS().filter(function (x) { return x.team !== 'host' && (guessy ? true : a.kind === 'transform' ? (x.team !== 'fabled' && x.team !== 'traveler' && !inPlay[x.id]) : a.kind === 'transformif' ? (x.team === 'town' && !inPlay[x.id]) : (x.team === 'town' || x.team === 'outsider')); })
        .map(function (x) { return { id: x.id, ko: x.ko }; });
      roleTitle = SAY(guessy ? 'nc.rt.guess' : a.kind === 'transform' ? 'nc.rt.transform' : a.kind === 'transformif' ? 'nc.rt.transformif' : 'nc.rt.madness');
    }
    var seatsAlive = a.kind === 'guesses' ? pickCands(c, owner).filter(function (x) { return R.dead === 'any' || !x.s.dead || diedTonight(x.s); })   /* 범죄학자(dead any)는 죽은 사람도(2026-11-20) */.map(function (x) { return { index: x.i, number: x.i + 1, name: seatLabel(x.i).name }; }) : null;
    var enabledN = targets.filter(function (t) { return !t.disabledReason; }).length;
    var short = usable && !resolved && a.kind !== 'guesses' && enabledN < minPick;   // 고를 대상이 모자람 — «선택 안 함»과 다르다(01 G01). 웹처럼 넘길 수 있게
    var missId = miss && CMAP()[miss] ? miss : '';
    var missNote = !miss ? null : POL(c, 'ojoRandom') && !ojoMiss(owner) ? prText({ k: 'pk.void', v: { w: whyCodes(owner) } }) : SAY(POL(c, 'ojoRandom') ? 'nc.miss.ojo' : a.kind === 'kill' ? 'nc.miss.kill' : POL(c, 'gainRole') ? 'nc.miss.take' : 'nc.miss.none', { r: missId });   // 조회는 상태를 안 바꾼다 — 문구만 계산
    var result = missNote ? missNote : (wz.pickRes && wz.pickRes.owner === owner) ? (wz.pickRes.prk ? prText(wz.pickRes.prk) : (드러냄('native_core.pickRes', new Error('코드(prk) 없는 결과')), null)) :   /* 결과는 코드(prk)로만 — 웹 HTML 을 긁지 않는다. 코드가 빠진 결과는 드러낸다(2026-11-05) */ (resolved ? SAY('nc.done') : null);   // 아이폰의 직접 답 도구 이름으로
    /* 정보 능력의 답 — 웹은 «답 보여주기» 화면으로 넘긴다. 앱의 공개 화면이 생기기 전까지 진행자에게 글로 보여준다.
       거짓을 줘야 하는 상태(중독·취함…)면 적지 않는다 — pickShowInfo 가 이미 경고를 결과로 남긴다 */
    var answer = null, trueAnswer = null, trueCode = null, falseReason = null, ansBoard = null, ansPic = null, ansCode = null, ambigSrc = null;   // ambigSrc — 오인 직업(은둔자·스파이…)이 껴서 답에 재량이 있는지(폴리싱 9번)   // ansCode — 답의 코드(종류·값·머리말 코드), 기록에 글과 같이 남는다(두 벌, 2026-11-04)
    /* 답 그림(2026-10-26 햇살님 «글자 말고 픽토그램» · 시안/밤정보_픽토그램_20261026 다 안) — 자리판 가운데에 그릴 답 값만: 꼴(ox·num·team·dir·none)·값·물어본 자리.
       열쇠라 번역하지 않는다(그릴 때 기호로). 직업·편은 담지 않는다 — 답 그 자체(선/악 답의 값)만 */
    /* 답 코드 — 글(label·head 글)을 뺀 종류·값. 직업은 열쇠, 머리말은 hk·hv. 언어와 상관없이 기록·판정에 쓴다(7단계 답 기록 코드화) */
    function codeOf(o) {
      if (!o) return null; var v = o.value;
      if (v && typeof v === 'object' && !Array.isArray(v)) { v = Object.assign({}, v); delete v.head; }
      var r = { type: o.type, value: v === undefined ? null : v }; if (o.lk) { r.lk = o.lk; if (o.lv !== undefined) r.lv = o.lv; } return r;   // 이름표 코드(lk·lv)도 기록에(2026-11-04)
    }
    function picOf(o, t) {
      if (!o) return null; var ab = ((t && t.length ? t : o.about) || []).filter(function (i) { return typeof i === 'number'; });   // about — 고르지 않는 답이 가리키는 자리(저울 상인의 절반)
      if (o.type === 'ox') return { kind: 'ox', v: !!o.value, about: ab };
      if (o.type === 'num') return typeof o.value === 'number' ? { kind: 'num', v: o.value, about: ab } : null;
      if (o.type === 'team') return o.value === 'good' || o.value === 'evil' ? { kind: 'team', v: o.value, about: ab } : null;
      if (o.type === 'dir') return { kind: 'dir', v: o.value === 'cw' || o.value === 'ccw' ? o.value : null, about: [] };   // null = 양쪽 같은 거리(↔)
      if (o.type === 'none') return o.lk === 'lb.noInfo' ? null : { kind: 'none', about: [] };   // 제빵사는 기호 말고 «정보 없음» 글자로(12/21 햇살님 «없음 보다 정보 없음 이런류가 좋겠어»)
      return null;
    }
    /* 답 자리표 — 자리·직업을 가리키는 답(두 사람 중 하나가 이 직업·이 사람은 이 직업·흉수는 이 사람…)은 자리표+직업 그림으로 보인다(2026-09-29 햇살님).
       seats 는 보여 줄 자리(나머지는 빈 동그라미), roles 는 가운데 직업 이름 */
    /* 머리말이 악을 가리키나 — 코드(hk) 갈래, 코드 없는 옛 값만 글자. 두 벌 동안 어긋나면 드러냄(2026-11-04 답 기록 코드화) */
    var HK_EVIL = { 'hd.oneEvil': 1, 'hd.oneOfTwoDemon': 1, 'hd.oneOfTwoConv': 1, 'hd.demon': 1 };
    function headEvil(v) { var byText = /흉수|악|하수인/.test(v.head || ''); if (!v.hk) return byText;
      var byCode = !!HK_EVIL[v.hk] || (v.hk === 'hd.tier' && !!v.hv && (((FIXED.TEAM || {})[v.hv.tm] || {}).side === 'evil'));
      if (byCode !== byText && CoreText.lang === 'ko') 드러냄('native_core.headEvil', new Error('코드·글자 갈래 어긋남 ' + v.hk + ' ' + v.head)); return byCode; }
    function boardOf(o, t) {
      if (!o) return null; var v = o.value, cm = CMAP(), ko = function (id) { return cm[id] ? cm[id].ko : String(id); };
      var side = function (id) { var c = cm[id]; return c ? (((FIXED.TEAM || {})[c.team] || {}).side || null) : null; };   // 알려 준 직업의 편 — 자리 테두리 색
      if ((o.type === 'duo' || o.type === 'trio' || o.type === 'seats') && v && v.seats) return { seats: v.seats.slice(), roles: v.chars ? v.chars.map(ko) : v.char ? [ko(v.char)] : [], tags: v.chars ? v.seats.map(seatTag) : undefined, head: v.head || '', side: v.chars ? null : v.char ? side(v.char) : (o.type === 'trio' || headEvil(v) ? 'evil' : null) };   // chars — 사람과 캐릭터 짝(노신부·고리대금업자)
      if (o.type === 'seat' && typeof v === 'number') return { seats: [v], roles: [], head: o.label || '', side: /흉수|악|하수인/.test(o.label || '') ? 'evil' : null };
      if (o.type === 'char' && v) { var ab = (t && t.length) ? t.slice() : (o.about || []).slice();   // 대상을 고르지 않는 직업 답(장의사 — 처형자)은 답이 가리키는 자리를
        var dead = !(t && t.length) && ab.length > 0 && ab.every(function (i) { return state.seats[i] && state.seats[i].dead; });
        return { seats: ab, roles: [ko(v)], head: '', side: dead ? 'dead' : side(v) }; }   // 죽은 사람의 직업이면 side 'dead' — 자리 테두리를 보라로(2026-10-04 햇살님 «보라 테두리»)
      if (o.type === 'roles' && v && v.ids) return { seats: [], roles: v.ids.map(ko), head: HEAD(v.hk), side: null };   // 캐릭터 여럿(등기관·출입 관리관·극단장)
      if (o.type === 'dream' && Array.isArray(v)) return { seats: (t || []).slice(), roles: v.map(ko), head: '' };
      return null;
    }
    /* 거짓을 줘야 하는 상태(중독·취함·헛것…) — 웹 pickShowInfo 처럼 앱이 고른 그럴듯한 거짓을 답으로, 진짜 답은 진행자만 펼쳐 보게.
       반전 계열(헛것·만물 거짓)의 예/아니오·선악은 반대 답이 곧 정답. 거짓은 fakeFromAns 가 판 안에 한 번 정해 두고(state.fixed) 다시 물어도 같다 */
    function falsify(a0, t) {
      var why = F.거짓; if (!why.length || !a0) return false;
      var fk = null;
      if ((a0.type === 'ox' || a0.type === 'team') && falseIsInvert(owner)) fk = { type: a0.type, value: a0.type === 'ox' ? !a0.value : (a0.value === 'good' ? 'evil' : 'good') };
      else fk = fakeFromAns(a0, c, owner, t);
      falseReason = why.join('·'); trueAnswer = uiAnsText(a0) || a0.label || null; trueCode = codeOf(a0);   // 진짜 답도 글과 코드 두 벌 — 과정의 «거짓 — 진짜: …»를 그 말로 다시 만든다(2026-12-23)
      answer = fk ? (uiAnsText(fk) || fk.label || null) : null; ansBoard = boardOf(fk, t); ansPic = picOf(fk, a.opt === 'role' ? [] : t); ansCode = codeOf(fk); return true;
    }
    if (resolved && (a.kind === 'info' || a.kind === 'guess')) { var pg = wz.pickGuess; try { var t0 = pickGet(owner); if (a.kind === 'guess') wz.pickGuess = guessOf()[(state.nights || 1) + '|' + owner] || null;   // 투전꾼 — 짚은 직업(확정 때 적어 둔 것)으로 답을 다시 계산
      var an = targetAns(c, owner, t0); ambigSrc = an; if (!falsify(an, t0) && !F.거짓.length && an) { answer = uiAnsText(an) || null; ansBoard = boardOf(an, t0); ansPic = picOf(an, a.opt === 'role' ? [] : t0); ansCode = codeOf(an); } } catch (e) { 드러냄('native_core.nightCardRaw', e); } wz.pickGuess = pg; }
    /* 3단계(2026-12-23) — 주치의는 걸려 있었나(예·아니오), 심령 조사관은 본 사람들의 캐릭터. 취했으면 주치의는 거꾸로, 심령 조사관은 지목할 때 이미 거짓 캐릭터를 뽑았다 */
    if (resolved && a.kind === 'cure' && POL(c, 'cureTell') && state.cured && state.cured.i === owner && state.cured.n === (state.nights || 1)) { if (state.cured.why) { F.코드 = state.cured.fx; F.거짓 = F.코드 ? whyTexts(F.코드) : state.cured.why; } var cu = Object.assign({ type: 'ox', value: state.cured.sick, ambig: [] }, ansLb({ type: 'ox', value: state.cured.sick })), ct0 = pickGet(owner); if (!falsify(cu, ct0)) { answer = uiAnsText(cu); ansPic = picOf(cu, ct0); ansCode = codeOf(cu); } }
    if (resolved && a.kind === 'seance' && state.seance && state.seance.i === owner && state.seance.n === (state.nights || 1)) { var sv = state.seance.seen, sa = pairsAns(sv.map(function (x) { return x.t; }), sv.map(function (x) { return x.r; }), 'hd.seance'); answer = uiAnsText(sa); ansBoard = boardOf(sa, []); ansCode = codeOf(sa); if (F.거짓.length) { falseReason = F.거짓.join('·'); trueAnswer = sv.map(function (x) { return SAY('lb.pair', { s: [x.t], r: state.seats[x.t].char }); }).join(' · '); } }
    /* 참가자에게 보여줄 답 — 웹이 답 화면으로 넘기던 능력들(딱따기꾼 알림·남사당 적중 수·구미호 행세 직업) */
    if (resolved && !answer && !falseReason) { try {
      if (a.kind === 'reveal') { answer = SAY('nc.ans.reveal', { p: seatText(owner), r: c.id }); ansCode = { type: 'reveal', value: { seats: [owner], char: c.id } }; ansBoard = { seats: [owner], roles: [c.ko], head: '', side: ((FIXED.TEAM || {})[c.team] || {}).side || null }; }
      else if (a.kind === 'token' && POL(c, 'curseVessel')) { answer = SAY('nc.ans.curse'); ansCode = { type: 'curse', value: { seats: pickGet(owner) } }; }   /* 저주 넘기기 — 받은 사람을 깨워 보여 줄 카드(2026-11-20) */
      else if (a.kind === 'guesses' && F.거짓.length) { answer = SAY('nc.ans.giveFalse', { why: F.거짓 }); ansCode = { type: 'giveFalse', value: { why: F.거짓.slice() } }; }   /* 취함·중독·만물 거짓이면 맞은 수 대신 «거짓 답»(진행자가 숫자를 고름) — 2026-11-20 설계 검증에서 추측이 늘 진짜 수를 주던 것, 남사당·저글러·범죄학자 모두(햇살님 «같이 바꿈») */
      else if (a.kind === 'guesses') { var G = (state.guesses || {})[owner] || []; answer = SAY('nc.ans.correct', { n: G.filter(function (g) { return state.seats[g.seat] && state.seats[g.seat].char === g.char; }).length }); ansCode = { type: 'guesses', value: { right: G.filter(function (g) { return state.seats[g.seat] && state.seats[g.seat].char === g.char; }).length, of: G.length } }; ansPic = { kind: 'num', v: G.filter(function (g) { return state.seats[g.seat] && state.seats[g.seat].char === g.char; }).length, of: G.length, about: [] }; }
      else if (a.kind === 'madness') { var mt = pickGet(owner)[0], ma = (state.madAs || {})[mt]; if (ma && CMAP()[ma.role]) { answer = SAY('nc.ans.madness', { r: ma.role }); ansCode = { type: 'madness', value: { seats: [mt], char: ma.role } }; ansBoard = { seats: [mt], roles: [CMAP()[ma.role].ko], head: SAY('nc.head.madness'), side: ((FIXED.TEAM || {})[CMAP()[ma.role].team] || {}).side || null }; } }
    } catch (e) { 드러냄('native_core.nightCardRaw', e); } }
    if (!usable && R.act === 'auto' || !R.pick) {   // 자동 정보(스님·유모…) — 앱이 계산한 답. 대상을 안 고르는 정보 직업(요리사·공감능력자·장의사 = 아낙·삽살개 주인·이방)은 규칙 데이터 act 가 비어 있어도 autoAns 가 답을 낸다 — 2026-09-30 엔진 P1 지원표에서 카드에 숫자가 안 실리던 것 발견. 답이 없는 직업(스파이·주홍여인…)은 autoAns 가 null 이라 그대로 빈 칸
      try { var fw0 = F.거짓, fxSide = fw0.length > 0 && POL(c, 'markInfo');   // 좌석에 표식을 붙이는 자동 정보(포교 '표적'·유모 '아이')는 거짓 상황에서 autoAns 를 부르지 않는다 — 웹 ansBar 와 같은 갈래(반증 1-1, 전수 점검 2026-10-26)
        if (fxSide) { var fa = fakeAns(c, owner); falseReason = fw0.join('·'); trueAnswer = null; answer = fa ? (uiAnsText(fa) || fa.label || null) : null; ansBoard = boardOf(fa, []); ansPic = picOf(fa, []); ansCode = codeOf(fa); }
        var au = fxSide ? null : autoAns(c, owner); ambigSrc = au; if (!fxSide && !falsify(au, [])) { if (F.거짓.length && (au || R.act === 'auto')) { answer = SAY('nc.ans.giveFalse', { why: F.거짓 }); ansCode = { type: 'giveFalse', value: { why: F.거짓.slice() } }; } else if (au) { answer = uiAnsText(au) || au.label || null; ansBoard = boardOf(au, []); ansPic = picOf(au, []); ansCode = codeOf(au); } } } catch (e) { 드러냄('native_core.nightCardRaw', e); }
    }
    /* 판을 보는 직업(세작·스파이·호방·과부)이 취했거나 중독됐으면 거짓 판(spyFakeBoard, 2026-10-01 스파이_취함_고찰 v2) — 진행자 좌석판은 늘 진짜 */
    var seesBoard = POL(o.real || c, 'seesGrimoire'), spyFake = null;
    if (seesBoard && !short) { var sw = F.거짓; if (sw.length) { try { spyFake = spyFakeBoard(owner); } catch (e) { 드러냄('native_core.nightCardRaw', e); spyFake = null; } if (spyFake && !falseReason) falseReason = sw.join('·'); } }
    /* 신들린이 첫밤 — 선한 사람 중 하수인 수만큼을 «하수인»으로, 블러프를 가운데에. 진짜 하수인은 어디에도 없다. 자리표(ansBoard)로 보여 주고 보여 주기 전엔 재우기를 잠근다(mustShow) */
    if (lunFirst) { try { var lf = lunaticFakeMinions(owner) || [], lb = bluffKos();
      answer = lunaticText(lf, lb);
      ansBoard = { seats: lf, roles: lb, head: TKO('minion'), side: 'evil' }; ansCode = { type: 'lunatic', value: { seats: lf, roles: lb } }; } catch (e) { 드러냄('native_core.nightCardRaw', e); } }
    /* 두억시니(군단) — 살해는 두억시니 모두가 함께 고른다. 1번 좌석 카드처럼 한 사람만 깨우던 것(빈틈 2026-11-26) — 조직의 모의와 같은 깨우기 칸으로 */
    var grpCard = o.group ? groupWake(o) : (POL(c, 'legion') && a.kind === 'kill') ? groupWake({ seats: state.seats.map(function (x, i) { return { s: x, i: i }; }).filter(function (m) { return m.s.char && CMAP()[m.s.char] && POL(CMAP()[m.s.char], 'legion'); }) }, c.ko) : null;
    return { phaseTitle: nightTitle(state.nights), index: cur.k + 1, total: cur.list.length,
      seatNumber: owner + 1, name: seatLabel(owner).name, roleName: c.ko, roleId: c.id, teamName: o.group ? groupSideKo(o) : sideKoOf(c),
      group: grpCard,   /* 조직의 모의(오리지널 마피아) — 깨울 조직원 전부와 할 말(2026-11-25 햇살님 «마피아 하나가 지목해서 죽이는 거처럼 진행되어서 … 누구누구 깨워서 죽일 사람 고르는지») */
      instruction: grpCard && !short && usable && !resolved ? SAY(grpCard.who.length > 1 ? 'nc.groupPick' : 'nc.groupPick1') : lunFirst ? lunaticFirstNote(owner) : short ? SAY('nc.short') : (usable && POL(c, 'condKill')) ? SAY(resolved ? 'dn.condKill.done' : 'dn.condKill') : stage3Say(owner, c, resolved) || doNow(a, cap, usable, resolved), pickCount: cap,   /* 험담꾼·이야기꾼 — 깨우지 않고 진행자가 고른다(2026-12-05 햇살님 «깨울 필요가 없어 진행자가 고르는 건데») */ minPick: minPick, targets: targets,
      primaryTitle: SAY(short ? 'nc.btn.next' : usable && !resolved ? 'nc.btn.confirm' : (usable && !POL(c, 'condKill') ? 'nc.btn.deliver' : 'nc.btn.next')),
      trueAnswer: trueAnswer, trueCode: trueCode, falseReason: falseReason, falseCode: falseReason ? F.코드 || fxCodes(owner) : null,
      ambigNote: !falseReason && ambigSrc && ambigHasMisid(ambigSrc.ambig) ? prText([{ k: 'pk.ambig', app: 'pk.ambigApp', v: { a: ambigSrc.ambig } }]).replace(/^[—\s]+/, '') : ambigSrc && (ambigSrc.odd || []).length ? SAY('nc.odd', { l: ambigSrc.odd.map(function (i) { return pickLabel(i) + '(' + CoreText.word(CMAP()[state.seats[i].char].ko) + ')'; }).join(', ') }) : null,   // 진행자만 — 왜 이 답이 다를 수 있는지(웹 favorNote 와 같은 글, 2026-11-11 폴리싱 9번)   // falseCode — 거짓 효과 코드(까닭 글과 두 벌, 2026-11-04 구조 개선 4)
      /* 세작·스파이·호방·과부 — 판 전체(모든 좌석의 정체·상태)를 건네 보여 주는 화면(웹 ansGrimoire). 그 직업 카드에만 싣는다 */
      grimoire: seesBoard ? seatsPublic('board').filter(function (p) { return p && p.charId; }).map(function (p) { var f = spyFake && spyFake.판[p.i], fc = f && CMAP()[f.id];
        return { number: p.no, name: p.name || '', role: fc ? fc.ko : (p.ko || ''), evil: realEvil(state.seats[p.i]), dead: !!p.dead, tokens: (f ? f.tokens : (p.rem || [])).map(function (t) { return TK(String(t)); }) }; }) : null,
      boardPieces: spyFake ? spyFake.조각 : null,   // 거짓 판에 얹은 조각(종류·무게·자리·바꾼 것) — 기록·복기용
      bluffs: POL(o.real || c, 'seesGrimoire') ? bluffKos() : null,   // 판 공개 화면 가운데 블러프(2026-10-01)
      warns: (function () { var w = []; try { w = [].concat.apply([], wzCardWarnItems(o).items.map(function (x) { return [prText(x)]; })).filter(Boolean);   /* 경고는 전부 코드 → 지금 말로(prText) (2026-11-06 화면긁기: 품은 사람·지연 사망도 코드) */ } catch (e) { 드러냄('native_core.nightCardRaw', e); } if (s.dead && !wakeDeadRound(o) && !(isPostAbility(o.c) && deathAbilityOpen(owner, o.c))) { var kept = demonKeptMinion(owner); w.unshift(kept ? SAY('nc.warn.keptMinion', { r: kept.id }) : SAY('nc.warn.dead')); } return w; })(),   // 염매(비고모르티스)가 죽인 하수인은 죽어서도 능력을 부린다 (6-5)
      apprentice: (function () { var x = POL(c, 'ojoRandom') ? ojoMiss(owner) : null; return x ? { level: x.lv, roleId: null, roleName: seatText(x.t), left: SAY('dn.apprentice.left'), right: SAY('dn.apprentice.right'), reroll: SAY('dn.apprentice.reroll') } : undefined; })(),   // 나자리스 — 대신 죽을 사람(견습생과 같은 슬라이더)
      actions: (function () { try { var fr = wz.pickRes && wz.pickRes.owner === owner ? (wz.pickRes.acts || []) : [];   // «그래도 처리» — 무효·착호꾼으로 막힌 처리를 진행자 판단으로 밀고 나가기(웹 결과 줄의 단추)
        return actItems([].concat(fr, stage3Acts(owner, c), fangguJumpActs(owner), spitActs(owner), POL(c, 'recipe=lender') ? [] : wzOnceActs(o), (c.tk || []).some(function (t) { return DELAY_KILL[t]; }) ? delayedActs() : [], o.dk === 'lm' ? blHolderActs(o) : [])).filter(function (x) { return x.call; }); } catch (e) { 드러냄('native_core.actions', e); return []; } })(),   // 몸 없는 흉수(꼬마 괴물·업귀) — 하수인이 정한 «품은 사람» 옮기기
      allies: usable ? knownAllies(owner) : [],
      noWake: POL(c, 'condKill') ? SAY('nc.noWake') : undefined,
      actNow: subTokPending(owner) || mayorPending(owner) || stage3Must(owner, c) || undefined, actOpen: stage3Open(owner, c) || undefined,   /* 지금 꼭 눌러야 하는 단추가 있다(여관주인 «누가 취하나») — 화면은 접지 않고 바로 보인다(2026-12-05) */   /* 깨우지 않고 진행자가 고르는 차례(험담꾼·이야기꾼) — 화면은 «깨워요» 딱지·«가리키게» 대신 이 글(2026-12-05 햇살님 «깨울 필요가 없어 진행자가 고르는 건데») */
      needsTargetsFirst: usable && !resolved && !short, canUndoTargets: !!(tgtNow() && undoTgt.dk === o.dk && undoTgt.n === (state.nights || 1)), detail: c.ab + (c.say ? '\n\n' + SAY('nc.hostSay', { t: c.say }) : ''), stepKey: String(o.dk),
      resolved: resolved, result: result, answer: answer, ansBoard: ansBoard, ansPic: answer != null ? ansPic : null, ansCode: answer != null ? ansCode : null,
      /* 꼭 뭔가 보여 줘야 하는 카드 — 보여 주기 전엔 «재우기»를 잠근다(2026-09-29 햇살님 «잘못 넘기는 일 없게») */
      mustShow: lunFirst || (!short && (answer != null || falseReason != null || (usable && ['info', 'guess', 'guesses', 'reveal', 'madness'].indexOf(a.kind) >= 0))),   // 고를 사람이 모자라 넘기는 카드는 빼고. 신들린이 첫밤은 가짜 하수인·블러프를 꼭 보여 준다
      /* 1회 능력 사용함 표식(본 능력 + 부분 능력) — 두 번 톡 눌러 되돌린다(seat.toggleToken) */
      onceUsed: (function () { var F = fxRule(c) || {}; return ['능력 사용함'].concat(F.once_sub || []).filter(function (t, x) { return x ? (s.rem || []).indexOf(t) >= 0 : !!usedOn(o); }); })(), roleOptions: roleOptions, roleTitle: roleTitle, either: a.opt === 'either' && usable,
      /* 참가자가 직접 찍고 답 보기(2026-11-03 햇살님 A안) — 대상으로 답이 정해지는 정보 직업만. 취함·중독은 판세 추천 거짓이 이미 심겨 화면이 같다 */
      selfPick: usable && !short && !!supported && !roleMode && !a.opt && (a.kind === 'info' || a.kind === 'reveal'),
      guessMax: a.kind === 'guesses' ? (R.pick || 1) : 0, guessSeats: seatsAlive, askDie: a.kind === 'askdie' && usable, chosen: resolved ? pickGet(owner).map(function (i) { return i; }) : [],
      chosenLabels: resolved ? pickGet(owner).map(seatText) : [],   // 본인에게 붙이기·추측처럼 대상 목록 밖 사람도 이름으로
      supported: !!supported, unsupportedNote: supported ? null : SAY('nc.unsupported', { k: a.kind + (a.opt ? '|' + a.opt : '') }) };
  }

  /* P03 역할 — 구성 초안은 웹과 같은 ngCounts(메모리). 인원·모드가 바뀌면 자동 구성으로 다시 시작(openNewGame 과 같은 규칙) */
  /* 구성 초안(직업 수 · 정해 둔 사람) — 메모리에만 있어, 역할을 나누기 전에 껐다 켜면 앱이 새로 뽑은 구성으로 말없이 바뀌었다. 같은 광장에서 첫밤이 시작될 때까지 남긴다(2026-12-26 — 사람 초안은 2026-10-10 부터 남는다). 켠 뒤 한 번만 읽는다 */
  var NG_KEY = 'dangsan_ng', ngRead = false;
  function ngLoad() { ngRead = true; try { var d = JSON.parse(localStorage.getItem(NG_KEY)), m = CMAP(); if (d && d.pot === potNowId() && Object.keys(d.c).every(function (id) { return id in m; })) { ngFor = d.f; ngTarget = d.t; ngCounts = d.c; ngPins = d.p; } } catch (e) { 드러냄('native_core.ngLoad', e); } }
  function ngSave() { var pot = inGame() ? null : potNowId(), t = pot && ngFor ? J({ pot: pot, f: ngFor, t: ngTarget, c: ngCounts, p: ngPins }) : null, was = localStorage.getItem(NG_KEY); if (t === was) return; if (t) localStorage.setItem(NG_KEY, t); else localStorage.removeItem(NG_KEY); }
  function ensureNg() { var n = (state.seats || []).length || 8; if (!ngRead) ngLoad(); if (typeof ngFor === 'undefined' || ngFor !== ngKey() || ngTarget !== n) { ngTarget = Math.max(5, Math.min(20, n)); ngCounts = autoCompose(ngTarget); ngFor = ngKey(); } }
  /* 지금 고른 테마 목록 — 모드가 그 목록에 있으면 state.theme, 아니면 모드의 첫 목록(2026-10-08 모드를 테마 목록으로 나눔) */
  function curShelf() { var ed = ED(), t = state.theme; return t && shelfPlayable(ed, t) ? t : modeShelves(ed).filter(function (x) { return shelfPlayable(ed, x); })[0] || ed.hub || '당산나무'; }   // 고를 수 있는 목록만(우리 이름판 «준비 중» 목록은 건너뜀, 2026-11-17)
  /* 목록 앞뒤 — 우리 기본판(stage, 단계 차례)이 맨 앞, 그다음 그 계열 본래 판, 옮겨 온 판 (2026-12-23) */
  function shelfRank(id, fam) { var m = allMods()[id] || {}; return m.stage || ((m.hub || '당산나무') === fam ? 10 : 11); }
  function roles() {
    ensureNg(); renderNewGame();
    var n = ngTarget, ed = ED(), M = allMods(), hubs = [], fam = curShelf();
    Object.keys(M).forEach(function (id) { if (id === 'compendium') return; modeShelves(M[id]).forEach(function (h) { if (SHELF_SOON.indexOf(h) < 0 && hubs.indexOf(h) < 0) hubs.push(h); }); });
    var modes = Object.keys(M).filter(function (id) { return id !== 'compendium' && shelfPlayable(M[id], fam); }).map(function (id) {
      var P = edPlayable(M[id]); var ok = !P.set || P.set.indexOf(n) >= 0;
      return { id: id, name: shelfName(M[id], fam), playable: ok, note: ok ? null : SAY('ms.cantCount', { n: n }) };
    }).sort(function (a, b) { return shelfRank(a.id, fam) - shelfRank(b.id, fam); });
    var list = CHARS().filter(function (c) { return c.team !== 'host'; }).map(function (c) {
      return { id: c.id, ko: c.ko, team: c.team, teamKo: sideKoOf(c), group: isOmMode() ? omSideKey(c) : null, count: ngCounts[c.id] || 0, many: !!ngMany(c),
        pinned: pinsResolved().filter(function (p) { return p.id === c.id; }).map(function (p) { return p.i; }) };   // 이 직업을 정해 둔 자리
    });
    var need = tvNeed(), tv = tvSeatIdx(), total = ngTotal();
    /* 모드가 받는 인원 밖이면 배정을 막는다 — 베이직(6~13)에 14명 이상을 넣으면 표가 없어 표준 편성으로 빠지며 수사관·대부를 여러 장 채웠다(2026-10-05 햇살님 «수사관이랑 대부가 3명씩») */
    var P = edPlayable(ed), out = P.set && P.set.indexOf(n) < 0 ? SAY('ms.modeRange', { min: P.min, max: P.max }) : null;
    var reason = out ? out : total !== n ? SAY('ms.countMismatch', { r: total, n: n }) : (need && tv.length !== need ? SAY('ms.pickTravelers', { n: need }) : null);
    return { family: fam, families: hubs, modeID: state.edition, modes: modes, count: n, total: total,
      setups: (ed.setups || []).map(function (su, i) { return { index: i, name: su.name, diff: su.diff || '' }; }),
      /* 승리 조건 — 웹 새 판 «승리 조건» 고르기와 같은 목록. 판정은 바꾸지 않고 «이번 판 공지»에 읽어 줄 문장 */
      win: (function () { var w = winPick(); return { mode: w.mode, text: w.text, options: WINPRESETS.map(function (x) { return { id: x.id, label: x.id === 'custom' ? SAY('ng.winCustom') : winLabel(x) }; }) }; })(),
      roles: list, guide: prText(NG_TXT.guideK),   /* 새 판 화면 글은 앱이 말 팩으로 만든 값(NG_TXT) — DOM 을 긁지 않는다(2026-11-04 구조 개선 7) */
      summary: NG_TXT.summaryK.map(function (o) { return prText([o]); }).join(' '), composeWarns: composeRuleBreaks(ngCounts, n),   /* 모드 편성 제약을 어긴 손 구성 — 구성 칸에 경고만, 배정은 막지 않는다(재판정 6-7) */ notice: NG_TXT.noticeK.length ? [{ k: 'rg.n.title', v: { n: NG_TXT.noticeK.length } }].concat(NG_TXT.noticeK).map(function (o) { return prText(o); }).join(' ') : null,
      travelerNeed: need, travelerSeats: tv, seats: (state.seats || []).map(function (x, i) { return { index: i, number: i + 1, name: seatLabel(i).name }; }),
      canAssign: !reason, disabledReason: reason, seatShuffle: !!state.seatShuffle, newSeats: !!state.newSeats };   // 자리 섞기(켜면 직업 먼저 나누고 사람을 앉힘) · 새 자리 시트 열림(2026-10-01)
  }

  /* P04 넘기기 — 진행자 목록(누구까지 넘겼나)과 참가자 한 사람 몫의 공개 모델을 나눈다(03 §5).
     공개 모델엔 그 사람이 볼 카드만 — 취객류는 가짜 카드(state.fakes). 진짜 직업·다른 사람 정보는 넣지 않는다 */
  /* 하수인이 늦게 느는 악마(composeRules.slowMinion — 양크르)가 나올 수 있는 판은 악의 수를 그대로 말하면 어느 악마인지 샌다. 두 경우가 갈리는 인원이면 «2~3»으로 (2026-12-23, 구현점검_결정_v1.md 22번) */
  function compRange(n, evil) { var s = (ED().composeRules || {}).slowMinion, t = s ? teamSetup(n) : null; if (!t) return {}; var lo = Math.min(t.m, s.at.filter(function (x) { return n >= x; }).length) + t.d, hi = t.m + t.d;
    return lo < hi && evil >= lo && evil <= hi ? { evilText: lo + '~' + hi, goodText: (n - hi) + '~' + (n - lo) } : {}; }
  function handoffBegun() { return state.rvPos >= 0 || (state.rvSeen || []).length > 0; }   // 역할을 한 사람이라도 봤나
  /* 넘기는 순서 — 좌석 순. 한 사람이라도 본 뒤엔 그때 순서(state.rvOrder)를 지켜, 자리를 바꿔도 본 사람과 다음 차례가 안 섞인다. 나중에 온 사람은 끝에 */
  function handoffOrder() { var cm = CMAP(), all = state.seats.map(function (s, i) { return s.char && cm[s.char].team !== 'host' ? i : -1; }).filter(function (i) { return i >= 0; }), o = handoffBegun() ? state.rvOrder : null;
    return Array.isArray(o) ? o.filter(function (i) { return all.indexOf(i) >= 0; }).concat(all.filter(function (i) { return o.indexOf(i) < 0; })) : all; }
  function handoff() {
    var cm = CMAP(), order = handoffOrder(), pos = typeof state.rvPos === 'number' ? state.rvPos : -1;
    return { position: pos, seen: (Array.isArray(state.rvSeen) ? state.rvSeen : []).filter(function (k) { return k > pos; }), order: order.map(function (i) { return { index: i, number: i + 1, name: state.seats[i].name || ('좌석 ' + (i + 1)) }; }),
      fakes: Object.keys(state.fakes || {}).filter(function (k) { return cm[state.fakes[k]] && state.seats[+k]; }).map(function (k) {
        return { number: +k + 1, real: cm[state.seats[+k].char].ko, shown: cm[state.fakes[k]].ko }; }),
      notice: (function () { try { return prepNoticeItems(); } catch (e) { 드러냄('native_core.handoff', e); return []; } })(),   // 이번 판 공지 — 돌리기 전에 읽어 줄 방 규칙·승리 조건(웹 준비 4단계)
      composition: (function () { try {   // 구성 발표(2026-10-01 햇살님 «총 몇 명, 시민+외지인=선 몇, 악 몇 발표하고 가닥을 잡게») — 앉은 사람의 진짜 직업 팀으로 센다(취객·스파이도 제 팀)
        var n = {}; (state.seats || []).forEach(function (st) { var c = st && st.char ? cm[st.char] : null; if (c) n[c.team] = (n[c.team] || 0) + 1; });
        var town = n.town || 0, out = n.outsider || 0, min = (n.minion || 0) + (n.mafia || 0), dem = n.demon || 0, total = (state.seats || []).filter(function (st) { return st && st.char; }).length;
        var r = { total: total, good: town + out, town: town, outsider: out, evil: min + dem, minion: min, demon: dem, other: total - town - out - min - dem,
          labels: { town: TKO('town'), outsider: TKO('outsider'), minion: TKO(n.mafia ? 'mafia' : 'minion'), demon: TKO('demon') } };
        if (isOmMode()) {   // 오리지널 — 시민 편 (선) · 범죄 조직 (악) · 중립 으로 센다(2026-10-24 아침 햇살님 «병기»). 브로커·매수된 판사도 범죄 조직 (악) 쪽
          var k = { good: 0, evil: 0, other: 0 }; (state.seats || []).forEach(function (st) { var c = st && st.char ? cm[st.char] : null; if (c && c.team !== 'host') k[omSide3(c)]++; });
          r.good = r.town = k.good; r.outsider = 0; r.evil = r.demon = k.evil; r.minion = 0; r.other = k.other;
          r.labels.good = OM_SIDE3_KO.good; r.labels.evil = OM_SIDE3_KO.evil; r.labels.other = OM_SIDE3_KO.other;
        }
        return Object.assign(r, compRange(total, r.evil));
      } catch (e) { 드러냄('native_core.handoff', e); return null; } })() };
  }
  function handoffPublic(arg) {
    var i = +arg, s = state.seats[i], cm = CMAP(); if (!s || !s.char) return null;
    /* 시점 장부(2026-11-03): 본 카드는 넘길 때 남긴 shownCard. 직업이 바뀐 뒤 다시 보여 주는 건 새 카드를 알려 주는 순간이라 지금 카드로 —
       단 가짜 카드가 아직 없는 자리(판 중에 취객·망석중이 된 자리)는 앞 카드 그대로(진짜 직업이 폰으로 가지 않게) */
    var c = s.shownCard && (!cardStale(s, i) || fakesMissing().indexOf(i) >= 0) ? s.shownCard : shownCardOf(i); if (!c) return null;
    var bl = []; ((state.log && state.log.events) || []).forEach(function (e) { if (evType(e) === 'info_shown' && e.단계 === 'meet' && e.누구 === i + 1 && recRoles(e).length) bl = recRoles(e); });   // 블러프 — 악팀 알려주기 때 본 것(받은 적 없으면 없음)
    var flip = sideFlipped(s);   // 창귀·전향 — 직업은 그대로 편만 악으로(2026-11-20 햇살님 «카드 글자도 악 진영으로»). 합류(그룹에 들어감)는 편이 바뀌는 게 아니라 뺀다
    return { name: seatLabel(i).name, roleName: c.role, teamName: flip ? SAY('ms.rp.sideChanged', { t: SAY('ui.side.evil') }) : c.team, ability: c.ab, revealRule: c.rule || null, side: flip ? 'evil' : (c.side || null),
      bluffs: bl.length ? bl : null, history: recheckHistory(i), change: cardChange(i, c) };
  }
  /* 바뀜(2026-11-20 햇살님 시안 연출_바뀜폰3) — 이 사람이 마지막으로 본 카드와 지금 보여 줄 카드의 차이. 진행자 «역할 다시 보여주기»가 연출을 먼저 튼다.
     succ 계승(흉수 자리를 이음 — 이은 흉수 자리 번호) · swap 직업 바뀜(맞바꾸기·둔갑) · conv 편이 바뀜(창귀·전향 — 직업 그대로) · join 조직에 합류(늑대인간 — 편은 그대로, 들어간 조직 이름). 본 카드가 없거나 앞 카드 그대로 보여 주면(가짜 카드 없는 자리) null */
  function joinedGroup(s) { return !!s && (s.rem || []).some(function (r) { return tokConv(r) === 'join'; }); }
  function sideFlipped(s) { return !!s && (s.rem || []).some(function (r) { var k = tokConv(r); return k === 'creep' || k === 'convert'; }); }
  function cardChange(i, c) {
    var s = state.seats[i], old = s && s.shownCard; if (!old) return null;
    if (c !== old && (old.char !== s.char || old.shown !== c.shown)) {   // c === old — 앞 카드 그대로 보여 주는 자리(가짜 카드 없음)는 직업 바뀜을 알리지 않는다
      var suc = null; ((state.log && state.log.events) || []).forEach(function (e) { if (!e.cancel && evType(e) === 'succession' && e.seat === i + 1 && !e.토큰) suc = e; });
      if (suc && c.side === 'evil') {
        var from = null; (state.seats || []).forEach(function (x, j) { var xc = x && x.char ? CMAP()[x.char] : null; if (j !== i && x && x.dead && xc && xc.team === 'demon' && (from === null || (x.causeN || 0) >= (state.seats[from].causeN || 0))) from = j; });
        return { kind: 'succ', fromRole: old.role, fromSeat: from === null ? null : from + 1 };
      }
      var last = null; ((state.log && state.log.events) || []).forEach(function (e) { if (!e.cancel && evType(e) === 'role_change' && (e.seat === i + 1 || (e.swapSeats || []).indexOf(i + 1) >= 0)) last = e; });   // 이 자리의 마지막 직업 바뀜
      var pal = last && last.방식 === 'swap' && last.swapSeats ? last.swapSeats.filter(function (n) { return n !== i + 1; })[0] : null;
      return { kind: 'swap', fromRole: old.role, fromSeat: pal || null };   // 맞바꾸기면 상대 자리 번호(2026-11-20 햇살님 시안 B «상대 자리 보임»), 둔갑이면 null
    }
    if (sideFlipped(s) && !old.conv) return { kind: 'conv', fromRole: old.role, fromSeat: null, sideKo: SAY('ui.side.evil') };
    if (joinedGroup(s) && !old.join) return { kind: 'join', fromRole: old.role, fromSeat: null, sideKo: groupKo(seatGroup(s, CMAP())) };   // 합류(2026-11-20 햇살님 «합류 연출 따로») — 편이 아니라 조직에 들어감, 큰 글자 = 들어간 조직 이름
    return null;
  }
  /* 다시 보여주기 «밤마다 본 것»(2026-11-02 햇살님 «그 밤에 보여 줬던 기록 다시 볼 수 있게») — 이 자리가 밤에 고른 사람·추측과 받은 답만.
     처리(중독·보호 같은 효과)·진짜 답·직업 이름은 싣지 않는다 — 그 사람이 그 밤에 알게 된 것 그대로(취했으면 받은 거짓 답 그대로) */
  function recheckHistory(i) { var L = state.log, out = {}, seat = i + 1;
    ((L && L.events) || []).forEach(function (e) { if (e.cancel || e.phase === 'day') return; var line = null;
      if (evType(e) === 'night_pick' && e.seat === seat) line = e.추측 ? SAY('ms.hist.guess', { t: e.추측 }) : (e.대상 && e.대상.length ? SAY('ms.hist.picked', { t: pickedText(e) }) : null);
      else if (evType(e) === 'info_shown' && e.누구 === seat && e.종류) line = SAY('ms.hist.told', { k: (e.단계 === 'meet' || e.종류 === '동료') ? SAY(isOmMode() ? 'mt.title.org' : 'mt.title.evil') : SAY('ms.hist.notice'), t: recAns(e) });   /* 동료 = 단계 meet(코드), 종류 글은 옛 기록만 */   // 시점 기록(동료·블러프·행세 통보) — 답 글에 다 들어 있다
      else if (evType(e) === 'info_shown' && e.누구 === seat) { var parts = [];
        if (e.답 != null) parts.push(String(recAns(e)));
        parts = parts.concat(recMore(e, parts.join(' ')));
        if (parts.length) line = SAY('ms.hist.got', { t: parts.join(' · ') }); }
      if (line) (out[e.n] = out[e.n] || []).push(line); });
    return Object.keys(out).map(Number).sort(function (a, b) { return a - b; }).map(function (n) { return { n: n, lines: out[n] }; });   // side — 팀 글자 색(선·악). 가짜 카드면 보이는 직업의 편
  }
  /* 참가자 폰 «내 직업»(2026-10-25 햇살님 «넘길 때 본 카드»): 넘김·다시 보여주기·첫밤 시작 때 본 카드를 자리에 남긴다.
     판 중에 직업·편이 바뀌어도 진행자가 다시 보여 주기 전엔 그대로 — 폰이 먼저 알려 주지 않는다.
     id·이름·편·능력 글·사망 공개 줄 전부 보이는(믿는) 직업 f 에서만 — 참가 웹 me.js RoleDetail·아이폰 RoleDetailView 가 팁(tips.json)을 이 id 로 찾으니
     취객·망석중·신들린이류는 믿는 직업의 팁이 나오고, 진짜 직업은 카드 어디에도 없다(3-0 ①, 2026-10-26 햇살님 «게임 흐름 그대로 — 화면으로 정체가 안 새게») */
  function shownCardOf(i) { var s = state.seats[i], cm = CMAP(); if (!s || !s.char) return null; var f = (state.fakes || {})[i] || s.char, sh = cm[f]; if (!sh) return null;
    return { id: sh.id, role: sh.ko, team: sideKoOf(sh), side: ((FIXED.TEAM || {})[sh.team] || {}).side || null, ab: sh.ab || '', rule: omRevealRule(f) || null, char: s.char, shown: f }; }
  function snapCard(i) { if (fakesMissing().indexOf(i) >= 0) return; var c = shownCardOf(i); if (c) { if (sideFlipped(state.seats[i])) c.conv = true; if (joinedGroup(state.seats[i])) c.join = true; state.seats[i].shownCard = c; } }   // conv — 이 카드를 볼 때 이미 편이 넘어가 있었나(바뀜 연출이 «편이 바뀜»을 한 번만)   /* 가짜 카드가 아직 없는 취객·망석중·신들린이 자리(판 중에 둔갑·맞바꾸기로 된 자리 등)는 남기지 않는다 — 앞 카드 그대로, 진짜 직업은 폰으로 안 간다(3-0 ①) */
  function cardStale(s, i) { var c = s.shownCard; return !c || c.char !== s.char || c.shown !== ((state.fakes || {})[i] || s.char); }
  /* 광장에 올릴 카드 — 사람 열쇠(계정 또는 투넬 회원 번호)가 있는 자리만. 첫밤 전에 다시 배정한 자리의 옛 카드는 빼고 */
  /* 참가자 «내 직업»의 밤 기록은 최근 PLAZA_HIST_SHOWN 밤만 글을 싣고, 그 전 밤은 번호만(글 없음 — 화면은 흐린 칸). 지난 기록을 다 불러 실제 직업 검증에 쓰는 걸 막는다(2026-12-09 햇살님). 진행자 «역할 다시 보여주기»는 그대로 전부 */
  var PLAZA_HIST_SHOWN = 2;
  function plazaHistory(h) { var cut = h.length - PLAZA_HIST_SHOWN; return h.map(function (x, j) { return j < cut ? { n: x.n, lines: [] } : x; }); }
  function plazaCards() { var began = firstNightBegun(), out = [];
    (state.seats || []).forEach(function (s, i) { if (!s || !s.char || !s.shownCard || (!began && cardStale(s, i))) return;
      var w = s.pid ? personById(s.pid) : null, k = w && (w.accountId || w.tunelId); if (!k) return; var c = s.shownCard;
      var hp = null; try { hp = handoffPublic(i); } catch (e) { 드러냄('native_core.plazaCards', e); }   // 진행자 «역할 다시 보여주기»와 같은 블러프·밤 기록(2026-11-15 햇살님 «그대로 재활용», 서버 0334)
      var fl = c.conv && sideFlipped(s);   // 편이 바뀐 걸 진행자가 보여 준 뒤 — 참가자 «내 직업»도 같은 말(2026-11-20)
      out.push({ k: String(k), card: { id: c.id, role: c.role, team: fl ? SAY('ms.rp.sideChanged', { t: SAY('ui.side.evil') }) : c.team, side: fl ? 'evil' : c.side, ab: c.ab, rule: c.rule, n: i + 1, bluffs: hp && hp.bluffs || undefined, history: hp && hp.history && hp.history.length ? plazaHistory(hp.history) : undefined } }); });   // n = 지금 자리 번호(0328 — 참가 웹 «내 자리 n», 공개 자리판의 그 번호)
    return out; }

  /* 진행 단계 — 밤 시작 카드(idx 0) · 카드 · 새벽(마지막 뒤) · 낮 · 마감. 화면은 이것만 보고 무엇을 그릴지 고른다 */
  function tokNames(t) { return String(t).split('·').map(function (x) { return CoreText.word(TK(x)); }).join('·'); }   // 저장된 표식 이름(여럿이면 «·») → 이 판의 표기로, 켠 말로
  function execStatus(o) { var s = state.seats[o.t], rv = o.done ? revealKo(s) : null; return o.done ? (o.blockedBy ? SAY('ms.ex.survived', { t: tokNames(o.blockedBy) }) : s && s.dead ? (rv ? SAY('ms.ex.diedRv', { t: rv }) : SAY('ms.ex.died')) : SAY('ms.ex.done')) : (o.saved ? SAY('ms.ex.saved') : null); }   /* 처형 결과 짧은 글 — 일반·마피아 낮 칸이 같이 쓴다(2026-11-03) */
  function bluffKos() { try { return usesBluff() ? (state.bluffIds || []).map(function (id) { var c = CMAP()[id]; return c ? c.ko : id; }) : []; } catch (e) { 드러냄('native_core.bluffKos', e); return []; } }   // 블러프 직업 이름 — 보여 주는 조건은 부르는 쪽 규칙 그대로
  /* 밤 처리 기록의 종류 — 'token'(표식 이름 붙임)·'kill'·'void'·'revive'·'change'·'' (진행자 히스토리·큰 화면 복기·복기 생사가 같이 쓴다) */
  function fxKind(w) { w = String(w || ''); var m = /^token:(.+)$/.exec(w); return m ? { k: 'token', t: m[1] } : { k: /^kill/.test(w) ? 'kill' : /^void:/.test(w) ? 'void' : /^revive/.test(w) ? 'revive' : /^(transform|swap|pickpocket)/.test(w) ? 'change' : '', t: '' }; }
  function causeKoMap() { return { exec: SAY('ui.cause.exec'), demon: SAY('ui.cause.demon'), night: SAY('ui.cause.night'), day: SAY('ui.cause.day'), curse: SAY('ui.cause.curse'), succession: SAY('ui.cause.succession') }; }   // 사망 원인 글(진행자) 한 곳 — 공개용 기호는 pubCause
  function seatText(i) { var l = seatLabel(i); return seatNo(l.number) + ' ' + l.name; }   // «N번 이름» 한 곳
  /* 기록 글 다시 만들기(2026-11-07 기록 글 칸 3단계) — 판 기록의 한국어 사본(답·직업·직업들) 대신 코드에서 화면 글을 만든다.
     코드가 없는 옛 기록은 저장된 글 그대로. 복기(replay.js)도 globalThis.RecText 로 같은 함수를 쓴다. 시험: tests/기록글.test.js(코드로 만든 글 = 저장된 글) */
  var recById = null;
  function recRoleName(id) { if (!id) return null; var cm = CMAP(); if (cm[id]) return cm[id].ko;
    if (!recById) { recById = {}; Object.keys(allMods()).forEach(function (m) { (allMods()[m].chars || []).forEach(function (c) { if (!recById[c.id]) recById[c.id] = c.ko; }); }); }
    return recById[id] || null; }
  /* 몽유병자류가 첫밤에 보는 가짜 하수인·블러프 — 카드와 기록이 같은 글(roles 는 한국어 직업 이름으로 남아 있다) */
  function lunaticText(seats, roles) { return (seats.length ? CoreText.word(TKO('minion')) + ': ' + seats.map(seatText).join(' · ') : '') + (roles.length ? (seats.length ? ' / ' : '') + SAY('nc.ans.bluffs', { b: roles.map(function (x) { return CoreText.word(x); }).join(' · ') }) : ''); }
  function meetText(al, bnames) { var p = []; if (al.length) p.push(SAY('ans.meet.allies', { s: al.map(seatText).join(' · ') })); if (bnames.length) p.push(SAY('nc.ans.bluffs', { b: bnames.join(' · ') })); return p.join(' / '); }
  /* 고른 자리 글 — 기록은 한국어(«좌석 3 민수»)라 다른 말로 켰을 땐 자리 번호로 다시 만든다 */
  function pickedText(e) { var r = e.대상ref || []; return CoreText.lang !== 'ko' && r.length === (e.대상 || []).length ? r.map(function (x) { return pickLabel((x && x.seat != null ? x.seat : x) - 1); }).join(', ') : (e.대상 || []).join(', '); }
  /* 다른 사람이 받은 답을 베껴 준 글(서신 대필가류) — 자리로 받은 답은 이름표(«이 사람을 고른 사람») 말고 그 자리들. at 은 그 사람이 고른 자리 */
  function copyText(at, e) { var k = e.코드 || {}, t = k.type === 'seats' ? SAY('lb.seats', { s: (k.value || {}).seats || [] }) : recAns(e); return at.length ? SAY('nc.ans.copy', { s: at, a: t }) : t; }
  function turnedText(role, own, pv) { return (own ? SAY('nc.ans.heir', { r: role }) + ' ' : '') + SAY('nc.ans.turned', { l: pairLabels(pv).join(' · ') || SAY('nc.ans.none') }); }
  function recAns(e) { var k = e && e.코드; if (!k) return !e ? null : e.답 === '진행자 판' ? SAY('ms.hist.sawGrimoire') : CoreText.word(e.답);   // 판을 본 직업(파놉테스·세작)의 답은 판 전체라 글 한 줄로
    var kv = k.value || {}; if (kv.phrase) return '«' + SAY(kv.phrase) + '»';
    if (k.type === 'madness' && kv.char && CMAP()[kv.char]) return SAY('nc.ans.madness', { r: kv.char });
    if (k.type === 'reveal' && kv.char && CMAP()[kv.char] && kv.seats) return SAY('nc.ans.reveal', { p: seatText(kv.seats[0]), r: kv.char });   // 딱따기꾼 — 기록의 한국어 글이 다른 말 화면에 그대로 나오던 것(2026-12-24)
    if (k.type === 'num') return String(k.value);
    if (kv.k === 'copy' && kv.src) return copyText(kv.at || [], { 코드: kv.src, 답: e.답 });
    if (kv.k === 'turned' && kv.chars) return turnedText(kv.char, kv.own, kv);
    if (Array.isArray(kv.roles)) return lunaticText(kv.seats || [], kv.roles);   // 가짜 하수인·블러프(첫밤의 몽유병자류)
    var lb = ansLb({ type: k.type, value: k.value }); if (lb) return lb.label;   // 화면 답(uiAnsText)과 같은 차례 — lk 는 질문 이름표일 수 있다(예/아니오·선악·방향·직업 하나 «처형자: …»)
    if (k.lk) return SAY(k.lk, k.lv);   // 그 밖은 이름표가 곧 답
    if (k.type === 'meet') { var v = k.value || {}; return meetText(v.allies || [], (v.bluffs || []).map(function (b) { return CoreText.word(recRoleName(b)); })); }
    return e.답; }
  function recRoleIds(e) { var k = e && e.코드; if (e && e.직업열쇠들) return e.직업열쇠들; if (!k) return null;
    return k.type === 'char' ? [k.value] : k.type === 'dream' ? (k.value || []) : k.type === 'roles' ? ((k.value || {}).ids || []) : k.type === 'seats' && (k.value || {}).chars ? k.value.chars : k.type === 'meet' ? ((k.value || {}).bluffs || []) : null; }
  function recRoles(e) { var ids = recRoleIds(e); return ids && ids.length ? ids.map(recRoleName) : ((e && e.직업들) || []); }
  /* 답 글 뒤에 덧붙일 자리·직업 — 답 글에 이미 들어 있으면 되풀이하지 않는다(«3번 저주술사 · 3번 · 저주술사») */
  function recMore(e, t) { var has = function (w) { for (var i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) if (!/\d/.test(t.charAt(i - 1))) return true; return false; };
    var s = (e.자리 || []).every(function (n) { return has(seatNos([n])); }) ? [] : e.자리, r = recRoles(e).map(function (x) { return CoreText.word(x); }).filter(function (x) { return !has(x); }); return (s.length ? [seatNos(s)] : []).concat(r.length ? [r.join('·')] : []); }
  function recRole(e) { return (e && e.roleId && recRoleName(e.roleId)) || (e && (e.직업 || e.role)) || null; }
  /* 거짓 까닭 — 효과 코드(까닭코드)마다: 표식이면 표식 이름(코드 자체) · 이웃 중독·직업 탓·만물 거짓은 말 장치(관문 effectsOf 와 같은 글) */
  function whyTexts(cs) { return cs.map(function (k) { return k.tok ? CoreText.word(TK(k.tok)) : SAY(WHY_SAY[k.kind], { r: k.role || (CHARS().find(function (x) { return POL(x, 'vortox'); }) || {}).id }); }); }
  function recWhy(e) { var cs = e && e.까닭코드; return cs && cs.length ? whyTexts(cs).join('·') : (e && e.까닭) || null; }
  /** @type {any} */ (globalThis).RecText = { ans: recAns, role: recRole, roles: recRoles, roleName: recRoleName, why: recWhy };
  function nightTitle(n) { n = n || 1; return n === 1 ? SAY('ui.firstNight', { pot: '그릇' }) : SAY('ui.nightN', { n: n - 1 }); }   // 시작 밤은 «광장의 새벽», 낮 1 다음 밤부터 «밤 1»(2026-11-11 햇살님 — 기록·정보 표기)
  function seatLabel(i) { var x = state.seats[i]; return { index: i, number: i + 1, name: (x && x.name) || SAY('ui.seatDefault', { n: i + 1 }) }; }
  function succession() {
    return successionReady().map(function (x) { var c = []; try { c = x.후보() || []; } catch (e) { 드러냄('native_core.succession', e); }
      var bp = null; if (botOn() && c.length) { var r = botRnd('s|' + x.id + '|' + (state.nights || 1)); bp = c[Math.floor(r() * c.length)].i; }   // 연습판 — 가상 참가자가 고른 후보
      return { id: x.id, name: sucName(x), note: x.안내 || '', candidates: c.map(function (o) { return seatLabel(o.i); }), botPick: bp }; });
  }
  function bluffDemonSeat() { var ev = evilRoster().filter(function (o) { return !meetUnaware(o.c); }), ds = ev.filter(function (o) { return o.c.team === 'demon'; }), d = ds.filter(function (o) { return !o.s.dead; })[0] || ds[0]; return d ? d.i : null; }   // 블러프 보여 줄 흉수 자리 — 첫밤·다시 보여주기 같은 규칙(2026-11-03)
  function skipWhy(x, key) { return (key === 'fn' && x.why === '조건' && meetCoversFirst({ c: x.c, s: x.s, i: x.i })) ? SAY(isOmMode() ? 'mt.title.org' : 'mt.title.evil') : x.why; }   // 건너뛴 까닭 — 첫밤 화면·과정 시트 같은 글
  /* night — 지금 밤 번호. 화면은 제목 글(«첫밤») 대신 이 값으로 가른다(2026-11-04 구조 개선 5·발견 5) */
  /* 치마폭(전설 당산할매·폭풍 사냥꾼) — 지금 자리·고를 수 있는 마을 자리. 모드에 없으면 null */
  function chimaView() { var F = chimaFabled(); if (!F) return null; var cm = CMAP(), i = chimaSeat();
    var row = function (k) { var l = seatLabel(k); l.role = cm[state.seats[k].char].ko; l.exp = expPct(state.seats[k]); l.label = pickLabel(k) + ' · ' + l.role; return l; };   // label — 화면이 «N번»을 만들지 않게
    return { by: F.ko, seat: i, current: i === null ? null : row(i), how: (state.chima || {}).how || null, cands: chimaCands().map(row) }; }
  function stage() { var o = stageRaw(); o.night = state.nights || 1; return o; }
  function stageRaw() {
    if (gameEnded()) return { stage: 'done', title: SAY('ui.gameOver') };
    if (state.phase === 'day') return { stage: 'day', title: SAY('ui.dayN', { n: dayNo(state.nights) }), succession: succession() };
    var key = (state.nights || 1) === 1 ? 'fn' : 'on', list = nightListOf(key), idx = wz.idx || 0, cm = CMAP();
    var title = nightTitle(state.nights);
    if (idx === 0) {
      var em = null; if (key === 'fn') { try { em = evilMeetSteps(); } catch (e) { 드러냄('native_core.stage', e); } }
      /* 밤 시작 알림 — 계승 대기·취함·중독 수·가짜 직업 미정·지연 사망 때가 된 사람(웹 시작 카드 아래 줄과 같게). 지연 사망은 «지금 사망 처리» 단추 */
      var introNotes = [], introActs = [];
      try { introNotes = nightExtraK().concat(fakesWarnK()).map(prText); introActs = actItems(delayedActs()); } catch (e) { 드러냄('native_core.stage', e); }   /* 알림·지연 사망 단추 모두 코드로(2026-11-06 화면긁기) */   // 지연 사망은 안내+단추 한 묶음으로만(코덱스 2묶음 — 안내가 두 번 나오던 것)
      return { stage: 'intro', title: title, succession: succession(), notes: introNotes, actions: introActs, nextNight: !!ED().twoNights && (state.nights || 1) === 1,
        order: list.map(function (o) { var l = seatLabel(o.i); l.role = o.c ? o.c.ko : ''; return l; }),
        skipped: nightSkipped(list).map(function (x) { var l = seatLabel(x.i); l.role = x.c.ko;
          l.why = skipWhy(x, key); return l; }),
        meet: em ? { steps: em.stepsK.map(prText), warn: em.warnK.map(prText), title: SAY(isOmMode() ? 'mt.title.org' : 'mt.title.evil') } : null,   // 제목 — 오리지널은 두 조직이라 «악팀»이 아니다(2026-10-24 야간 개편)
        bluffs: key === 'fn' && em ? bluffKos() : [],
        /* 블러프 보여 줄 때의 자리표 — 흉수 자리(내 자리 표시)와 흉수가 아는 같은 편(붉은 테두리). 같은 편 규칙은 knownAllies 그대로 */
        bluffDemon: bluffDemonSeat(), bluffAllies: bluffDemonSeat() == null ? [] : knownAllies(bluffDemonSeat()),
        chima: key === 'fn' ? chimaView() : null,   // 치마폭 — 첫밤 시작 카드에서 보고 바꾼다
        meetPlan: key === 'fn' ? meetPlan(false) : null, meetDone: ((state.meetDone || {})[state.nights || 1] || []).slice() };
    }
    if (idx > list.length) {
      var n = state.nights || 1, two = !!ED().twoNights, from = two && n === 2 ? 1 : n;   // 선2밤 — 첫 낮에는 두 밤의 사망을 함께 발표
      var dead = state.seats.map(function (x, i) { if (x.dead && x.causeN >= from && x.causeN <= n && x.cause !== 'exec') return seatLabel(i);
        var f = !x.dead && fakeAt(i); if (f && f.n >= from && f.n <= n && f.ph !== 'day') { var l = seatLabel(i); l.fake = true; return l; }   // 죽은 척 — 사망으로 발표하되 진행자에겐 딱지(2026-10-05 햇살님)
        return null; }).filter(Boolean);
      if (two && n === 1) return { stage: 'dawn', title: title, deaths: [], nextNight: true, succession: succession() };
      var ending = []; try { ending = verdict().filter(function (v) { return v.level === 'end'; }).map(function (v) { return v.text; }); } catch (e) { 드러냄('native_core.stage.dawn', e); }   // 밤에 승패가 갈렸으면 새벽에 바로 — 낮이 돼서야 뜨던 것(스피드, 2026-11-26 빈틈 점검)
      return { stage: 'dawn', title: title, deaths: dead, succession: succession(), ending: ending };
    }
    return { stage: 'card', title: title, succession: succession() };
  }
  function process() {
    var key = (state.nights || 1) === 1 ? 'fn' : 'on', list = nightListOf(key), n = state.nights || 1, done = (state.done || {})[n] || {}, idx = wz.idx || 0;
    return { title: state.phase === 'day' ? SAY('ms.lastNight', { t: nightTitle(n) }) : nightTitle(n),   // 낮에 열면 지난밤 목록이다 — «낮 1»이라 적으면 낮에 다시 처리할 순서로 읽혔다(코덱스 전체 흐름)
      steps: list.map(function (o, k) { var l = seatLabel(o.i); l.role = o.c ? o.c.ko : ''; l.status = done[o.dk] ? 'done' : (state.phase !== 'day' && k === idx - 1 ? 'current' : 'upcoming'); return l; }),
      skipped: nightSkipped(list).map(function (x) { var l = seatLabel(x.i); l.role = x.c.ko; l.why = skipWhy(x, key); return l; }),
      canDiscard: firstNightBegun() && !gameEnded(), history: nightHistory() };
  }
  /* 과정 «히스토리 보기»(2026-11-02 햇살님 «이전 밤 직업들이 골랐던 흐름과 답 모든 과정») — 진행자용이라 처리·거짓 답의 진짜 값까지 */
  function nightHistory() { var out = {}, ev = (state.log && state.log.events) || [];
    var fx = function (w) { var f = fxKind(w); return f.k === 'token' ? SAY('ui.fx.token', { t: f.t }) : ({ kill: 1, void: 1, revive: 1, change: 1 })[f.k] ? SAY('ui.fx.' + f.k) : ''; };
    ev.forEach(function (e) { if (e.cancel || e.phase === 'day') return; var who = e.seat ? seatNo(e.seat) + ' ' + (e.name || '') + (recRole(e) ? '(' + CoreText.word(recRole(e)) + ')' : '') : '', line = null;
      if (evType(e) === 'night_pick') line = who + ' → ' + (e.추측 ? SAY('ui.guess', { t: e.추측 }) : pickedText(e)) + (fx(e.처리) ? ' · ' + fx(e.처리) : '');
      else if (evType(e) === 'info_shown') { var nm = state.seats[(e.누구 || 0) - 1]; line = SAY('ms.rc.got', { n: e.누구, p: (nm && nm.name) || '', r: recRole(e) || '', t: e.답 != null ? recAns(e) : '' }) +
        recMore(e, e.답 != null ? String(recAns(e)) : '').map(function (x) { return ' · ' + x; }).join('') + (e.거짓 ? ' ' + (e.진짜 != null ? SAY('ms.rc.falseReal', { t: recAns({ 코드: e.진짜코드, 답: e.진짜 }) }) : SAY('ms.rc.false')) : ''); }
      else if (evType(e) === 'death') line = SAY('ui.line.died', { p: who });
      if (line) (out[e.n] = out[e.n] || []).push(line); });
    return Object.keys(out).map(Number).sort(function (a, b) { return a - b; }).map(function (n) { return { n: n, lines: out[n] }; }); }
  /* knownAllies(악 동료) — core/자리.js 로 옮김(2026-11-03 재구조화 2단계) */
  /* 한 판 칭호 이름 — 원본 tools/칭호_목록.py(H … 'act:열쇠') 에서 뽑아 넣은 것. 목록을 고치면 다시 뽑는다 */
  var ACT_TITLE = {"save2": "기적의 의원", "save_chain": "연쇄 막음", "first_dead_win": "첫날 죽고 이긴", "evil_unnamed_win": "지명 0의 악", "evil_clean_win": "모두를 속인", "one_vote": "한 표 차", "lone_no": "혼자 반대한", "disaster": "대참사", "boss_day1_nom": "첫날의 사냥꾼", "bloodless_boss": "피 없는 왕", "repaid": "은혜 갚은", "last_one": "최후의 1인", "self_exec": "셀프 단두대", "three_noms": "세 번 산", "all_evil_exec_win": "전멸 승리", "revive2": "불사조", "perfect_accuser": "완벽한 고발자", "night1_boss": "첫밤의 혜안", "no_exec_win": "무혈 승리", "blocked3": "습격 0의 밤", "guarded_survivor": "지켜 낸 끝", "vote_final": "마지막 표의 주인", "silent_win": "말 없는 승리", "full_set": "종합 선물 세트", "friendly_fire3": "아군 학살자", "two_changes": "한 판 세 얼굴", "double_dead": "두 번 죽은", "boss_day1": "하루 천하", "twin_hunter": "쌍두의 사냥꾼", "ghost_judge": "무덤에서 온 심판", "usurper": "찬탈자", "turncoat_win": "배신의 대가", "traveler_judge": "지나가던 심판", "treason": "역모", "self_confess": "자수", "unan_survive": "만장일치의 생존자", "wolves": "늑대 사이의 양", "nick_job": "이름값", "three_numbers": "세 숫자가 맞은 밤", "lucky7": "럭키 세븐", "friday13": "13일의 금요일", "start_1234": "12:34", "exact_hour": "딱 한 시간", "void_game": "아무도 이기지 못한 밤", "new_moon_geumeum": "그믐에 그믐밤", "full_moon_boss": "보름달의", "winter_solstice": "가장 긴 밤", "summer_solstice": "가장 짧은 밤", "palindrome_day": "거꾸로 읽어도 같은 날", "cross_year": "해를 넘긴 판", "start_midnight": "자정의 종", "sunday_morning": "일요일 아침의"};
  var ACT_COMMON = { vote_final: 1, self_exec: 1 };   /* 흔해서 사람 칭호로는 안 고르는 것 */
  /* 제 그림이 없는 직업이 빌려 쓸 그림의 직업 — 우리 이름판(il_)은 시계탑 원본. 당산나무 다섯 판(ds_)은 이름이 같은 당산나무 직업(도감 compendium 에 다 있다), 없으면(새 이름) 우리 기본판 직업(2026-12-23) */
  function artOf(c) { if (/^il_/.test(c.id)) return bareId(c.id); var t = (allMods().compendium.chars || []).find(function (x) { return x.ko === c.ko; }); return t ? t.id : 'il_' + bareId(c.id); }
  /* 직업 그림 — 스킨 → 코인 아트 → 평면 그림(JOB_ART) → 이모지 */
  function roleArt(c, mid) {
    if (/^(il|ds)_/.test(c.id) && !(typeof JOB_ART !== 'undefined' && JOB_ART.has(c.id))) return roleArt({ id: artOf(c), e: c.e, team: c.team, ko: c.ko }, mid);   // 제 그림이 없으면 같은 직업의 그림 (2026-11-17)
    var skin = typeof SKINS !== 'undefined' && (SKINS[mid] || []).indexOf(c.id) >= 0;
    if (!skin && typeof SKINS !== 'undefined') { var om = Object.keys(SKINS).find(function (k) { return (SKINS[k] || []).indexOf(c.id) >= 0; }); if (om) { mid = om; skin = true; } }   // 같은 직업(같은 열쇠)이면 다른 판의 그림도(2026-10-08 — 임프가 트러블 브루잉 밖에선 이모지로 나오던 것)
    var coin = !skin && typeof coinArt === 'function' ? coinArt(c) : '';
    var art = !skin && !coin && typeof JOB_ART !== 'undefined' && JOB_ART.has(c.id) ? 'art_' + c.id : null;   // 평면 직업 그림(2026-10-08)
    return { icon: skin ? 'skin_' + mid + '_' + c.id : coin ? coin.replace(/^.*\//, '').replace(/\.webp$/, '') : art, e: String(c.e || '') };   // 시계탑 세 판은 스킨/<모드>/<직업>.webp
  }
  /* 이번 판 안내(2026-10-24 햇살님 «그 인원 기준으로 승패·구성·누가 누구를 아는지») — 오리지널 마피아만(다른 계열은 다음 단계, null).
     구성은 앉힌 직업(자리에 직업이 있으면)으로, 아직이면 원작 인원표로. 오리지널은 원작 인원표가 공개라 직업별 장수까지 싣는다.
     문장 규칙 원본: 시안/이번판안내_20261024/긴판.py·짧은판.py · 디자인 시안_v5.html · 메모리 project_round_briefing.
     큰 화면(짧은 글)·진행자 «룰 설명»·공유 장·참가 웹(긴 글)이 모두 이것 하나를 그린다 — 화면에서 규칙을 다시 계산하지 않는다. */
  var BR_G = { good: ['om_citizen', 'om_detective', 'om_doctor', 'om_immortal', 'om_judge', 'om_sheriff'], mafia: ['om_mafia', 'om_godfather'], triad: ['om_yakuza', 'om_ninja'], crook: ['om_lawyer', 'om_badjudge'], solo: ['om_lunatic', 'om_werewolf'] };
  var BR_NIGHT = ['om_detective', 'om_doctor', 'om_sheriff', 'om_godfather', 'om_ninja', 'om_lawyer'];   // 밤에 능력을 쓰는 직업(깨우는 순서는 싣지 않는다 — 진행자만 알면 된다)
  /* 능력 글 머리표 다듬기 — «밤*(둘째 밤부터):» → «둘째 밤부터 ·», «매밤:» → «매밤 ·», «상시:» → «상시 ·» (시안 v5 와 같은 모양) */
  function brAbility(t) { return String(t || '').replace(/^밤\*\(둘째 밤부터\):\s*/, '둘째 밤부터 · ').replace(/^(매밤|상시|첫밤|낮):\s*/, '$1 · '); }
  function briefing(md, row0) {   // row0 — 직업별 장수를 직접 줄 때(판 사이 모드 정보 modeInfo: 모드의 직업 모두 1장)
    var m = md || ED(); if (!m || m.winRules !== 'original-mafia' || m.speedWin) return null;   // 스피드는 직업·승리·흐름이 달라 이 안내로 못 그린다(BR_G 에 sp_* 없음) — 스피드용이 생길 때까지 빠진다(2026-10-26 전수 점검 C8)
    var cs = CHARS(), byId = {}; cs.forEach(function (c) { byId[c.id] = c; });
    var cnt = {}, seated = (state.seats || []).some(function (x) { return x && x.char; });
    if (row0) Object.keys(row0).forEach(function (k) { cnt[k] = row0[k]; });
    else if (seated) { var cm = CMAP(); (state.seats || []).forEach(function (x) { var c = x && x.char ? cm[x.char] : null; if (c && c.team !== 'host') cnt[c.id] = (cnt[c.id] || 0) + 1; }); }
    else { var T = m.composeTable || {}, n0 = (state.seats || []).length || state.count || 0, row = T[n0] || T[String(n0)]; if (!row) return null; Object.keys(row).forEach(function (k) { cnt[k] = row[k]; }); }
    var has = function (i) { return (cnt[i] || 0) > 0; }, hasG = function (k) { return BR_G[k].some(has); };
    var tri = hasG('triad'), cr = hasG('crook'), judges = has('om_judge') || has('om_badjudge'), mafiaCard = has('om_mafia');
    var n = Object.keys(cnt).reduce(function (a, k) { return a + cnt[k]; }, 0), sum = function (ks) { return ks.reduce(function (a, k) { return a + BR_G[k].reduce(function (b, i) { return b + (cnt[i] || 0); }, 0); }, 0); };
    var crookWho = ['om_lawyer', 'om_badjudge'].filter(has).map(function (i) { return byId[i] ? byId[i].ko : i; });
    var B = function (k, v) { return SAY('br.' + k, v); };   // 안내 글은 말 장치 팩 br.* (2026-11-04 7단계) — side·icon·hub 같은 열쇠 낱말은 그대로
    var NAME = { good: B('side.good'), mafia: B('side.mafia'), triad: B('side.triad'), crook: B('side.crook'), solo: B('side.solo') }, SIDE = { good: '선', mafia: '악', triad: '악', crook: '악', solo: '중립' }, SIDE_K = { good: 'good', mafia: 'evil', triad: 'evil', crook: 'evil', solo: 'neutral' };   // side 는 화면에 쓰는 글, sideKey 는 가르는 코드(2026-11-04)
    var KNOWS = { good: ['eyeSlash', B('knows.none')], mafia: mafiaCard ? ['link', B('knows.mutual')] : ['person', B('knows.godfatherAlone')], triad: ['link', B('knows.mutual')], crook: ['eyeSlash', B('knows.notOrg')], solo: ['person', B('knows.alone')] };
    var FOE = { good: B('foe.good'), mafia: tri ? B('foe.mafiaTri') : B('foe.mafia'), triad: B('foe.triad'), crook: B('foe.crook'), solo: B('foe.solo') };
    var mafiaWho = ['마피아', '대부'].concat(crookWho).map(CoreText.word);
    var WIN = {
      good: [B('win.good.s'), B(hasG('solo') ? 'win.good.lSolo' : 'win.good.l')],
      mafia: tri ? [B('win.mafiaTri.s'), B('win.mafiaTri.l', { who: mafiaWho })]
        : cr ? [B('win.mafiaCr.s'), B('win.mafiaCr.l', { who: mafiaWho })] : [B('win.mafia.s'), B('win.mafia.l')],
      triad: [B('win.triad.s'), B('win.triad.l', { who: ['om_yakuza', 'om_ninja'].filter(has).map(function (i) { return byId[i] ? byId[i].ko : i; }).concat(crookWho).map(CoreText.word) })],   // 게임룰-043
      crook: tri ? [B('win.crookTri.s'), B('win.crookTri.l')] : [B('win.crook.s'), B('win.crook.s')],
      solo: [B('win.solo.s'), B('win.solo.l')]
    };
    var groups = Object.keys(BR_G).filter(hasG).map(function (k) {
      return { key: k, name: NAME[k], side: SIDE[k], sideKey: SIDE_K[k], count: sum([k]), knows: { icon: KNOWS[k][0], text: KNOWS[k][1] }, foe: FOE[k], win: { short: WIN[k][0], long: WIN[k][1] },
        note: k === 'solo' && has('om_werewolf') ? B('note.cartel') : null,
        roles: BR_G[k].filter(has).map(function (i) { var c = byId[i] || {}; return { id: i, name: c.ko || i, count: cnt[i], ability: brAbility(c.ab) }; }) };
    });
    var it = function (icon, roles, text) { return { icon: icon || null, roles: roles || [], text: text }; };
    var ab = BR_NIGHT.filter(has);
    var flow = [
      { key: 'first', icon: 'moon', title: B('flow.first'), items: [it(null, BR_G.mafia.filter(has), mafiaCard ? B('it.mafiaMeet') : B('knows.godfatherAlone'))]
        .concat(tri ? [it(null, BR_G.triad.filter(has), B('it.triadMeet'))] : []).concat([it('moon', [], B('it.noDeath'))]) },
      { key: 'day', icon: 'sun', title: B('flow.day'), items: [it('person2', [], B('it.talk')), it('hand', [], B('it.nominate'))]
        .concat(judges ? [it('vote', [], B('it.judges'))] : []).concat([it('eyeSlash', [], m.speedWin ? B('it.hidden') : B('it.reveal'))]) },   // 게임룰-044 — 스피드는 자기 룰
      { key: 'night', icon: 'moon', title: B('flow.night'), items: [it('skull', [], B(tri ? 'it.kill2' : 'it.kill'))]
        .concat(has('om_lunatic') ? [it(null, ['om_lunatic'], B('it.lunatic'))] : []).concat(ab.length ? [it(null, ab, B('it.ability'))] : []) }   // 게임룰-044 — 밤 사망은 이름만(2026-10-25 체포 공개 뺌)
    ];
    var links = [['good', 'mafia', 'enemy', B('link.enemy')]];
    if (tri) { links.push(['good', 'triad', 'enemy', B('link.enemy')]); links.push(['mafia', 'triad', 'enemy', B('link.unknownEnemy')]); }
    if (cr) { links.push(['crook', 'mafia', 'unknown', B('link.sameUnknown')]); if (tri) links.push(['crook', 'triad', 'unknown', null]); }
    var title = String(m.name || '').replace(/\s*\(.*\)\s*$/, '').replace(/\s*No\.\s*\d+$/, '');
    return { kind: 'original-mafia', hub: HUBKO('mafia'), title: title, n: n, sides: { good: sum(['good']), evil: sum(['mafia', 'triad', 'crook']), other: sum(['solo']) },
      judges: judges, groups: groups, flow: flow, links: links };
  }
  /* 판 사이 «지금 고른 모드» 정보(2026-10-26 햇살님 아침 선택 1-4 메모 «선택되어 있는 모드의 정보를 설명 페이지로») — 큰 화면 idle 장면에만 싣는다.
     모드 설명서와 같은 공개 자료(직업 종류)만 — 앉힌 구성·자리·블러프는 없다. 규칙 원본 시안/큰화면_모드정보_20261026/시안만들기_v2.py(확정 시안 v2).
     오리지널은 이번 판 안내(briefing)의 묶음·승리 짧은 글을 그대로, 그 밖은 팀 묶음 + 표준 승리 글(WINPRESETS std)을 (이기는 편, 조건)으로 가른다 */
  var MI_TEAMS = [['town', 'good'], ['outsider', 'good'], ['minion', 'evil'], ['demon', 'evil'], ['mafia', 'evil'], ['neutral', 'neutral'], ['traveler', 'traveler']], MI_SIDE = { '선': 'good', '악': 'evil', '중립': 'neutral' };
  function modeInfo() {
    var m = ED(); if (!m) return null;
    var mid = state.edition || 'basic', cs = CHARS().filter(function (c) { return c.team !== 'host'; }), byId = {}; cs.forEach(function (c) { byId[c.id] = c; });
    var role = function (c) { var b = coinBand(c); return { name: c.ko, icon: roleArt(c, mid).icon || null, e: String(c.e || ''), band: b ? b.color : null }; };
    var groups, wins, row = {}; cs.forEach(function (c) { row[c.id] = 1; });
    var br = briefing(m, row);
    if (br) {
      groups = br.groups.map(function (g) { return { key: g.key, name: g.name, side: g.sideKey || MI_SIDE[g.side] || 'neutral', roles: g.roles.map(function (r) { return role(byId[r.id]); }) }; });
      wins = br.groups.map(function (g) { return [g.name, g.win.short]; });
    } else {
      groups = MI_TEAMS.map(function (t) { var rs = cs.filter(function (c) { return c.team === t[0]; });
        return rs.length ? { key: t[0], name: String(TKOof(m, t[0])).replace(/\(.*?\)/g, '').trim(), side: t[1], roles: rs.map(role) } : null; }).filter(Boolean);
      /* 승리 조건 두 줄 — 말 팩 열쇠로(2026-11-04 구조 개선 7). 옛: 승리 글을 « / »·빈칸으로 쪼개 되뽑았다(오리지널 스피드에선 «(선)»처럼 꼬였다).
         계열 말이 다른 것(클래식 «주민»·마피아 «시민»)은 계열 열쇠(@classic·@mafia) */
      var lg = !!(m.composeFix && m.composeFix.legion);
      wins = lg ? [[SAY('mi.lg.goodWho'), SAY('mi.lg.goodIf')], [SAY('mi.lg.evilWho'), SAY('mi.lg.evilIf')]] : [[SAY('mi.std.goodWho'), SAY('mi.std.goodIf')], [SAY('mi.std.evilWho'), SAY('mi.std.evilIf')]];
    }
    var T = m.composeTable, ks = T ? Object.keys(T).map(Number).sort(function (a, b) { return a - b; }) : [], g = /(\d+)\s*~\s*(\d+)\s*(?:인|명)/.exec(m.guide || '');
    var range = ks.length ? [ks[0], ks[ks.length - 1]] : m.botcRules && !m.seatTable ? [Math.min.apply(null, Object.keys(TEAM_SETUP).map(Number)), 15] : Array.isArray(m.players) ? [m.players[0], m.players[1]] : g ? [+g[1], +g[2]] : null;   /* 모드 칸 players 먼저 — 안내 글은 «외지인 6~8명»을 인원으로 읽기도 했다(액운, 2026-11-07). 글은 칸 없는 파생 모드용 */   // 시계탑은 16명부터 15 + 여행자
    var gd = String(m.guide || '').split('※')[0].trim(), ss = gd.match(/.+?(?:\.|다\.)(?:\s|$)/g) || (gd ? [gd] : []), tag = ss.length ? ss[0].trim() : null;   // 모드 한 줄 — 안내 글 첫 문장(짧으면 둘째까지), 44자 넘으면 비움
    if (tag && tag.length < 8 && ss.length > 1) tag = ss.slice(0, 2).map(function (s) { return s.trim(); }).join(' ');
    var hubKo = HUBKO(m.hub || ''), title = String(m.name || '').replace(/\s*\(.*\)\s*$/, '').replace(new RegExp('^' + String(m.hub || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*·\\s*'), '');
    return { id: mid, hub: hubKo, title: title, range: range, roleCount: groups.reduce(function (a, x) { return a + (x.side === 'traveler' ? 0 : x.roles.length); }, 0),
      tagline: tag && tag.length <= 44 ? tag : null, groups: groups, wins: wins };
  }
  function reference() {
    var ed = ED(), card = null; try { card = nightCard(); } catch (e) { 드러냄('native_core.reference', e); }
    var row = function (c) { var r = roleArt(c, state.edition || 'basic'); return { id: c.id, ko: c.ko, team: c.team, teamKo: sideKoOf(c), ab: c.ab, icon: r.icon, e: r.e }; };
    var all = CHARS().filter(function (c) { return c.team !== 'host'; });
    /* 판이 돌 때 — 판에 있는 직업을 위에: 누가 그 직업인지, 선·중립·악 묶음, 묶음 안에서 죽은 사람은 아래(2026-10-01 햇살님) */
    var groups = [];
    if (inGame()) {
      var hold = {}; (state.seats || []).forEach(function (st, i) { if (!st || !st.char) return; (hold[st.char] = hold[st.char] || []).push({ number: i + 1, name: st.name || '', dead: !!st.dead }); });
      var sideOf = function (c) { var sd = fxSide(c.team); return sd === 'evil' ? 'evil' : sd === 'good' ? 'good' : 'neutral'; };
      /* 오리지널 마피아는 선·중립·악이 아니라 조직 다섯 묶음 — 서로 적인 두 조직이 한 «악» 칸에 섞이지 않게(2026-10-24 야간 개편) */
      var om = isOmMode(), bins = om ? OM_SIDE_ORDER.map(function (k) { return [k, OM_SIDE_KO[k]]; }) : [['good', SAY('ui.side.good')], ['neutral', SAY('ui.side.neutral')], ['evil', SAY('ui.side.evil')]];
      if (om) sideOf = function (c) { return omSideKey(c); };
      bins.forEach(function (g) {
        var rs = all.filter(function (c) { return hold[c.id] && sideOf(c) === g[0]; }).map(function (c) { var o = row(c); o.holders = hold[c.id]; o.dead = hold[c.id].every(function (h) { return h.dead; }); return o; });
        rs.sort(function (a, b) { return (a.dead ? 1 : 0) - (b.dead ? 1 : 0); });   // 안정 정렬 — 산 직업 먼저, 죽은 직업 아래
        if (rs.length) groups.push({ side: g[0], ko: g[1], roles: rs });   // side 는 묶음 열쇠(아이폰 ForEach id) — 겹치면 묶음이 두 번 그려진다(2026-10-24 시뮬레이터에서 찾음)
      });
    }
    var inPlay = {}; groups.forEach(function (g) { g.roles.forEach(function (r) { inPlay[r.id] = 1; }); });
    /* 블러프로 제시된 직업 — «그 밖의 직업» 위에 따로(2026-10-01 햇살님) */
    var bluffIds = {}; try { if (inGame() && usesBluff()) (state.bluffIds || []).forEach(function (id) { bluffIds[id] = 1; }); } catch (e) { 드러냄('native_core.reference', e); }
    var bluffRoles = all.filter(function (c) { return bluffIds[c.id] && !inPlay[c.id]; }).map(row);
    return { modeName: ed.name, guide: ed.guide || '', current: card ? { roleName: card.roleName, detail: card.detail } : null,
      groups: groups, bluffs: bluffRoles, roles: all.filter(function (c) { return !inPlay[c.id] && !bluffIds[c.id]; }).map(row) };
  }

  /* 웹 버튼 → 항목 목록. 허용한 호출(ALLOW)만 누를 수 있게 넘긴다 — 특수 승리·정치인·낮 알림의 즉시 처리 */
  var ALLOW = /^(?:(spGuess|spKlutz|spClaim|spTrue|spJudge|spCase|spMoon|spBangToggle|spBangDo|spCult|spUndo|spGut|spPolitician|dayHeavenKill|dayCurseKill|markUsed|fangguJump)\((\d+|true|false)?\)|markSubUsed\(\d+,'[^'<>]{1,20}'\)|delayedKill\(\d+,'[^'<>]{1,20}'(?:,true)?\)|exposePick\('[a-z0-9_]{1,40}'\)|keepSickMove\(\d+,\d+,\d+\)|scalePick\('[lr]'\)|lenderUse\(\d+\)|gutKill\(\d+,\d+\)|troupePick\('[a-z0-9_]{1,40}'\)|nextdoorFlip\(\)|seanceMore\(\d+\)|phraseRoll\(\)|phraseHeard\([01]\)|(?:pickApplyTokenV|pickCure|pickKill|pickRevive|pickJudge|pickTokenIf|pickTransform|pickMadness|pickAskDie|pickSwapIf|pickTransformIf|pickGamble|pickLink|pickSeatSwap|pickSteal)\(\d+(?:,'[^'<>]{1,40}'|,false){0,2},true\)|pickRec\(state\.nights\|\|1\)\[\d+\]=\[\d+\];pickKill\(\d+,false\)|blSetHolder\(\d+\)|pickSubTok\(\d+,\d+,'[^'<>]{1,20}'\)|pickKillAt\(\d+,\d+\)|pickMayorSub\(\d+,\d+\)|spitOut\(\d+,\d+\))$/;   // pickKillAt — 보호로 막힌 한 사람 «그래도 사망 처리»(2026-11-27)   // 마지막 — 몽달이(killif) «조건 충족 → 사망 처리»   // markUsed·markSubUsed — 밤 카드 «1회 능력 사용함» (2026-09-29)
  /* 웹이 낸 단추 코드 → 항목. 글은 지금 말로(prText), 누를 수 있는 건 허용한 호출(ALLOW)만 — HTML 긁기 없음(2026-11-06) */
  function actItems(list) {
    return (list || []).map(function (a) {
      if (a.kind === 'text') return { kind: 'text', text: prText({ k: a.k, v: a.v }), label: null, call: null, on: false };
      return { kind: 'button', text: null, label: prText(a.label), call: ALLOW.test(a.call) ? a.call : null, on: !!a.on,
        danger: /Kill(At)?\(|,true\)$/.test(a.call) };   // 사람을 죽이거나 보호를 뚫는 단추 — 화면에서 위험 행동 모양으로(코덱스 5묶음)
    });
  }
  function voters(k) {   // 투표할 수 있는 사람 — uiDayVoteOpen 의 ok 와 같은 잣대 + 표 무게
    var D = dayRec(), n = D.noms[k], cm = CMAP(), cur = (n && n.voters) || [];
    /* 판사가 살아 있으면 판사만(오리지널 마피아 재판장·매수된 판사) — voterCount 와 같은 잣대(2026-10-24 야간 개편) */
    var eg = eligibleVoters(), vd = voudonSeat(), gate = (vd >= 0 || eg.some(function (o) { return isVoteGate(cm[o.s.char]); })) ? eg.map(function (o) { return o.i; }) : null;   /* 부두술사가 있으면 부두술사와 죽은 사람만(2026-12-05 여행자) */
    return state.seats.map(function (x, i) { return { x: x, i: i }; }).filter(function (o) {
      if (gate && gate.indexOf(o.i) < 0 && cur.indexOf(o.i) < 0) return false;
      return o.x.char && cm[o.x.char].team !== 'host' && (vd >= 0 || !pubDead(o.x) || (o.x.rem || []).indexOf('유령표') >= 0 || (o.x.rem || []).indexOf('두 몫') >= 0 || cur.indexOf(o.i) >= 0); })
      .map(function (o) { var l = seatLabel(o.i); l.weight = voteWeight(o.i); l.ghost = pubDead(o.x); return l; });
  }
  /* 처형 문 — 웹 낮 «처형 확인»과 같은 잣대: 최다표 1명 + 문턱 이상일 때만 그 사람 처형. 동수·문턱 미달이면 처형 없이 밤으로 (2026-09-29 격차 3차 — 아이폰은 아무 후보나 처형 단추가 있었다) */
  function execGate(plain) {   // plain — 큰 화면용(집행 판사를 썼는지 드러내지 않는다)
    var two = plain ? [] : execPairLeft(); if (two.length) { var ks2 = two.map(function (x) { return dayRec().noms.indexOf(x); }); return { ok: true, k: ks2[0], ks: ks2, leaders: [], lead: two[0].v || 0, need: execNeed(), reason: null }; }   /* 집행 판사(2026-12-23) — 오늘은 표가 가장 많은 두 사람을 차례로. 첫 사람을 처형한 뒤에도 둘째가 남는다 */
    var D = dayRec(), need = execNeed(), open = (D.noms || []).filter(function (x) { return !x.done; });
    /* 처형은 하루 1회(웹 uiDayExec 의 execedToday 와 같은 잣대) — 처형한 지명을 빼고 남은 최다를 다시 뽑으면 둘째 득표자에게 처형 단추가 켜진다(2026-10-04 햇살님 스크린샷). 금부도사 같은 예외는 «예외로 처형» 길로 */
    var nT = state.nights || 1;
    if ((D.noms || []).some(function (x) { return x.done; }) || state.seats.some(function (x) { return x && x.dead && x.cause === 'exec' && x.causeN === nT; }))
      return { ok: false, k: -1, leaders: [], lead: 0, need: need, reason: SAY('ms.gate.doneToday'), done: true };
    var lead = open.length ? Math.max.apply(null, open.map(function (x) { return x.v || 0; })) : 0;
    var leaders = open.filter(function (x) { return (x.v || 0) === lead && lead > 0; }), ok = leaders.length === 1 && lead >= need;
    var reason = ok ? null : leaders.length > 1 ? SAY('ms.gate.tie', { n: lead }) : lead ? SAY('ms.gate.below', { n: lead, need: need }) : null;
    /* 표를 넘긴 뒤 처형 전에 다른 일로 먼저 죽은 사람(장승의 지명 등) — 처형할 사람이 없다. 전엔 «처형» 단추가 남고 눌러도 아무 일 없이 «됨»만 나왔다(2026-12-25). 죽은 척(좀비류)은 s.dead 가 아니라 그대로 처형한다 */
    if (ok && state.seats[leaders[0].t].dead) { ok = false; reason = SAY('rej.deadOrNoSeat'); }
    return { ok: ok, k: ok ? D.noms.indexOf(leaders[0]) : -1, leaders: leaders, lead: lead, need: need, reason: reason };
  }
  /* 처형 개입(6-13) — 처형할 지명(단독 최다·문턱)엔 망나니 반전·출두 무산, 투표를 마친 다른 지명엔 출두 통과. 오늘 처형이 끝났으면 없음 */
  function execActs(o, k, G) { if (o.done || G.done || hubRep() === 'mafia') return [];
    var a = []; if (k === G.k) { if (execActOk('reverse', o)) a.push('reverse'); if (execActOk('void', o)) a.push('void'); }
    else if (o.need !== undefined && execActOk('pass', o)) a.push('pass');
    return a; }
  /* 처형 결과 — 모두에게 말할 것(공개 생사: 죽은 척은 죽었다고) / 진행자만 알 것(실제로는 살아 있음). 2026-11-02 «결과 발표해도 안 죽는 직업, 가짜 죽음 직업» */
  function execSay(o) { var s = state.seats[o.t], who = seatText(o.t), rv = revealKo(s), j = o.standIn;
    return pubDead(s) ? SAY('ms.ex.sayDied', { p: who }) + (rv ? ' · ' + rv : '') : SAY('ms.ex.sayAlive', { p: who }) + (typeof j === 'number' && pubDead(state.seats[j]) ? ' · ' + SAY('ms.ex.sayStandIn', { p: seatText(j) }) : ''); }   // 대역 배우 — 고른 사람이 대신 죽었다
  function execHostNote(o) { var s = state.seats[o.t]; return s && pubDead(s) && !s.dead ? SAY('ms.ex.hostOnly') + (o.blockedBy ? '(' + tokNames(o.blockedBy) + ')' : '') : null; }
  function day() {
    if (state.phase !== 'day') return null;
    var pend = null; try { pend = pendingResult(); } catch (e) { 드러냄('native_core.day', e); }   // 처형해 봤다가 되돌리므로 다른 것을 읽기 전에 먼저(되돌린 뒤의 판을 읽어야 한다)
    var D = dayRec(), n = state.nights || 1, cm = CMAP();
    var alive = state.seats.filter(function (x) { return x.char && !pubDead(x) && cm[x.char].team !== 'host'; }).length;   // 공개 생사(죽은 척) — voterCount 와 같은 잣대
    var G = execGate();
    var M = { title: SAY('ui.dayN', { n: dayNo(n) }), dayN: dayNo(n), announced: !!D.announced, need: execNeed(), alive: alive,
      /* 아침 발표 대본(2026-10-04 햇살님 «발표는 대본을 좀 써 주면») — 진행자가 읽는 두 줄. 이름만, 사인 없음 */
      script: dayNarr().lines, scriptPlan: dayNarr().plan,   // 아침 발표 대본 — 화면 줄(이름)과 읽어 주기 순서(이름 대신 자리 번호). 원본 tools/진행목소리/대본.js
      nominators: hostNomSeat() >= 0 ? [] : uiDayNomIdxs().map(seatLabel), hostNom: hostNomSeat() >= 0 ? SAY('dy.hostNom') : undefined,   /* 주교 — 지명은 진행자만(2026-12-05 여행자) */
      targets: state.seats.map(function (x, i) { return x.char && cm[x.char].team !== 'host' && !x.dead && !D.noms.some(function (o) { return o.t === i; }) && !(D.exiles || []).some(function (e) { return e.t === i && !e.done; }) ? seatLabel(i) : null; }).filter(Boolean),
      /* 추방(여행자) — 지명과 따로. 문턱은 죽은 사람 포함 전원의 절반, 투표는 모두(유령표 안 씀) */
      exiles: (D.exiles || []).map(function (e, k) { return { k: k, target: seatLabel(e.t), who: seatText(e.t), votes: e.v || 0, voters: e.voters || [], need: exileNeed(), done: !!e.done, sub: SAY('dy.exile.sub', { n: exileVoters().length }),
        votesText: SAY('dy.exile.votes', { n: e.v || 0, m: exileNeed() }), doTitle: SAY('dy.exile.do'), doneText: SAY('dy.exile.done') }; }),
      exilePool: (D.exiles || []).length ? exileVoters().map(seatLabel) : undefined,
      plurality: voudonSeat() >= 0 ? SAY('dy.plural.note') : undefined,   /* 부두술사 — 과반이 아니라 최다 득표(화면에 띄울 글) */
      swap: (function () { var j = matronSeat(); if (j < 0 || gameEnded()) return null; return { used: daySwapUsed(), max: DAY_SWAP_MAX, title: SAY('dy.swap.title'), sub: SAY('dy.swap.sub', { r: state.seats[j].char, n: daySwapUsed(), m: DAY_SWAP_MAX }), pick: SAY('dy.swap.pick'), go: SAY('dy.swap.go') }; })(),   /* 여관 어멈 — 낮 맨 위 «자리 바꾸기» 줄 */
      noms: D.noms.map(function (o, k) { var due = G.ks ? G.ks.indexOf(k) >= 0 : k === G.k, tk = !o.done && G.ks ? (due ? 'lead' : null) : !o.done && G.leaders.indexOf(o) >= 0 ? (G.leaders.length > 1 ? 'tie' : (G.ok ? 'lead' : null)) : null, st = tk === 'tie' ? SAY('ui.tie') : tk === 'lead' ? (G.ks ? SAY('dy.two.tag') : SAY('ui.lead')) : null;   // tagKind — 화면은 글 대신 이 코드로 색을 가른다(2026-11-04)
        var pv = null; if (k === G.k) { try { var v = execVerdicts(state.seats[o.t], o.t).find(function (x) { return x.lv === 'end'; }); if (v) pv = winText(v); } catch (e) { 드러냄('native_core.day', e); } }
        return { k: k, target: seatLabel(o.t), by: o.by === null || o.by === undefined ? null : seatLabel(o.by), votes: o.v || 0, votesText: voudonSeat() >= 0 ? SAY('ui.votes', { n: o.v || 0 }) : undefined, voters: (o.voters || []).length ? o.voters : [], done: !!o.done,
        blocked: o.blockedBy || null, dead: !!(state.seats[o.t] && state.seats[o.t].dead), reveal: o.done ? revealKo(state.seats[o.t]) : null, status: execStatus(o), canExecute: due, tag: st, tagKind: tk, preview: pv, saved: !!o.saved,
        acts: execActs(o, k, G), actTitles: (function () { var rv = execActSeat('reverse'); if (rv >= 0) return { reverse: SAY('dy.act.reverse', { r: state.seats[rv].char }) };   /* 단추에 그 판의 직업 이름으로(사형집행인 · 망나니, 2026-12-23) */
          var j = execActSeat('void'); if (j < 0 || !POL(cm[state.seats[j].char], 'notOwnNom')) return undefined; var r = state.seats[j].char; return { pass: SAY('dy.judge.pass', { r: r }), void: SAY('dy.judge.void', { r: r }) }; })(), said: !!o.said, say: o.done ? execSay(o) : null, hostNote: o.done ? execHostNote(o) : null }; }),   // 망나니 반전·출두(통과·무산) — 처형 확인 칸 단추(6-13)
      /* 동수(2026-10-04 햇살님 시안 C «선택지 주자») — 문턱 넘은 최다가 둘 이상이면 진행자가 고른다: 처형 없음(규칙)·결선 투표·다시 지명 */
      tie: (function () { if (D.noms.some(function (o) { return o.done; })) return null; if (D.tieNone) return { state: 'none' };
        return G.leaders.length > 1 && G.lead >= G.need ? { state: 'open', names: G.leaders.map(function (o) { return seatLabel(o.t); }) } : null; })(),
      mafia: hubRep() === 'mafia', tieVoid: D.tieVoid ? D.tieVoid.map(seatLabel) : null,   // 오리지널 마피아 낮 — 지목받은 사람 → 살린다·죽인다, 동수 무효
      /* 처형만 누르면 판이 끝나는 상태 — 처형 버튼 대신 승패 판정을 앞세운다(2026-09-30 햇살님 «끝났다고 판단해서 처형 안 누르고 얼렁뚱땅 끝나버릴 수 있으니까»). 실제로 처형해 본 뒤 되돌린 판정이라 사후 능력·계승까지 본 값 */
      endIfExecuted: (function () { var pr = pend; if (!pr || pr.how !== '처형 가정') return null; var k = D.noms.findIndex(function (o) { return o.t === pr.seat - 1 && !o.done; }); if (k < 0) return null;
        return { k: k, seat: pr.seat, winner: pr.winner, winnerKo: winKoOf(pr.winner, pr.wg), text: SAY('ui.execWin', { s: seatText(pr.seat - 1), w: winKoOf(pr.winner, pr.wg) }) }; })(),   // 오리지널은 이긴 조직으로(마피아·삼합회)
      noExecReason: D.noms.some(function (o) { return o.done; }) ? null : G.reason,
      executed: D.noms.some(function (o) { return o.done; }),
      notes: [].concat.apply([], (D.notes || []).map(function (h) { var c = D.noteK && D.noteK[h];   /* 글·단추 모두 코드(noteK·noteA) */
        if (!c) { 드러냄('native_core.notes', new Error('코드 없는 낮 알림')); return []; }
        return [{ kind: 'text', text: prText(c), label: null, call: null, on: false }].concat(actItems((D.noteA && D.noteA[h]) || [])); })).concat(voudonSeat() < 0 && voterCount() !== alive ? [{ kind: 'text', text: SAY('ms.judgesOnly', { n: voterCount() }), label: null, call: null, on: false }] : [])
        .concat(voudonSeat() >= 0 ? [{ kind: 'text', text: SAY('dy.voudon', { r: state.seats[voudonSeat()].char }), label: null, call: null, on: false }] : [])
        .concat(hostNomSeat() >= 0 ? [{ kind: 'text', text: SAY('dy.bishop', { r: state.seats[hostNomSeat()].char }), label: null, call: null, on: false }] : []).concat(actItems(twoActs())).concat(actItems(gutActs())).concat(actItems(caseActs())).concat(actItems(phraseActs())).concat(joinNotes()),   // 판사 모드 — 문턱이 생존 수보다 낮은 까닭(웹 dayBriefHtml)
      special: actItems(spActs()), verdict: verdict(),
      /* 슬레이어 쏘기(2026-11-14 햇살님) — 이 모드 직업 목록에 낮 판정형 능력(사냥꾼·슬레이어)이 있으면 낮 화면 맨 위 «쏘기» 줄. 판에 없어도 보인다(누구나 흉내). 첫 지명 뒤엔 잠김 */
      truths: gameEnded() ? [] : condKillSeats().map(function (i) { return { seat: seatLabel(i), who: seatText(i), title: SAY('dy.truth', { r: CMAP()[state.seats[i].char].id }), on: condKillMarked(i), call: 'spTrue(' + i + ')' }; }),   /* 험담꾼·이야기꾼 — 낮 화면 맨 위 «발언이 참» 스위치(2026-12-05 햇살님 «1번 가») */
      slay: (function () { var has = CHARS().some(function (c) { var R = pickRuleOf(c) || {}; return /^killif:/.test(R.act || '') && (R.when || []).indexOf('day') >= 0; });
        if (!has || hubRep() === 'mafia') return null;
        return { open: !(D.noms || []).length && !gameEnded(), shots: (D.slays || []).map(function (x) { return { by: seatLabel(x.by), target: seatLabel(x.t), hit: !!x.hit }; }) }; })(),
      duel: (function () { var du = (state.special || {}).duel; if (!du) return null;   /* 걀레른 파국 → 결전(2026-11-20, core/바뀐능력.js) */
        return { pool: du.pool.map(seatLabel), round: du.round, died: (du.died || []).map(seatLabel), blocked: (du.blocked || []).map(function (b) { return seatLabel(b.i); }), result: du.result || null, exec: du.exec === undefined ? null : seatLabel(du.exec) }; })() };
    M.mday = mafiaDay(M, D);   // 오리지널 마피아 낮 걸음 — 토론 → 지목 → 최후 변론 → 찬반 → 결과(2026-11-25 햇살님 «진행자 폰에 단계별 할 말 띄우고 최후 변론·찬반 넣어», 시안 가)
    M.next = dayNext(M, D);
    try { botDay(M, D); } catch (e) { 드러냄('native_core.botDay', e); }   // 연습판 가상 참가자 — 지명·손 든 사람·발언 참(2026-12-05)
    M.undo = (function () { if (!M.announced) return null;
      if (M.mday) { var st = M.mday.step; if (st === 'vote') return { cmd: 'day.mStep', how: 'defense' }; if (st === 'defense') return { cmd: 'day.mPick', how: 'undo' }; if (st === 'pick') return D.mtie ? { cmd: 'day.mPick', how: 'undo' } : { cmd: 'day.mStep', how: 'talk' }; }   /* 낮 하단 가운데 왼쪽 ↺ — 처형 없음·처형·결과 발표를 한 걸음씩 되돌린다(2026-11-16 햇살님 «되돌리기 버튼은 중앙버튼 왼쪽에 넣자 아이콘으로») */
      if (D.noExec) return { cmd: 'day.noExec', how: 'undo' };
      if (D.tieNone) return { cmd: 'day.tie', how: 'undo' };
      var dn = null; (D.noms || []).forEach(function (o, k) { if (o.done) dn = k; });
      if (dn === null) return null;
      return D.noms[dn].said ? { cmd: 'day.announceExec', k: dn, how: 'undo' } : { cmd: 'day.executeUndo', k: dn }; })();
    return M;
  }
  /* 오리지널 마피아 낮 걸음(2026-11-25) — 10/3 확정(지목은 적지 않음 · 손 세어 살린다/죽인다 · 표 계산 없음)은 그대로, 그 위에 진행자가 할 말을 걸음마다.
     D.mstep: 없음=토론 · pick · defense · vote. D.mq: 찬반할 사람(한 명). D.mtie: 동률자 — 이들만 두고 다시 동시 지목(2026-12-03 햇살님 결정 3, 될 때까지).
     D.mtieH: 앞선 동률들(되돌리기용) · D.mtieFrom: 후보를 고른 동률(되돌리면 그 동률로). 판정이 나서 D.mq 가 비면 결과(기존 처형 결과 발표·밤 흐름) */
  /* 조직의 모의 카드(2026-11-25) — 대표 좌석 하나만 보이면 그 사람 혼자 고르는 줄 안다. 산 조직원 전부를 깨우고, 함께 한 명을 정해 가리키게 한다.
     open = 깨울 때 할 말(눈 뜨기 · 함께 정해 가리키기), close = 고른 뒤(눈 감기). 음성은 상견례 녹음(tools/진행목소리/상견례.js)과 같은 글 */
  /* 판 중에 조직에 들어온 사람(잠복한 카르텔·접선한 스파이) — 처음 같이 깨는 밤까지 «새로 합류». 그 사람은 «마피아는 눈을 떠 주세요»에 자기가 든 줄 모르니 진행자가 어깨를 두드려 깨운다(2026-11-25 햇살님 «중간에 합류하는 직업에 대한 것도 확실하게») */
  function joinFresh(i) { var s = state.seats[i]; return !!s && (s.rem || []).some(function (r) { return tokConv(r) === 'join'; }) && !(state.joinTold || {})[i]; }
  function groupWake(o, nm) { var gk = nm || groupKo(o.group), live = (o.seats || []).filter(function (m) { return m.s && !m.s.dead; }), who = live.map(function (m) { var p = seatLabel(m.i); p.fresh = joinFresh(m.i); return p; });
    var fr = who.filter(function (p) { return p.fresh; }), frText = fr.map(function (p) { return seatNo(p.number); }).join(', ');
    var open = [SAY('mt.say.groupOpen', { g: gk })].concat(fr.length ? [SAY('mt.say.joinTap')] : [], [SAY('mt.say.groupPick')]);
    return { name: gk, who: who, whoText: who.map(function (p) { return seatNo(p.number) + ' ' + p.name; }).join(' · '), seatsText: who.map(function (p) { return seatNo(p.number); }).join(', '),   // 자리 꼴은 말 팩(_seat)으로 — 화면이 «N번»을 만들지 않게
      open: open, close: [SAY('mt.close')], fresh: fr.length ? SAY('nc.groupFresh', { s: frText }) : null, freshTag: fr.length ? SAY('nc.groupFreshTag') : null }; }
  /* 잠복한 카르텔 합류 — 원작 «조직 하나가 전멸하면 즉시 그 조직의 일원이 된다». 경고만 띄우고 진행자가 자리를 찾아 표식을 붙이던 것을 명령마다 코어가 바로 붙인다(2026-11-25).
     전멸한 조직이 하나일 때만 — 둘이면 어디로 갈지 진행자 몫(기존 경고 그대로). 자동으로 넣은 합류는 그 조직이 되살아나면(살리기·되돌리기) 걷고, 진행자가 표식을 떼면 다시 붙이지 않는다 */
  function joinNotes() { var A = state.joinAuto || {}, cm = CMAP();   // 낮 알림 — 코어가 넣은 합류를 진행자가 놓치지 않게(같이 깨우기 전까지)
    return Object.keys(A).filter(function (k) { return A[k] === 1 && joinFresh(+k); }).map(function (k) { var i = +k, s = state.seats[i];
      return { kind: 'text', text: SAY('nc.joinedNote', { s: seatText(i), r: cm[s.char].ko, g: groupKo(state.joinAt[i]) }), label: null, call: null, on: false }; }); }
  function omAutoJoin() {   // joinAuto[자리] — 1 코어가 넣음 · 0 진행자가 뗌(전멸이 이어지는 동안 다시 붙이지 않는다). 조직 이름은 joinAt 에만(개념 저장 규칙)
    if (ED().winRules !== 'original-mafia') return;
    var cm = CMAP(), W = omWipedGroups(cm), A = state.joinAuto || {};
    Object.keys(A).forEach(function (k) { var i = +k, s = state.seats[i], isJ = function (r) { return tokConv(r) === 'join'; }, has = !!s && (s.rem || []).some(isJ), g = (state.joinAt || {})[i];
      if (!s) { delete A[k]; return; }
      if (A[k] === 1 && !has) { A[k] = 0; return; }
      if (A[k] === 1 && g && W.indexOf(g) < 0) { s.rem.filter(isJ).forEach(function (r) { tokAtDel(i, r); }); s.rem = s.rem.filter(function (r) { return !isJ(r); }); delete state.joinAt[i]; if (state.joinTold) delete state.joinTold[i]; delete A[k]; return; }   // 조직이 되살아남
      if (A[k] === 0 && !W.length) delete A[k]; });
    /* 두 조직이 한꺼번에 전멸해도 합류하고 판을 이어 간다(2026-11-29 햇살님 결정 13 — 전엔 진행자 몫이라 «합류»와 «시민 승리»가 함께 떴다). 들어갈 조직 = 더 나중에 무너진 조직(마지막 죽음이 늦은 쪽), 같으면 앞 조직 */
    var lastN = function (g) { return state.seats.reduce(function (m, x) { var c = x.char && cm[x.char]; return c && x.dead && charGroup(c) === g ? Math.max(m, x.causeN || 0) : m; }, 0); };
    var joinG = W.slice().sort(function (a, b) { return lastN(b) - lastN(a); })[0];
    if (W.length >= 1) state.seats.forEach(function (s, i) { var c = s.char && cm[s.char];
      if (!c || s.dead || A[i] !== undefined || charGroup(c) !== 'solo' || !(c.tk || []).some(function (r) { return tokConv(r) === 'join'; }) || (s.rem || []).some(function (r) { return tokConv(r) === 'join'; })) return;
      s.rem = s.rem || []; s.rem.push('합류'); tokAtSet(i, '합류'); state.joinAt = state.joinAt || {}; state.joinAt[i] = joinG; A[i] = 1; });
    if (Object.keys(A).length) state.joinAuto = A; else delete state.joinAuto; }
  function groupSideKo(o) { var m = (o.seats || [])[0], cm = CMAP(); return m && m.s && cm[m.s.char] ? sideKoOf(cm[m.s.char]) : sideKoOf(o.c); }   // 조직 카드의 편 — 조직원의 편(카드 자체엔 편이 없어 «시민 편»으로 나왔다)
  function mafiaDay(M, D) {
    if (!M.mafia || !M.announced || M.ended || M.tieVoid) return null;   // tieVoid — 2026-12-03 전에 «동수 무효»로 닫은 옛 낮(되읽기만)
    var q = D.mq || [], tie = (D.mtie || []).length > 1 ? D.mtie : null;
    var step = q.length ? (D.mstep === 'vote' ? 'vote' : 'defense') : (D.noms.length || M.executed ? 'result' : (D.mstep === 'pick' || tie ? 'pick' : 'talk'));
    var who = q.length ? seatLabel(q[0]) : null, p = who ? seatNo(who.number) + ' ' + who.name : '';
    /* 찬반(2026-12-03 햇살님 결정 1·2) — 투표권자(판사가 살아 있으면 판사만, eligibleVoters)의 과반 floor(n/2)+1 이 찬성하면 처형. 후보도 투표권자에 든다.
       판사만 찬반이면 과반도 살아 있는 판사 기준(가정 — 2026-12-03 보고에 밝힘). 첫 낮 토론 앞엔 판사 공개(직업 글 «첫 낮에 판사임을 공개하고 확인받습니다») */
    var ev = eligibleVoters(), need = mafiaNeed(ev.length), judged = ev.length < M.alive;
    var key = step === 'vote' && judged ? 'voteJudge' : step === 'pick' && tie ? 'repick' : step;
    var line = step === 'result' ? null : SAY('mt.day.line.' + key, { p: p, n: need });
    if (step === 'talk' && judged && M.dayN === 1) line = SAY('mt.day.line.judgeReveal') + ' ' + line;
    return { step: step, steps: ['talk', 'pick', 'defense', 'vote', 'result'].map(function (k) { return { k: k, label: SAY('mt.day.step.' + k) }; }),
      line: line, judged: judged, who: who, tie: tie ? tie.map(seatLabel) : null,   // tie — 동률자(이 사람들만 두고 다시 동시 지목, 결정 3)
      voters: ev.map(function (o) { return seatLabel(o.i); }), need: need };   // 찬반 — 문질러 고를 투표권자 · 과반 수(결정 4)
  }
  function mafiaNeed(n) { return Math.floor(n / 2) + 1; }   // 과반 — 7명이면 4, 6명이면 4(절반 3은 처형 아님). 범용 문턱(게임룰-014, ceil)과 다르다
  /* 찬반 결과 한 줄(큰 화면) — 처형·살림 지명 줄에 남긴 찬성 수·투표권자·과반 */
  function mafiaTally(o) { return o && typeof o.yes === 'number' ? { yes: o.yes, of: o.alive || 0, need: o.need || 0, judges: !!o.judged } : null; }
  /* 낮 하단 주 행동 — 지금 낮의 다음 할 일 하나(2026-11-02 햇살님 B-2 «실수할 수 없는 리듬과 유도»). 밤 카드 primaryTitle 과 같은 자리.
     순서: 아침 발표 → (처형했으면) 처형 결과 발표 → 오늘 처형이 끝났으면 밤 → 처형하면 판 끝 → 동수 미정이면 규칙(처형 없음) → 단독 최다·문턱 넘음이면 처형 → 밤.
     판 끝(verdict end)은 화면이 «결과 확인하고 저장»으로 따로 본다. 확실하지 않은 건 «밤으로» — 코어가 미처리 처형을 다시 묻는다(token night) */
  function dayNext(M, D) {
    if (!M.announced) return { kind: 'announce', title: SAY('ui.announced'), cmd: 'day.announce' };
    var du = duskDue(); if (du.length && !M.noms.length) return { kind: 'dusk', title: SAY('dy.btn.dusk', { s: du }), cmd: 'day.dusk', danger: true };   /* 해 질 녘(기본판 2단계) — 토론을 마치고 지명으로 넘어갈 때 죽는 사람 */
    var pl = M.executed ? execPairLeft()[0] : null; if (pl) return { kind: 'execute', title: SAY('ui.execSeat', { s: seatText(pl.t) }), cmd: 'day.execute', k: D.noms.indexOf(pl), danger: true };   /* 집행 판사 — 둘째도 처형한 뒤 결과를 차례로 발표 */
    var night = function () { var h = holdDue(); return h.length ? { kind: 'holdEnd', title: SAY('dy.btn.holdEnd', { s: h }), cmd: 'day.holdEnd', danger: true } : { kind: 'night', title: SAY('ui.toNight'), cmd: 'phase.enterNight' }; };   /* 버티던 광부 — 처형이 끝난 뒤 밤으로 가기 전에 */
    var unsaid = M.noms.filter(function (x) { return x.done && !x.said; })[0];
    if (unsaid) return { kind: 'announceExec', title: SAY('ms.btn.announced'), cmd: 'day.announceExec', k: unsaid.k };
    if (M.executed || (M.mafia && M.tieVoid)) return night();
    if (M.mday && M.mday.step !== 'result') { var ms = M.mday.step;
      if (ms === 'talk') return { kind: 'mTalk', title: SAY('mt.day.btn.pick'), cmd: 'day.mStep', how: 'pick' };
      if (ms === 'pick') return { kind: 'mPick', title: SAY('mt.day.btn.choose'), cmd: 'day.mPick' };   // 화면이 지목받은 사람 고르기를 연다
      if (ms === 'defense') return { kind: 'mDefense', title: SAY('mt.day.btn.vote'), cmd: 'day.mStep', how: 'vote' };
      return { kind: 'mVote', title: SAY('mt.day.step.vote'), cmd: 'day.verdict' }; }   // 화면이 살린다·죽인다 둘을 띄운다(target 은 mday.who)
    if (M.endIfExecuted) return { kind: 'execFinish', title: SAY('ms.btn.execFinish', { t: M.endIfExecuted.winnerKo }), cmd: 'day.executeAndFinish', k: M.endIfExecuted.k, danger: true };
    if (M.tie && M.tie.state === 'open') return { kind: 'tieNone', title: SAY('ms.btn.tieNone'), cmd: 'day.tie', how: 'none' };
    var ex = M.mafia ? null : M.noms.filter(function (x) { return x.canExecute && !x.done; })[0];
    if (ex) return { kind: 'execute', title: SAY('ui.execSeat', { s: seatNo(ex.target.number) + ' ' + ex.target.name }), cmd: 'day.execute', k: ex.k, danger: true };
    if (!D.noExec && !(M.tie && M.tie.state === 'none')) return { kind: 'noExec', title: SAY('rpl.h.dayNone'), cmd: 'day.noExec' };   // 처형할 사람이 없으면 «처형 없음»을 확인받은 뒤에야 밤(2026-11-16 햇살님 «처형없음 버튼 … 확인 한번더 … 그 다음 밤으로»)
    return night();
  }
  /* 찬반 결과를 되돌린 자리 — 지명 줄을 걷고 그 사람 찬반 걸음으로(살림·처형 공통) */
  function backToVerdict(k) { var t = dayRec().noms[k].t; dayNomRemove(k); var D = dayRec(); D.mq = [t].concat((D.mq || []).filter(function (i) { return i !== t; })); D.mstep = 'vote'; save(); }

  /* 큰 화면 공개 투영(2026-10-02, docs/큰화면_공개데이터_계약_v1.md · 코덱스 검토 반영) — 이 허용목록 밖의 값은 내보내지 않는다.
     직업·진영·직업 id·표식·회원 id·집계 중 득표·처형 미리보기는 정체 정보라 넣지 않는다. 자리 id 는 명단 pid 대신 자리 번호.
     생사·유령표는 «공개 스냅샷» — 준비 중·발표한 낮·끝난 판에서만 실제 값을 찍어 두고, 밤과 발표 전 아침엔 찍어 둔 것만 보인다(밤 사망·부활·유령표 변화 모두 가림).
     스냅샷·처음 구성·revision 은 판 저장본이 아니라 따로(dangsan_display_pub) — 판 모양 가드를 건드리지 않고, 앱을 다시 켜도 revision 이 이어진다.
     투표 확정 표식은 n.need(uiDayVoteCommit 만 적는다) — done 은 처형 완료.
     ponytail: 처형 뒤 예외로 다시 지명해도 처형 장면이 앞선다 — 추가 처형 모드를 붙일 때. 아이폰 voting 은 presenter 이벤트를 붙일 때. */
  var PUB_KEY = 'dangsan_display_pub';
  function pubState(epoch) { var P = {}; try { P = JSON.parse(localStorage.getItem(PUB_KEY) || 'null') || {}; } catch (e) { 드러냄('native_core.pubState', e); }
    return P.epoch === epoch ? P : { epoch: epoch, rev: P.rev || 0 }; }   // 판이 바뀌면 스냅샷·구성은 비우고 revision 은 이어서
  function pubSave(P) { localStorage.setItem(PUB_KEY, J(P)); }
  /* 판을 끝내면 state.log 가 보관으로 넘어가 비는데, 끝난 화면은 그 판의 번호를 그대로 실어야 한다 —
     참가자 복기·메모 복기가 이 번호로 서버의 판을 찾는다(2026-11-24 다듬기: 끝나면 null → «none»이라 영영 못 찾음). */
  /* 판 도중 자리를 빼면 뒤 자리 순번이 하나씩 당겨진다. 공개 스냅샷은 순번으로 적혀 있어 같이 당기지 않으면
     큰 화면에서 산 사람이 죽은 걸로, 죽은 사람이 산 걸로 나오고 «판 흐름»의 지난 사망·처형 이름이 판 끝까지 어긋났다(2026-11-24 재현).
     뺀 사람의 지난 사망은 흐름에서 빠지고, 뺀 사람의 처형 기록은 그 낮 «처형 없음»처럼 비운다(가리킬 자리가 없다). */
  function pubSeatRemoved(i) { try {
    var P = pubState(pubEpoch()), FZ = P.fz || {};
    if (Array.isArray(P.seats)) P.seats.splice(i, 1);
    Object.keys(FZ).forEach(function (k) { var v = FZ[k];
      if (k.charAt(0) === 'n' && Array.isArray(v)) FZ[k] = v.map(function (id) { var j = +String(id).slice(1) - 1; return j === i ? null : 's' + ((j > i ? j - 1 : j) + 1); }).filter(Boolean);
      else if (k.charAt(0) === 'd' && v && typeof v.t === 'number') FZ[k] = v.t === i ? null : (v.t > i ? Object.assign({}, v, { t: v.t - 1 }) : v); });
    pubSave(P); } catch (e) { 드러냄('native_core.pubSeatRemoved', e); } }
  function pubEpoch() { if (!firstNightBegun()) return null; var L = state.log || endLog(); return L ? (L.uuid || L.id || null) : null; }
  /* 조회는 마지막 확정본만 읽는다. 부팅 준비와 성공 명령이 공개 본문·스냅샷을 함께 갱신한다.
     조회 중 dayRec·execGate를 부르거나 저장하지 않아, 연결 화면을 읽는 횟수가 판에 영향을 주지 않는다. */
  function displayPublic() {
    var P; try { P = JSON.parse(localStorage.getItem(PUB_KEY) || 'null'); } catch (e) { 드러냄('native_core.displayPublic', e); return null; }
    if (!P || !P.last) return null;
    try { var body = JSON.parse(P.last); body.revision = P.rev; return body; } catch (e) { 드러냄('native_core.displayPublic', e); return null; }
  }
  /* 사각 실제 칸(2026-10-06 코덱스 요청 «사각 전수 — 공개 실제 칸») — 진행자 판 board() 와 같은 칸 계산, 공개 자리 번호(s1…)만. 빈자리는 seatId null. 직업·표식은 안 싣는다 */
  function pubBoard() {
    if (state.layout !== 'rect') return null;
    var P = rectPositions(), c = state.cols, r = state.rows, gaps = new Set(normGaps()), order = seatCells(), n = (state.seats || []).length;
    return { rows: r || 0, cols: c || 0, cells: P.map(function (p, cell) {
      var col = c < 2 ? 0 : Math.round((p.x - 13) / 74 * (c - 1)), row = r < 2 ? 0 : Math.round((p.y - 15) / 70 * (r - 1)), si = gaps.has(cell) ? -1 : order.indexOf(cell);
      return { id: cell, row: row, col: col, seatId: si >= 0 && si < n ? 's' + (si + 1) : null }; }) };
  }
  /* 큰 화면 대기(2026-10-06 햇살님 «게임 시작 전 대기 화면 — 참가 QR») — 광장 체크인 코드·이름·들어온 사람은 진행자 화면이 display.plaza 로 넣는다.
     판을 시작하기 전, 진행자가 자리 잡기(준비 명령)를 하기 전까지 대기. «한 판 더»를 누르면 다시 대기 */
  var TVP_KEY = 'dangsan_tv_plaza', TVW_KEY = 'dangsan_tv_wait', TVC_KEY = 'dangsan_tv_cycle';   // TVC — 큰 화면 순환 표시 ring|card(진행자 기기 설정, 2026-10-25)
  function tvPlaza() { try { return JSON.parse(localStorage.getItem(TVP_KEY) || 'null'); } catch (e) { 드러냄('native_core.tvPlaza', e); return null; } }
  var PREP_CMD = /^board\.|^preparation\.commitPeople$|^handoff\.|^roles\.assign$/;   // 자리 배치를 실제로 시작할 때만 대기 끝(2026-10-06 햇살님 «자리 배치 하기 전까진 대기로») — «새 판 준비»(preparation.enter)·계열·모드 고르기는 아직 대기
  /* 공개 사망의 까닭 — 큰 화면 자리에 «밤 = 달 · 처형 = ✕» 기호(2026-10-25 큰 화면 v5). 죽은 척은 그 표식이 붙은 때(낮이면 처형으로) */
  function pubCause(i) { var x = state.seats[i], f = null; try { f = fakeAt(i); } catch (e) { 드러냄('native_core.pubCause', e); }
    if (x && x.dead && x.late) return 'day';   // 버티던 광부 · 대역 배우 대신 처형된 사람 — 낮에 따로 죽는 연출
    if (x && x.dead) return x.cause === 'exec' ? 'exec' : (x.cause === 'day' || x.cause === 'curse') ? 'day' : 'night';   // 낮 저주(dayCurseKill)는 낮 사망
    return f && f.ph === 'day' ? 'exec' : 'night'; }
  function prepareDisplayPublic() {
    var tvw0 = localStorage.getItem(TVW_KEY), began0 = firstNightBegun(), old = began0 && gameEnded() && tvw0 === '2';   // '2' = 지난 판이 끝난 채로 새 판 자리 배치를 시작 — 지난 판 종료·복기 대신 새 준비 화면
    if (tvw0 === '2' && !(began0 && gameEnded())) { localStorage.setItem(TVW_KEY, '0'); tvw0 = '0'; }   // 새 판이 시작되면 보통으로
    var n = state.nights || 1, began = began0 && !old, ended = began && gameEnded(), isDay = began && !ended && state.phase === 'day';
    var D = isDay ? dayRec() : null, announced = !!(D && D.announced), P = pubState(pubEpoch());
    var sid = function (i) { return 's' + (i + 1); };
    /* 지난 일은 공개된 그때 값으로 얼린다(반증 검토 2026-10-25) — 밤에 되살아나거나 다시 죽어도 발표 전엔 판 흐름·지난 처형이 안 바뀐다. 공개 순간(발표한 낮·끝난 판)엔 오늘 것만 다시 잰다 */
    var snap = began && (ended || announced), FZ = P.fz || (P.fz = {});
    var frozen = function (key, today, live) { if ((snap && today) || !(key in FZ)) FZ[key] = live(); return FZ[key]; };
    var execOf = function (d) { return frozen('d' + d, d === n, function () {   // 그 낮 처형 — { t: 자리, died } | null. 그 낮 처형에서 죽은 척 = 공개 사망
      var done = (((state.days || {})[d] || {}).noms || []).filter(function (o) { return o.done; }).pop(), t = done ? done.t : (state.seats || []).findIndex(function (x) { return x && x.dead && x.cause === 'exec' && x.causeN === d; });
      if (t < 0) return null; var x = state.seats[t], f = fakeAt(t); return { t: t, died: !!(x && ((x.dead && x.cause === 'exec' && x.causeN === d) || (f && f.n === d && f.ph === 'day'))) }; }); };
    if (began && (ended || announced)) P.announcedThrough = Math.max(P.announcedThrough || 0, n);
    if (!began || ended || announced) P.seats = (state.seats || []).map(function (s, i) { var dead = began && pubDead(s);   // 공개 생사(index.html pubDead) — 죽은 척은 사망 · 유령표가 있는 걸로 — 표식 이름은 안 내보낸다
      var rv = null; if (dead) { try { rv = omDeathReveal(s); } catch (e) { 드러냄('native_core.prepareDisplayPublic', e); } }   // 오리지널 — 처형·체포로 죽은 사람만 'citizen'|'criminal'(게임룰-044). 발표 뒤에만 찍히는 이 묶음에 같이
      return { dead: dead, ghost: dead && ((s.rem || []).indexOf('유령표') >= 0 || (!s.dead && !villageType())), reveal: rv, cause: dead ? pubCause(i) : null }; });   // 죽은 척도 유령표를 받는다(fakeDeadMark, 유령표 쓰는 판) — 안 쓰는 판은 예전처럼 있음으로
    var seats = (state.seats || []).map(function (s, i) { var v = (P.seats && P.seats[i]) || { dead: false, ghost: false };
      return { id: sid(i), number: i + 1, name: s.name || '', dead: v.dead, ghost: v.ghost, reveal: v.reveal || null, cause: v.dead ? v.cause || pubCause(i) : null }; });   // 까닭도 공개 스냅샷에서(밤에 되살아나 바뀌어도 발표 전엔 그대로)
    var tvp = tvPlaza(), pot0 = (function () { try { return potNow(); } catch (e) { 드러냄('native_core.prepareDisplayPublic', e); return null; } })(), tvw = localStorage.getItem(TVW_KEY), waiting = pot0 && !pot0.practice && (tvw === '1' ? (!began || ended) : tvw !== '0' && tvw !== '2' && !began) ? { code: (tvp && tvp.code) || null, title: (pot0 && pot0.title) || (tvp && tvp.title) || '', date: (pot0 && pot0.dates && pot0.dates[0]) || null, people: ((tvp && tvp.people) || []).slice(0, 20), count: (tvp && typeof tvp.count === 'number') ? tvp.count : ((tvp && tvp.people) || []).length, notice: (pot0 && pot0.note) || null } : null;   // 이름은 열린 광장 것을 바로(이름을 바꾸면 그 자리에서), 날짜는 광장 연 날
    var scene = waiting ? 'waiting' : !began ? 'prep' : ended ? 'ended' : !isDay ? 'night' : !announced ? 'dawn' : 'discussion';
    var lpot = (function () { try { return potsAll().reduce(function (m, x) { return !m || (x.openedAt || 0) > (m.openedAt || 0) ? x : m; }, null); } catch (e) { 드러냄('native_core.prepareDisplayPublic', e); return null; } })();   // 가장 최근 광장 — 끝난 판은 기록이 보관으로 넘어가 판에서 광장을 못 찾는다
    var idle = !waiting && (((!began || ended) && ((!pot0 && !!(lpot && lpot.closedAt)) || (ended && tvw === '1'))) || (!began && tvw !== '0' && tvw !== '2'));   // 자리 잡기 전인데 대기 QR 이 없으면(광장이 없거나 체크인 코드가 아직 없음) 빈 자리 원 대신 빈 장면 — 큰 화면 기기의 대기 사진이 뜬다(2026-11-12 햇살님)   // 끝난 판에서 «한 판 더»(대기 표시 '1')를 눌렀는데 대기 QR 이 없으면 자리 잡기 전까지 같은 빈 장면(2026-10-26 햇살님 아침 선택 1-4 = ① — 지난 판 종료가 역할 나눌 때까지 다시 뜨던 것)   // 광장이 닫혔고 도는 판이 없으면 빈 화면 — 지난 판 종료·자리를 다시 띄우지 않는다(2026-10-25 햇살님 «닫은 광장에 이전 게임 화면이 나온다»)
    var noms = D ? D.noms || [] : [], G = isDay ? execGate(true) : null, nom = null, exec = null;
    var vo = typeof wz.voteOpen === 'number' && noms[wz.voteOpen] && !noms[wz.voteOpen].done ? wz.voteOpen : -1;
    var execd = noms.filter(function (o) { return o.done; }).pop(), execSeat = execd ? execd.t : (state.seats || []).findIndex(function (x) { return x && x.dead && x.cause === 'exec' && x.causeN === n; });
    if (execSeat < 0 && isDay) {   // 지명 밖 처형인데 살아남은 것(처형 방어·목숨 소진) — 판 기록의 오늘 «처형» 사건, 처형 취소로 되돌린 것은 뺀다(코덱스 재검토 C)
      var ev = (state.log && state.log.events) || [], live = {};
      ev.forEach(function (e) { if (!e.cancel && e.n === n && e.phase === 'day' && e.seat && evType(e) === 'execute') live[e.seat] = 1; });
      var ks = Object.keys(live); if (ks.length) execSeat = +ks[ks.length - 1] - 1; }
    if (announced && execSeat >= 0) { scene = 'execution'; exec = { targetId: sid(execSeat), died: !!(P.seats && P.seats[execSeat] && P.seats[execSeat].dead) }; }   // 공개 생사를 따른다(죽은 척도 사망)   // 지명 처형·하늘의 벌·좌석 처형 모두 — 안 죽은 처형은 지명 기록(done)으로
    else if (announced && noms.length) { var k = vo >= 0 ? vo : noms.length - 1, o = noms[k];
      scene = vo >= 0 ? 'voting' : o.need === undefined ? 'nomination' : 'confirmed';
      nom = { byId: o.by === null || o.by === undefined ? null : sid(o.by), targetId: sid(o.t) }; }
    /* 추방(여행자, 2026-12-05 햇살님 «큰 화면에도 추방 줄 뜨게») — 방금 다룬 것이 추방(D.exFocus)이면 지명 장면을 추방으로: 화살표·이름은 같은 틀, 문턱은 전원의 절반. 처형 장면이 우선 */
    var exs = D ? D.exiles || [] : [], exk = D && typeof D.exFocus === 'number' && exs[D.exFocus] && !exs[D.exFocus].done ? D.exFocus : -1, exNeed = exk >= 0 ? exileNeed() : null;
    if (announced && scene !== 'execution' && exk >= 0) { var exo = exs[exk]; scene = (exo.v || 0) > 0 ? 'confirmed' : 'nomination';
      nom = { byId: exo.by === null || exo.by === undefined ? null : sid(exo.by), targetId: sid(exo.t), kind: 'exile' }; }
    /* 오리지널 마피아 낮 걸음(2026-11-25) — 지목 · 최후 변론 · 찬반 · 살림을 화면에. 표 문턱이 없는 계열이라 «필요 N표»는 안 보낸다(살린 뒤 «지명 · 필요 N표»가 뜨던 것) */
    var mstep = null, mtally = null, mtie = null, om = isDay && announced && hubRep() === 'mafia';
    if (om && scene !== 'execution') { var mq = D.mq || [], sv = noms.filter(function (o) { return o.saved && !o.done; }).pop();
      if (mq.length) { scene = 'nomination'; nom = { byId: null, targetId: sid(mq[0]) }; mstep = D.mstep === 'vote' ? 'vote' : 'defense'; }
      else if (sv) { scene = 'nomination'; nom = { byId: null, targetId: sid(sv.t) }; mstep = 'saved'; mtally = mafiaTally(sv); }
      else if (D.tieVoid) { scene = 'discussion'; nom = null; mstep = 'tieVoid'; }   // 2026-12-03 전 옛 낮
      else if ((D.mtie || []).length > 1) { scene = 'discussion'; mstep = 'repick'; mtie = D.mtie.map(sid); }   // 동률 — 이 사람들만 두고 다시 지목(결정 3)
      else if (D.mstep === 'pick') { scene = 'discussion'; mstep = 'pick'; } }
    if (om && scene === 'execution' && execd) mtally = mafiaTally(execd);   // 처형 — 찬반 비율도(결정 6)
    /* 양손잡이·양크르의 둘째 표(sec)는 처형하기 전까지 드러내지 않는다 — 손 든 사람 수로 세고, 앞선 사람·문턱도 그 수로(결정 19번) */
    var shownVotes = function (o) { return Math.max(0, (o.v || 0) - (o.sec || 0)); }, secret = noms.some(function (o) { return o.sec && !o.done; }), leaders = G ? G.leaders : [];
    if (secret) { var open = noms.filter(function (o) { return o.need !== undefined && !o.done; }), top = Math.max.apply(null, open.map(shownVotes)); leaders = open.filter(function (o) { return shownVotes(o) === top; }); }
    var results = om ? [] : nom ? noms.filter(function (o) { return o.need !== undefined && !o.done; }).map(function (o) {
      var v = shownVotes(o), lead = leaders.indexOf(o) >= 0;
      return { id: 'n' + (noms.indexOf(o) + 1), targetId: sid(o.t), votes: v, neededVotes: o.need,
        status: lead && leaders.length > 1 && v >= G.need ? 'tied' : lead && (secret ? v >= G.need : G.ok) ? 'leading' : v >= G.need ? 'qualified' : 'below' }; }) : [];
    if (exk >= 0 && nom && nom.kind === 'exile') results = [{ id: 'e' + (exk + 1), targetId: sid(exs[exk].t), votes: exs[exk].v || 0, neededVotes: exNeed, status: (exs[exk].v || 0) >= exNeed ? 'qualified' : 'below' }];   /* 추방 줄 — 문턱은 전원의 절반 */
    if (!isDay) P.timer = null;   // 화면 쪽 타이머(display.setTimer)는 그 낮에만
    var timer = null; if (scene === 'discussion' && P.timer) { timer = Object.assign({}, P.timer); delete timer.n; }   // n(그날)은 음악 판정용 — 화면엔 안 보낸다
    else if (scene === 'discussion' && typeof tm !== 'undefined') {
      if (tm.on) timer = { state: tm.paused ? 'paused' : 'running', endsAt: tm.paused ? null : tm.endAt, durationMs: tm.total, leftMs: tm.paused ? tm.left : null };
      else if (tm.doneAt && tm.doneN === n) timer = { state: 'elapsed', endsAt: tm.doneAt, durationMs: tm.total, leftMs: 0 }; }   // 자연 만료(00:00)는 남기고, 진행자가 지운 것(tmReset)만 null
    /* 역할 넘기기 — 지금 폰을 받아 볼 차례인 자리(누가 폰을 들었는지는 다 보이는 사실, 2026-10-02 햇살님 «역할 배치할때 보고 있는사람 자리 표기»). 직업은 물론 안 나간다 */
    var turn = null; if (!began && typeof state.rvPos === 'number' && (state.seats || []).some(function (x) { return x && x.char; })) {
      var ord = handoffOrder(), k = state.rvPos + 1; turn = { seatId: k < ord.length ? sid(ord[k]) : null, seen: Math.min(k, ord.length), total: ord.length }; }
    /* 2026-10-04 햇살님 선택(docs/공용화면_추가정보_구상_v1.md 끝 표 · 그리기계약_v2) — 넷 다 공개 사실만, 발표 전엔 null */
    var morning = null; if (isDay && announced) {   // 1 아침 발표 — 발표를 누른 뒤에만, 이름만(사인 없음). at = 발표 시각(TV 가 잠깐만 크게 보이는 기준)
      var dead = pubNightDeaths(n).map(function (o) { return sid(o.i); });   // 공개 생사 — 아침 낭독(dayNarr)과 같은 명단
      morning = { id: 'm' + n, dayNumber: dayNo(n), deaths: dead, revivals: pubNightRevivals(n).map(sid), wails: pubNightDeaths(n).filter(function (o) { return gokbiWail(o.i); }).map(function (o) { return sid(o.i); }), at: D.announcedAt || null }; }   // wails — 곡소리(곡비가 흉수에게 죽음 — 사인 공개, 6-15). 발표 대본 dayNarr 와 같은 잣대
    var past = [];   // 2 마지막 처형 하나 — 오늘보다 앞선 낮 중 가장 최근(«처형 없는 낮»이 지난 처형을 덮지 않는다)
    if (began) { var days = state.days || {}; Object.keys(days).map(Number).filter(function (d) { return d < n || (ended && d <= n); }).sort(function (a, b) { return b - a; }).some(function (d) {
      var e = execOf(d); if (!e) return false;
      past.push({ id: 'x' + d, dayNumber: dayNo(d), targetId: sid(e.t), outcome: e.died ? 'died' : 'survived' }); return true; }); }
    var usage = null; if (isDay && hubRep() !== 'mafia') {   // 5 오늘 지명 이력 — 이력만(가능 여부·차단 사유 없음). 오리지널 마피아는 지명 기록이 없어 null
      var by = [], tg = []; noms.forEach(function (o) { if (o.by !== null && o.by !== undefined && by.indexOf(sid(o.by)) < 0) by.push(sid(o.by)); if (tg.indexOf(sid(o.t)) < 0) tg.push(sid(o.t)); });
      usage = { dayNumber: dayNo(n), nominatedBy: by, nominatedTargets: tg }; }
    var ending = null; if (ended) { var R = result(); ending = { kind: state.practice ? 'practice' : (R.winner && R.winner !== 'void') ? 'completed' : 'aborted', winnerLabel: R.winner && R.winner !== 'void' ? winKoOf(R.winner, R.winGroup) : null }; }   // 7 승리 진영 — 확정 공개 승리만, 선악 둘로 가두지 않음
    var body = { schema: 1, gameEpoch: P.epoch, handoff: turn, dayNumber: isDay ? dayNo(n) : null, nightNumber: began && !ended && !isDay ? n : null,
      scene: scene, waiting: waiting, join: !waiting && !ended && tvp && tvp.code && pot0 ? tvp.code : null,   /* 진행 내내 구석 QR(2026-11-15 햇살님 «처음 들어오고 닫아 버리는 경우» — 찍으면 체크인·«지금 판» 다시) */
      shape: state.layout === 'rect' ? 'rect' : 'round', seats: seats, board: pubBoard(), initialComposition: P.comp || null, timer: timer, nomination: nom,
      neededVotes: nom && !om ? (nom.kind === 'exile' ? exNeed : G.need) : null, results: results, execution: exec, mafiaStep: mstep, mafiaTally: mtally, mafiaTie: mtie,   /* mafiaStep — pick·repick·defense·vote·saved·tieVoid(옛 낮)(오리지널 마피아 낮 걸음) · mafiaTally 찬반 비율 {yes 찬성·of 투표권자·need 과반·judges 판사만} · mafiaTie 동률자 */
      morningAnnouncement: morning, pastExecutions: past, nominationUsage: usage, ending: ending,
      seatSwap: state.seatSwapShow ? { id: 'w' + state.seatSwapShow.id, a: sid(state.seatSwapShow.a), b: sid(state.seatSwapShow.b), names: state.seatSwapShow.names } : null,   /* 방랑마술사 자리 바뀜 — 바뀌기 전 이름(2026-11-20) */
      duel: (state.special || {}).duel ? { id: 'g' + state.special.duel.n, pool: state.special.duel.pool.map(sid), died: (state.special.duel.died || []).map(sid), result: state.special.duel.result || null } : null,   /* 걀레른 파국·결전 */
      endReveal: ended && state.tvReveal !== false ? endReveal() : null, endReplay: ended && typeof state.tvReplay === 'number' ? endReplay(state.tvReplay) : null };
    if (body.endReplay) { var deadAt = replayDeadAtStart(state.tvReplay), Lr = endLog(), Mr = (Lr && Lr.moves) || [], fdr = firstDayN(), ptr = state.tvReplay === 0 ? [fdr, 'night'] : [state.tvReplay + fdr - 1, 'day'], who0 = {};
      seats.forEach(function (x, f) { who0[chairThen(Mr, ptr[0], ptr[1], f)] = f; });   /* 그 쪽의 때 그 의자에 앉아 있던 사람(방랑마술사 자리 바꿈 전이면 되돌려, 2026-11-20) */
      body.seats = seats.map(function (x, c) { var f = who0[c] === undefined ? c : who0[c], src = seats[f], o = Object.assign({}, x); o.name = src.name; o.dead = !!deadAt[f + 1]; return o; }); }   // 복기 쪽마다 그날 시작 때 생사(2026-11-02 햇살님 «복기 시점에 살아 있는 직업은 살아 있게, 넘기면 그때 죽게»)
    /* 2026-10-25 큰 화면 v5(애플 결) — 판 흐름 · 밤 진행 · 순환 표시. 다 공개된 사실만 */
    var flow = []; if (began) {   // 판 흐름 — 발표한 밤의 사망 · 지난 낮(과 발표한 오늘)의 처형 · 오늘 지명. 오래된 것부터
      var thr = ended ? n : (P.announcedThrough || 0), days2 = state.days || {};
      for (var k = 1; k <= n; k++) {
        if (k <= thr) flow.push({ kind: 'night', n: k, events: frozen('n' + k, k === n, function () { return pubNightDeaths(k).map(function (o) { return sid(o.i); }); }).map(function (id) { return { what: 'death', targetId: id, byId: null, votes: null, need: null }; }) });
        if (!(k < n || ended || (isDay && announced))) continue;
        var dk = days2[k] || {}, nm2 = dk.noms || [], ev2 = [];
        if (k === n && isDay) nm2.forEach(function (o, j) { if (o.done) return; if (o.saved) { ev2.push({ what: 'survived', targetId: sid(o.t), byId: null, votes: null, need: null }); return; }   /* 마피아 «살린다» — 지명 대신 살았어요(2026-11-25) */ var open = j === vo || o.need === undefined;   // 집계 중·지명만 한 것은 숫자 없이
          ev2.push({ what: 'nom', targetId: sid(o.t), byId: o.by === null || o.by === undefined ? null : sid(o.by), votes: open ? null : shownVotes(o), need: open ? null : o.need }); });
        (dk.exiles || []).forEach(function (e) { if (e.done) ev2.push({ what: 'exile', targetId: sid(e.t), byId: null, votes: null, need: null });   /* 추방됨(여행자) — 지난 낮 것도 남는다 */
          else if (k === n && isDay) ev2.push({ what: 'exileNom', targetId: sid(e.t), byId: e.by === null || e.by === undefined ? null : sid(e.by), votes: (e.v || 0) > 0 ? e.v : null, need: (e.v || 0) > 0 ? exileNeed() : null }); });
        var e2 = execOf(k); if (e2) ev2.push({ what: e2.died ? 'exec' : 'survived', targetId: sid(e2.t), byId: null, votes: null, need: null });
        if (ev2.length || (k === n && state.phase === 'day')) flow.push({ kind: 'day', n: dayNo(k), events: ev2 }); } }   // 밤에 끝난 판엔 빈 «낮 n» 을 만들지 않는다
    body.flow = flow;
    var np = null; if (began && !ended && !isDay) { try { var NL = nightListOf((state.nights || 1) === 1 ? 'fn' : 'on'); if (NL.length) np = Math.floor(Math.max(0, Math.min(1, ((wz.idx || 1) - 1) / NL.length)) * 10) / 10;   /* 10% 단위로만(2026-10-25 햇살님 «10%마다 차게 해서 두루뭉술하게») — 차례 하나하나가 막대에 드러나지 않게 */ } catch (e) { 드러냄('native_core.prepareDisplayPublic', e); } }
    body.nightProgress = np;   // 밤 차례가 얼마나 지났나(0~1) — 화면은 숫자 없이 막대만(깨는 직업 수가 드러나지 않게, 2026-10-25 햇살님)
    body.cycle = localStorage.getItem(TVC_KEY) === 'card' ? 'card' : 'ring';
    var br = ended ? null : briefing(); if (br) { body.briefing = br;   // 이번 판 안내(2026-10-24) — 구성은 원작 인원표라 공개, 직업·자리는 안 싣는다
      body.briefingStage = !began && !state.briefDone && (state.seats || []).some(function (x) { return x && x.char; }) && !(typeof state.rvPos === 'number' && state.rvPos >= 0) ? 'rules' : null;   // 직업을 나눴고 진행자가 «룰 설명 끝»을 누르기 전(넘기기를 이미 시작했어도 끝) = 룰 설명 단계
      if (isDay && br.judges) { var cmj = CMAP(); body.judgeVote = (state.seats || []).some(function (x) { var c = x && x.char ? cmj[x.char] : null; return c && POL(c, 'judgeVote') && !pubDead(x); }); } }   // 7 — 끝나면 직업 공개가 먼저 크게(2026-10-06 햇살님 «처음에 직업 공개를 공통으로 크게»), 진행자가 끄거나 복기를 열면 그쪽
    if (idle || (waiting && ended)) { body.scene = idle ? 'idle' : 'waiting'; body.seats = []; body.board = null; body.handoff = null; body.initialComposition = null; body.ending = null; body.endReveal = null; body.endReplay = null; body.pastExecutions = []; body.flow = []; delete body.briefing; delete body.briefingStage; delete body.judgeVote; }   // 지난 판 이름·직업이 남지 않게 — 끝난 판 뒤 대기(«한 판 더»·결과 화면 나가기)도 같이(2026-11-16, 코드 없이도 대기가 뜨면서) 비운다
    body.mode = idle ? modeInfo() : null;
    if (pot0 && pot0.wrap && !pot0.practice && (!began || ended)) {   // 마무리 — 오늘 판 수와 판마다 이긴 쪽만(이름·직업 없음)
      body.scene = 'wrap'; body.seats = []; body.board = null; body.handoff = null; body.initialComposition = null; body.ending = null; body.endReveal = null; body.endReplay = null; body.pastExecutions = []; body.flow = []; body.waiting = null; body.join = null; body.mode = null; delete body.briefing; delete body.briefingStage; delete body.judgeVote;
      body.wrap = { title: pot0.title || '', date: (pot0.dates && pot0.dates[0]) || null, games: (pot0.games || []).map(function (g, i) { return { n: i + 1, mode: g.modeName || '', count: g.count || 0, winnerLabel: g.winner && g.winner !== 'void' ? winKoOf(g.winner, g.winGroup) : null }; }) }; }   // 판 사이 «지금 고른 모드» 정보(2026-10-26 아침 선택 1-4) — 광장을 닫고 도는 판이 없을 때만. 판이 돌거나 광장이 열리면(대기·준비) 없음
    var key = J(body); if (key !== P.last) { P.last = key; P.rev = (P.rev || 0) + 1; }   // 공개 내용이 같으면 revision 그대로
    pubSave(P); body.revision = P.rev; return body;
  }
  function revealKo(s) { var r = null; try { r = omDeathReveal(s); } catch (e) { 드러냄('native_core.revealKo', e); } return r ? OM_REVEAL_KO[r] : null; }   // 오리지널 사망 공개(게임룰-044) — 진행자 화면 글
  function verdict() { var w = []; try { w = winCheck() || []; } catch (e) { 드러냄('native_core.verdict', e); } return w.filter(function (x) { return x.lv === 'end' || x.lv === 'warn'; }).map(function (x) { return { level: x.lv, text: winText(x), win: x.win || null }; }); }
  /* 판정 글은 코드(k·v)로 — 웹 판정 글을 긁지 않는다. 시계탑 말 바꾸기(classicWords)는 웹과 같이(2026-11-05) */
  function winText(x) { if (!x.k) { 드러냄('native_core.winText', new Error('코드 없는 판정: ' + String(x.t).slice(0, 40))); return String(x.t || ''); }
    var t = prText((x.flip ? [{ k: 'wn.flip', v: {} }] : []).concat([{ k: x.k, v: x.v || {} }])); return classicTalk() ? classicWords(t) : t; }
  var WINKO = { good: 'ui.win.good', evil: 'ui.win.evil', other: 'ui.win.other', void: 'ui.win.void' };   // 말 팩 열쇠 — winKoOf 가 SAY 로   // 오리지널은 이긴 조직으로 — winKoOf(winner, winGroup)
  /* 진행자가 고르는 승자(판 끝내기·승자 정정) — 오리지널은 조직이 둘이라 «악 승리» 하나로는 누가 이겼는지 못 가른다. 모드에 있는 조직만 (2026-10-24) */
  var OM_WG_WIN = { citizen: 'good', mafia: 'evil', triad: 'evil', solo: 'other' };
  function winChoices(modeId) {
    var ed = allMods()[modeId] || {};
    if (ed.winRules !== 'original-mafia') return ['good', 'evil', 'other', 'void'].map(function (w) { return { winner: w, wg: null, label: SAY(WINKO[w]) }; });
    var has = {}; (ed.chars || []).forEach(function (c) { var g = charGroup(c); if (g) has[g] = true; });
    return ['citizen', 'mafia', 'triad', 'solo'].filter(function (g) { return g === 'citizen' || has[g]; })
      .map(function (g) { return { winner: OM_WG_WIN[g], wg: g, label: winKoOf(OM_WG_WIN[g], g) }; }).concat([{ winner: 'void', wg: null, label: SAY(WINKO.void) }]);
  }
  function wgBad(p) { return p.wg != null && OM_WG_WIN[p.wg] !== p.winner; }   // 이긴 조직과 승자 코드가 어긋나면 받지 않는다
  /* 7 종료 공개·복기(2026-10-04 햇살님 «직업 + 진영 + 바뀐 것» · «낮 + 밤 행동») — 판이 끝난 뒤, 진행자가 누를 때만 TV 로 나간다.
     앱 재량(판세 보정·앱 선택)은 넣지 않는다 — 그건 진행 도구의 속이라 끝나도 안 보인다 */
  function endLog() { return (state.log && state.log.winner) ? state.log : (state.lastLogId ? (logsAll().find(function (x) { return x.id === state.lastLogId; }) || null) : null); }
  function endReveal() {
    var cm = CMAP(), ev = eventsOf(endLog());   // 되돌린 직업 바뀜 · 계승은 뺀다(2026-12-25)
    return (state.seats || []).map(function (x, i) { if (!x || !x.char || !cm[x.char] || cm[x.char].team === 'host') return null; var c = cm[x.char], ch = [];
      ev.forEach(function (e) { if ((evType(e) === 'role_change' || evType(e) === 'succession') && (e.seat === i + 1 || (e.swapSeats || []).indexOf(i + 1) >= 0)) ch.push(evType(e) === 'succession' ? (recRole(e) ? SAY('ui.ch.succ', { r: recRole(e) }) : SAY('ui.ev.succession')) : (recRole(e) ? SAY('ui.ch.changed', { r: recRole(e) }) : SAY('ui.ev.role_change'))); });
      (x.rem || []).forEach(function (r) { var cv = tokConv(r); if (cv) ch.push(SAY('ms.rp.sideChanged', { t: tokNames(r) })); else if (['poison', 'drunk'].indexOf(tokState(r)) >= 0) ch.push(tokNames(r)); });   /* 중독·취함류는 등록부 상태로(옛: 이름이 «중독·취함»으로 시작) */
      var fk = (state.fakes || {})[i]; if (fk && cm[fk]) ch.push(SAY('ui.ch.fakeCard', { r: cm[fk].ko })); else if (c.drunkAs || (x.rem || []).indexOf('주정뱅이') >= 0) ch.push(SAY('ms.rp.wrongRole'));   // 가짜 카드는 state.fakes 에 있다(반증 검토 2-9)
      return { seatId: 's' + (i + 1), name: seatLabel(i).name, role: c.ko, team: sideKoOf(c), side: realEvil(x) ? 'evil' : (seatSide(x) === 'neutral' ? 'neutral' : 'good'), dead: !!x.dead, icon: roleArt(c, state.edition || 'basic').icon || null, changes: ch }; }).filter(Boolean);
  }
  /* 복기 쪽 나누기(2026-10-05 햇살님 «첫밤은 정보의 밤, 1낮 1밤이 1일차» · 모든 모드) — 0쪽 = 정보의 밤(첫 낮 전 밤들, 스피드는 둘), k쪽 = 낮 k + 그 뒤 밤 */
  function firstDayN() { return ED().twoNights ? 2 : 1; }   // 첫 낮이 열리는 state.nights
  function endReplayDays() { var L = endLog(), fd = firstDayN(); return L && L.events ? L.events.reduce(function (m, e) { var n = e.n || 0; return Math.max(m, e.phase === 'day' ? n - fd + 1 : n - fd); }, 0) : 0; }
  /* 복기 하루(2026-10-04 햇살님 «한 줄씩 밤 먼저 낮 아래» · «행동을 아이콘으로» · «직업표에 화살표를 행동 색으로») —
     줄 = { act(행동 종류), actor(자리 id), targets(자리 id), value(정보·표 수), key(강조), text(글로만 볼 때) }.
     act: attack 공격 · poison 중독 · protect 보호 · revive 살림 · change 직업 바뀜 · block 막힘 · pick 그 밖 능력 · info 받은 정보 · false 거짓 정보 · death 사망 · nominate 지명 · vote 찬성 · execute 처형 */
  /* 복기 n쪽이 시작할 때 이미 죽어 있던 자리 — n쪽 = 낮 dn + 밤 dn+1(0쪽 = 정보의 밤). 그 앞 밤(≤dn)·앞 낮(<dn)의 사망·처형, 되살림은 다시 산 것으로 */
  function replayDeadAtStart(n) {
    var fd = firstDayN(), dn = n + fd - 1, L = endLog(), out = {}; if (n <= 0) return out;
    ((L && L.events) || []).forEach(function (e) { if (e.cancel) return; var before = e.phase === 'day' ? e.n < dn : e.n <= dn; if (!before) return;
      if (evType(e) === 'death' || (evType(e) === 'execute' && !e.무효)) out[e.seat] = 1; else if (fxKind(e.처리).k === 'revive') (e.대상ref || []).forEach(function (r) { delete out[r.seat]; }); });
    return out; }
  function endReplay(n) {
    var fd = firstDayN(), dn = n + fd - 1;   // n = 쪽(0 정보의 밤), dn = 그 쪽 낮의 state.nights
    var L = endLog(), ev = ((L && L.events) || []).filter(function (e) { if (e.cancel) return false; return n === 0 ? (e.phase !== 'day' && e.n <= fd) : (e.phase === 'day' ? e.n === dn : e.n === dn + 1); }), night = [], day = [];
    var nm = function (k) { return seatLabel(k - 1).name; };
    var who = function (e) { var r = recRole(e); return (e.name || nm(e.seat)) + (r ? '(' + r + ')' : ''); };   /* 직업 이름 = roleId 에서(기록 글 3단계) */
    var M0 = (L && L.moves) || [], pt = n === 0 ? [fd, 'night'] : [dn, 'day'];   /* 방랑마술사 자리 바꿈 — 그 쪽의 때 자리로(복기는 그때 자리, 2026-11-20) */
    var sid = function (k) { return typeof k === 'number' && k > 0 ? 's' + (chairThen(M0, pt[0], pt[1], k - 1) + 1) : null; };
    var clean = function (t) { return String(t || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').replace(/ \)/g, ')').trim(); };   // 그림 문자는 TV 글꼴에서 네모로 깨진다
    var cmR = CMAP(), evilPick = function (e) { var c = e.roleId && cmR[e.roleId]; return !!(c && (c.team === 'demon' || c.team === 'mafia')); };
    var actOf = function (e) { var f = fxKind(e.처리);
      if (f.k === 'token') return tokCls(f.t) === 'poison' ? 'poison' : tokCls(f.t) === 'protect' ? 'protect' : 'pick';   /* 등록부 분류로(옛: 이름 글자) */
      return ({ void: 'block', kill: 'attack', revive: 'revive', change: 'change' })[f.k] || (evilPick(e) ? 'attack' : 'pick'); };
    /* 그 순간의 생사(2026-10-05 햇살님 «복기 시점에서 죽은 사람 시점도, 아직 죽기 전 행동이면 죽기 전으로») — 판 기록 전체에서 자리마다 처음 죽은 사건 순번을 잡고,
       줄마다 «그 사건 전에 이미 죽어 있던» 행동자·대상만 dead 로 붙인다. 화면은 이것만 긋는다(판이 끝난 시점의 생사가 아니라) */
    var allEv = eventsOf(L), diedAt = {}, seg = [], sg = 0, prevKey = null;   // seg — 같은 밤·같은 낮이 한 구간(사망이 지목보다 먼저 적혀도 그 구간 안 죽음은 «그 전»이 아니다)
    allEv.forEach(function (e, i) { var key = e.n + '|' + (e.phase === 'day' ? 'day' : 'night'); if (key !== prevKey) { sg++; prevKey = key; } seg[i] = sg;
      var k = evType(e) === 'death' ? e.seat : (evType(e) === 'execute' && !e.무효 ? e.seat : null); if (k && diedAt[k] === undefined) diedAt[k] = sg; });
    var deadBefore = function (e, ids) { var sgi = seg[allEv.indexOf(e)]; return ids.filter(function (id) { var k = +String(id).slice(1); return diedAt[k] !== undefined && diedAt[k] < sgi; }); };
    var attacked = {}; ev.forEach(function (e) { if (evType(e) === 'night_pick' && actOf(e) === 'attack') (e.대상ref || []).forEach(function (r) { attacked[r.seat] = 1; }); });
    var diedNight = {}; ev.forEach(function (e) { if (evType(e) === 'death' && e.phase !== 'day') diedNight[e.seat] = 1; });   // 공격 줄에 «사망/막힘»을 붙인다 — 둘이 똑같이 나와 죽은 밤에 사망 정보가 사라졌다(반증 검토 2-6)
    var lastNom = null;
    ev.forEach(function (e) { var out = e.phase === 'day' ? day : night, l = null;
      if (evType(e) === 'night_pick') { var a = actOf(e); l = { act: a, actor: sid(e.seat), targets: (e.대상ref || []).map(function (r) { return sid(r.seat); }).filter(Boolean), res: a === 'block' ? 'blocked' : a === 'attack' ? ((e.대상ref || []).some(function (r) { return diedNight[r.seat]; }) ? 'died' : 'blocked') : null,
        key: a === 'attack' || a === 'change' || a === 'revive', text: who(e) + ' → ' + ((e.대상ref || []).length ? e.대상ref.map(function (r) { return nm(r.seat); }).join(', ') : (e.대상 || []).join(', ').replace(/좌석 \d+ /g, '')) };   /* 자리 번호(대상ref)에서 이름 — 글(«좌석 3 민트»)은 옛 기록만(2026-11-07) */ }
      else if (evType(e) === 'info_shown') { var seenL = (e.본 || []).map(function (x) { return { seatId: sid(x.자리), role: x.직업, evil: !!x.악 }; });   // 본 사람 — 공감능력자 이웃·요리사 쌍(악으로 센 사람 표시)
        var pointed = (e.자리 || []).map(sid).filter(Boolean);   // 답이 가리킨 자리(사서·세탁부·점쟁이 대상…) — 화살표로
        l = { act: e.거짓 ? 'false' : 'info', why: e.거짓 ? (e.까닭종류 || (/중독/.test(e.까닭 || '') ? 'poison' : /취|주정/.test(e.까닭 || '') ? 'drunk' : 'other')) : null,   /* 코드(까닭종류) 먼저, 코드 없는 옛 기록만 글자 */ arrow: false, actor: sid(e.누구), targets: seenL.length ? seenL.map(function (x) { return x.seatId; }) : pointed, seen: seenL, value: (pointed.length && (e.직업들 || []).length ? e.직업들.join('·') : clean(e.답)) + (e.거짓 ? ' · ' + SAY((e.까닭종류 ? e.까닭종류 === 'poison' : /중독/.test(e.까닭 || '')) ? 'ms.rp.falsePoison' : (e.까닭종류 ? e.까닭종류 === 'drunk' : /취|주정/.test(e.까닭 || '')) ? 'ms.rp.falseDrunk' : 'ms.rp.false') : ''),   /* 왜 거짓인지(2026-10-05 «독에 의해 잘못 간 정보도») */   /* 자리를 가리키는 답은 자리가 대상으로 그려지니 값엔 직업만(«요리사 (좌석 2·7 중 하나)» → «요리사») */ key: !!e.거짓,
        text: (e.name || nm(e.누구)) + (recRole(e) ? '(' + recRole(e) + ')' : '') + ' ' + SAY('ms.rp.gotInfo', { t: clean(recAns(e)) }) + (e.거짓 ? ' ' + SAY('ms.rp.wasFalse') : '') + (seenL.length ? ' · ' + SAY('ms.rp.seen') + ' ' + (e.본 || []).map(function (x) { return seatNo(x.자리) + ' ' + nm(x.자리) + '(' + CoreText.word(x.직업) + (x.악 ? '·악으로 셈' : '') + ')'; }).join(', ') : '') }; }
      else if (evType(e) === 'death') { if (attacked[e.seat] && e.phase !== 'day') return;   // 공격 줄이 이미 보여 준 죽음은 겹쳐 쓰지 않는다
        l = { act: 'death', actor: sid(e.seat), targets: [], res: 'died', key: true, text: SAY('ui.line.died', { p: who(e) }) }; }
      else if (evType(e) === 'nominate' && e.취소) l = { act: 'cancel', actor: null, targets: [sid(e.bySeat)].filter(Boolean), value: null, key: false, text: '' };   // 걷은 지명 — 합칠 때 앞선 지명 줄을 지운다(반증 검토 2-3, 기록의 bySeat 가 대상 자리)
      else if (evType(e) === 'nominate') { lastNom = e.seat; l = { act: 'nominate', actor: sid(e.bySeat), targets: [sid(e.seat)].filter(Boolean), value: null, key: false, text: SAY('ui.line.nom', { a: e.by || '', b: e.name || '' }) }; }
      else if (evType(e) === 'vote') l = { act: 'vote', actor: sid(lastNom), targets: [sid(e.대상seat || lastNom)].filter(Boolean), value: SAY('ui.votes', { n: typeof e.표 === 'number' ? e.표 : (e.투표자 || []).length }), key: false, text: SAY('ui.line.votes', { p: e.대상seat ? nm(e.대상seat) : (e.대상 || ''), n: (e.투표자 || []).length }) };
      else if (evType(e) === 'execute') { var died = !e.무효;   // 그날 기록으로 — 판 끝 좌석 상태로 정하면 다음 날 재처형·되살림에 앞날 칸이 바뀌었다(반증 검토 2-5)
        l = { act: 'execute', actor: sid(e.seat), targets: [], res: died ? 'died' : 'survived', key: true, text: SAY('ui.line.exec', { p: who(e) }) }; }
      else if (evType(e) === 'succession' || evType(e) === 'role_change') { var sw = e.swapSeats || []; l = sw.length === 2 ? { act: 'change', actor: sid(sw[0]), targets: [sid(sw[1])].filter(Boolean), value: SAY('ui.swap'), key: true, text: nm(sw[0]) + ' ↔ ' + nm(sw[1]) + ' ' + SAY('ui.ev.' + evType(e)) }   // 맞바꾸기 — «좌석 undefined» 칸이 생기던 것
        : { act: 'change', actor: sid(e.seat), targets: [], value: SAY('ui.ev.' + evType(e)), key: true, text: who(e) + ' ' + SAY('ui.ev.' + evType(e)) }; }
      if (l) { l.kind = e.code || e.type; if (l.res) l.value = SAY('ms.rp.res.' + l.res);   /* res — 결과 코드(died·blocked·survived), 화면은 이걸로 가르고 글은 말 장치(2026-11-04) */ l.dead = deadBefore(e, [l.actor].concat(l.targets || []).filter(Boolean));
        /* 같은 사람의 «고름 → 받은 정보»는 한 줄로(2026-10-04 햇살님 «밤에 받은 정보들도 정리») — 바로 앞 줄이 그 사람의 능력 사용이면 대상을 이어받고 그 줄을 지운다 */
        var prev = out[out.length - 1];
        if ((l.act === 'info' || l.act === 'false') && prev && prev.act === 'pick' && prev.actor === l.actor) { if (!l.targets.length) l.targets = prev.targets; l.arrow = true; out.pop(); }   /* 찍어서 알아본 정보만 화살표(2026-10-05 햇살님 «정보를 얻은 화살표는 그냥 넣지 말자, 찍어서 알아본 것만») */
        out.push(l); } });
    /* 낮은 지명 한 건 = 한 줄(2026-10-05 햇살님 확정 타일 — 화면-122): 지명 줄에 그 뒤 찬성 표·처형을 합친다. outcome = execute(처형) · reject(부결) */
    var merged = [];
    /* 같은 대상의 열린 지명 줄을 찾아 붙인다 — 마지막 지명하고만 대조해 표가 엉뚱한 줄에 붙고 처형된 지명이 «부결»로 나왔다(반증 검토 2-1·2-2). 표는 늘 덮어써 마지막 확정 표가 남는다 */
    var openNom = function (t) { for (var i = merged.length - 1; i >= 0; i--) if (merged[i].act === 'nominate' && merged[i].targets[0] === t && !merged[i].outcome) return i; return -1; };
    day.forEach(function (l) { var i;
      if (l.act === 'cancel') { i = openNom(l.targets[0]); if (i >= 0) merged.splice(i, 1); return; }
      if (l.act === 'vote' && (i = openNom(l.targets[0])) >= 0) { merged[i].votes = l.value; return; }
      if (l.act === 'execute' && (i = openNom(l.actor)) >= 0) { merged[i].outcome = 'execute'; merged[i].key = true; merged[i].survived = l.res === 'survived'; return; }
      if (l.act === 'vote') return;   // 붙일 지명이 없는 표는 버린다(떠도는 «n표» 줄)
      merged.push(l); });
    merged.forEach(function (l) { if (l.act !== 'nominate') return; if (!l.outcome) l.outcome = 'reject';
      l.value = [l.votes, l.outcome === 'execute' ? (l.survived ? SAY('ms.rp.execSurvived') : SAY('ms.rp.exec')) : SAY('ms.rp.rejected')].filter(Boolean).join(' · ');
      l.text += ' · ' + l.value; });
    return { dayNumber: n, title: n === 0 ? SAY('ui.replay.night0') : SAY('ui.replay.dayN', { n: n }), order: ['day', 'night'], total: endReplayDays(), night: night, day: merged };   // order — 위에서 아래로 그릴 순서(낮 먼저)
  }
  function result() {
    var L = (state.log && state.log.winner) ? state.log : (state.lastLogId ? (logsAll().find(function (x) { return x.id === state.lastLogId; }) || null) : null);
    var win = state.practice ? null : ((L && L.winner) || wz.doneWin || null), ends = verdict().filter(function (x) { return x.level === 'end'; }).map(function (x) { return x.text; });
    return { winner: win, winGroup: (L && L.winGroup) || null, title: win ? winKoOf(win, L && L.winGroup) : SAY(state.practice ? 'ui.closedPractice' : 'ui.closed'), why: ends.length ? ends.join(' → ') : (L && L.note ? L.note : (win ? SAY('ms.rp.hostChose') : SAY('ms.rp.noWinner'))),
      recorded: !!(L && L.winner), practice: !!state.practice, politician: actItems(state.practice ? [] : polActs()),
      players: ((L && L.players) || []).map(function (p) { return { number: p.seat, name: p.name || '', role: recRoleName(p.finalRoleId || p.roleId) || p.finalRole || p.role, side: playerSideCode(p),   /* 편 코드(good·evil·neutral) — 한국어 사본(p.side) 대신(2026-11-07) */ won: p.won === true, dead: !!p.dead }; }),
      tvReveal: state.tvReveal !== false, tvReplay: typeof state.tvReplay === 'number' ? state.tvReplay : null, replayDays: endReplayDays() };   // 7 큰 화면 공개·복기 조작용
  }

  /* R01 기록 · L01 자료실 · S01 백업 — 기록·통계 수식은 기존 함수(logsAll·statsOf·buildExport) 그대로 */
  function recordRow(L) { var ed = allMods()[L.mode] || {};
    return { id: L.id, date: String(L.endedAt || L.at || ''), mode: L.modeName || ed.name || L.mode || '', count: (L.players || []).length,
      winner: L.winner || null, winnerKo: L.winner ? winKoOf(L.winner, L.winGroup) : SAY('ms.rec.inProgress'), nights: L.nights || 0 }; }
  function records() {
    var logs = logsAll().slice().reverse(), P = {}; try { P = statsOf(logsAll()); } catch (e) { 드러냄('native_core.records', e); }
    return { rows: logs.map(recordRow),
      people: Object.keys(P).map(function (k) { var st = P[k]; return { name: k, games: st.판, wins: st.승, good: st.선, evil: st.악, linked: !!st.연결 }; })
        .sort(function (x, y) { return y.games - x.games || x.name.localeCompare(y.name); }) };
  }
  function eventLine(e) {
    var n = e.n || '', nm = e.name || '', t = evType(e);   // 사건 종류 코드(2026-11-04)
    if (t === 'night_pick') return SAY('ui.el.pick', { n: n, p: nm + (recRole(e) ? '(' + CoreText.word(recRole(e)) + ')' : ''), t: pickedText(e) });
    if ((e.cancel && t !== 'execute') || (t === 'nominate' && e.취소)) return null;   // 되돌린 일(처형만 «처형 취소» 줄로) · 걷은 지명의 표시 줄(동수라 다시 지명 · 옛 «지우기» — 이름도 대상도 없는 빈 줄이 나왔다, 2026-12-25)
    if (t === 'nominate') return SAY('ui.el.nom', { n: n, a: e.by || SAY('ui.noNominator'), b: nm });
    if (t === 'vote') return SAY('ui.el.vote', { n: n, p: e.대상 || '', c: (e.투표자 || []).length });
    if (t === 'execute') return SAY(e.cancel ? 'ui.el.execCancel' : 'ui.el.exec', { n: n, p: nm });
    if (t === 'death') return SAY('ui.el.death', { n: n, p: nm });
    if (t === 'succession') return SAY('ui.el.succ', { p: e.대상 || '', a: CoreText.word(e.이전 || ''), b: CoreText.word(e.이후 || ''), k: CoreText.word(e.종류 || '') || SAY('ui.ev.succession') });
    if (t === 'revive') return SAY('ui.el.revive', { p: nm });
    if (t === 'day_start' || t === 'night_start') return null;
    return CoreText.word((t && KO('ev', t)) || e.type || t) + (nm ? ' ' + nm : '');   // 그 밖의 종류 — 코드를 등록부 표기로(KO), 코드 없는 옛 기록만 글 그대로(2026-11-07)
  }
  function record(id) {
    var L = logsAll().find(function (x) { return x.id === id; }); if (!L) return null; logHub(L);
    var r = recordRow(L); r.note = L.note || '';
    r.players = (L.players || []).map(function (p) { return { number: p.seat, name: p.name || '', role: recRoleName(p.finalRoleId || p.roleId) || p.finalRole || p.role, side: playerSideCode(p),   /* 편 코드(good·evil·neutral) — 한국어 사본(p.side) 대신(2026-11-07) */ won: p.won === true, dead: !!p.dead }; });
    r.events = (L.events || []).map(eventLine).filter(Boolean); r.winChoices = winChoices(L.mode); return r;
  }
  function library() {
    var M = allMods(), hubs = {};
    Object.keys(M).forEach(function (id) { if (id === 'compendium') return; var m = M[id], P = edPlayable(m);
      modeShelves(m).forEach(function (h) { (hubs[h] = hubs[h] || []).push({ id: id, name: shelfName(m, h), soon: SHELF_SOON.indexOf(h) < 0 && !shelfPlayable(m, h), players: P.set && P.set.length ? SAY('ui.playersRange', { a: P.set[0], b: P.set[P.set.length - 1] }) : '', roles: (m.chars || []).filter(function (c) { return c.team !== 'host'; }).length,
        roleNames: (m.chars || []).filter(function (c) { return c.team !== 'host'; }).map(function (c) { return c.ko; }) }); }); });   // 직업 이름으로도 찾게(«무당» → 무당이 나오는 모드) · 모드는 보이는 테마 목록마다(둘 다면 두 곳)
    /* 같은 제목의 확장판은 원래 모드 아래로 묶는다(2026-10-02 햇살님 «확장개념은 묶기 같은장르 같은제목 끼리») — «우물가 — 두레박» → parent=우물가, short=두레박.
       당산나무 계열만: 클래식은 «클래식 — …»이 제목이 아니라 계열 이름이라 묶지 않는다. 화면은 parent 가 있는 모드를 그 모드 밑에 접어 둔다 */
    (hubs['당산나무'] || []).forEach(function (m, _, L) { var cut = m.name.indexOf(' — '); if (cut < 0) return; var key = m.name.slice(0, cut);
      var base = L.find(function (b) { return b.name.indexOf(' — ') < 0 && (b.name.indexOf(key) === 0 || b.name.replace(/^당산나무 /, '').indexOf(key) === 0); });
      if (base) { m.parent = base.id; m.short = m.name.slice(cut + 3); } });
    var own = function (h) { return function (a, b) { return shelfRank(a.id, h) + (a.soon ? 20 : 0) - shelfRank(b.id, h) - (b.soon ? 20 : 0); }; };   // «준비 중»(우리 이름판 아직)은 맨 뒤 (2026-11-17)
    return { hubs: Object.keys(hubs).map(function (h) { return { name: h, modes: hubs[h].slice().sort(own(h)), soon: SHELF_SOON.indexOf(h) >= 0 }; }) };   // soon — 게임이 아직 없는 테마, 열어 보기만
  }
  function libraryMode(id) {
    id = String(id || '').split('|')[0];   // 화면은 «모드|목록»으로 부른다 — 판 이름·직업 이름은 어느 목록에서 열어도 그 모드의 것
    var m = allMods()[id]; if (!m) return null; outHub = hubRepOf(m);   // 보고 있는 모드의 계열 말로(지금 고른 계열이 아니라)
    return { id: id, name: m.name, guide: m.guide || ''   /* 모드 안내는 자료 글(태그 없음) — 긁으면 « · »가 «· »로 망가져 번역을 못 찾았다(2026-11-05) */, rules: (m.guideBlocks || []).map(function (b) { return { ph: b.ph, steps: b.steps || [] }; }), tips: m.guideTips || [], roles: (m.chars || []).filter(function (c) { return c.team !== 'host'; }).map(function (c) { var r = roleArt(c, id); return { id: c.id, ko: c.ko, team: c.team, teamKo: sideKoOf(c, m), ab: c.ab || '', icon: r.icon, e: r.e }; }) };
  }

  /* A01 사람 상세 — 웹 좌석 시트(openSheet)와 같은 표식 목록: 판에 든 직업의 전용 표식 → 모드 공통 → 지금 붙은 것 */
  function seatDetail(arg) {
    var i = +arg, x = state.seats[i], cm = CMAP(); if (!x) return null;
    var c = x.char && cm[x.char], inPlay = {}, seen = {}, items = [];
    state.seats.forEach(function (y) { if (y.char) inPlay[y.char] = 1; });
    CHARS().forEach(function (cc) { if (inPlay[cc.id]) (cc.tk || []).forEach(function (t) { if (!seen[t]) { seen[t] = 1; items.push(t); } }); });
    (ED().reminders || []).forEach(function (t) { if (!seen[t]) { seen[t] = 1; items.push(t); } });
    (x.rem || []).forEach(function (t) { if (!seen[t]) { seen[t] = 1; items.push(t); } });
    var causeKo = causeKoMap();
    return { index: i, number: i + 1, name: seatLabel(i).name, role: c ? c.ko : '', teamKo: c ? sideKoOf(c) : '', ability: c ? c.ab : '', revealRule: (c && omRevealRule(x.char)) || null,
      dead: !!x.dead, cause: x.dead ? (causeKo[x.cause] || x.cause || '') : null, sideKind: c && c.team === 'traveler' ? 'traveler' : c && c.team === 'neutral' && !isOmMode() ? 'neutral' : null, side: c && c.team === 'traveler' ? (x.side || null) : c && c.team === 'neutral' && !isOmMode() ? (x.lean || null) : null,   // 여행자 편(판정에 반영)·중립 편들기(기록용) — 웹 좌석 시트와 같게
      canRemove: (state.seats || []).length > 5, isDay: state.phase === 'day', curse: state.phase === 'day' && curseHolder(i) ? { said: (x.rem || []).indexOf(CURSE_GO) >= 0 } : null,   /* 저주의 그릇·저주 받은 사람 — 낮 «직업 이름을 말함»(2026-11-20) */ askCause: state.phase !== 'day' && !x.dead && deathCauseMatters(i) && !firstNightNoDemonKill(),
      tokens: items.map(function (t) { return { id: t, label: TK(t), on: (x.rem || []).indexOf(t) >= 0 }; }) };
  }
  /* 처형·낮 즉사의 «보호 상태인데 그래도 죽일까요?» — 웹은 예면 죽이고, 아니면 «처형은 있었고 살아남음»으로 기록한다(execHappenedMark).
     아이폰은 확인 요청(token shield)으로 돌려보내고, ok_shield(그래도) / decline_shield(살아남음으로 기록) 둘 다 커밋한다. 다른 확인창(하루 2회 처형 등)은 이미 앞에서 물었으므로 예 */
  function shieldRun(p, fn) {
    var asked = null, G = /** @type {any} */ (globalThis), oh = G.ASK_HOOK;
    G.ASK_HOOK = function (code, m, v) { if (code === 'demonCause') return p.cause === 'demon';   /* 코드로 답한다 — 확인 글을 정규식으로 읽지 않는다(2026-11-04 구조 개선 7) */
      if (code === 'shield') { if (p.ok_shield) return true; if (p.decline_shield) return false; asked = asked || String(v.short || m); return false; }
      return true; };
    try { fn(); } finally { G.ASK_HOOK = oh; }   /* 글로만 묻는 확인은 dom_stub 이 예로 넘기고 드러낸다 */
    return asked ? { status: 'needsConfirmation', token: 'shield', revision: revision, reasonCode: 'shielded', choices: [asked] } : null;
  }
  /* 웹 확인창 가로채기 — 창구에선 confirm 이 늘 «예»라 보호가 무시될 수 있다. 질문은 확인 요청으로 돌려보내고, force 로 다시 오면 예 */
  function asking(p, fn) {
    var asked = null, notes = [], oa = alert, G = /** @type {any} */ (globalThis), oh = G.ASK_HOOK, ot = G.TELL_HOOK;
    G.TELL_HOOK = function (code, v) { notes.push(inDisp(function () { return prText({ k: code, v: v }); })); };   /* 알림은 코드로 받는다(tell) — 웹 알림 글을 긁지 않는다(2026-11-05) */
    var q = function (m) { if (p.force) return true; asked = asked || String(m); return false; };
    G.ASK_HOOK = function (code, m) { if (code === 'demonCause') return p.cause === 'demon'; return q(m); };   /* 코드로 — 사인은 명령 값으로 답한다 */
    alert = function (m) { 드러냄('native_core.alert', new Error('코드 없는 알림: ' + String(m).slice(0, 40))); notes.push(String(m)); };   // 아직 tell 로 안 바꾼 알림 — 글 그대로 내고 드러낸다
    try { fn(); } finally { alert = oa; G.ASK_HOOK = oh; G.TELL_HOOK = ot; }
    return { asked: asked, notes: notes };
  }

  /* 낭독 — 웹 speak() 를 가로채 «모두 들어도 되는 말»(NR_SRC 허용 목록)만 명령 응답의 effects 로 넘긴다.
     실제 소리는 스위프트가 커밋 뒤 한 번만 낸다(03 §효과). 비밀 답은 NR_SRC 밖이라 여기로 오지 않는다. */
  var effects = [];
  /* 전역 속성이 아니라 이름에 직접 넣는다 — 웹은 코어를 함수 안에서 올려(web/js/core.js new Function) 전역 speak 을 바꿔도 코어 안 호출은 옛 speak 으로 갔다(2026-10-02 Fable 검토 A) */
  /* 짧은 소리(처형·판 끝) — 웹 bgmStingPlay 를 가로채 효과로 넘긴다. 판 끝은 이긴 편으로 win/lose */
  /* 판 끝 자동 발표(2026-10-04 햇살님 «판 끝 자동 발표») — 명령 뒤 승패가 정해졌으면(종료 판정) «판 끝내기»를 기다리지 않고 그 자리에서 승패 낭독·효과음을 낸다.
     판을 닫거나 기록하지는 않는다(진행자가 계승·예외를 확인하고 닫는다). 같은 판·같은 승자로는 한 번만 — 나중에 판을 닫을 때 같은 말을 또 하지 않게 endSaid 로 거른다 */
  var endSaying = false;
  /* 자동 발표한 승자 — 판 상태에 «그 판 번호와 함께» 둔다. 메모리에만 두면 다시 켠 뒤 첫 명령에서 승패를 또 읽었다(반증 검토 2-11, 2026-10-05). 판정이 풀리거나 새 판이면 비운다 */
  function endSaidGet() { var e = state.endSaid, id = state.log ? state.log.id : state.lastLogId; return e && id && e.id === id ? e.w : null; }   // 판을 닫는 중엔 state.log 가 지난 판(lastLogId)으로 넘어간다
  function endSaidSet(w) { if (w && state.log) state.endSaid = { id: state.log.id, w: w }; else delete state.endSaid; try { save(); } catch (e) { 드러냄('native_core.endSaidSet', e); } }
  function endAlready() { var said = endSaidGet(); if (endSaying || !said) return false; try { return endWinner() === said; } catch (e) { 드러냄('native_core.endAlready', e); return false; } }
  function announceEnd() {
    if (!firstNightBegun() || state.practice || !state.log) { if (state.endSaid) endSaidSet(null); return; }
    if (state.log.winner) return;
    if (state.phase !== 'day') return;   // 밤엔 미루고 아침(낮이 열릴 때)에 읽는다 — 눈 감은 밤에 승패를 말하면 같은 밤 뒤 차례(살림 등)로 판정이 풀리기도 하고 정보가 샌다(2026-10-05 햇살님 «아침에 읽어», 반증 검토 1-2)
    var w = endWinner(); if (!w) { if (endSaidGet()) endSaidSet(null); return; } if (endSaidGet() === w) return;
    endSaidSet(w); endSaying = true;
    try { bgmStingPlay('end'); var x = narrPick(w === 'good' ? 'end.good' : w === 'evil' ? 'end.evil' : w === 'void' ? 'end.void' : 'end.other');
      speak(x ? x.say : SAY('ms.gameOver'), 'end', 'gameEnd', x ? [{ clip: x.clip, say: x.say }] : null); } finally { endSaying = false; }
  }
  bgmStingPlay = function (kind) { if (kind === 'end' && endAlready()) return true; var name = kind === 'end' ? ((function () { try { return endWinner(); } catch (e) { 드러냄('native_core.bgmStingPlay', e); return null; } })() === 'evil' ? 'lose' : 'win') : kind;
    effects.push({ kind: 'sting', hub: narrHub(), name: name }); return true; };
  speak = function (text, mood, src, plan) {
    if (typeof NR_SRC === 'undefined' || !NR_SRC[src] || !text) return false;
    if (src === 'gameEnd' && endAlready()) return true;   // 이미 자동 발표한 판 — 닫을 때 또 읽지 않는다
    var t = String(text).replace(/<[^>]*>/g, ' ').replace(/[『』]/g, '').replace(/\s+/g, ' ').trim();
    if (!t) return false;
    var e = { kind: 'speak', text: t, mood: mood || 'day' }; if (plan && plan.length) e.plan = plan;   // plan — 미리 뽑은 목소리 순서(clip id · 자리 번호). 목소리를 골랐으면 이걸, 아니면 text 를 기기 음성으로
    effects.push(e); return true;
  };
  /* 가정 처형(pendingResult — «이대로 처형하면 끝나나»를 처형해 보고 되돌린다) 안에서 난 소리·낭독은 실제로 일어난 일이 아니다 — 판처럼 효과도 되돌린다.
     안 그러면 두 번째 지명 때 처형 효과음과 «처형되었습니다»가 실제로 나갔다(반증 검토 1-1, 2026-10-05). day()·autoClose·sync.snapshot 이 모두 이 이름으로 부른다 */
  /* 판 난수(2026-10-05 햇살님 «씨앗+명령 기록 시작», docs/보고서/서버부하_고찰_20261005) — 역할을 나누는 순간 씨앗을 정해 state.rng 에 두고, 그 뒤 코어 난수는 전부 거기서 뽑는다.
     판 상태에 있으니 다시 켜도 이어지고, 거절된 명령은 판과 함께 되돌아간다. 같은 시작 저장소 + 씨앗 + 명령이면 같은 판(tools/엔진/명령재생.cjs 가 확인) */
  var RNG0 = Math.random;   // 판 씨앗 정하기만 — 판 난수 자체는 코어 rand() 가 state.rng 에서 뽑는다(2026-11-28 코어로 옮김. 예전엔 여기서 코어의 Math.random 을 바꿔 끼웠다)
  /* 번호(uuid·사람 id)는 코어 randId() 가 판 난수를 안 쓴다. 여기선 재생 때 판 번호를 기록된 것으로만 — 재량 추천이 판 번호 해시로 칸을 고른다 */
  (function () { var f0 = uuidV7; uuidV7 = function () { if (typeof __recUuid === 'string' && __recUuid) { var u = __recUuid; __recUuid = null; return u; } return f0.apply(this, arguments); }; })();
  noticeHook = function (m) { effects.push({ kind: 'notice', text: String(m) }); };   // 앱 쪽 안내 한 줄을 화면 알림으로(기록 덜어 내기 등)
  var REC_SKIP = { 'sync.markUploaded': 1, 'sync.merge': 1, 'display.plaza': 1, 'display.cycle': 1, 'display.leaveEnd': 1, 'display.wrap': 1, 'display.voting': 1, 'practice.bots': 1 };   // 판 밖 일(서버 동기화)은 적지 않는다
  function recStore() { var o = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k !== 'botc_logs' && k !== 'botc_pots' && k !== UNDO_KEY && k !== NG_KEY) o[k] = localStorage.getItem(k); } return o; }
  /* 판 시작 때의 기록 요약(logsDigest) — 앉은 사람 것만. 다른 판 사람 이름은 남기지 않는다(직전 판 자리는 앉은 사람 아니면 '~번호') */
  function recDigest() { var d = logsDigest(), names = {}, keys = {};
    (state.seats || []).forEach(function (s) { if (!s) return; if (s.name) names[s.name.trim()] = 1; var w = s.pid ? personById(s.pid) : null; if (w && w.name) names[w.name] = 1; keys[s.pid || s.name] = 1; });
    var people = {}; Object.keys(d.people || {}).forEach(function (k) { if (names[k]) people[k] = d.people[k]; });
    return JSON.parse(J({ byN: d.byN, roles: d.roles, people: people, prev: d.prev ? d.prev.map(function (p, i) { return { seat: p.seat, team: p.team, k: keys[p.k] ? p.k : '~' + i }; }) : null })); }
  var CANON_SKIP = { at: 1, endedAt: 1, srvAt: 1, announcedAt: 1, touchedAt: 1, rec: 1, uuid: 1, id: 1, oid: 1, pid: 1, aid: 1 };
  function canonOf(L) { var norm = function (o) { if (Array.isArray(o)) return o.map(norm); if (o && typeof o === 'object') { var r = {}; Object.keys(o).sort().forEach(function (k) { if (!CANON_SKIP[k]) r[k] = norm(o[k]); }); return r; } return o; };
    return J(norm({ e: L.events || [], p: L.players || [], w: L.winner || null })); }
  function recOf() { return (state.log && state.log.rec) || state.rec || null; }
  var pendingResult0 = pendingResult;
  var prMemo = null;   /* 같은 판 상태면 다시 처형해 보지 않는다 — 과반 투표 뒤 탭마다 다시 해서 18명 판 낮 조회가 7.5→52.5ms(앱구조점검 «무게», 2026-10-05). 열쇠는 판 상태 글 그대로 */
  pendingResult = function () { var key = J(state); if (prMemo && prMemo.key === key) return prMemo.v === undefined ? null : JSON.parse(prMemo.v);
    var n = effects.length, G = /** @type {any} */ (globalThis), ask0 = G.ASK_HOOK, v;
    G.ASK_HOOK = function (code) { return code !== 'shield'; };   // 가정에서는 진행자에게 묻지 않는다 — «그래도 죽일까요»는 규칙대로 안 죽는 쪽, 나머지는 예. 안 그러면 처형 문턱을 넘긴 사람이 보호받는 낮에 다음 지명을 할 때 그 창이 새어 나오고, 보호받는 흉수도 «처형 → 선 승리»로 보인다
    try { v = pendingResult0.apply(this, arguments); } finally { effects.length = n; G.ASK_HOOK = ask0; }
    prMemo = { key: J(state), v: v == null ? undefined : J(v) }; return v; };

  /* 직전 상태로 — 웹 load() 는 판을 «읽어 돌려줄» 뿐 바꾸지 않는다(state = load() 로 써야 한다). 좌석 화면 id 는 자리 순서대로 옮겨 붙여 화면이 사람을 잃지 않게 */
  function restoreState(raw) {
    var old = state.seats || []; if (localStorage.getItem('botc_state') !== raw) localStorage.setItem('botc_state', raw); var st = load();   /* 거절 길은 undoStorage 가 이미 저장소를 되돌려 같은 값 — 다시 안 쓴다(2026-11-28 «거절된 명령은 판 저장 0번») */ if (!st) return;
    state = st; (state.seats || []).forEach(function (x, i) { if (x && old[i] && seatKeys.has(old[i])) seatKeys.set(x, seatKeys.get(old[i])); });
  }
  /* 그때 판과 진행 위치(wz)로 */
  function restoreAll(raw, wzText) { if (raw) restoreState(raw); var w0 = JSON.parse(wzText); Object.keys(wz).forEach(function (k) { delete wz[k]; }); Object.assign(wz, w0); }

  /* ══ 되돌리기 문 (2026-12-25 햇살님 «권하는거 다 하자») ══
     처형 · 추방 · 처형 없음 · 특수 승리 · «밤으로»를 되돌리는 길은 여기 하나다. 전엔 함수마다 제 흔적을 거꾸로 지웠는데, 한 칸만 빠뜨려도 판이 어긋났다.
     지우지 않고 다시 한다 — 그 단추를 누르기 전의 판을 되살리고, 그 뒤에 누른 것을 같은 주사위로 차례대로 다시 누른다(바로 뒤라면 되살리기만).
     하나라도 안 통하면 아무것도 바꾸지 않고 무엇에 막혔는지 말한다. 누른 적이 있다는 것은 남는다 — 사건은 취소 줄로, 명령 기록(rec)은 그대로(재생도 이 문을 다시 지난다).
     장부(book) — 낮을 연 명령부터(장부 없이 이어지는 낮이면 지금 명령부터) 한 줄씩. t·p·at 명령 · s·k 그때 주사위 자리 · ev 남긴 사건 · fx 보인 알림 · m 되돌릴 수 있는 일의 모습 · h 좌석 손질의 앞뒤 · raw·wz 누르기 전의 판(되돌릴 수 있는 일을 한 줄만).
     껐다 켜면 장부가 없으니 장부를 연 때의 판 한 장(UNDO_KEY)에서 명령 기록을 다시 돌려 되짓고, 끝이 지금 판과 똑같을 때만 쓴다 */
  var UNDO_KEY = 'dangsan_undo', book = null, boxBad = false, redoing = false, doorDone = false, cmdAt = 0;
  /* 명령마다 «다시 할 때 어떻게 하나» — out 밖 · cut 끊음 · hand 손질 · tail 딸림 · night 밤 · redo 다시. 새 명령은 여기 적는다(안 적으면 tests/되돌리기문.test.js 가 떨어진다) */
  var UNDO_KIND = {};
  [['out', 'display.announceComposition display.leaveEnd display.wrap display.cycle display.plaza display.setTimer display.voting display.endReveal display.endReplay preparation.experienceUnavailable preparation.recordExperienced preparation.recordGrade preparation.recordExperience practice.bots pot.open pot.note pot.rename roles.auto roles.applySetup roles.toggle roles.step roles.fit record.setWinner record.delete sync.markUploaded sync.merge backup.import director.setModeStats director.setRoleStats director.setEnabled'],   // 판을 안 바꾼다 — 장부에 안 적는다
    ['cut', 'preparation.commitPeople preparation.discard preparation.enter pot.close board.setLayout board.closeGaps board.spreadGaps board.changeGrid board.moveGap seat.swap seat.move seat.setOrigin seats.rearrange seats.undoArrange roles.assign roles.setFamily roles.setMode roles.setWin roles.setPins handoff.begin game.beginFirstNight game.discardToRoles game.autoClose game.finish game.again'],   // 준비 · 판 닫기 — 판이 도는 중엔 거절되거나 판이 끝난다. 통했으면 장부를 버린다
    ['hand', 'seat.kill seat.revive seat.toggleToken seat.setSide'],   // «누르기»가 아니라 «그렇게 만들기»로 다시 한다 — 되돌린 판이 이미 그 모습이면 건너뛴다
    ['tail', 'day.holdEnd day.announceExec day.duel succession.apply'],   // 되돌린 일에 딸려 있을 수 있다 — 다시 안 통하면 함께 없던 일
    ['night', 'night.start night.setChima night.previous night.undoTargets night.commitTargets night.noteAnswer night.setDiscretion night.markShown night.apprentice night.advance bluff.reroll meet.confirm'],   // 장부에 안 적는다 — 밤에 되돌리는 것은 «밤으로»뿐이고, 그건 이 밤에 한 일이 없을 때만이다
    ['redo', 'phase.enterDay phase.enterNight phase.undoNight day.slay day.announce day.dusk day.nominate day.verdict day.mStep day.mPick day.nomRemove day.verdictUndo day.curseSaid day.curseUnsay day.tie day.tieVoidUndo day.vote day.execute day.executeAndFinish day.execAct day.exileVote day.exile day.exileUndo day.seatSwap day.executeUndo day.noExec day.call engine.act seat.remove seats.arrangeDone roles.setSeatShuffle roles.toggleTraveler handoff.reshown handoff.seen briefing.done director.setServer']
  ].forEach(function (x) { x[1].split(' ').forEach(function (t) { UNDO_KIND[t] = x[0]; }); });
  function logEvents() { return (state.log && state.log.events) || []; }
  function handOf(t, p) { var s = state.seats[+p.seat]; return !s || UNDO_KIND[t] !== 'hand' ? null : t === 'seat.toggleToken' ? (s.rem || []).indexOf(String(p.token)) >= 0 : t === 'seat.setSide' ? J([s.side || null, s.lean || null]) : !!s.dead; }
  /* 되돌릴 수 있는 일의 모습 — 지명 · 추방 줄에는 장부에서만 쓰는 번호를 붙여, 줄이 지워지거나 자리가 바뀌어도 같은 줄을 따라간다 */
  function marks(st) {
    var n = st.nights || 1, D = (st.days || {})[n] || {}, was = book.L.length ? book.L[book.L.length - 1].m : { N: [], X: [] };
    var tag = function (a, b) { var j = 0, cut = a.length > b.length; return b.map(function (o) { while (cut && j < a.length && (a[j].t !== o.t || a[j].by !== o.by)) j++; var w = a[j++]; return { id: w ? w.id : ++book.n, t: o.t, by: o.by, d: !!o.done }; }); };
    var m = { n: n, N: tag(was.N, D.noms || []), X: tag(was.X, D.exiles || []), no: !!D.noExec, sp: JSON.parse(J(st.special || {})) };
    m.hot = J([n, m.no, m.sp, m.N.concat(m.X).filter(function (o) { return o.d; }).map(function (o) { return o.id; })]); return m; }
  function bookId() { return (state.log && state.log.uuid) || null; }
  /* 직전 대상 확정 앞의 판(undoTgt) — 껐다 켜도 «되돌리고 다시 고르기»가 남게 그 판 한 장을 따로 저장한다(2026-12-26). 켠 뒤 처음 볼 때(undefined) 이 판의 것이면 다시 든다 */
  function tgtNow() { if (undoTgt === undefined) { undoTgt = null; try { var b = JSON.parse(localStorage.getItem(TGT_KEY)); if (b && b.u === bookId()) undoTgt = b.t; } catch (e) { 드러냄('native_core.tgtNow', e); } } return undoTgt; }
  function tgtSet(t) { undoTgt = t; if (t) localStorage.setItem(TGT_KEY, J({ u: bookId(), t: t })); else if (localStorage.getItem(TGT_KEY) !== null) localStorage.removeItem(TGT_KEY); }
  function bookBox() { return !boxBad && (localStorage.getItem(UNDO_KEY) || '').indexOf(J({ u: bookId() }).slice(0, -1) + ',') === 0; }
  function bookDrop() { book = null; if (localStorage.getItem(UNDO_KEY) !== null) localStorage.removeItem(UNDO_KEY); }
  /* 새 장부 — raw 는 이 명령 앞의 판. 첫 줄은 그때 모습만 */
  function bookOpen(raw, wzText) { var st = JSON.parse(raw), rc = recOf(); book = { u: bookId(), n: 0, L: [] }; book.L.push({ t: '', ev: '[]', m: marks(st) }); boxBad = false;
    if (st.log) delete st.log.rec; delete st.rec; if (rc) localStorage.setItem(UNDO_KEY, J({ u: book.u, i: rc.c.length - 1, raw: J(st), wz: wzText })); }
  /* 통한 명령 한 줄 — b: 명령 앞의 { raw, wz, s, k, ev: 사건 수, h, day } */
  function bookAdd(cmd, b) {
    var K = UNDO_KIND[cmd.type], p = cmd.payload || {}; if (doorDone) { doorDone = false; return; }
    if (gameEnded() || !K || K === 'cut') { bookDrop(); return; }
    if (K === 'out' || K === 'night') return;
    if (book && book.u !== bookId()) book = null;
    if (cmd.type === 'phase.enterDay' || (!book && b.day && !bookBox())) bookOpen(b.raw, b.wz);
    if (!book) return;   // 껐다 켠 뒤 — 되돌리기를 누를 때 되짓는다(bookReady)
    var n0 = book.n, was = book.L[book.L.length - 1].m.hot, m = marks(state), x = { t: cmd.type, p: p, at: cmdAt, s: b.s, k: b.k, n: n0, ev: J(logEvents().slice(b.ev)), fx: effects.map(J), m: m, h: [b.h, handOf(cmd.type, p)] };
    if (m.hot !== was) { x.raw = b.raw; x.wz = b.wz; } book.L.push(x); }
  /* 다시 하지 않은 일의 사건은 취소 줄로 — 장부에도 그 자리에 적어, 더 앞의 것을 되돌릴 때 같이 옮겨 온다 */
  function bookMark(evs) { if (!evs.length) return; Array.prototype.push.apply(logEvents(), evs); save(); book.L.push({ t: '', ev: J(evs), m: marks(state) }); }
  function bookCut(x) { bookMark(JSON.parse(x.ev).filter(function (e) { return evType(e) !== 'night_start'; }).map(function (e) { e.cancel = true; return e; })); }
  function redo(t, p, at) { try { return JSON.parse(NativeCore.dispatch(J({ commandId: '다시', expectedRevision: revision, type: t, payload: p, at: at }))); } finally { delete replies['다시']; } }
  /* 견줄 글 — 시각 · 번호 · 빈 칸 · 명령 기록 · 진행 위치는 뺀다 */
  function plainOf(o) { if (Array.isArray(o)) return o.map(plainOf); if (!o || typeof o !== 'object') return o; var r = {};
    Object.keys(o).sort().forEach(function (k) { var v = CANON_SKIP[k] ? null : plainOf(o[k]); if (v === null || v === undefined || v === false || v === '' || (typeof v === 'object' && !Object.keys(v).length)) return; r[k] = v; }); return r; }
  function plainState() { return J(plainOf(Object.assign({}, state, { wz: null, handoff: null, rng: null }))); }   // handoff — 앱을 켤 때 걷는 칸(core/12_상태) · rng — 켤 때 보던 밤 카드를 다시 지으며 몇 번 더 굴릴 수 있다
  function bookReady() {
    if (book && book.u === bookId()) return true;
    var rec = recOf(), U = rec && bookBox() ? JSON.parse(localStorage.getItem(UNDO_KEY)) : null; if (!U) return false;
    var C = rec.c, now = plainState(), odd = null; bookDrop(); boxBad = true; restoreAll(U.raw, U.wz); if (state.log) state.log.rec = Object.assign({}, rec, { c: C.slice(0, U.i) }); save();
    for (var j = U.i; j < C.length - 1 && !odd; j++) { if (UNDO_KIND[C[j][0]] === 'out') { while (state.rng && (state.rng.k || 0) < C[j][3]) rand(); continue; } var r = redo(C[j][0], C[j][1], C[j][2]);   // 마지막 줄은 지금 하는 되돌리기
      if (r.status !== 'ok' || ((state.rng && state.rng.k) || 0) !== C[j][3]) odd = C[j][0] + ' ' + (r.recovery || r.code || r.token || '주사위 자리'); }
    if (!odd && plainState() !== now) odd = '끝이 지금 판과 다름';
    if (odd) { 드러냄('native_core.bookReady', new Error(odd)); boxBad = true; return false; }   // 앱이 바뀌었거나 기록이 끊긴 판 — 다음 명령부터 새 장부
    return true; }
  /* o — { list: 'N'|'X', k } 처형 · 추방 / { key: 'no'|'n' } 처형 없음 · 밤 / { sp } 특수 승리. hold: 처형이 끝난 뒤의 죽음(버티던 광부)도 함께 없던 일 · word: 기록에 남길 되돌림 한 줄.
     돌려주는 것: null 됨 · 거절 · undefined 장부에 없는 일(판은 그대로) */
  function undoOr(o) { var r = undoDoor(o); return r === undefined ? rej('notAllowedInPhase', 'cannotUndo') : r; }
  function undoDoor(o) {
    if (gameEnded()) return rej('notAllowedInPhase', 'gameAlreadyOver');
    var full = (recOf() || { c: null }).c, rev = revision, tgt = undoTgt, rng = state.rng, lv = 저장미룸, raw0 = J(state), wz0 = J(wz), keys = state.seats.map(function (s) { return s && seatKeys.get(s); }), out = [], done = false, was = redoing;
    저장미룸 = 0; redoing = true;
    try {
      if (!bookReady()) { bookDrop(); return undefined; }
      var old = book, top = old.L[old.L.length - 1].m, id = o.list && top[o.list][o.k] ? top[o.list][o.k].id : 0, i = old.L.length - 1;
      var val = function (m) { return o.list ? m[o.list].some(function (q) { return q.id === id && q.d; }) : o.sp ? J(m.sp[o.sp]) : m[o.key]; };
      while (i > 0 && val(old.L[i].m) === val(old.L[i - 1].m)) i--;
      var T = old.L[i]; if (!i || !T.raw) return undefined;
      var lineOf = function (j2) { var y = old.L[j2], k2 = (y.p || {}).k; return (/^day\./.test(y.t) && k2 !== undefined && old.L[j2 - 1].m[/^day\.exile/.test(y.t) ? 'X' : 'N'][+k2]) || null; };   // 그 명령이 가리킨 지명 · 추방 줄
      restoreAll(T.raw, T.wz); book = { u: old.u, n: T.n, L: old.L.slice(0, i) }; bookCut(T);
      for (var j = i + 1; j < old.L.length; j++) { var x = old.L[j], p = x.p || {}, K = UNDO_KIND[x.t];
        if (!x.t) { bookMark(JSON.parse(x.ev)); continue; }
        if (o.hold && x.t === 'day.holdEnd') { bookCut(x); continue; }
        if (K === 'hand' && x.h[0] !== x.h[1] && handOf(x.t, p) === x.h[1]) { bookCut(x); continue; }
        var line = lineOf(j);
        if (line) { var k = book.L[book.L.length - 1].m[/^day\.exile/.test(x.t) ? 'X' : 'N'].findIndex(function (y) { return y.id === line.id; }); if (k < 0) { bookCut(x); continue; } p = Object.assign({}, p, { k: k }); }   // 되돌린 줄을 가리키던 일은 함께 없던 일
        if (/^day\.(execute|executeAndFinish|verdict)$/.test(x.t)) p = Object.assign({ ok_execGate: true, ok_exec2: true }, p);   // 그때 이미 정한 처형 — 순서가 달라졌다고 다시 묻지 않는다
        if (x.t === 'engine.act') p = Object.assign({}, p, { observedRevision: revision });
        book.n = x.n; if (state.rng && x.k >= (state.rng.k || 0)) state.rng = { s: x.s, k: x.k };   // 그때와 같은 주사위
        var l1 = logEvents().length, r = redo(x.t, p, x.at);
        if (r.status !== 'ok') { var me = line ? line.id : (x.m.N.concat(x.m.X).filter(function (y) { return y.id > x.n; })[0] || {}).id;
          if (K === 'tail' || (me && (!top.N.concat(top.X).some(function (y) { return y.id === me; }) || old.L.some(function (y, j2) { return j2 > j && y.t === x.t && (lineOf(j2) || {}).id === me; })))) { bookCut(x); continue; }   // 어차피 나중에 걷은 줄 · 다시 적은 표 — 막혔다고 알려 준 것을 걷으면 통해야 한다
          var e0 = JSON.parse(x.ev)[0], why = inDisp(function () { return SAY('rej.cannotUndo') + ((e0 && eventLine(e0)) ? ' — ' + eventLine(e0) : ''); }); return rejected('notAllowedInPhase', why); }
        if (logEvents().length === l1) bookCut(x);   // 통했지만 이제 아무 일도 아닌 것(죽지 않게 된 모지리의 지목) — 있었던 사건은 취소 줄로
        effects.forEach(function (e) { if (x.fx.indexOf(J(e)) < 0) out.push(e); }); }   // 그때 이미 보인 알림 · 낭독은 다시 내지 않는다
      if (o.word) { var E = logEvents(), l0 = E.length; o.word(); bookMark(E.splice(l0)); }
      if (full) recOf().c = full;
      if (rng && (state.rng.k || 0) < rng.k) state.rng = rng;   // 주사위는 되감지 않는다 — 다시 누르면 새로 굴린다(전과 같게). 처음과 같은 답이 나오게 하려면 이 줄만 지운다
      effects = out; done = doorDone = true; return null;
    } finally { redoing = was; if (!done) restoreAll(raw0, wz0); 저장미룸 = lv; revision = rev; undoTgt = tgt;
      state.seats.forEach(function (s, i2) { if (s && keys[i2]) seatKeys.set(s, keys[i2]); }); }
  }
  /* 투전꾼이 짚은 직업 — 웹은 화면 상태(wz.pickGuess)로만 들고 있어 다시 켜면 사라진다. 아이폰은 답을 다시 그려야 하니 따로 적어 둔다(판 저장 모양은 그대로) */
  function guessOf() { try { return JSON.parse(localStorage.getItem('dangsan_guess_of') || '{}'); } catch (e) { 드러냄('native_core.guessOf', e); return {}; } }
  /* 고른 승리 조건 — 배정(startNewGame) 직전에 NG_WIN 으로 넘긴다(웹 화면 #ngWin 을 안 건드림, 2026-11-06 화면긁기) */
  function winPick() { try { var w = JSON.parse(localStorage.getItem('dangsan_win') || 'null'); if (w && w.mode) return w; } catch (e) { 드러냄('native_core.winPick', e); } return { mode: (state.win && state.win.mode) || 'std', text: (state.win && state.win.text) || '' }; }
  /* 이 명령이 코어 물음을 이미 제 잣대로 정한 것 — 코어가 같은 걸 또 물으면 «예»(2026-11-28 코어 새 구조 3묶음). 다른 물음은 확인 요청으로 돌려보낸다(옛날엔 받침이 글 확인을 늘 «예»로 넘겼다).
     record.delete: 스위프트 RecordsView 가 «이 판 기록을 지울까요?»를 먼저 묻는다
     roles.assign: 창구가 «카드를 돌리기 시작한 뒤»에만 묻는다(clearAsk) — 그 전 다시 나누기·지난 판을 안 끝낸 채 새로 나누기는 묻지 않기로 한 것(코어 startNewGame 의 «게임이 진행 중» 물음 = 같은 일)
     phase.enterNight: 창구는 «처형할 사람이 정해졌는데 안 했을 때만» 묻는다 — 동수·문턱 미달은 원래 처형 없이 밤(코어 wzToNight 는 표가 있으면 묻는다 — 잣대가 더 넓다)
     위 셋은 짝 맞춤 꾸러미 295판에서 «받침이 예로 넘기던 물음»으로 잡힌 것 — 바꾸면 판이 갈린다(tools 관측, 2026-11-28) */
  var ANSWERED = { 'record.delete': ['deleteRecord'], 'roles.assign': ['discardGame'], 'phase.enterNight': ['night'] };
  var STAY = { 'seat.toggleToken': 1, 'seat.kill': 1, 'seat.revive': 1, 'day.call': 1 };   // 보던 밤 카드를 지켜야 하는 명령
  /* 복기(2026-10-01, docs/게임이해_엔진/복기_계획_v1.md) — 인자: 판 id(없으면 방금 끝난 판) · 'public:' 앞붙임이면 참가자 공유판 */
  function replayLogRaw(a) { var id = String(a || '').replace(/^public:/, ''); if (id) return logsAll().find(function (x) { return x.id === id; }) || null;
    return (state.log && state.log.winner) ? state.log : (state.lastLogId ? (logsAll().find(function (x) { return x.id === state.lastLogId; }) || null) : null); }
  function logHub(L) { try { var m = L && allMods()[L.mode]; if (m) outHub = hubRepOf(m); } catch (e) { 드러냄('native_core.logHub', e); } return L; }   // 지난 판은 그 판의 계열 말로
  function replayLog(a) { return logHub(replayLogRaw(a)); }
  var narrowMemo = {};
  var QUERIES = { home: home, 'preparation.board': board, 'game.current': nightCard, 'preparation.roles': roles, 'preparation.handoff': handoff, 'handoff.public': handoffPublic, 'plaza.cards': plazaCards, 'game.stage': function () { var st = stage();   /* 블러프 다시 보여주기(좌석 상세)가 첫밤 화면을 그대로 쓰게 — 어느 단계든 흉수 자리·같은 편(2026-11-03) */
    if (st && st.bluffDemon === undefined) { try { var d = bluffDemonSeat(); st.bluffDemon = d; st.bluffAllies = d == null ? [] : knownAllies(d); } catch (e) { 드러냄('native_core.game.stage', e); } } return st; }, 'game.process': process, reference: reference, 'roles.art': function () { var mid = state.edition || 'basic'; return CHARS().filter(function (c) { return c.team !== 'host'; }).map(function (c) { var r = roleArt(c, mid); return { ko: c.ko, icon: r.icon, e: r.e }; }); }, 'game.day': day, 'display.public': displayPublic, 'game.winChoices': function () { return winChoices(state.edition); }, 'game.verdict': function () { return { items: verdict(), winner: endWinner() }; }, 'game.briefing': function () { return briefing(); }, 'game.result': result, 'game.replay': function (a) { var L = replayLog(a); if (!L || typeof GameReplay === 'undefined') return null; var R = GameReplay.build(L, { public: /^public:/.test(String(a || '')) }); if (R) R.승자글 = L.winner && L.winner !== 'void' ? winKoOf(L.winner, L.winGroup) : '판 끝';
      if (R) { try { R.흉수말 = CoreText.word(KO('team', 'demon', hubRepOf((allMods()[L.mode] || allMods()[L.mid]) || {}))); } catch (e) { 드러냄('native_core.game.replay.demon', e); } }   /* 그 판 계열의 우두머리 말 — 지금 앱 계열이 아니라(복기 장, 2026-11-06) */
      if (R) { try { var md = (allMods()[L.mode] || allMods()[L.mid]) || {}, seen = {}, rr = [];   /* 룰·기본 정보 — PDF 숨은 자료에서 AI 가 판을 정확히 읽게. 그 판에 앉은 직업만, 앱에 있는 설명 글 그대로(2026-11-06 햇살님 «넣어»). 앱 계산값은 넣지 않는다 */
        (L.players || []).forEach(function (pl) { var c = (md.chars || []).find(function (x) { return x.id === pl.roleId; }); if (!c || seen[c.id]) return; seen[c.id] = 1; rr.push({ 직업: CoreText.word(c.ko), 편: c.team, 능력: c.ab || null }); });
        var grp = null; if (md.winRules === 'original-mafia') { try { var cnt = {}; (L.players || []).forEach(function (pl) { if (pl.roleId) cnt[pl.roleId] = (cnt[pl.roleId] || 0) + 1; }); var B = briefing(md, cnt); grp = B ? B.groups.map(function (g) { return { 편: g.name, 승리: g.win.long, 아는것: g.knows.text }; }) : null; } catch (e2) { 드러냄('native_core.game.replay.brief', e2); } }
        R.룰 = { 모드: md.name || L.modeName || null, 계열: hubRepOf(md), 인원: (L.players || []).length, 시작: L.at || null, 끝: L.endedAt || null, 진영: grp, 직업: rr }; } catch (e) { 드러냄('native_core.game.replay.rule', e); } }
      if (R) { var byId = {}; Object.keys(allMods()).forEach(function (mid) { (allMods()[mid].chars || []).forEach(function (c) { if (!byId[c.id]) byId[c.id] = [c, mid]; }); });   /* 사람마다 직업 그림 — 그 판의 모드가 지금 모드가 아니어도(복기 장, 2026-11-06) */
        (R.사람 || []).forEach(function (q) { var pl = (L.players || []).find(function (x) { return x.seat === q.자리; }), x = pl && pl.roleId && byId[pl.roleId]; if (x) { var a = roleArt(x[0], x[1]); q.그림 = a.icon || null; q.이모지 = a.e || null; } }); }
      if (R && typeof actFacts === 'function') { try { var AF = actFacts(L), ppl = R.사람 || [], cnt = {};   /* 한 판 칭호 — 칭호 목록(tools/칭호_목록.py «숨은 칭호 — 한 판의 일»)의 act:열쇠. 절반 넘게 받은 칭호는 «판 칭호»로 한 번만 */
        ppl.forEach(function (q) { Object.keys(AF[q.자리] || {}).forEach(function (k) { if (ACT_TITLE[k]) cnt[k] = (cnt[k] || 0) + 1; }); });
        R.판칭호 = Object.keys(cnt).filter(function (k) { return cnt[k] * 2 > ppl.length; }).map(function (k) { return ACT_TITLE[k]; });
        ppl.forEach(function (q) { var ks = Object.keys(ACT_TITLE).filter(function (k) { return (AF[q.자리] || {})[k] && cnt[k] * 2 <= ppl.length && !ACT_COMMON[k]; }); q.칭호 = ks.length ? ACT_TITLE[ks.sort(function (a, b) { return cnt[a] - cnt[b]; })[0]] : null; });   /* 사람마다 하나 — 그 판에서 가장 드문 것 */
      } catch (e) { 드러냄('native_core.game.replay', e); } }
      return R; },   /* 승자 머리글 — 넘겨보기·PDF가 이 글 하나를 쓴다(2026-11-03) */
    'game.replayNarrow': function (a) { var L = replayLog(a); if (!L || typeof GameReplay === 'undefined') return null; var k = L.uuid || L.id; if (!(k in narrowMemo)) narrowMemo[k] = GameReplay.narrow(L); return narrowMemo[k]; }, 'day.voters': function (k) { return voters(+k); }, 'day.slayPreview': function (a) { var ab = String(a || '').split(','), by = +ab[0], t = +ab[1], b = slayBlock(by, t); if (b) return { ok: false, code: b }; var r = slayCheck(by, t); return { ok: true, hit: r.hit, by: seatLabel(by), target: seatLabel(t) }; }, records: records, record: record, library: library, 'library.mode': libraryMode,
    /* 엔진 내부 관측: 공개 확정본의 생사·공개한 밤만. 큰 화면 전송 형식에는 추가하지 않는다. */
    'observation.public': function () { var P = pubState(pubEpoch()); return { through: P.announcedThrough || 0, dead: (P.seats || []).map(function (s) { return !!s.dead; }) }; },
    /* 배경 음악(2026-10-04 햇살님 «노래, 테마별로 과정별로») — 지금 틀어야 할 곡 이름. 파일은 assets/bgm/<계열>_<과정>.m4a(tools/진행음악). 판이 안 돌면 null */
    'bgm.slot': function () { var hub = narrHub(), began = firstNightBegun(), ended = began && gameEnded();
      if (ended) return null;
      if (!began) return hasRoles() ? { hub: hub, slot: 'prep' } : null;
      if (state.phase !== 'day') return { hub: hub, slot: (state.nights || 1) > 1 ? 'night' : 'first' };
      /* 낮(2026-10-05 햇살님 «타이머를 켜는 순간부터 · 지목할 때는 노래 없이 · 밀담은 노래, 다 모여서는 없이»): 그날 밀담 타이머가 도는 동안만 낮 곡. 광장·지명·처형은 무음 */
      var D = dayRec(), T = pubState(pubEpoch()).timer;
      if ((D.noms || []).length || !T || T.kind !== 'whisper' || T.state !== 'running' || T.n !== (state.nights || 1)) return null;
      return { hub: hub, slot: 'day' }; },
    'narration.dawn': function () { if (state.phase !== 'day') return null; var d = dayNarr(); return { text: d.lines.join(' '), plan: d.plan, mood: 'day' }; },   // 아침 발표 «읽어 주기» 단추
    'seat.detail': seatDetail,
    /* 서버 올리기 — 아직 안 올라간 판을 서버 모양 그대로(코어 SRV.payloadOf). 보내는 건 웹앱·아이폰 앱 몫 (2026-09-29) */
    'sync.merged': function () { return lastMerged; },
    /* 판세 보정 — 서버에 물을 것(이 판 모드·인원, 회원 자리의 편). 켜짐 여부 (2026-09-29) */
    'director.context': function () { if (hubRep() === 'mafia') return null;   // 오리지널 마피아는 숙련도(편 균형)도 안 쓴다(2026-10-03 햇살님)
      var cm = CMAP(), good = [], evil = [];
      state.seats.forEach(function (s) { if (!s || !s.char || !s.pid) return; var w = personById(s.pid); if (!w || !(w.tunelId || w.accountId)) return; (realEvil(s) ? evil : good).push(w.tunelId || w.accountId); });   // 계정만 있는 사람도(서버가 계정 번호를 받는다)
      return { mode: state.edition, n: inPlaySeats().length, good: good, evil: evil }; },
    'director.enabled': function () { return tiltOn(); },
    'director.tilt': function () { var t = tiltValue(); return { T: Math.round(t.T * 100) / 100, why: t.why }; },
    'sync.pendingCount': function () { return SRV.pending().length; },   // 개수만 — 화면 배지용. sync.pending 은 판마다 서버 모양을 만든다(2026-10-05)
    'sync.pending': function () { return SRV.pending().map(function (L) { return SRV.payloadOf(L); }); },
    /* 진행 중인 판 — 밤·낮 경계와 처형 뒤에 서버에 올려 둔다(폰이 죽어도 남고, 서버가 12시간 뒤 닫을 수 있게). 끝난 판과 같은 모양 + status·pending·touched_at */
    'sync.snapshot': function () {
      if (!state.log || state.log.winner || state.practice || !firstNightBegun()) return null;
      var cm = CMAP(), L = JSON.parse(JSON.stringify(state.log));
      state.seats.forEach(function (s, i) { var p = (L.players || []).find(function (x) { return x.seat === i + 1; }); if (p && s.char && cm[s.char]) { p.finalRole = cm[s.char].ko; p.finalRoleId = s.char; p.finalTeam = cm[s.char].team; p.dead = !!s.dead; } });
      L.nights = state.nights || L.nights;
      var out = SRV.payloadOf(L), pr = pendingResult();
      out.game.status = 'in_progress'; out.game.pending = pr; out.game.touched_at = state.touchedAt || null; out.game.phase = state.phase; out.game.ended_at = null; out.game.ended_raw = null;
      return out;
    },
    'backup.export': function () { var x = buildExport('backup'); return x ? x.text : null; } };

  /* 진행 중인 판 — 첫밤을 시작했고 아직 끝나지 않은 판. 끝난 판(새 판 — 자리 그대로 뒤)은 다시 준비할 수 있다 */
  function inGame() { return firstNightBegun() && !gameEnded(); }
  function hasRoles() { return (state.seats || []).some(function (x) { return x && x.char; }); }
  function clearAsk() { return { status: 'needsConfirmation', token: 'clearRoles', revision: revision, reasonCode: 'rolesAssigned', choices: [SAY('ms.ask.clearRoles')] }; }
  function guardSetup() { return inGame() ? rej('notAllowedInPhase', 'seatsLockedAfterFirstNight') : null; }

  /* 참가자에게 보여 준 답을 «정보 전달»로 — 한 카드(밤|차례)에 한 번만. 덮개를 닫을 때(night.markShown)·전달하고 재울 때(advance) 둘 다 여기로 와서 겹치지 않는다(코덱스 13:03: 이전 차례 → 다시 전달이 두 번 적히던 것) */
  /* 받는 사람에게 지금 켜진 필터(시점 장부 3, 2026-11-03) — 원본은 그대로, 보낼 때 이것만 씌운다.
     거짓: 중독·취함·헛것·만물 거짓…(pickFalsified) · 받은카드: 믿는 직업이 진짜와 다름(취객·주정뱅이·가짜 카드) · 깃발이 없으면 빈 값이라 거르는 일이 없다 */
  function filtersFor(i) { var x = state.seats[i]; if (!x || !x.char) return { 거짓: [], 받은카드: null };
    var f = (state.fakes || {})[i]; return { 거짓: pickFalsified(i), 받은카드: f && f !== x.char ? f : null }; }
  /* 첫밤 상견례 걸음(2026-11-03 햇살님 «누구를 깨워 누굴 보고… 멘트·확인 버튼», 시안 첫밤_상견례 v1).
     걸음 = { kind: 'screen'(받는 사람 하나 — 폰 화면) | 'mutual'(여럿이 서로 — 눈짓), who 깨우는 자리, learns 알게 될 자리, bluffs, say 읽을 말 }.
     문턱·예외는 evilMeetSteps 그대로(6명 이하·금줄쟁이·망석중). 조직 판은 조직마다 한 걸음 */
  function meetPlan(late) {
    var em = null; try { em = evilMeetSteps(late); } catch (e) { 드러냄('native_core.meetPlan', e); } if (!em) return null;
    var steps = [], gm = null;   /* 글은 말 장치 팩 mt.* (2026-11-04 7단계) — 자리 목록은 이름표 seats */ try { gm = groupMeetSteps(); } catch (e) { 드러냄('native_core.meetPlan', e); }
    if (gm) { var cm = CMAP(), by = {}, gs = [];
      state.seats.forEach(function (x, i) { if (!x.char || x.dead) return; var g = seatGroup(x, cm); if (!g || !groupMeets(g)) return; if (!by[g]) { by[g] = []; gs.push(g); } by[g].push(i); });
      gs.forEach(function (g) { var a = by[g], gk = groupKo(g);
        steps.push(a.length > 1 ? { kind: 'mutual', who: a, learns: [], bluffs: [], say: SAY('mt.groupMutual', { g: gk, who: a }), aloud: [SAY('mt.say.groupOpen', { g: gk }), SAY('mt.say.sameGroup'), SAY('mt.closeConfirm')] }
          : { kind: 'screen', who: a, learns: [], bluffs: [], say: SAY('mt.groupAlone', { g: gk, who: a }), aloud: [SAY('mt.say.groupOpen', { g: gk }), SAY('mt.close')] }); }); }
    else if (late || !poppyActive()) {
      var show = evilRoster().filter(function (o) { return !meetUnaware(o.c); }), MK = String(TKO('minion')).replace(/\s*\(.*\)\s*$/, ''), DK = String(TKO('demon')).replace(/\s*\(.*\)\s*$/, ''),   /* 읽을 말엔 괄호 풀이 없이 */
        mi = show.filter(function (o) { return o.c.team === 'minion' || o.c.team === 'mafia' || isConv(o.s); }).map(function (o) { return o.i; }),
        de = show.filter(function (o) { return o.c.team === 'demon'; }).map(function (o) { return o.i; }), bl = !late && bluffUsable() ? bluffKos() : [];
      /* aloud — 소리 내어 읽거나 음성으로 틀 말(번호·이름 없음, 2026-11-16 햇살님 «읽으면 안 되고 … 음성안내») · 자리 번호는 화면의 «말없이» 칸(who·learns)만 */
      if (mi.length > 1) steps.push({ kind: 'mutual', who: mi, learns: de, bluffs: [], say: [SAY('mt.minionMutual', { m: MK, who: mi })].concat(de.length ? [SAY('mt.demonIs', { d: DK, who: de })] : [], [SAY('mt.closeConfirm')]).join(' '),
        aloud: [SAY('mt.say.minionsOpen', { m: MK }), SAY('mt.say.seeEach')].concat(de.length ? [SAY('mt.say.showDemon', { d: DK })] : [], [SAY('mt.closeConfirm')]) });
      else if (mi.length === 1) steps.push({ kind: 'screen', who: mi, learns: de, bluffs: [], say: SAY('mt.minionAlone', { m: MK, d: DK, who: mi }),
        aloud: [SAY('mt.say.minionsOpen', { m: MK })].concat(de.length ? [SAY('mt.say.showDemon', { d: DK })] : [], [SAY('mt.close')]) });
      if (de.length) steps.push({ kind: de.length > 1 ? 'mutual' : 'screen', who: de, learns: mi, bluffs: bl,
        aloud: [SAY('mt.say.demonOpen', { d: DK })].concat(de.length > 1 ? [SAY('mt.sameSide')] : [], mi.length ? [SAY(mi.length > 1 ? 'mt.say.showMinions' : 'mt.say.showMinion', { m: MK })] : [], bl.length ? [SAY('mt.bluffOk')] : [], [SAY('mt.close')]),
        say: [SAY('mt.demonOpen', { d: DK, who: de })].concat(de.length > 1 ? [SAY('mt.sameSide')] : [], mi.length ? [SAY(mi.length > 1 ? 'mt.theseAre' : 'mt.thisIs', { m: MK })] : [], bl.length ? [SAY('mt.bluffOk')] : [], [SAY('mt.close')]).join(' ') }); }
    { var ci = chimaSeat(); if (!late && ci !== null && chimaFabled()) steps.forEach(function (x) { x.chima = SAY('mt.chimaShort', { s: [ci] }); }); }   // 악은 치마폭을 안다 — 걸음마다(하수인·흉수 모두), 읽는 말(say)과 따로 한 줄
    if (late) steps = steps.filter(function (x) { return x.learns.length || x.bluffs.length || x.kind === 'mutual'; });   /* 늦은 알려주기 — 알려 줄 게 없는 걸음(같은 편 없는 흉수 혼자)은 빼고, 다 빠지면 예전 한 줄 카드 */
    return { title: SAY(isOmMode() ? 'mt.title.org' : 'mt.title.evil'), steps: steps, warn: (em.warnK || []).map(prText) };
  }
  function logMeet(only) { if (!state.log) return; var N = state.nights || 1, ev = state.log.events || [], bl = bluffKos();
    evilRoster().forEach(function (o) { if (only && only.indexOf(o.i) < 0) return; var al = knownAllies(o.i), b = o.c.team === 'demon' && bluffDemonSeat() === o.i ? bl : [];
      if (!al.length && !b.length) return; if (ev.some(function (e) { return evType(e) === 'info_shown' && e.단계 === 'meet' && e.n === N && e.누구 === o.i + 1; })) return;
      logEvent('정보 전달', { 단계: 'meet', 종류: '동료', 누구: o.i + 1, 직업: o.c.ko, roleId: o.c.id, 답: meetText(al, b),   /* 말 장치(ans.meet.*) — 코드로 다시 만든 글과 같게 */
        자리: al.map(function (i) { return i + 1; }), 직업들: b, 악: al.length, 거짓: false,
        코드: { type: 'meet', value: { allies: al.slice(), bluffs: b.length ? (state.bluffIds || []).slice() : [] } } }); }); }   // 코드 — 같은 편 자리·블러프 직업 열쇠(두 벌 저장, 2026-11-04)   // 시점 장부(2026-11-03): 누가 누구를 동료로 봤나·흉수가 본 블러프 — 다시 보여주기는 이 줄을 읽는다
  function logDelivery(card) {
    var nk = ((state.log && state.log.id) || '') + '|' + (state.nights || 1) + '|' + card.stepKey; wz.noted = wz.noted || {}; if (wz.noted[nk]) return false;   // 판 번호까지 — 같은 기기 다음 판에서 지난 판 기억으로 정보 전달 기록이 빠졌다(2026-10-05 재생 검사에서 찾음)
    if (((state.log && state.log.events) || []).some(function (e) { return evType(e) === 'info_shown' && !e.cancel && e.n === (state.nights || 1) && e.단계 === card.stepKey; })) { wz.noted[nk] = 1; return false; }   // 다시 켠 뒤 같은 카드 — wz.noted 는 메모리라 두 번 적혔다(반증 검토 2-12)
    if (!(card.answer != null || card.falseReason || card.grimoire)) return false;
    try { var bs = (card.ansBoard && card.ansBoard.seats) || [];
      /* 숫자로 답하는 정보(공감능력자 이웃·요리사 쌍) — 누구를 보고 셌는지 진짜 판 기준으로 남긴다(복기 «인지된 사람과 직업», 2026-10-04 햇살님). 거짓 답이어도 본 사람은 같다 */
      var seen; try { var oi = card.seatNumber - 1, oc = CMAP()[state.seats[oi].char], row = function (st) { var k = state.seats.indexOf(st); return { 자리: k + 1, 직업: CMAP()[st.char] ? CMAP()[st.char].ko : '', 악: !!ansSeatEvil(st) }; };
        if (POL(oc, 'empath')) seen = ansNeighbors(oi).map(row);
        else if (POL(oc, 'recipe=oracle') || POL(oc, 'recipe=oddCount')) seen = (function (a) { return a.seen || a.odd || []; })(autoAns(oc, oi) || {}).map(function (k) { return row(state.seats[k]); });   // 영매류 — 죽은 사람 모두(게임룰-070)
        else if (POL(oc, 'chef')) { var au0 = autoAns(oc, oi); seen = []; ((au0 && au0.pairs) || []).forEach(function (pr) { pr.forEach(function (k) { if (!seen.some(function (x) { return x.자리 === k + 1; })) seen.push(row(state.seats[k])); }); }); }
      } catch (e) { 드러냄('native_core.logDelivery', e); seen = undefined; }
      var giveFalse = card.ansCode ? card.ansCode.type === 'giveFalse' : /^거짓 정보를 주세요/.test(String(card.answer)), ans0 = card.answer != null && !giveFalse ? card.answer : null;   // 진행자 지시는 코드로 가린다(옛 카드만 글자)   // 진행자 지시문은 참가자 답이 아니다(다시 보여주기에 새던 것, 2026-11-03)
      logEvent('정보 전달', { 단계: card.stepKey, 본: seen, 누구: card.seatNumber, 직업: card.roleName, roleId: card.roleId, 답: ans0 != null ? ans0 : (card.grimoire ? '진행자 판' : null), 판: card.grimoire || undefined, 자리: bs.map(function (i) { return i + 1; }), 직업들: (card.ansBoard && card.ansBoard.roles) || [],
        악: bs.filter(function (i) { return state.seats[i] && realEvil(state.seats[i]); }).length, 거짓: !!card.falseReason, 까닭: card.falseReason || null, 까닭코드: card.falseCode || undefined, 까닭종류: card.falseCode ? falseKind(card.falseCode) : undefined, 진짜: card.trueAnswer || null, 진짜코드: card.trueCode || undefined,
        재량: discRecord(card), 편: (card.ansBoard && card.ansBoard.side) || null, 조각: card.boardPieces || undefined, 코드: ans0 != null && card.ansCode ? card.ansCode : undefined });   // 코드 — 답의 종류·값(두 벌 저장, 2026-11-04)
      try { var oi2 = card.seatNumber - 1, N2 = state.nights || 1; Object.keys(state.madAs || {}).forEach(function (t) { var m = state.madAs[t]; if (!m || m.by !== oi2 || m.n !== N2 || !CMAP()[m.role]) return;
        logEvent('정보 전달', { 단계: 'madness', 종류: '통보', 누구: +t + 1, 직업: '', 답: CMAP()[m.role].ko + ' 행세', 코드: { type: 'madness', value: { char: m.role } }, 자리: [], 직업들: [CMAP()[m.role].ko], 악: 0, 거짓: false }); }); } catch (e) { 드러냄('native_core.logDelivery', e); }   /* 행세를 강요받은 사람이 알게 된 것 */ wz.noted[nk] = 1; return true; } catch (e) { 드러냄('native_core.logDelivery', e); return false; }   // 조각 — 다음 밤에도 취했으면 고정 조각을 여기서 이어받는다
  }
  var COMMANDS = {
    'preparation.experienceUnavailable': function (p) { if (experienceRecords[p.member] < EXPERIENCE_MIN) delete experienceRecords[p.member]; return null; },
    /* 친구가 아니라 전적은 못 보고 «20판 이상인가»만 받은 경우(서버 member_experienced, 2026-09-30 «예/아니오만 열기») — 예면 잠금, 아니오면 수동 */
    'preparation.recordExperienced': function (p) {
      if (!p.member || typeof p.experienced !== 'boolean') return rejected('invalidSelection');
      return COMMANDS['preparation.recordExperience']({ member: p.member, games: p.experienced ? EXPERIENCE_MIN : 0 });
    },
    /* 서버 등급(0110·0120 member_grades) — 20판 이상 회원의 1~5 와 위치 pct(0~100). 손 입력과 따로 둔다(index.html seatGrade). grade 가 null 이면 지운다 */
    'preparation.recordGrade': function (p) {
      if (!p.member || !(p.grade === null || (Number.isInteger(p.grade) && p.grade >= 1 && p.grade <= 5))) return rejected('invalidSelection');
      if (p.pct != null && !(typeof p.pct === 'number' && p.pct >= 0 && p.pct <= 100)) return rejected('invalidSelection');
      var g = {}; try { g = JSON.parse(localStorage.getItem('preparation_experience_grades') || '{}'); } catch (e) { 드러냄('native_core.preparation.recordGrade', e); }
      if (p.grade === null) delete g[p.member]; else g[p.member] = p.pct != null ? { grade: p.grade, pct: p.pct } : p.grade;
      localStorage.setItem('preparation_experience_grades', JSON.stringify(g)); return null; },
    'preparation.recordExperience': function (p) {
      if (!p.member || !Number.isInteger(p.games) || p.games < 0) return rejected('invalidSelection');
      var saved = {}; try { saved = JSON.parse(localStorage.getItem('preparation_experience_locks') || '{}'); } catch (e) { 드러냄('native_core.preparation.recordExperience', e); }
      experienceRecords[p.member] = Math.max(saved[p.member] || 0, p.games);
      if (p.games >= EXPERIENCE_MIN) saved[p.member] = p.games;
      localStorage.setItem('preparation_experience_locks', JSON.stringify(saved));
      return null;
    },
    'preparation.commitPeople': function (p) {
      var people = (p.people || []).filter(function (x) { return x && String(x.name || '').trim(); });
      for (var x of people) {
        if (x.manualExperience != null && (!Number.isInteger(x.manualExperience) || x.manualExperience < 1 || x.manualExperience > 5)) return rej('invalidSelection', 'experienceRange');
        if (experienceOf(x.member, null).source === 'unknown' && x.manualExperience != null) return rej('experienceUnknown', 'pickExperienceAfterRecord');
      }
      /* 투넬 회원에서 고른 사람 — 사람 명부에 회원 번호를 잇고 그 사람(pid)으로 앉힌다. 판을 올릴 때 회원 전적으로 붙는다 (2026-09-29) */
      people = people.map(function (x) {
        var nm = String(x.name).trim(), manual = experienceOf(x.member, x.manualExperience).manual;
        if (!x.member) return { name: nm, manualExperience: manual };
        if (String(x.member).indexOf('a:') === 0) {   // 투넬 회원이 아닌 첫밤 계정(광장 체크인) — 계정 번호로 잇는다(2026-10-06)
          var acc = String(x.member).slice(2), wa = personByAccountId(acc) || personNew(nm);
          personLinkAccount(wa.id, acc); return { name: wa.name, pid: wa.id, manualExperience: manual };
        }
        var who = personByTunelId(x.member) || personNew(nm);
        if (experienceOf(x.member, null).source === 'unknown') {
          var old = state.seats.find(function (s) { return s.pid === who.id; });
          manual = old && old.manualExperience || null; // 재조회 실패가 저장된 초안을 지우지는 않는다. 사용 여부는 source로 구분
        }
        personLinkTunel(who.id, x.member); return { name: who.name, pid: who.id, manualExperience: manual };
      });
      if (people.length < 5 || people.length > 20) return rej('invalidSelection', 'playerRange');
      if (inGame()) return rej('notAllowedInPhase', 'gameInProgressEndFirst');
      /* 이번 판만 대신 진행(2026-10-29 햇살님) — 이름만이면 전적 없음, 계정은 서버가 체크인을 확인한다. logStart 가 판 기록에 옮기고 지운다 */
      var sh = p.subHost && String(p.subHost.name || '').trim();
      state.subHost = sh ? { name: sh.slice(0, 40), accountId: (typeof p.subHost.accountId === 'string' && p.subHost.accountId) || null } : null;
      var same = people.length === state.seats.length && people.every(function (x, i) { return state.seats[i] && state.seats[i].name === String(x.name).trim() && (!x.pid || state.seats[i].pid === x.pid); });
      if (same && !gameEnded()) { people.forEach(function (x, i) { state.seats[i].manualExperience = x.manualExperience; }); return null; }   // 참고값만 수정해도 역할은 유지
      if (gameEnded()) {   // 끝난 판 다음 새 준비 — 판 흔적(역할·밤·기록 위치)을 걷고 사람(이름·pid)만 이어받는다 (2026-09-29 «자리 정하기 처리 못함»)
        switchEdition(state.edition, { quiet: true, force: true });
        state.seats.forEach(function (x) { x.dead = false; delete x.cause; delete x.causeN; });
      } else if (hasRoles() && !p.force) return clearAsk();
      var ok = false; asking({ force: true }, function () { ok = partyApply(people); });
      if (!ok) return rej('notAllowedInPhase', 'rosterLocked');
      people.forEach(function (x) { if (!x.pid) return; state.seats.concat(state.bench || []).forEach(function (st) { if (st && !st.pid && st.name === x.name) st.pid = x.pid; }); });   // 이름으로 남아 있던 자리에 회원 사람(pid)을 잇는다
      /* 새로 더한 사람은 웹에선 대기자 — 아이폰 자리 화면엔 대기자 칸이 없으니 자리 끝에 앉힌다(자리가 비었을 때의 partyApply 와 같은 방식) */
      if ((state.bench || []).length) { state.bench.forEach(function (b) { state.seats.push(Object.assign(blankSeat(), personOf(b))); }); state.bench = []; state.count = state.seats.length; if (state.layout === 'rect') fitGrid(state.count, true); save(); }
      people.forEach(function (x) { var s = state.seats.find(function (s) { return samePerson(x, s); }); if (s) s.manualExperience = x.manualExperience; });
      return null;
    },
    /* 새 판 준비로 들어간다 — practice 면 이번 준비의 판은 연습판(기록 안 남김). 진행 중인 판이 있으면 거부 */
    'preparation.discard': function () { if (inGame()) return rej('notAllowedInPhase', 'gameInProgress'); state.seats = []; state.bench = []; ensureSeats(); state.log = null; gameStateClear(); try { localStorage.setItem(TVW_KEY, '1'); } catch (e) { 드러냄('native_core.preparation.discard', e); } save(); return null; },   /* 준비를 버리면 큰 화면은 다시 대기(빈 자리 원을 안 띄운다, 2026-11-12) */   // 준비 중 언제든 이 판 닫기(2026-10-31 햇살님 «준비 중 언제라도 판 닫을 수 있게») — 광장은 그대로
    /* 연습판 가상 참가자 설정 — 기기 저장, 판 내용은 안 바꾼다(기록 제외) */
    'practice.bots': function (p) { var o = botSet(); if (p && p.on !== undefined) o.on = !!p.on; if (p && p.smart !== undefined) o.smart = !!p.smart; localStorage.setItem(BOT_KEY, JSON.stringify(o)); return null; },
    'preparation.enter': function (p) { if (inGame()) return rej('notAllowedInPhase', 'gameInProgress'); if (p.practice) localStorage.setItem(PRACTICE_KEY, '1'); else localStorage.removeItem(PRACTICE_KEY);
      /* 판은 광장 안에서 — 없으면 조용히 연다(화면-038b). 연습이면 즉석 광장(요약 안 남김), 실전인데 연습 광장이 열려 있으면 닫고 새로(웹 newGameEntry 와 같게) */
      try { potAutoCloseCheck(); } catch (e) { 드러냄('native_core.preparation.enter', e); }   // 24시간 지난 광장은 여기서 닫는다
      var cur = potNow(); if (cur && cur.practice && !p.practice) { try { potClose('practice'); } catch (e) { 드러냄('native_core.preparation.enter', e); } cur = null; }
      if (!cur) potOpen(p.practice ? { practice: true } : undefined);
      else if (cur.wrap) potUpdate(cur.id, function (x) { x.wrap = false; });   // 마무리를 띄운 뒤 한 판 더 — 큰 화면 마무리를 내린다
      return null; },
    'pot.open': function (p) { try { potAutoCloseCheck(); } catch (e) { 드러냄('native_core.pot.open', e); } if (potNow()) return rej('notAllowedInPhase', 'potAlreadyOpen', { pot: '그릇' }); var o = potOpen();
      var t = String((p && p.title) || '').trim().slice(0, 40); if (t && o) potUpdate(o.id, function (x) { x.title = t; x.titleEdited = true; });   // 열 때 이름을 정한다(2026-10-06 햇살님 «광장 열면 이름 정하게»)
      try { localStorage.setItem(TVW_KEY, '1'); } catch (e) { 드러냄('native_core.pot.open', e); }   // 광장을 열면 큰 화면은 바로 대기 — 지난 판 종료·복기 화면이 남아 있어도(2026-10-06 햇살님 «광장 열어도 이전 복기가 뜬다»)
      return null; },
    'pot.note': function (p) { var o = potNow(); if (!o) return rej('notAllowedInPhase', 'potNotOpen', { pot: '그릇' }); var t = String((p && p.note) || '').trim().slice(0, 120); potUpdate(o.id, function (x) { x.note = t; }); return null; },   // 광장 공지 — 큰 화면 체크인 대기에 뜬다(2026-11-02 햇살님 «체크인 화면에 공지 글»)
    'pot.rename': function (p) { var o = potNow(), t = String((p && p.title) || '').trim().slice(0, 40); if (!o) return rej('notAllowedInPhase', 'potNotOpen', { pot: '그릇' }); if (!t) return rej('invalidSelection', 'enterName'); potUpdate(o.id, function (x) { x.title = t; x.titleEdited = true; }); return null; },
    'pot.close': function (p) { if (!potNow()) return null; if (inGame() && !gameEnded()) { if (!(p && p.force)) return rej('notAllowedInPhase', 'gameInProgressCannotClose'); wzDiscardToRoles(); } potClose('hand'); return null; },   // force: 진행 중인 판을 버리고 닫는다(2026-10-31 햇살님 «하던 거 끝내야 광장을 닫는데 불편해»)
    'board.setLayout': function (p) { var g = guardSetup(); if (g) return g; setLayout(p.layout === 'rect' ? 'rect' : 'circle'); save(); return null; },
    /* 사각 빈자리 — 웹 자리 잡기의 «빈자리 없애기»(sbCloseGaps, 인원에 맞게 칸을 다시 고름)·«빈자리 고르게»(gapsSpread) */
    'board.closeGaps': function () { var g = guardSetup(); if (g) return g; if (state.layout !== 'rect') return rej('invalidSelection', 'squareOnly');
      fitGrid(state.count || state.seats.length, true); state.gaps = []; normGaps(); state.origin = 0; save(); return null; },
    'board.spreadGaps': function () { var g = guardSetup(); if (g) return g; if (state.layout !== 'rect') return rej('invalidSelection', 'squareOnly'); gapsSpread(); save(); return null; },
    'seat.swap': function (p) { var g = guardSetup(); if (g) return g; swapSeats(+p.a, +p.b); return null; },
    /* 끼워 넣기 — from 사람을 to 자리에 넣고 사이 사람은 한 칸씩 민다(아이폰 자리 끌기). 기록은 remapSeatIndices 로 따라간다 */
    'seat.move': function (p) {
      var g = guardSetup(); if (g) return g;
      var n = state.seats.length, a = +p.from, b = +p.to;
      if (!(a >= 0 && a < n && b >= 0 && b < n)) return rej('invalidSelection', 'seatNotFound');
      if (a === b) return null;
      /* 자리는 둥글게 이어져 있다 — 사이 사람은 끈 방향(dir)의 호, 없으면 짧은 쪽 호로 한 칸씩 민다 */
      var d = (b - a + n) % n, fwd = p.dir === 'fwd' ? true : p.dir === 'back' ? false : d <= n - d;   // 끈 방향이 있으면 그 방향(화면 미리보기와 같게)
      var between = function (k) { var x = (k - a + n) % n; return fwd ? (x > 0 && x <= d) : (x >= d && x < n); };
      var mv = function (k) { if (k === a) return b; if (!between(k)) return k; return fwd ? (k - 1 + n) % n : (k + 1) % n; };
      var next = new Array(n); state.seats.forEach(function (x, k) { next[mv(k)] = x; });
      state.seats = next; remapSeatIndices(mv); return null;
    },
    'seat.setOrigin': function (p) {
      var g = guardSetup(); if (g) return g; var i = +p.seat;
      if (state.layout === 'rect') setOriginCell(cellOfSeat(i)); else { rotateSeats(i); save(); }
      return null;
    },
    'roles.assign': function (p) {   // 기존 startNewGame — P03 에서 고친 구성(ngCounts) 그대로. 검증은 roles() 와 같은 잣대
      if (inGame()) return rej('notAllowedInPhase', 'gameInProgress');
      var n = (state.seats || []).length; if (n < 5) return rej('invalidSelection', 'setCountFirst');
      var r = roles(); if (!r.canAssign) return rejected('invalidSelection', r.disabledReason);
      if (hasRoles() && handoffBegun() && !p.force) return clearAsk();   // 역할 카드를 돌리기 시작한 뒤 다시 섞기 전에 묻는다 — 본 카드와 달라진다. 앞사람보다 먼저 본 사람만 있을 때도(2026-12-25)
      var keep = ngCounts; openNewGame(); ngTarget = n; ngCounts = keep; ngFor = ngKey(); ngPractice = localStorage.getItem(PRACTICE_KEY) === '1'; var wp = winPick(); NG_WIN = { mode: wp.mode, text: wp.text }; try { startNewGame(); } finally { NG_WIN = null; } try { rvClose(); } catch (e) { 드러냄('native_core.roles.assign', e); }
      state.rvPos = -1; state.rvSeen = []; state.briefDone = false; save(); return null;   // 직업을 다시 나누면 룰 설명부터 다시
    },
    /* 자리 섞기 — 끄면 사람은 그대로 직업끼리만 맞바꿔 보정, 켜면 배정 때 사람 자리까지(seatArrange, 2026-10-01) */
    'roles.setSeatShuffle': function (p) { state.seatShuffle = !!p.on; save(); return null; },
    'seats.rearrange': function () { if (!state.newSeats || !state.seatUndo || firstNightBegun()) return rej('notAllowedInPhase', 'noNewSeat');
      state.seats = state.seatUndo.map(function (x) { return Object.assign({}, x); }); var note = seatArrange(true); logPlayersRefresh(); try { if (note) logEvent('판세 개입', note); } catch (e) { 드러냄('native_core.seats.rearrange', e); } save(); return null; },
    'seats.undoArrange': function () { if (!state.newSeats || !state.seatUndo || firstNightBegun()) return rej('notAllowedInPhase', 'noSeatToUndo');
      state.seats = state.seatUndo.map(function (x) { return Object.assign({}, x); }); logPlayersRefresh(); try { logEvent('판세 개입', { 곳: '자리 섞기', 되돌림: true }); } catch (e) { 드러냄('native_core.seats.undoArrange', e); } save(); return null; },
    'seats.arrangeDone': function () { state.newSeats = false; save(); return null; },
    'board.changeGrid': function (p) { var g = guardSetup(); if (g) return g; if (state.layout !== 'rect') return rej('notAllowedInPhase', 'squareOnlyChange');
      var c0 = state.cols, r0 = state.rows; changeGrid(p.axis === 'rows' ? 'rows' : 'cols', +p.delta > 0 ? 1 : -1);
      if (state.cols === c0 && state.rows === r0) return rej('invalidSelection', 'sizeDoesNotFit'); normGaps(); save(); return null; },
    'board.moveGap': function (p) { var g = guardSetup(); if (g) return g; var before = J(state.gaps); moveGap(+p.from, +p.to);
      return J(state.gaps) === before ? rej('invalidSelection', 'cannotMoveThere') : null; },
    'handoff.begin': function () {   // 웹 openReveal 과 같은 가짜 카드 배정(이미 준 가짜는 그대로) — 화면은 스위프트가 그린다
      if (inGame()) return rej('notAllowedInPhase', 'firstNightStarted');
      openReveal('resume'); try { rvClose(); } catch (e) { 드러냄('native_core.handoff.begin', e); } if (typeof state.rvPos !== 'number') state.rvPos = -1; save(); return null;
    },
    'handoff.reshown': function (p) { var i = +p.index; if (!state.seats[i] || !state.seats[i].char) return rej('invalidSelection', 'seatNotFound'); snapCard(i); save(); return null; },   // «역할 다시 보여주기» — 그때 본 카드로 폰도 바뀐다
    'briefing.done': function (p) { state.briefDone = !(p && p.done === false); save(); return null; },   // 진행자 «룰 설명 끝 → 넘기기 시작»(2026-10-24 햇살님 «바로 넘기기 가지 말고 중간에 룰 설명 구간»)
    'handoff.seen': function (p) { var n = handoffOrder().length, k = +p.position; if (!(k >= -1 && k < n)) return rej('invalidSelection', 'orderNotFound');
      /* 사람별로 본 것을 따로 센다(앱구조점검 2-10, 2026-10-05) — 위치를 덮어쓰면 6번 줄을 잘못 눌러도 1~5번이 «확인함»이 되고 첫밤이 켜졌고,
         다 돌린 뒤 2번이 다시 보면 3~10번을 다시 돌려야 했다. 위치(rvPos) = 앞에서부터 빠짐없이 본 마지막 자리 */
      if (k < 0) { state.rvPos = -1; state.rvSeen = []; save(); return null; }
      if (!handoffBegun()) state.rvOrder = handoffOrder();
      var seen = Array.isArray(state.rvSeen) ? state.rvSeen.slice() : []; for (var j = 0; j <= (typeof state.rvPos === 'number' ? state.rvPos : -1); j++) if (seen.indexOf(j) < 0) seen.push(j);
      if (seen.indexOf(k) < 0) seen.push(k); snapCard(handoffOrder()[k]); var pos = -1; while (seen.indexOf(pos + 1) >= 0) pos++;
      state.rvSeen = seen; state.rvPos = pos; save(); return null; },
    'roles.setFamily': function (p) { if (inGame()) return rej('notAllowedInPhase', 'lockedAfterFirstNight');
      var t = THEMES.find(function (x) { return themeName(x.rep) === p.family; });
      var M = allMods(), id = Object.keys(M).find(function (k) { return k !== 'compendium' && shelfPlayable(M[k], p.family); });
      if (!id) return rej('invalidSelection', 'noModeInFamily');
      if (hasRoles() && !p.force) return clearAsk();   // 웹 테마 시트의 «역할 비우고 변경» — 한 번만 묻는다
      if (t) setTheme(t.rep, { sure: true }); else switchEdition(id, { quiet: true, force: true }); ensureNg(); return null; },
    'roles.setMode': function (p) { if (inGame()) return rej('notAllowedInPhase', 'lockedAfterFirstNight');
      if (!allMods()[p.id]) return rej('invalidSelection', 'modeNotFound');
      if (!p.soonOk && !modeShelves(allMods()[p.id]).some(function (x) { return shelfPlayable(allMods()[p.id], x); })) return rej('invalidSelection', 'themeNotReady');   // soonOk — 규칙 기준선 도구(tools/엔진/답표·특수표)만: 준비 중·목록에서 내린 판도 같은 길로 고른다   // 판타지·우주 목록만 있는 모드 · 우리 이름판 «준비 중»(2026-11-17)은 열어 보기만
      if (hasRoles() && !p.force) return clearAsk();
      switchEdition(p.id, { quiet: true, force: true }); ensureNg(); return null; },
    'roles.auto': function () { ensureNg(); ngCounts = autoCompose(ngTarget); return null; },
    'roles.applySetup': function (p) { ensureNg(); applySetup(+p.index); return null; },
    'roles.toggle': function (p) { ensureNg(); ngPick(p.id); return null; },
    'roles.step': function (p) { ensureNg(); ngStep(p.id, +p.delta); return null; },
    'roles.setWin': function (p) { if (inGame()) return rej('notAllowedInPhase', 'lockedAfterFirstNight');
      if (!WINPRESETS.some(function (x) { return x.id === p.mode; })) return rej('invalidSelection', 'pickWinCondition');
      localStorage.setItem('dangsan_win', JSON.stringify({ mode: p.mode, text: String(p.text || '').slice(0, 120) }));
      if (hasRoles()) { var pre = WINPRESETS.find(function (x) { return x.id === p.mode; }); state.win = { mode: p.mode, text: p.mode === 'custom' ? String(p.text || '').slice(0, 120) : winLabel(pre) }; }   // 이미 나눴으면 공지 문장만 바로 고친다
      return null; },
    /* 판에서 빼기 — 퇴장한 손님(사망과 다름). 웹 좌석 시트 «빼기»(removeSeat): 기록·지목은 seatRemoved 가 좌석 번호를 따라 옮긴다. 5자리 아래로는 못 뺀다 */
    'seat.remove': function (p) { var i = +p.seat; if (!state.seats[i]) return rej('invalidSelection', 'seatNotFound'); if (state.seats.length <= 5) return rej('invalidSelection', 'minFiveSeats');
      var c0 = null; try { c0 = current(); } catch (e) { 드러냄('native_core.seat.remove', e); } var dk = c0 ? c0.o.dk : null;
      var keep = editing, n0 = state.seats.length; editing = -1; try { asking({ force: true }, function () { removeSeat(i); }); } finally { editing = keep; }
      if (state.seats.length === n0 - 1 && !redoing) pubSeatRemoved(i);   // 공개 스냅샷(자리 순번으로 적힌 생사·지난 사망·처형)도 한 칸 당긴다 — 되돌리며 다시 할 때는 이미 당겨져 있다
      if (dk !== null && dk !== i && state.phase !== 'day') { try { follow(typeof dk === 'number' ? (dk > i ? dk - 1 : dk) : dk); } catch (e) { 드러냄('native_core.seat.remove', e); } }   // 보던 카드를 지킨다(앞 사람을 빼도 한 칸 건너뛰지 않게) — 보던 사람을 뺐으면 다음 카드로 자연히
      return null; },
    'seat.setSide': function (p) { var i = +p.seat, x = state.seats[i], c = x && x.char && CMAP()[x.char]; if (!c || ['good', 'evil'].indexOf(p.side) < 0) return rej('invalidSelection', 'pickSide');
      if (c.team === 'traveler') setTravSide(i, p.side); else if (c.team === 'neutral') setLean(i, p.side); else return rej('invalidSelection', 'notSidePicker'); return null; },   // 같은 편을 다시 누르면 비운다(웹과 같음)
    /* 직업 정해 주기 — 그 직업을 받을 자리들(직업 수까지). 다른 직업에 정해 둔 사람이면 그쪽에서 빠진다 */
    'roles.setPins': function (p) { if (inGame()) return rej('notAllowedInPhase', 'lockedAfterFirstNight'); ensureNg();
      var id = p.id, seats = (p.seats || []).map(Number), cm = CMAP();
      if (!cm[id] || !pinOk(id) || seats.some(function (i) { return !state.seats[i]; }) || seats.length > (ngCounts[id] || 0) || new Set(seats).size !== seats.length || (tvNeed() && seats.some(function (i) { return tvSeatIdx().indexOf(i) >= 0; }))) return rej('invalidSelection', 'seatNotSettable');   // 여행자로 고른 자리도
      var who = seats.map(function (i) { return pinWho(state.seats[i]); });
      ngPins = ngPins.filter(function (x) { return x.id !== id && who.indexOf(x.who) < 0; }).concat(who.map(function (w) { return { who: w, id: id }; }));
      return null; },
    'roles.fit': function () { ensureNg(); ngFit(); return null; },
    'roles.toggleTraveler': function (p) { if (!state.seats[+p.seat]) return rej('invalidSelection', 'seatNotFound'); if (pinsResolved().some(function (x) { return x.i === +p.seat; })) return rej('invalidSelection', 'seatNotSettable'); tvToggle(+p.seat); return null; },   // 직업을 정해 둔 사람은 여행자로 못 고른다 — 정한 것을 먼저 푼다
    'game.beginFirstNight': function () {
      if (seatsUnnamedBlock()) return rej('invalidSelection', 'unnamedSeat');
      prepStartNight(); wz.idx = 0; localStorage.removeItem(PRACTICE_KEY);
      try { var ap0 = apprenticeSeat(); if (ap0 >= 0 && !state.apprentice) apprenticeRoll(ap0, 3); } catch (e) { 드러냄('native_core.game.beginFirstNight.apprentice', e); }   /* 견습생 능력 초안 — 슬라이더 가운데(2026-12-05) */
      var miss = fakesMissing(); (state.seats || []).forEach(function (s, i) { if (s && s.char && miss.indexOf(i) < 0 && cardStale(s, i)) snapCard(i); });   // 넘김 없이 시작한 판·첫밤 전에 다시 배정한 자리 — 이때 카드가 «본 카드». 가짜 카드를 아직 못 받은 자리(취한 사람 등)는 진짜가 새지 않게 건너뛴다   // 밤 시작 카드부터 · 연습 표시는 판(state.practice)으로 넘어갔으니 여기서 걷는다(다시 배정해도 연습이 풀리지 않게)
      try { if (usesBluff() && !(state.bluffIds || []).length && evilMeetSteps()) autoBluff(); } catch (e) { 드러냄('native_core.game.beginFirstNight', e); }   // 첫밤 블러프는 시작 카드에서 바로 보이게 — 오리지널 마피아엔 블러프가 없다(웹 usesBluff)
      save(); return null;
    },
    'night.start': function () { if (state.phase === 'day' || (wz.idx || 0) !== 0) return rej('notAllowedInPhase', 'alreadyStarted');
      if ((state.nights || 1) === 1 && usesBluff() && !(state.bluffIds || []).length && evilMeetSteps()) autoBluff();   // 첫밤 블러프 — 웹과 같은 자동 뽑기
      if ((state.nights || 1) === 1) try { logMeet(); } catch (e) { 드러냄('native_core.night.start', e); }   // 첫밤 악팀 알려주기는 깨우기 전에 끝난다
      wz.idx = 1; save(); return null; },
    /* 블러프 다시 뽑기 — 웹 «블러프 바꾸기»의 가벼운 몫(판에 안 나온 선한 직업에서 다시). 첫밤·블러프 있는 판만 */
    'bluff.reroll': function () { if ((state.nights || 1) !== 1 || state.phase === 'day' || !bluffUsable()) return rej('notAllowedInPhase', 'bluffsLocked'); var was = (state.bluffIds || []).slice(); autoBluff(); logEvent('블러프 바꿈', { 전: was, 후: (state.bluffIds || []).slice() }); return null; },
    'meet.confirm': function (p) { var cur = null; try { cur = (wz.idx || 0) !== 0 ? current() : null; } catch (e) { 드러냄('native_core.meet.confirm', e); } var late = !!(cur && cur.o && cur.o.meet);   /* 늦은 악팀 알려주기 카드에서도 같은 걸음 확인 */
      if (state.phase === 'day' || ((wz.idx || 0) !== 0 && !late)) return rej('notAllowedInPhase', 'alreadyStarted');
      var P = meetPlan(late), k = +p.k, st = P && P.steps[k]; if (!st) return rej('invalidSelection', 'noSuchStep');
      var N = (late ? 'L' : '') + (state.nights || 1); state.meetDone = state.meetDone || {}; var d = state.meetDone[N] = state.meetDone[N] || []; if (d.indexOf(k) < 0) d.push(k);
      try { logMeet(st.who); } catch (e) { 드러냄('native_core.meet.confirm', e); } save(); return null; },   // 확인한 순간 그 사람이 본 것(같은 편·블러프)을 시점 장부에
    'night.setChima': function (p) { if ((state.nights || 1) !== 1 || state.phase === 'day') return rej('notAllowedInPhase', 'firstNightOnly'); if (!chimaFabled()) return rej('invalidSelection', 'notAllowed');
      if (p.random) chimaSet(chimaRandom(), 'auto'); else if (p.off) chimaSet(null, 'off'); else { var i = +p.seat; if (chimaCands().indexOf(i) < 0) return rej('invalidSelection', 'notAllowed'); chimaSet(i, 'manual'); }
      save(); return null; },   // 치마폭 바꾸기 — 사람 직접(manual)·다시 뽑기(초보 쪽 무작위)·끄기
    'night.previous': function () { if (state.phase === 'day' || (wz.idx || 0) === 0) return rej('notAllowedInPhase', 'atStart'); wzPrev(); save(); return null; },
    'phase.enterDay': function (p) { p = p || {}; var st = stage(); if (st.stage !== 'dawn' && st.stage !== 'intro') return rej('notAllowedInPhase', 'nightStepsLeft');
      if (st.stage === 'intro' && st.order.length) return rej('notAllowedInPhase', 'nightStepsLeft');
      if (fangguPending() !== null && !p.ok_fanggu && !p.force) return { status: 'needsConfirmation', token: 'fanggu', revision: revision, reasonCode: 'fangguPending', choices: [SAY('ms.ask.fanggu', jumpRole())] };   // 이매 옮겨붙기 안 함(6-9) — 글이 아니라 열쇠로 묻는다
      try { delayedAuto(); } catch (e) { 드러냄('native_core.enterDay.delayed', e); }   /* 퇴마당해 차례가 빠진 푸카·여귀의 어젯밤 표식자 — 새벽에라도 죽는다 */
      wzToDay(); return null; },
    'succession.apply': function (p) { var r = successionReady().find(function (x) { return x.id === p.id; });
      /* 스타패스(객귀·임프 자발적 계승)는 감지가 없는 수동 계승(trigger false) — 웹 계승 시트처럼 밤에 흉수가 스스로를 골랐을 때 진행자가 직접 연다(2026-10-01 엔진 P2) */
      if (!r && p.id === 'imp_self' && state.phase !== 'day') r = SUCCESSION.find(function (x) { return x.id === 'imp_self'; });
      if (!r) return rej('notAllowedInPhase', 'noSuccession');
      var ok = (r.후보() || []).some(function (o) { return o.i === +p.seat; }); if (!ok) return rej('invalidSelection', 'notSuccessionCandidate');
      var c0 = current(), dk = c0 ? c0.o.dk : undefined; sucSelect(r.id); sucPickSeat(+p.seat); doSuccession(); follow(dk); return null; },
    'game.discardToRoles': function () { if (!firstNightBegun() || gameEnded()) return rej('notAllowedInPhase', 'noGameToDiscard'); var pr = !!state.practice; wzDiscardToRoles(); if (pr) localStorage.setItem(PRACTICE_KEY, '1'); return null; },   // 연습판을 버리고 다시 나눠도 연습
    /* 큰 화면 — 진행자가 처음 구성(선·악 수)을 말했을 때만 공개 스냅샷에 고정. 그 뒤 진영이 바뀌어도 그대로 */
    'display.announceComposition': function () { if (!firstNightBegun()) return rej('notAllowedInPhase', 'gameNotStarted');
      var P = pubState(pubEpoch()), c = { good: 0, evil: 0 };
      ((state.log && state.log.players) || []).forEach(function (p) { if (p.team === 'town' || p.team === 'outsider') c.good++; else if (['minion', 'demon', 'mafia'].indexOf(p.team) >= 0) c.evil++; else if (p.team === 'neutral') c.other = (c.other || 0) + 1; });
      if (isOmMode()) { c.goodKo = OM_SIDE3_KO.good; c.evilKo = OM_SIDE3_KO.evil; c.otherKo = OM_SIDE3_KO.other; }   // 오리지널 — «선 n · 악 n» 대신 «시민 편 (선) n · 범죄 조직 (악) n · 중립 n»
      P.comp = Object.assign(c, compRange(c.good + c.evil, c.evil)); pubSave(P); return null; },
    /* 큰 화면 — 토론 타이머가 코어(tm)가 아니라 화면 쪽에 있는 앱(웹·아이폰)이 시작·멈춤·재개·추가·끝·지움을 알린다. 허용한 칸만 받는다 */
    'display.leaveEnd': function () { if (firstNightBegun() && gameEnded()) localStorage.setItem(TVW_KEY, '1'); return null; },   // 결과 화면을 나가면(«오늘로 돌아가기») 큰 화면도 지난 판을 내린다 — 광장이 열려 있으면 대기, 없으면 빈 장면(2026-11-12 햇살님 «결과 화면 나가면 내림»)
    /* 마무리(2026-11-16 큰 화면 6단계) — 광장을 닫기 전 «오늘 즐거웠어요 + 오늘 결과». 끼울 자리 D. 도는 판이 있으면 못 띄운다 */
    'display.wrap': function (p) { var o = potNow(); if (!o || o.practice) return rej('notAllowedInPhase', 'potNotOpen', { pot: '그릇' }); var on = !!(p && p.on);
      if (on && inGame() && !gameEnded()) return rej('notAllowedInPhase', 'gameInProgress'); potUpdate(o.id, function (x) { x.wrap = on; }); return null; },
    'display.cycle': function (p) { localStorage.setItem(TVC_KEY, p && p.style === 'card' ? 'card' : 'ring'); return null; },   // 큰 화면 순환 표시 — 링 | 카드(진행자 설정)
    'display.plaza': function (p) {   // 진행자 화면이 광장 체크인 코드·이름·들어온 사람 닉네임을 넣는다(null 이면 걷는다)
      if (!p || !p.code) { localStorage.removeItem(TVP_KEY); return null; }
      if (!/^[A-Z]{8}$/.test(String(p.code))) return rej('invalidSelection', 'notCheckinCode');
      localStorage.setItem(TVP_KEY, J({ code: String(p.code), title: String(p.title || '').slice(0, 40), people: (Array.isArray(p.people) ? p.people : []).map(function (x) { return String(x || '').slice(0, 30); }).slice(0, 20),   // 비석은 20개까지
        count: Math.min(999, Array.isArray(p.people) ? p.people.length : 0) }));   // «들어온 사람 n»은 자르기 전 수 — 21번째부터 숫자도 안 늘던 것(2026-11-24)
      return null; },
    'display.setTimer': function (p) { var P = pubState(pubEpoch()), s = p && p.state;
      if (!p || s === null || s === undefined) P.timer = null;
      else { if (['running', 'paused', 'elapsed'].indexOf(s) < 0) return rej('invalidSelection', 'notTimer');
        var num = function (x) { return typeof x === 'number' && isFinite(x) && x >= 0 ? Math.round(x) : null; };
        P.timer = { state: s, endsAt: s === 'paused' ? null : num(p.endsAt), durationMs: num(p.durationMs) || 0, leftMs: s === 'paused' ? num(p.leftMs) : s === 'elapsed' ? 0 : null,
          kind: p.kind === 'square' ? 'square' : 'whisper', n: state.nights || 1 }; }   // 밀담(whisper)·광장(square) 두 줄(2026-10-05) — kind 없으면 옛 앱이라 밀담으로
      pubSave(P); return null; },
    /* 진행자 내부 입구. 원격 참가자에게 노출하지 않는다. 기존 플랫폼 dispatch가 저장·복구를 소유한다. */
    'engine.act': function (p) {
      if (typeof p.observedRevision !== 'number' || p.observedRevision !== revision) return rej('staleRevision', 'changedSinceProposal');
      if (typeof GameEngine === 'undefined' || !GameEngine.prepareAction) return rej('engineUnavailable', 'engineLoadFailed');
      var action = GameEngine.prepareAction(p.seat, p.action);
      if (action.status !== 'ready') return rej(action.code || 'invalidSelection', 'actionNotApplicable');
      if (action.type !== 'day.nominate') return rej('unsupportedAction', 'actionUnsupported');
      if (p.confirmation === 'accept') action.payload.ok_shield = true;
      else if (p.confirmation === 'decline') action.payload.decline_shield = true;
      else if (p.confirmation !== undefined) return rej('invalidSelection', 'badConfirm');
      return COMMANDS['day.nominate'](action.payload);
    },
    /* 슬레이어 쏘기 — 미리 보기(판을 안 바꾼다): 연출을 다 튼 뒤에 day.slay 로 반영한다(TV 가 연출보다 먼저 죽음을 보이지 않게) */
    'day.slay': function (p) { var by = +p.by, t = +p.target; var b = slayBlock(by, t); if (b) return rej(b === 'slayLocked' ? 'notAllowedInPhase' : 'invalidSelection', b);
      daySlay(by, t); return null; },
    'day.announce': function () { if (state.phase !== 'day') return rej('notAllowedInPhase', 'notDay'); var was = !!dayRec().announced; uiDayAnnounce(); var D0 = dayRec(); if (D0.announced && !was) { D0.announcedAt = cmdAt; try { D0.announcedDeaths = pubNightDeaths(state.nights || 1).map(function (o) { return o.i; }); } catch (e) { 드러냄('native_core.day.announce', e); } } else if (!D0.announced) { delete D0.announcedAt; delete D0.announcedDeaths; }   /* 발표한 사망자 — 모두의 시점 장부(2026-11-03) */ save(); return null; },   // 발표 시각 — TV 가 이름을 잠깐만 크게 보이는 기준(2026-10-04)
    /* 해 질 녘(2026-12-23 기본판 2단계) — 토론이 끝나고 지명으로 넘어가는 순간, 늙은 검객이 짚은 악한 사람이 죽는다. 처형이 끝난 뒤엔 버티던 광부 */
    'day.dusk': function () { if (state.phase !== 'day') return rej('notAllowedInPhase', 'notDay'); if (!duskDue().length) return rej('invalidSelection', 'pickOne'); duskDo(); save(); return null; },
    'day.holdEnd': function () { if (state.phase !== 'day') return rej('notAllowedInPhase', 'notDay'); if (!holdDue().length) return rej('invalidSelection', 'pickOne'); holdEnd(); save(); return null; },
    'day.nominate': function (p) { if (state.phase !== 'day') return rej('notAllowedInPhase', 'notDay');
      var t = +p.target, by = (p.by === null || p.by === undefined) ? null : +p.by;
      if (duskDue().length) { var D9 = dayRec(), was9 = (D9.notes || []).length; duskDo(); (D9.notes || []).slice(was9).forEach(function (h) { effects.push({ kind: 'notice', text: inDisp(function () { return prText(D9.noteK[h]); }) }); });   /* 낮 버튼을 안 누르고 바로 지명해도 해 질 녘이 먼저 */
        if ((state.seats[t] && state.seats[t].dead) || (by !== null && state.seats[by] && state.seats[by].dead) || endWinner()) { save(); return null; } }   // 방금 죽은 사람이 얽힌 지명은 없던 일
      var D = dayRec(), m = day();
      if (!m.targets.some(function (x) { return x.index === t; })) return rej('invalidSelection', 'cannotBeNominated');   // 웹 지명 대상·지명자 목록과 같은 잣대(죽은 사람·이미 지명된 사람 거름)
      if (hostNomSeat() >= 0) by = null;   /* 주교 — 지명한 사람은 진행자(기록 안 함) */
      if (by !== null && !m.nominators.some(function (x) { return x.index === by; })) return rej('invalidSelection', 'nominatorCannotNominate');
      if (travSeat(t)) { var ek = exileOpen(t, by); if (ek < 0) return rej('invalidSelection', 'cannotBeNominated'); D.exFocus = ek; save(); return null; }   /* 여행자는 처형이 아니라 추방 — 지명 줄 대신 추방 줄(2026-12-05) */
      if (D.noExec) delete D.noExec;   // 처형 없음을 정한 뒤 다시 지명하면 풀린다
      delete D.exFocus;   /* 큰 화면 — 방금 다룬 것은 추방이 아니라 지명 */
      nomBy = by; wz.nomTgt = t; var rr = shieldRun(p, function () { uiDayNomSubmit(); try { uiDayVoteCancel(); } catch (e) { 드러냄('native_core.day.nominate', e); } });
      if (!rr && hubRep() !== 'mafia') { var x = narrPick('nom.call'); if (x) speak(x.show.replace(/\{who\}/g, seatLabel(t).name).replace(/\{by\}/g, by === null ? '진행자' : seatLabel(by).name), 'day', 'nomCall', [{ clip: x.clip, say: x.say }]); }   // 지명 알림 낭독(2026-10-04) — 마피아는 «살린다·죽인다» 흐름이라 없음
      return rr; },
    /* 오리지널 마피아 낮(2026-10-03 햇살님 «이렇게 확정», 시안/오리지널마피아_낮_20261003 v5) — 지목은 기록하지 않고 가장 많이 지목받은 사람만 → 살린다·죽인다.
       지명 줄 하나를 만들고(지명자 없음) 죽이면 처형(표 문턱 없이), 살리면 그 줄에 «살림». 동수는 그 자리에서 무효·둘 다 찬반·다시 지목.
       ponytail: 살림은 판 기록 사건을 따로 안 남긴다(지명 사건만) — 복기에서 «살림»을 보이고 싶어지면 그때 */
    'day.verdict': function (p) { if (hubRep() !== 'mafia') return rej('notAllowedInPhase', 'originalMafiaOnly');
      /* 찬반(2026-12-03 햇살님 결정 4 «시계탑처럼 찬성인 사람을 문질러 누르기») — 진행자가 찬성한 사람(voters)을 고르면 코어가 세어 과반이면 처형, 아니면 살림 */
      if (!Array.isArray(p.voters)) return rejected('invalidSelection');
      var ev = eligibleVoters().map(function (o) { return o.i; }), sel = p.voters.map(Number);
      if (sel.some(function (i, j) { return ev.indexOf(i) < 0 || sel.indexOf(i) !== j; })) return rej('invalidSelection', 'cannotVote');
      var need = mafiaNeed(ev.length), kill = sel.length >= need, judged = ev.length < state.seats.filter(function (x) { return x.char && !pubDead(x) && CMAP()[x.char].team !== 'host'; }).length;
      var r0 = (function () {
      var r = COMMANDS['day.nominate']({ target: p.target, ok_shield: p.ok_shield, decline_shield: p.decline_shield }); if (r) return r;
      var D = dayRec(), k = D.noms.length - 1, n = D.noms[k];
      n.voters = sel.slice(); n.yes = sel.length; n.need = need; n.alive = ev.length; if (judged) n.judged = true;   // 표 v 는 처형할 때만 — 살린 줄에 표가 남으면 처형 가정(pendingResult)·문턱(execGate)이 그 줄을 처형 후보로 읽는다
      logEvent('투표', { 대상: state.seats[n.t].name || ('좌석 ' + (n.t + 1)), 대상seat: n.t + 1, 표: sel.length, 투표자: sel.map(function (x) { return state.seats[x].name || ('좌석 ' + (x + 1)); }), 투표자seats: sel.map(function (x) { return x + 1; }) });
      if (!kill) { n.saved = true; save(); var x = narrPick('exec.survived'); if (x) speak(x.say, 'exec', 'tieNone', [{ clip: x.clip, say: x.say }]); return null; }   // 과반 못 넘음 = 살림 — 공개 결과라 읽어도 된다
      n.v = sel.length;
      return COMMANDS['day.execute'](Object.assign({}, p, { k: k, ok_execGate: true })); })(); if (r0) return r0;
      var D0 = dayRec(); delete D0.mq; delete D0.mstep; delete D0.mtie; delete D0.mtieH; delete D0.mtieFrom;
      save(); return null; },
    /* 마피아 낮 걸음(2026-11-25) — 걸음만 옮긴다(판정은 day.verdict). 되돌리기도 이 둘로 */
    'day.mStep': function (p) { if (hubRep() !== 'mafia') return rej('notAllowedInPhase', 'originalMafiaOnly'); if (state.phase !== 'day' || !dayRec().announced) return rej('notAllowedInPhase', 'notDay');
      var D = dayRec(), how = p && p.how, q = D.mq || [];
      if (how === 'talk' || how === 'pick') { if (q.length || (how === 'talk' && D.mtie)) return rej('invalidSelection', 'pickOne'); if (how === 'talk') delete D.mstep; else D.mstep = 'pick'; save(); return null; }
      if (how === 'defense' || how === 'vote') { if (!q.length) return rej('invalidSelection', 'pickOne'); D.mstep = how; save(); return null; }
      return rejected('invalidSelection'); },
    'day.mPick': function (p) { if (hubRep() !== 'mafia') return rej('notAllowedInPhase', 'originalMafiaOnly'); if (state.phase !== 'day' || !dayRec().announced) return rej('notAllowedInPhase', 'notDay');
      var D = dayRec();
      if (p && p.how === 'undo') {   // 후보를 고른 것 → 그 전 동률(있으면)로 · 동률 → 그 전 동률(없으면 동률 전 지목)으로
        if ((D.mq || []).length) { delete D.mq; if (D.mtieFrom) D.mtie = D.mtieFrom; delete D.mtieFrom; D.mstep = 'pick'; save(); return null; }
        if (D.mtie) { var hb = D.mtieH || []; if (hb.length) D.mtie = hb.pop(); else delete D.mtie; if (!hb.length) delete D.mtieH; D.mstep = 'pick'; save(); return null; }
        return rej('invalidSelection', 'noDecisionToUndo'); }
      if ((D.mq || []).length) return rej('invalidSelection', 'pickOne');
      var t = ((p && p.targets) || []).map(Number), m = day(), tie0 = D.mtie || null;
      /* 동시 지목에서 가장 많이 지목받은 사람(들). 둘 이상이면 동률 — 그 사람들만 두고 다시 동시 지목(2026-12-03 햇살님 결정 3, 셋 이상도 같음). 다시 지목 중이면 동률자 안에서만 */
      if (!t.length || t.some(function (i, j) { return t.indexOf(i) !== j || !m.targets.some(function (x) { return x.index === i; }) || (tie0 && tie0.indexOf(i) < 0); })) return rej('invalidSelection', 'pickOne');
      if (D.noExec) delete D.noExec;
      if (t.length > 1) { if (tie0) (D.mtieH = D.mtieH || []).push(tie0); D.mtie = t; D.mstep = 'pick'; save(); var xt = narrPick('tie.repick'); if (xt) speak(xt.say, 'day', 'tieNone', [{ clip: xt.clip, say: xt.say }]); return null; }
      D.mq = t; if (tie0) D.mtieFrom = tie0; delete D.mtie; D.mstep = 'defense'; save(); return null; },
    'day.nomRemove': function (p) { var k = +p.k, n = dayRec().noms[k]; if (!n) return rej('invalidSelection', 'nominationNotFound'); if (n.done) return rej('notAllowedInPhase', 'cannotDeleteExecuted'); dayNomRemove(k); return null; },   // 잘못 넣은 지명 지우기(2026-10-05) — 유령표는 돌려준다
    'day.verdictUndo': function (p) { var n = dayRec().noms[+p.k]; if (!n || n.done || !n.saved) return rej('invalidSelection', 'noResultToUndo'); backToVerdict(+p.k); return null; },   // 살림 되돌리기 — 그 사람 찬반으로(2026-11-25 걸음)
    /* 저주의 그릇 — 낮에 직업 이름을 말함(취소) · 걀레른 결전 확정(2026-11-20, core/바뀐능력.js) */
    'day.curseSaid': function (p) { if (state.phase !== 'day') return rej('notAllowedInPhase', 'notDay'); var r = curseSaid(+p.seat); if (r === 'no') return rej('invalidSelection', 'pickOne'); if (r === 'void') effects.push({ kind: 'notice', text: inDisp(function () { return SAY('nc.curseVoid'); }) }); save(); return null; },
    'day.curseUnsay': function (p) { curseUnsay(+p.seat); save(); return null; },
    'day.duel': function (p) { if (!duelResolve({ seat: p.seat === undefined || p.seat === null ? undefined : +p.seat, tie: Array.isArray(p.tie) ? p.tie.map(Number) : undefined })) return rej('invalidSelection', 'pickOne'); save(); return null; },
    'day.tie': function (p) { if (state.phase !== 'day') return rej('notAllowedInPhase', 'notDay');
      var D = dayRec(), G = execGate();
      if (p.how === 'undo') { if (!D.tieNone) return rej('invalidSelection', 'noDecisionToUndo'); delete D.tieNone; save(); return null; }
      if (!(G.leaders.length > 1 && G.lead >= G.need)) return rej('invalidSelection', 'notTied');
      var ks = G.leaders.map(function (o) { return D.noms.indexOf(o); }).sort(function (a, b) { return b - a; });
      if (p.how === 'none') { D.tieNone = true; save(); var x = narrPick('tie.none'); if (x) speak(x.say, 'day', 'tieNone', [{ clip: x.clip, say: x.say }]); return null; }
      if (p.how === 'revote') { ks.forEach(function (k) { dayVotersClear(k); }); return null; }   // 동수인 둘의 표를 비운다 — 진행자가 각각 다시 «투표»
      if (p.how === 'renominate') { ks.forEach(function (k) { dayNomRemove(k, true); }); return null; }   // 동수인 지명을 걷는다 — 다시 지명할 수 있다
      return rejected('invalidSelection'); },
    'day.tieVoidUndo': function () { var D = dayRec(); if (!D.tieVoid) return rej('invalidSelection', 'noResultToUndo'); delete D.tieVoid; save(); return null; },
    'day.vote': function (p) { var D = dayRec(), k = +p.k, n = D.noms[k]; if (!n || n.done) return rej('invalidSelection', 'noNominationToVote');
      var ok = {}; voters(k).forEach(function (v) { ok[v.index] = 1; }); var sel = (p.voters || []).map(Number);
      if (sel.some(function (i) { return !ok[i]; })) return rej('invalidSelection', 'cannotVote');
      delete D.exFocus; uiDayVoteOpen(k); pickOv.free = pickOv.free || {}; pickOv.free.sel = sel; uiDayVoteCommit(); return null; },
    /* 투표창을 열었다·닫았다(아이폰 진행 화면) — 큰 화면이 «투표 중»으로 간다(2026-11-24).
       wz.voteOpen 은 웹 투표창만 켜서, 아이폰으로 진행하면 손 드는 동안 큰 화면이 «지명»에 머물렀다. 판 내용은 안 바꾼다(기록 제외). 확정(day.vote)하면 저절로 꺼진다 */
    'display.voting': function (p) { var k = p ? p.k : null;
      if (k === null || k === undefined) { wz.voteOpen = null; save(); return null; }
      var n = state.phase === 'day' ? dayRec().noms[+k] : null; if (!n || n.done) return rej('invalidSelection', 'noNominationToVote');
      wz.voteOpen = +k; save(); return null; },
    'day.execute': function (p) { var D = dayRec(), k = +p.k, n = D.noms[k]; if (!n || n.done) return rej('invalidSelection', 'noNominationToExecute'); if (!state.seats[n.t] || state.seats[n.t].dead) return rej('invalidSelection', 'deadOrNoSeat');
      var G = execGate(), two = !!G.ks && G.ks.indexOf(k) >= 0; if (!two && k !== G.k && !p.ok_execGate) return { status: 'needsConfirmation', token: 'execGate', revision: revision, reasonCode: 'belowGate', choices: [(G.reason ? G.reason.split(' — ')[0] + ' — ' : '') + SAY('ms.ask.belowGate')] };   // 웹도 묻고 예면 진행한다
      var nToday = state.nights || 1, execedToday = D.noms.some(function (o) { return o.done; }) || state.seats.some(function (x) { return x && x.dead && x.cause === 'exec' && x.causeN === nToday; });   // 웹 uiDayExec 와 같은 잣대 — 하늘의 벌·좌석 시트 처형도 센다
      if (execedToday && !two && !p.ok_exec2 && !p.force) return { status: 'needsConfirmation', token: 'exec2', revision: revision, reasonCode: 'secondExecution', choices: [SAY('ms.ask.exec2')] };
      return shieldRun(p, function () { uiDayExec(k); }); },
    /* 처형하고 바로 마감 — 처형만 남은 판에서 승패 판정 버튼이 부른다. 처형 뒤 판정이 안 나면(예: 보호로 안 죽음) 처형만 하고 멈춘다 */
    'day.executeAndFinish': function (p) {
      var r = COMMANDS['day.execute'](p); if (r) return r;
      if (!endWinner()) return null;
      wzFinish(); return wz.mode === 'done' ? null : null;
    },
    'day.execAct': function (p) { var D = dayRec(), k = +p.k, o = D.noms[k]; if (!o || execActs(o, k, execGate()).indexOf(p.how) < 0) return rej('invalidSelection', 'noNominationToExecute');
      return shieldRun(p, function () { uiDayExecAct(k, p.how); }); },   // 망나니 반전·출두(6-13) — 통과는 보호 확인창이 그대로 뜬다
    /* 추방(여행자, 2026-12-05) — 투표는 전원(죽은 사람 포함, 유령표 안 씀), 절반 이상이면 추방. 처형과 따로 */
    'day.exileVote': function (p) { var e = (dayRec().exiles || [])[+p.k]; if (!e || e.done) return rej('invalidSelection', 'noNominationToVote');
      var ok = {}; exileVoters().forEach(function (i) { ok[i] = 1; }); var sel = (p.voters || []).map(Number); if (sel.some(function (i) { return !ok[i]; })) return rej('invalidSelection', 'cannotVote');
      exileVote(+p.k, sel); dayRec().exFocus = +p.k; save(); return null; },
    'day.exile': function (p) { var e = (dayRec().exiles || [])[+p.k]; if (!e || e.done) return rej('invalidSelection', 'noNominationToExecute'); if ((e.v || 0) < exileNeed()) return rej('invalidSelection', 'exileBelow'); return exileDo(+p.k) ? null : rej('invalidSelection', 'noNominationToExecute'); },
    'day.exileUndo': function (p) { var D = dayRec(), e = (D.exiles || [])[+p.k]; if (!e) return rej('invalidSelection', 'noExecutionToUndo');
      if (e.done) return undoOr({ list: 'X', k: +p.k });
      D.exiles.splice(+p.k, 1); delete D.exFocus; save(); return null; },   // 아직 안 나간 추방 지명은 줄만 걷는다
    /* 여관 어멈 — 낮에 두 사람 자리 바꾸기(하루 세 번) */
    'day.seatSwap': function (p) { if (state.phase !== 'day') return rej('notAllowedInPhase', 'notDay'); return daySeatSwap(+p.a, +p.b) ? null : rej('invalidSelection', 'swapNotAllowed'); },
    'day.executeUndo': function (p) { var n = dayRec().noms[+p.k]; if (!n || !n.done) return rej('invalidSelection', 'noExecutionToUndo'); var t = n.t;
      return undoOr({ list: 'N', k: +p.k, hold: true, word: function () { logEvent('되돌림', Object.assign({ 종류: '처형 취소' }, logSeat(t))); } }); },   // 마피아의 찬반 처형은 저절로 그 찬반 앞으로 돌아간다
    'day.announceExec': function (p) { var n = dayRec().noms[+p.k]; if (!n || !n.done) return rej('invalidSelection', 'noExecutionToAnnounce'); if (p.how === 'undo') delete n.said; else n.said = true; save(); return null; },
    /* 처형 없음 확정(2026-11-16) — 처형할 사람이 없는 낮을 진행자가 확인한 표시. 밤으로는 그 뒤에만(dayNext). 새 지명이 들어오면 풀린다 */
    'day.noExec': function (p) { if (state.phase !== 'day') return rej('notAllowedInPhase', 'notDay'); var D = dayRec();
      if (p && p.how === 'undo') return D.noExec ? undoOr({ key: 'no', hold: true }) : rej('invalidSelection', 'noDecisionToUndo');
      D.noExec = true; dayEndSnap(); save(); return null; },   // 처형 없음을 정한 순간 낮 끝을 굳힌다 — 미혹귀·노인장 승패가 낮 화면에 바로 뜨게(2026-11-26)   // 처형할 사람이 정해진 낮엔 화면이 이 단추를 안 띄운다(dayNext) — 코어는 막지 않고 «처형 먼저» 순서는 dayNext 가 지킨다
    'day.call': function (p) { var c = String(p.call || ''); if (!ALLOW.test(c)) return rej('invalidSelection', 'notAllowed');
      var u = /^spUndo\((\d)\)$/.exec(c), key = u && SP_UNDO[+u[1]], r = key && state.phase === 'day' && (state.special || {})[key] ? undoDoor({ sp: key, word: function () { logEvent('되돌림', { 종류: '특수 승리 취소', 항목: key }); } }) : undefined;
      if (r !== undefined) return r;   // 오늘 누른 특수 승리는 되돌리기 문으로 — 지난 낮 것은 아래 spUndo 가 그 칸만 걷는다
      return shieldRun(p, function () { eval(c); }); },   // 직접 eval — 이 자리의 범위에서 찾는다. 간접 eval 은 전역에서 찾아 웹(함수 안에 올린 코어)에선 «markUsed is not defined» 로 전부 거절됐다(2026-10-02 Fable 검토 A). 허용 정규식 ALLOW 를 지난 것만 온다
    /* 낮으로 되돌리기 — 둘째 밤부터, 이 밤에 아무것도 안 했을 때만. 막히면 그 까닭을 말한다 */
    'phase.undoNight': function () { var n = state.nights || 1; if (state.phase === 'day' || n <= 1) return rej('notAllowedInPhase', 'noDayToUndo');
      if (Object.keys((state.picks || {})[n] || {}).length || Object.keys((state.done || {})[n] || {}).length) return rejected('notAllowedInPhase', inDisp(function () { return prText({ k: 'al.undoDone' }); }));
      return undoOr({ key: 'n', word: function () { logEvent('되돌림', { 종류: '낮으로 되돌림' }); } }); },
    'phase.enterNight': function (p) { if (state.phase !== 'day') return rej('notAllowedInPhase', 'notDay');
      var D = dayRec(), G0 = execGate(), pending = G0.ok && (!!G0.ks || !(D.noms || []).some(function (n) { return n.done; }));   // 처형할 사람이 정해졌는데 안 했을 때만 묻는다 — 동수·문턱 미달은 원래 처형 없이 밤
      if (pending && !p.force) return { status: 'needsConfirmation', token: 'night', revision: revision, reasonCode: 'pendingDay', choices: [SAY('ms.ask.night')] };
      if (!(D.noms || []).length && !D.tieVoid && !D.noExec && !p.force) return { status: 'needsConfirmation', token: 'night', revision: revision, reasonCode: 'noNomination', choices: [SAY('ms.ask.nightNoNom')] };   // 지명이 한 번도 없던 낮 — 발표 직후 큰 버튼이 «밤으로»라 낮을 통째로 건너뛰던 것(폴리싱 1번, 2026-11-11)
      wz.voteOpen = null; wzToNight(); return null; },
    /* 결과가 정해진 판을 12시간 안 건드렸으면 그 결과로 닫는다(2026-09-30 햇살님). 앱을 켤 때 부른다. force 는 시험용 */
    'game.autoClose': function (p) {
      if (state.practice || !firstNightBegun() || gameEnded()) return rej('notAllowedInPhase', 'noGameToClose');
      var hours = +(p.hours || 12), last = Date.parse(state.touchedAt || '') || 0, idle = (Date.now() - last) / 36e5;
      if (!p.force && (!last || idle < hours)) return rej('notAllowedInPhase', 'hoursLeft', { h: Math.max(0, hours - idle).toFixed(1) });
      var pr = pendingResult(); if (!pr) return rej('notAllowedInPhase', 'resultNotSet');
      if (pr.how === '처형 가정') { uiDayExec(dayRec().noms.findIndex(function (n) { return n.t === pr.seat - 1 && !n.done; })); }
      logEvent('자동 마감', { 근거: pr.how, 승자: pr.winner, 자리: pr.seat || null, 방치시간: Math.round(idle * 10) / 10 });
      wzFinish(); if (wz.mode !== 'done') { wzFinishDo(pr.winner, true); }
      if (wz.mode !== 'done') return rej('coreFailure', 'closeFailed');
      effects.push({ kind: 'notice', text: inDisp(function () { return pr.how === '판정' ? SAY('ms.autoClose.judge') : SAY('ms.autoClose.exec', { n: pr.seat }); }) }); return null;
    },
    'display.endReveal': function (p) { if (!(firstNightBegun() && gameEnded())) return rej('notAllowedInPhase', 'afterGameOnly'); state.tvReveal = !!p.on; return null; },
    'display.endReplay': function (p) { if (!(firstNightBegun() && gameEnded())) return rej('notAllowedInPhase', 'afterGameOnly');
      if ((p.phase === 'night' || p.phase === 'day') && p.n !== undefined) { var fd0 = firstDayN(), n0 = +p.n; p = { day: p.phase === 'day' ? n0 - fd0 + 1 : Math.max(0, n0 - fd0) }; }   // 복기 걸음(밤 n·낮 n, state.nights 번호) → 큰 화면 쪽 — 쪽 나누기는 코어 한 곳에서(스피드 판 첫 낮 2, 2026-11-16 큰 화면 개편 4단계)
      if (p.day === null || p.day === undefined) { delete state.tvReplay; return null; } var d = +p.day, t = endReplayDays(); if (!(d >= 0 && d <= t)) return rej('invalidSelection', 'noDayRecord'); state.tvReplay = d; return null; },
    'game.finish': function (p) { if (gameEnded()) return rej('notAllowedInPhase', 'gameAlreadyOver');
      wzFinish(); if (wz.mode === 'done') return null;
      if (['good', 'evil', 'other', 'void'].indexOf(p.winner) < 0 || wgBad(p)) return rej('invalidSelection', 'pickWinner');
      wzFinishDo(p.winner, true, p.wg || undefined); return wz.mode === 'done' ? null : rej('coreFailure', 'closeFailed'); },
    'game.again': function (p) { if (!gameEnded()) return rej('notAllowedInPhase', 'gameNotOver'); state.rvPos = -1; state.rvSeen = [];   /* 새 판은 넘기기를 처음부터 — 앞 판 위치가 남아 «넘기기 이어 하기 · 8/8»로 앞 판 배정 그대로 시작되던 것(2026-11-11 2바퀴 평가) */ state.tvReveal = false; delete state.tvReplay;   /* 끈 채로 — 새 판이 시작되면 아래 걷기에서 지워져 다음 종료 때 다시 먼저 뜬다 */   /* 한 판 더 — 지난 판 직업 공개·복기를 TV 에서 걷는다 */ if (state.practice) localStorage.setItem(PRACTICE_KEY, '1');   /* 연습판에서 «한 판 더»는 계속 연습(웹 연습 마당과 같게) */ wz.again = {}; wzAgainGo(); try { prepClose(); } catch (e) { 드러냄('native_core.game.again', e); }
      if (p && p.shuffle) state.seatShuffle = true;   // «자리 섞어서 다시»
      if (p && p.fresh) { switchEdition(state.edition, { quiet: true, force: true }); state.seats.forEach(function (x) { x.dead = false; delete x.cause; delete x.causeN; }); }   // «바꿔서 한 판 더» — 인원·자리부터 다시 볼 땐 지난 판 흔적(사망·역할)을 걷는다(명단 확정의 끝난 판 갈래와 같게)
      delete state.rvPos;   // 아직 직업을 안 나눈 새 판 — 자리에 지난 판 직업이 남아 있어도 큰 화면이 «역할 확인 0 / n · 1번 차례»로 앞서 가지 않게(2026-11-24). 직업을 나누면(roles.assign) -1 로 다시 선다
      return null; },
    'seat.toggleToken': function (p) { var i = +p.seat; if (!state.seats[i]) return rej('invalidSelection', 'seatNotFound');
      try { if (!KREG.개념[KID('tok', String(p.token))]) return rej('invalidSelection', 'unknownToken'); } catch (e) { 드러냄('native_core.seat.toggleToken', e); }   // 입구에서 막는다 — 미등록 이름은 저장 가드가 거부한다
      /* 흉수에게 진영 전환 표식(창귀·전향·합류)은 붙이지 않는다 — 흉수는 이미 악이라 뜻이 없고 승패 셈을 헷갈리게 한다(2026-11-03 햇살님 «막는 쪽으로»). 떼기는 된다 */
      var x0 = state.seats[i], c0 = x0.char ? CMAP()[x0.char] : null;
      if (c0 && c0.team === 'demon' && tokConv(String(p.token)) && (x0.rem || []).indexOf(String(p.token)) < 0) return rej('invalidSelection', 'noConvertOnDemon');
      var had = (x0.rem || []).indexOf(String(p.token)) >= 0, cv = tokConv(String(p.token));
      var keep = editing; editing = i; try { toggleRem(String(p.token)); } finally { editing = keep; }
      if (!had && (cv === 'creep' || cv === 'convert')) effects.push({ kind: 'notice', text: inDisp(function () { return SAY('nc.convWake', { s: seatText(i), t: String(p.token) }); }) });   // 편이 바뀐 사람(전향·창귀)을 깨워 알리라고 — 표식만 붙고 깨우는 단계가 없었다(2026-11-26 빈틈 점검)
      return null; },
    'seat.kill': function (p) { var i = +p.seat, x = state.seats[i]; if (!x || x.dead) return rej('invalidSelection', 'deadOrNoSeat');
      var keep = editing; editing = i; var r;
      if (p.cause === 'exec') {   // 좌석 시트 처형 — 투표 문을 거치지 않는 진행자 기록. 보호 상태면 처형 화면과 같은 두 갈래(그래도 / 살아남음으로 기록)
        var sr; try { sr = shieldRun(p, function () { executeSeat(); }); } finally { editing = keep; } return sr; }
      try { r = asking(p, function () { toggleDead(state.phase === 'day' ? 'day' : 'night'); }); } finally { editing = keep; }   // 낮에 죽이면 낮 사망
      if (r.asked && !x.dead) return { status: 'needsConfirmation', token: 'kill', revision: revision, reasonCode: 'protected', choices: [r.asked] };
      r.notes.forEach(function (t) { effects.push({ kind: 'notice', text: t }); }); return null; },   // «죽은 척하고 살아남아요» 같은 웹 안내를 화면에 — 안 그러면 누른 게 아무 일도 안 한 것처럼 보였다
    'seat.revive': function (p) { var i = +p.seat, x = state.seats[i]; if (!x || !x.dead) return rej('invalidSelection', 'isAlive');
      var keep = editing; editing = i; try { asking({ force: true }, function () { toggleDead(); }); } finally { editing = keep; } return null; },
    'record.setWinner': function (p) { if (['good', 'evil', 'other', 'void'].indexOf(p.winner) < 0 || wgBad(p)) return rej('invalidSelection', 'pickWinner');
      if (!logsAll().some(function (x) { return x.id === p.id; })) return rej('invalidSelection', 'recordNotFound'); logSetWinner(p.id, p.winner, p.wg || undefined); return null; },
    'director.setModeStats': function (p) { try { localStorage.setItem('dangsan_modestats', JSON.stringify(p.rows || {})); } catch (e) { 드러냄('native_core.director.setModeStats', e); } return null; },   // 모드·인원별 선·악 승수(서버 합계) — 앱을 켤 때 받아 둔다. 구성·블러프처럼 첫밤 전에 뽑는 것도 쓸 수 있게
    'director.setRoleStats': function (p) { try { localStorage.setItem('dangsan_rolestats', JSON.stringify(p.rows || {})); } catch (e) { 드러냄('native_core.director.setRoleStats', e); } return null; },   // 직업별 승률 합계(서버) — 구성 기울이기
    'director.setEnabled': function (p) { try { localStorage.setItem('dangsan_tilt', p.on ? 'on' : 'off'); } catch (e) { 드러냄('native_core.director.setEnabled', e); } return null; },
    'director.setServer': function (p) { state.director = state.director || {};
      if (p.skill && typeof p.skill.gap === 'number') state.director.skillSrv = { gap: p.skill.gap, n: p.skill.n | 0 };
      if (p.rate) state.director.rateSrv = { good: p.rate.good | 0, evil: p.rate.evil | 0 };
      save(); return null; },
    'sync.markUploaded': function (p) { var ids = p.ids || []; if (!ids.length) return rej('invalidSelection', 'noUploadedGame');
      logsAll().filter(function (L) { return L && ids.indexOf(L.uuid || L.id) >= 0; }).forEach(function (L) { SRV.markUploaded(L); }); return null; },
    'sync.merge': function (p) { var n = SRV.mergeRows(p.rows || []); if (n === null) return rej('coreFailure', 'mergeFailed'); lastMerged = n; return null; },
    'record.delete': function (p) { var a = logsAll(), i = a.findIndex(function (x) { return x.id === p.id; }); if (i < 0) return rej('invalidSelection', 'recordNotFound'); var gone = a[i]; deleteLog(i); try { if (gone && endLog() === null && state.lastLogId === gone.id) { delete state.tvReveal; delete state.tvReplay; } } catch (e) { 드러냄('native_core.record.delete', e); } return null; },   // 지운 판의 TV 공개·복기는 걷는다(반증 검토 2-14)
    'backup.import': function (p) { var data; try { data = JSON.parse(p.json); } catch (e) { return rej('invalidSelection', 'backupReadFailed'); }
      try { var r = importBackup(data); lastImport = r; } catch (e) { return rejected('invalidSelection', String(e.message || e)); } return null; },
    'night.undoTargets': function () { if (!tgtNow()) return rej('notAllowedInPhase', 'noConfirmToUndo');
      restoreAll(undoTgt.raw, undoTgt.wz); return null; },
    'night.commitTargets': function (p) {
      try { var c00 = current(); if (c00 && c00.o.dk === 'lm') blAutoHolder(c00.o); } catch (e) { 드러냄('native_core.night.commitTargets', e); }   /* 품은 하수인 자동 — 진행자가 안 골랐을 때만 */
      var cur = current(); if (!cur) return rej('notAllowedInPhase', 'noWakeStep');
      var card = nightCard(), owner = cur.o.i, a = actOf(cur.o.c);
      if (!card.needsTargetsFirst) return rej('notAllowedInPhase', 'stepAlreadyDone');
      if (!card.supported) return rejected('notConnected', card.unsupportedNote);
      var k = a.kind, dk0 = cur.o.dk;
      if (k === 'guesses') {   // 남사당·저글러 — (사람, 직업) 쌍을 최대 pick 개. 채점은 웹과 같은 함수
        var G = (p.guesses || []).filter(function (g) { return state.seats[+g.seat] && CMAP()[g.char]; }).map(function (g) { return { seat: +g.seat, char: g.char }; });
        if (!G.length || G.length > card.guessMax) return rej('invalidSelection', 'guessRange', { max: card.guessMax });
        state.guesses = state.guesses || {}; state.guesses[owner] = G; pickGuessScore(owner); follow(dk0);
        if (!pickGet(owner).length) return rej('coreFailure', 'noProcessRecord'); save(); return null;
      }
      var t = (p.targets || []).map(Number), ok = {};
      card.targets.forEach(function (x) { if (!x.disabledReason) ok[x.index] = 1; });
      if (t.length < card.minPick || t.length > card.pickCount || t.some(function (i) { return !ok[i]; }) || new Set(t).size !== t.length)
        return (card.pickCount > 1 ? rej('invalidSelection', 'pickRange', { min: card.minPick, max: card.pickCount }) : rej('invalidSelection', 'pickOne'));
      if (card.roleOptions && !card.roleOptions.some(function (o) { return o.id === p.role; })) return rej('invalidSelection', 'pickRoleTitle', { t: card.roleTitle || '직업' });
      if (card.askDie && t.some(function (i) { return ['live', 'die'].indexOf((p.answers || {})[i]) < 0; })) return rej('invalidSelection', 'markAllAnswers');
      if (t.some(function (i) { return i < 0; })) {   // 판에 없는 직업(대신·처사·달걀귀신) — 효과 없이 «사용함»·기록만, 결과 문구가 진행자에게 알린다
        var mt = card.targets.filter(function (x) { return x.index === t[0]; })[0], mid = mt ? mt.id.replace(/^role-/, '') : null;
        state.roleMiss = state.roleMiss || {}; state.roleMiss[(state.nights || 1) + '|' + owner] = mid;   // ponytail: 좌석 번호 열쇠 — 판 도중 자리를 빼면 어긋난다(드묾). 새 판에선 picks 와 같이 비운다
        var ojo = POL(cur.o.c, 'ojoRandom'), voided = ojo && pickVoidReasons(owner).length > 0; pickCommit(owner, [], voided ? 'void:kill' : '판에 없는 직업 · ' + (CMAP()[mid] ? CMAP()[mid].ko : mid)); if (ojo && !voided) ojoRoll(owner);   // 취한 나자리스는 아무도 안 데려간다 — 대신 죽을 사람도 뽑지 않는다
        follow(dk0); save(); return null;
      }
      try { sideJoinOnPick(owner, t); } catch (e) { 드러냄('native_core.sideJoin', e); }
      try { exorciseMark(owner, t); if (k === 'token' && DELAY_KILL[a.arg]) delayedAuto(); } catch (e) { 드러냄('native_core.exorcise', e); }   /* 퇴마사가 악마를 고르면 그 밤 악마 차례가 빠진다 · 푸카·여귀가 새 사람을 고르면 어젯밤 표식자가 죽는다(2026-12-05 배드 문 점검) */   // 처음 고른 사람의 편이 되는 직업(깡패·한량) — 고른 능력 처리 전에(취함이 먹게, 2026-11-29 결정 17)
      pickRec(state.nights || 1)[pickSlot(owner)] = t.slice();   // 웹의 pickToggle 과 같은 자리(조직 모의 단계는 'g:<그룹>' 칸) — 아래 처리 함수가 이걸 읽는다
      if (k === 'token' && card.either && p.self) pickApplyToken(owner, a.arg, [owner]);
      else if (k === 'token') pickApplyToken(owner, a.arg, t);
      else if (k === 'guess') { var go = guessOf(); go[(state.nights || 1) + '|' + owner] = p.role; localStorage.setItem('dangsan_guess_of', JSON.stringify(go)); wz.pickGuess = p.role; pickShowInfo(owner); wz.pickGuess = null; }
      else if (k === 'transform') { wz.pickRole = p.role; pickTransform(owner, a.arg); }
      else if (k === 'madness') { wz.pickRole = p.role; pickMadness(owner, a.arg); }
      else if (k === 'askdie') { wz.askdie = wz.askdie || {}; wz.askdie[owner] = {}; t.forEach(function (i) { wz.askdie[owner][i] = p.answers[i]; }); pickAskDie(owner); }
      else if (k === 'kill') pickKill(owner, a.opt === 'force');
      else if (k === 'info') pickShowInfo(owner);
      else if (k === 'record') pickRecord(owner);
      else if (k === 'cure') pickCure(owner, a.arg);
      else if (k === 'revive') pickRevive(owner);
      else if (k === 'swap') pickSwap(owner);
      else if (k === 'link') pickLink(owner);
      else if (k === 'seat_swap') pickSeatSwap(owner);
      else if (k === 'expose') pickExpose(owner);
      else if (k === 'wolf') pickWolf(owner);
      else if (k === 'pickpocket') pickSteal(owner);
      else if (k === 'seance') pickSeance(owner);
      else if (k === 'reveal') pickReveal(owner);
      else if (k === 'killif') pickJudge(owner, a.arg);
      else if (k === 'tokenif') { var ct = a.arg.split(':'); pickTokenIf(owner, ct[0], ct[1]); }
      else if (k === 'joinif') pickJoinIf(owner, a.arg);
      else if (k === 'swapif') { var cs = a.arg.split(':'); pickSwapIf(owner, cs[0], cs[1]); if (wz.pickRes && wz.pickRes.owner === t[0]) dk0 = t[0]; }   // 판정형(6-20 A) — 답은 진행자 결과 줄(result)에만. 맞바꿨으면 이 자리 카드는 새 뱀각시(t[0]) 것 — 새 흉수 카드로 건너뛰지 않는다
      else if (k === 'transformif') { wz.pickRole = p.role; pickTransformIf(owner, a.arg, p.role); }
      else if (k === 'gamble') { pickGamble(owner, p.role); if (state.seats[owner].dead && wz.pickRes) effects.push({ kind: 'notice', text: wz.pickRes.prk ? inDisp(function () { return prText(wz.pickRes.prk); }) : (드러냄('native_core.gamble', new Error('코드 없는 결과')), '') }); }   // 틀려 죽으면 이 카드가 순서에서 빠진다 — 결과를 알림으로
      follow(dk0);   // 처리로 순서가 바뀌었으면 같은 카드로
      if (!pickGet(dk0 === t[0] ? t[0] : owner).length) return rej('coreFailure', 'noProcessRecord');   // 뱀각시가 맞바꿨으면 기록은 새 주인 자리에
      save(); return null;
    },
    /* 진행자가 «답 직접 고르기»로 보여 준 답 — 전부 기록한다(2026-09-30 햇살님 «진행자 답도 다 저장해»). 앱 답이 있었으면 그것도 나란히 */
    'night.noteAnswer': function (p) {
      var card = nightCard(); if (!card) return rej('notAllowedInPhase', 'noWakeStep');
      var seats = (p.seats || []).map(function (n) { return +n - 1; }).filter(function (i) { return state.seats[i] && state.seats[i].char; });
      var noteRole = (p.roleId && CMAP()[p.roleId]) || (p.role ? CHARS().find(function (x) { return x.ko === String(p.role); }) : null) || null;   // 직업 id 먼저, 옛 화면은 이름
      logEvent('정보 전달', { 누구: card.seatNumber, roleId: card.roleId, 직업: card.roleName, 답: String(p.text || ''), 자리: seats.map(function (i) { return i + 1; }), 직업들: noteRole ? [noteRole.ko] : (p.role ? [String(p.role)] : []), 직업열쇠들: noteRole ? [noteRole.id] : undefined,
        악: seats.filter(function (i) { return realEvil(state.seats[i]); }).length, 거짓: !!card.falseReason, 까닭: card.falseReason || null, 까닭코드: card.falseCode || undefined, 까닭종류: card.falseCode ? falseKind(card.falseCode) : undefined, 진짜: card.trueAnswer || null, 진짜코드: card.trueCode || undefined, 재량: discRecord(card, '직접'), 진행자: true, 앱답: card.answer || null,
        편: (function () { if (noteRole) return ((FIXED.TEAM || {})[noteRole.team] || {}).side || null; if (p.side === 'good' || p.side === 'evil') return p.side;   /* 화면이 보낸 직업 id·편 코드 먼저(2026-11-04 구조 개선 5·발견 8) */
          var t = String(p.text || ''); return /흉수|악/.test(t) ? 'evil' : (/선/.test(t) ? 'good' : null); })() });   // 옛 화면(코드 없이 글만 보냄)만 글자로
      var nkey = ((state.log && state.log.id) || '') + '|' + (state.nights || 1) + '|' + card.stepKey;
      wz.noted = wz.noted || {}; wz.noted[nkey] = 1; wz.notedText = wz.notedText || {}; wz.notedText[nkey] = String(p.text || ''); save(); return null;   /* logDelivery 와 같은 열쇠(판 번호까지) */
    },
    /* 재량 슬라이드 — 칸을 옮기거나(칸) 같은 칸에서 다른 답(다른답). 미리보기만 바뀌고 기록은 없다. 확정은 전달(«정보 전달») 때 */
    'night.setDiscretion': function (p) {
      var card = nightCard(); if (!card) return rej('notAllowedInPhase', 'noWakeStep');
      var D = discOf(card); if (!D || D.없음) return rej('invalidSelection', 'noDiscretion');
      if (D.잠김) return rej('notAllowedInPhase', 'answerAlreadyShown');
      if (p.잠금) return COMMANDS['night.markShown']({});   // 옛 이름 — 공개 완료와 같다
      if (p.칸 !== undefined && p.칸 !== null) { var k = +p.칸; if (!(k >= 0 && k < D.칸.length)) return rej('invalidSelection', 'noSuchCell'); if (k !== D.현재) { D.현재 = k; D.alt = 0; } }
      if (p.다른답) D.alt = (D.alt || 0) + 1;
      if (!discApply(card, D)) return rej('coreFailure', 'candidateNotFound');
      save(); return null;
    },
    /* 공개 완료 — 참가자에게 답을 보여 준 순간: 전달 기록(답 스냅샷·재량)과 재량 잠금을 함께 저장한다. 앱이 꺼져도 기록이 남고, advance 는 같은 기록을 다시 적지 않는다 */
    'night.markShown': function () {
      var card = nightCard(); if (!card) return rej('notAllowedInPhase', 'noWakeStep');
      var D = discOf(card); if (D && !D.없음) D.잠김 = true;
      logDelivery(card); save(); return null;
    },
    /* 견습생 능력 다시 뽑기 — level(1 선에게 유리 … 5 악에게 유리)을 주면 그 칸으로, 없으면 지금 칸으로 다시(확률만 기운다) */
    'night.apprentice': function (p) { var cur = current(), miss = cur && cur.o.c && !cur.o.tell && typeof cur.o.i === 'number' && POL(cur.o.c, 'ojoRandom') ? ojoMiss(cur.o.i) : null; if (!cur || !(cur.o.grant || miss)) return rej('notAllowedInPhase', 'noWakeStep');
      var lv = p.level === undefined || p.level === null ? null : +p.level; if (lv !== null && !(lv >= 1 && lv <= 5)) return rejected('invalidSelection');
      if (miss) { ojoRoll(cur.o.i, lv || undefined); save(); return null; }   // 나자리스 — 대신 죽을 사람 다시 뽑기
      return apprenticeRoll(cur.o.i, lv || undefined) ? null : rej('invalidSelection', 'apprenticeNone'); },
    'night.advance': function (p) {   // 대상이 없는 카드만(또는 skip). 대상이 있는 카드는 night.commitTargets 가 이어져야 한다
      try { var c01 = current(); if (c01 && c01.o.dk === 'lm') blAutoHolder(c01.o); } catch (e) { 드러냄('native_core.night.advance', e); }   /* 품은 하수인 자동 — 진행자가 안 골랐을 때만 */
      var card = nightCard(); if (!card) return rej('notAllowedInPhase', 'noWakeStep'); var rest = restAfter();
      if (card.needsTargetsFirst && !p.skip) return rej('invalidSelection', 'confirmTargetFirst');
      if (card.stepKey === 'ap') { var cA = current(); if (!cA || !apprenticeGive(cA.o.i)) return rej('invalidSelection', 'apprenticeNone'); wz.pickRes = null; wzMarkNext(state.nights || 1, 'ap'); save(); return null; }   /* 견습생 — «능력 주기». 받은 직업 차례에 그 자리 카드가 다시 뜬다(2026-12-05) */
      try { var c03 = current(); if (c03 && !p.skip && typeof c03.o.i === 'number' && subTokPending(c03.o.i)) return rej('invalidSelection', 'chooseDrunk'); if (c03 && !p.skip && typeof c03.o.i === 'number' && !c03.o.tell && stage3Must(c03.o.i, c03.o.c)) return rej('invalidSelection', 'chooseFirst'); if (c03 && !p.skip && typeof c03.o.i === 'number' && mayorPending(c03.o.i)) return rej('invalidSelection', 'chooseMayor');   /* 시장 대신 죽음 — 고르기 전엔 못 넘어감(2026-12-14) */ } catch (e) { 드러냄('native_core.night.advance.sub', e); }   /* 여관주인 — 누가 취할지 고르기 전엔 못 넘긴다(2026-12-05) */
      try { var c02 = current(); if (c02 && c02.o.c && (c02.o.c.tk || []).some(function (t) { return DELAY_KILL[t]; })) delayedAuto(); } catch (e) { 드러냄('native_core.night.advance.delayed', e); }
      try { var c04 = current(); if (c04 && c04.o.c && POL(c04.o.c, 'moonCurse') && typeof c04.o.i === 'number') moonResolve(c04.o.i); if (c04 && c04.o.c && POL(c04.o.c, 'riseOnce')) riseResolve(c04.o.i); if (c04 && c04.o.tell && ['heir', 'newRole', 'turned'].indexOf(c04.o.tell.k) >= 0) snapCard(c04.o.i); /* 새 캐릭터를 본 것으로 — 폰의 내 카드도 바뀐다 */ } catch (e) { 드러냄('native_core.night.advance.moon', e); }   /* 문차일드 — 낮에 받은 지목을 이 밤에 처리 */   /* 푸카·여귀가 고르지 않고 넘겨도 어젯밤 표식자는 죽는다 */   // skip — 고르지 않고 재움(웹 «재웠음 · 다음»: 안 쓰겠다는 사람·쓸 수 없는 밤)
      /* 참가자에게 보여 준 답 — «정보 전달» 한 줄(판세 분석: 짚인 사람이 이후 지명·표·처형·밤 사망에 오르나를 잇는다, 2026-09-30). 진행자가 직접 고른 답을 이미 적었으면 앱 답은 안 적는다 */
      if (!p.skip) logDelivery(card);   // 전달 기록(한 번만)
      try { var c05 = current(); if (c05 && !p.skip && c05.o.c && !c05.o.tell && POL(c05.o.c, 'foxOnce')) foxResolve(c05.o.i); } catch (e) { 드러냄('native_core.night.advance.fox', e); }   /* 여우 조련사 — «없다»를 들었으면 능력을 잃는다 */
      /* 나자리스 — 판에 없거나 죽은 캐릭터를 골랐으면 앱이 뽑은 사람이 이때 죽는다(그 전엔 슬라이더로 다시 뽑을 수 있다) */
      try { var c06 = current(), om = c06 && c06.o.c && !c06.o.tell && typeof c06.o.i === 'number' && POL(c06.o.c, 'ojoRandom') ? ojoMiss(c06.o.i) : null; if (om) { delete state.roleMiss[(state.nights || 1) + '|' + c06.o.i]; pickRec(state.nights || 1)[pickSlot(c06.o.i)] = [om.t]; pickKill(c06.o.i, false); if (wz.pickRes && wz.pickRes.prk) effects.push({ kind: 'notice', text: prText(wz.pickRes.prk) }); } } catch (e) { 드러냄('native_core.night.advance.ojo', e); }
      if (card.group) card.group.who.forEach(function (w) { if (w.fresh) { state.joinTold = state.joinTold || {}; state.joinTold[w.index] = true; } });   // 새로 합류한 사람을 한 번 같이 깨웠다 — 다음 밤부턴 조직 부름에 스스로 깬다
      if (card.stepKey === 'meet_late') try { logMeet(); } catch (e) { 드러냄('native_core.night.advance', e); }   // 늦은 악팀 알려주기(금줄쟁이 사망 뒤) — 덮개를 닫을 때 이미 적었으면 건너뛴다
      wz.pickRes = null; aimAt(rest); wzMarkNext(state.nights || 1, isNaN(+card.stepKey) ? card.stepKey : +card.stepKey); save(); return null;
    },
  };

  /* 조회는 판 난수를 안 쓴다 — 조회 안에서 뽑을 일(구성 초안 ensureNg)은 지금 판 난수에서 갈라 낸 줄로 뽑고, 판 난수는 명령만 움직인다. 전엔 직업을 나눈 뒤나 판을 끝낸 뒤 자리를 빼고 구성을 보면 판 난수가 움직여, 기록만으로 다시 돌린 판이 갈렸다(2026-12-23 · 24) */
  function look(f, arg) { var was = 난수대신; if (!was && state.rng) 난수대신 = 씨앗줄(state.rng.s); try { return f(arg); } finally { 난수대신 = was; } }
  return {
    initializeDisplay: prepareDisplayPublic,   // 플랫폼 부팅: 저장본 복원·타이머 정리 뒤 한 번. 일반 조회/원격 명령으로 노출하지 않음
    query: function (name, arg) { if (name === 'preparation.experience') return J({ revision: revision, data: experienceOf(arg || null, null) }); var f = QUERIES[name]; outHub = null; if (name === 'display.public' || name.indexOf('sync.') === 0 || name === 'backup.export') return J({ revision: revision, data: look(f, arg) });   // 서버·백업·큰 화면으로 가는 자료는 글을 바꾸지 않는다
      var CT = /** @type {any} */ (globalThis).CoreText, was = CT.lang; CT.lang = dispLang;   /* 화면 조회만 기기 언어로 말한다 — 명령(기록)은 늘 한국어(2026-11-04 구조 개선 6). 조회는 상태를 안 바꾼다 */
      try { return JT(f ? { revision: revision, data: look(f, arg) } : { revision: revision, data: null, error: 'unknownQuery' }); } finally { CT.lang = was; } },
    /* 화면 한 벌(2026-12-24) — 화면이 명령마다 조회 열 개를 따로 부르고 따로 풀던 것을 글 하나로. 지난번에 보낸 것과 같은 칸은 뺀다(없는 칸 = 그대로).
       칸 이름은 조회 이름. o.all 처음부터 전부(새 화면) · o.tv 외부 화면(AirPlay·HDMI)이 그릴 공개 자료까지 */
    screen: function (optJson) {
      var o = optJson ? JSON.parse(optJson) : {}, CT = /** @type {any} */ (globalThis).CoreText, was = CT.lang, out = []; if (o.all) scr = {};
      var put = function (name) { var d = null, t = 'null'; outHub = null; try { d = look(QUERIES[name]); t = (name === 'display.public' ? J : JT)(d === undefined ? null : d); } catch (e) { 드러냄('화면 ' + name, e); }
        if (scr[name] !== t) { scr[name] = t; out.push(J(name) + ':' + t); } return d; };
      CT.lang = dispLang; try {
        var h = put('home'), run = !!h && h.destination === 'resumeGame', st; put('preparation.board'); put('game.current'); st = put('game.stage'); put('game.day'); put('roles.art'); put('bgm.slot');
        if (run) { put('game.process'); put('reference'); } else { put('preparation.roles'); put('preparation.handoff'); }   // 진행 중엔 준비 화면을, 준비 중엔 진행 화면을 부르지 않는다
        if (st && st.stage === 'done') put('game.result'); else if (scr['game.result'] !== 'null') { scr['game.result'] = 'null'; out.push('"game.result":null'); }
        if (o.tv) put('display.public');
      } finally { CT.lang = was; }
      return '{"revision":' + revision + ',"parts":{' + out.join(',') + '}}'; },
    undoKind: function (t) { return UNDO_KIND[t] || null; },   // 명령의 갈래 — 룰 엔진이 «판을 안 바꾸는 명령(out)»인지 묻는다: 그런 명령에는 되돌릴 판도 걸어 둔 물음도 그대로 둔다(2026-12-26)
    _modeInfo: function () { return modeInfo(); },   // 시험용 — 판 사이 모드 정보(큰 화면 공개 자료 안에서만 쓰인다)
    /** 화면 말 — lang 과 그 말 팩·자료 사전(JSON 글). ko 면 한국어 그대로 */
    setLang: function (lang, pack, data) { var CT = /** @type {any} */ (globalThis).CoreText; if (lang && lang !== 'ko') CT.use(lang, pack || null, data || null); dispLang = lang || 'ko'; return dispLang; },
    dispatch: function (json) {
      var cmd = JSON.parse(json);
      if (replies[cmd.commandId]) return replies[cmd.commandId];                       // 같은 명령 재요청 — 처음 응답 그대로
      if (cmd.expectedRevision !== revision) return J(rej('staleRevision', 'gameChangedReload'));
      var f = COMMANDS[cmd.type]; if (!f) return J(rejected('unknownCommand', cmd.type));
      var snap = localStorage.getItem('botc_state'), wzSnap = JSON.stringify(wz);        // 실패·거절하면 직전 상태로
      /* 받침 저장소 전체 — 판(botc_state)만 되돌리면 명령이 중간에 쓴 다른 칸(사람 명부·연결·공개 스냅샷…)이 거절된 뒤에도 남았다(2026-10-02 Fable·코덱스 관측 2). 값은 글자라 베끼는 값이 아니라 가리키기만 한다 */
      var all0 = {}; for (var si = 0; si < localStorage.length; si++) { var sk = localStorage.key(si); all0[sk] = localStorage.getItem(sk); }
      var recStart = null, recAt = cmdAt = cmd.at || Date.now(); if (cmd.type === 'roles.assign') { var seed = typeof __recSeed === 'number' ? __recSeed >>> 0 : (RNG0() * 4294967296) >>> 0; if (typeof __recMem === 'object' && __recMem) { ngCounts = __recMem.ng.counts; ngTarget = __recMem.ng.target; ngPins = __recMem.ng.pins; ngPractice = __recMem.ng.practice; ngFor = __recMem.ng.for; experienceRecords = __recMem.exp || {}; }   // 재생 — 메모리에만 있던 구성 초안·숙련 기록을 되살린다
        recStart = { seed: seed, store: recStore(), digest: recDigest(), mem: JSON.parse(J({ ng: { counts: ngCounts, target: ngTarget, pins: ngPins, practice: ngPractice, for: ngFor }, exp: experienceRecords })) }; state.rng = { s: seed, k: 0 }; }   // 새 판의 시작점 — 배정 직전 저장소(기록 묶음 빼고) + 씨앗
      var undoStorage = function () { var ks = []; for (var j = 0; j < localStorage.length; j++) ks.push(localStorage.key(j));
        ks.forEach(function (k) { if (!(k in all0)) localStorage.removeItem(k); }); Object.keys(all0).forEach(function (k) { if (localStorage.getItem(k) !== all0[k]) localStorage.setItem(k, all0[k]); }); };
      var book0 = book, bk = { raw: snap, wz: wzSnap, s: state.rng ? state.rng.s : 0, k: state.rng ? state.rng.k || 0 : 0, ev: logEvents().length, h: handOf(cmd.type, cmd.payload || {}), day: state.phase === 'day' }; doorDone = false;   // 되돌리기 장부에 적을 «명령 앞»
      var back = function () { undoStorage(); restoreAll(snap, wzSnap); book = book0; };
      var guard0 = typeof lastGuardFail === 'undefined' ? null : lastGuardFail;   // 저장 가드가 이 명령에서 거부했는지 보려고
      effects = [];
      /* 밤 도중 좌석 시트에서 죽이기·살리기·표식·지연 사망을 하면 깨울 목록이 바뀐다 — 보던 카드(dk)를 따라가게(웹 wzRender 의 lastWho 와 같은 몫). 안 그러면 다른 사람 카드로 밀려 옛 대상이 확정될 수 있었다 */
      var dk0 = null; if (STAY[cmd.type] && state.phase !== 'day') { try { var c0 = current(); if (c0) dk0 = c0.o.dk; } catch (e) { 드러냄('native_core.dispatch', e); } }
      /* 밤 차례가 남은 사람이 이 명령으로 죽으면 그 밤 차례가 사라진다 — 진행자에게 알린다(2026-11-29 햇살님 결정 8: 먼저 죽은 직업은 그 밤 능력 못 씀 + 알림). 죽어서도 깨는 직업(사후 카드)은 새 목록에 남으니 빼고 */
      var skip0 = null, skipN0 = state.nights || 1; if (state.phase !== 'day') { try { var d00 = (state.done || {})[skipN0] || {}; var curDk0 = (function () { try { var c1 = (wz.idx || 0) > 0 ? current() : null; return c1 ? c1.o.dk : null; } catch (e) { 드러냄('native_core.dispatch', e); return null; } })();   /* 지금 차례인 사람은 빼고 — 제 능력을 쓰다 죽는 것(투전꾼이 틀림)은 «먼저 죽음»이 아니다 */
        skip0 = nightListOf(skipN0 === 1 ? 'fn' : 'on').filter(function (o) { return !d00[o.dk] && o.dk !== curDk0 && state.seats[o.i] && !state.seats[o.i].dead; }).map(function (o) { return { i: o.i, id: o.tell ? state.seats[o.i].char : o.c ? o.c.id : '' }; }); } catch (e) { 드러냄('native_core.skipDead', e); } }
      var tgt0 = cmd.type === 'night.commitTargets' ? (function () { var c0 = current(); return c0 ? { raw: snap, wz: wzSnap, dk: c0.o.dk, n: state.nights || 1 } : null; })() : null;
      var r, rc0 = recStart ? null : recOf(), ent = null; if (rc0 && !REC_SKIP[cmd.type]) { ent = [cmd.type, cmd.payload || {}, recAt, 0]; rc0.c.push(ent); }   // 실행 전에 적는다 — 판을 닫는 명령은 실행 중에 판 기록이 보관함으로 옮겨져, 뒤에 적으면 빠졌다
      var 미룸0 = 저장미룸; 저장미룸 = 미룸0 + 1;   /* 저장을 «명령 끝에 한 번»(2026-11-28 햇살님 정함) — 명령 안의 save() 는 밀림 표시만, 아래 끝 저장에서 한 번 쓴다 */
      /* 묻기·알리기 기본 고리(2026-11-28 코어 새 구조 3묶음) — 코어가 ask(코드)로 물으면: 명령 짐에 ok_코드·force 가 있거나 이 명령이 이미 물은 코드(ANSWERED)면 «예»,
         아니면 «아니오»로 멈추고 확인 요청(token = 코드)으로 돌려보낸다(아래 — 명령이 바꾼 것은 되돌린다). 스위프트 확인창은 force·ok_코드로 다시 보낸다(GameFlow commandConfirm).
         tell(코드)은 화면 알림(notice) 효과로 — 전엔 고리가 없어 글 알림으로 떨어져 흔적 없이 사라졌다(기준선 51판). 명령 안의 asking()·shieldRun() 은 제 고리를 잠시 덮어쓴다 */
      var askPend = null, pay0 = cmd.payload || {}, G9 = /** @type {any} */ (globalThis), oAsk9 = G9.ASK_HOOK, oTell9 = G9.TELL_HOOK;
      G9.ASK_HOOK = function (code, text) { var yes = !!(pay0['ok_' + code] || pay0.force || (ANSWERED[cmd.type] || []).indexOf(code) >= 0); if (G9.__묻기기록) G9.__묻기기록.push([cmd.type, String(code), yes]);   // 시험·도구가 «어느 명령이 무엇을 물었나»를 센다
        if (yes) return true; if (!askPend) askPend = { code: String(code), text: String(text || '') }; return false; };
      G9.TELL_HOOK = function (code, v) { effects.push({ kind: 'notice', code: String(code), text: inDisp(function () { return SAY(code, v || {}); }) }); };
      try { r = f(cmd.payload || {}); __flushTimers(); }
      catch (e) { 드러냄('명령 ' + cmd.type, e); r = rejected('coreFailure', String(e && e.message || e)); }
      finally { G9.ASK_HOOK = oAsk9; G9.TELL_HOOK = oTell9; }
      if (!r && askPend) r = { status: 'needsConfirmation', token: askPend.code, revision: revision, reasonCode: 'asked', choices: [askPend.text] };
      if (r && r.status !== 'ok') {   // 거절·확인 요청 — 명령이 중간에 바꿔 둔 것(예: game.finish 의 wz.mode)을 되돌린다
        저장미룸 = 미룸0; 저장밀림 = false;   // 밀린 저장은 버린다 — 판을 명령 전으로 되돌리니까
        try { back(); } catch (e2) { 드러냄('native_core.dispatch', e2); }
      }
      if (!r && dk0 !== null) { try { follow(dk0); } catch (e) { 드러냄('native_core.dispatch', e); } }
      /* 현재 밤 카드를 명령 안에서 한 번 계산 — 중독·취함 거짓 답 같은 앱 재량이 state.fixed 에 적혀 저장된다.
         안 그러면 첫 «조회»가 판을 바꾸고 난수를 쓴다(2026-10-01 엔진 대량 검사 «조회 불변» 20건) */
      if (!r) { try { var jk0 = JSON.stringify(state.joinAt || {}), cj = state.phase !== 'day' && (wz.idx || 0) > 0 ? current() : null; omAutoJoin();
          if (cj && JSON.stringify(state.joinAt || {}) !== jk0) follow(cj.o.dk); } catch (e) { 드러냄('native_core.omAutoJoin', e); } }   // 조직 전멸 → 잠복한 카르텔 합류(카드 계산 전에). 밤 중에 합류하면 지난 조직 카드가 앞자리에 다시 생겨 보던 카드가 한 칸 밀렸다 — 보던 카드로 따라간다(지난 조직 차례는 다시 열지 않고, 처음 깨우기는 다음 밤 조직 카드에서, 2026-11-26 빈틈 점검)
      if (!r && skip0 && skip0.length && (state.nights || 1) === skipN0 && state.phase !== 'day') { try { var inL1 = {}; nightListOf(skipN0 === 1 ? 'fn' : 'on').forEach(function (o) { inL1[o.i] = 1; });
          skip0.forEach(function (x) { var st1 = state.seats[x.i]; if (st1 && st1.dead && !inL1[x.i] && x.id) effects.push({ kind: 'notice', code: 'nc.skipDead', text: inDisp(function () { return SAY('nc.skipDead', { r: x.id, s: seatText(x.i) }); }) }); }); } catch (e) { 드러냄('native_core.skipDead', e); } }
      if (!r) { try { if (state.phase !== 'day' && current()) { nightCard(); discPrepare(); } } catch (e) { 드러냄('native_core.dispatch', e); } }   // 재량표도 명령 안에서 — 조회는 읽기만
      if (!r && !inGame() && potNowId()) { try { ensureNg(); } catch (e) { 드러냄('native_core.ensureNg', e); } }   // 초안을 남기는 동안(광장이 열린 준비)은 새로 뽑는 구성도 명령 안에서 — 화면을 읽을 때 뽑으면 저장보다 늦어, 껐다 켤 때 또 바뀐다
      if (!r) { try { if (recStart) { state.rec = { v: 1, core: typeof __CORE_VER === 'string' ? __CORE_VER : null, archived: typeof __CORE_ARCHIVED !== 'undefined' && !!__CORE_ARCHIVED, seed: recStart.seed, uuid: (state.log && state.log.uuid) || null, start: recStart.store, digest: recStart.digest, mem: recStart.mem, c: [ent = [cmd.type, cmd.payload || {}, recAt, 0]] }; if (state.log) delete state.log.rec; }   // 씨앗+명령 기록 — 판 기록이 생기면 그 안으로 옮겨 함께 올라간다
          if (ent) { var rcN = recOf(), last = rcN && rcN.c[rcN.c.length - 1]; if (last && last[0] === ent[0]) last[3] = (state.rng && state.rng.k) || 0; }   /* 판 기록이 사본으로 바뀌었을 수 있어(가정 처형) 지금 기록의 마지막 줄에 */ /* 넷째 = 이 명령 뒤 판 난수를 쓴 횟수 — 재생이 어디서 갈리는지 바로 보인다 */ if (state.log && state.rec) { state.log.rec = state.rec; delete state.rec; } } catch (e) { 드러냄('native_core.dispatch', e); }
        try { if (cmd.type !== 'game.autoClose' && cmd.type !== 'sync.markUploaded' && cmd.type !== 'sync.merge') state.touchedAt = new Date().toISOString(); wzPersist(); 저장미룸 = 미룸0; save(); } catch (e) { 드러냄('native_core.dispatch', e); }
        /* 저장 가드가 거부했으면(등록부에 없는 값) 성공이 아니다 — 저장 안 된 채 ok 를 내면 화면과 저장본이 갈라지고, 다음 거절 때 그사이 진행이 통째로 사라졌다(2026-10-02 Fable·코덱스 관측 3) */
        if (typeof lastGuardFail !== 'undefined' && lastGuardFail !== guard0) {
          try { back(); } catch (e3) { 드러냄('native_core.dispatch', e3); }
          r = rej('persistenceFailed', 'unsavableCancelled'); } }
      if (!r) ngSave();
      if (!r && !(tgtNow() && (UNDO_KEEP[cmd.type] || UNDO_KIND[cmd.type] === 'out'))) tgtSet(tgt0);   // 대상 확정이면 직전 상태를 들고, 다른 명령이 성공하면 버린다 — 차례 오가기(재우기·이전)는 판에 새 처리를 더하지 않아 남긴다(2026-11-11 폴리싱 4: 재운 뒤 돌아와 다시 고르기). 판을 안 바꾸는 명령(out)도 — 앱이 켜질 때 스스로 보내는 서버 합계 · 올림 표시에 지워지지 않게(2026-12-26)
      if (!r) { try { announceEnd(); } catch (e) { 드러냄('native_core.dispatch', e); } try { if (!(firstNightBegun() && gameEnded())) { delete state.tvReveal; delete state.tvReplay; } } catch (e) { 드러냄('native_core.dispatch', e); } }   // 새 판이면 지난 판 공개를 걷는다   // 판 끝 자동 발표 — 저장 뒤, 효과로만(판 상태는 안 바꾼다)
      if (!r) { try { if (PREP_CMD.test(cmd.type)) localStorage.setItem(TVW_KEY, firstNightBegun() && gameEnded() ? '2' : '0'); else if (cmd.type === 'game.again') localStorage.setItem(TVW_KEY, '1'); } catch (e) { 드러냄('native_core.dispatch', e); } }   // 자리 잡기를 시작하면 대기 끝 · 한 판 더면 다시 대기
      if (!r && !redoing) { try { prepareDisplayPublic(); } catch (e) {
        try { back(); } catch (e4) { 드러냄('native_core.dispatch', e4); }
        r = rej('persistenceFailed', 'publicSaveFailedCancelled');
      } }
      if (!r) { try { bookAdd(cmd, bk); } catch (e) { book = null; 드러냄('native_core.bookAdd', e); } }
      if (!r) { revision += 1; r = { status: 'ok', commandId: cmd.commandId, revision: revision, effects: effects.map(function (e, i) { return Object.assign({ effectId: cmd.commandId + ':' + i }, e); }) }; }   // 진행 위치(wz)도 판과 함께 저장 — 다시 켜면 보던 카드로(03 수용 08)
      저장미룸 = 미룸0;   // 어느 길로 나가든 풀어 둔다
      outHub = null; var out = JT(r); if (r.status === 'ok') replies[cmd.commandId] = out; return out;
    },
    /* 아이폰 저장 두 파일(2026-10-05) — main 은 판 기록·마당 요약 빼고 전부, logs 는 그 둘이 바뀐 때만(아니면 null). 300판이면 7MB 를 명령마다 다시 쓰던 것 */
    /* 씨앗+명령 2단계(2026-10-05) — 올리기 전 확인. canonLog: 판 기록에서 시각·번호를 뺀 비교용 글(사건·참가자·승자).
       replayRun: «새로 띄운» 코어(시작 저장소 = rec.start)에서 씨앗·명령을 다시 돌려 같은 비교용 글을 돌려준다. 둘이 같아야 사건 기록을 빼고 올린다 */
    coreVersion: function () { return typeof __CORE_VER === 'string' ? __CORE_VER : null; },
    canonLog: function (id) { var L = logsAll().find(function (x) { return x && (x.id === id || x.uuid === id); }); return L ? canonOf(L) : null; },
    replayRun: function (recJson) { var rec = JSON.parse(recJson), g = globalThis, out = null;
      g.__recSeed = rec.seed; g.__recMem = rec.mem; g.__recUuid = rec.uuid; g.__recDigest = rec.digest;   // 다시 돌리는 동안만(동기) — 끝나면 걷는다
      try { (rec.c || []).forEach(function (x, i) { var r = JSON.parse(NativeCore.dispatch(J({ commandId: 'rp' + i, expectedRevision: revision, type: x[0], payload: x[1] }))); if (r.status === 'ok') revision = r.revision; });
        var L = logsAll().slice(-1)[0] || state.log; out = L ? canonOf(L) : null;
      } catch (e) { 드러냄('native_core.replayRun', e); out = null; } finally { delete g.__recSeed; delete g.__recMem; delete g.__recUuid; delete g.__recDigest; }
      return out; },
    /* 받아서 되살리기 — 새로 띄운 코어에서 다시 돌린 판 기록을 «저장된 모양» 그대로(서버 payload 와 같은 꼴). 실패면 null */
    replayLog: function (recJson) { var c = NativeCore.replayRun(recJson); if (!c) return null; try { var a = JSON.parse(localStorage.getItem('botc_logs') || '[]'); return J(a[a.length - 1] || null); } catch (e) { 드러냄('native_core.replayLog', e); return null; } },
    exportSplit: function (rev) { var main = {}, big = {}, changed = false;
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i), v = localStorage.getItem(k); if (k === 'botc_logs' || k === 'botc_pots') big[k] = v; else main[k] = v; }
      ['botc_logs', 'botc_pots'].forEach(function (k) { if (big[k] !== lastBig[k]) changed = true; });
      if (changed) lastBig = { botc_logs: big.botc_logs, botc_pots: big.botc_pots };
      main.__rev = rev; big.__rev = rev; return [J(main), changed ? J(big) : null]; },   // 파일에 그대로 쓸 글 둘(2026-12-24) — 스위프트가 풀었다 다시 묶지 않게 판 번호까지 넣어 준다
    markSplitSaved: function (ok) { if (!ok) lastBig = {}; },   // 쓰기 실패면 다음엔 다시 쓰게
    exportStorage: function () { var o = {}; for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); o[k] = localStorage.getItem(k); } return J(o); },
    setRevision: function (n) { revision = n | 0; }
  };
})();
