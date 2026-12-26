var 드러냄 = /** @type {any} */ (globalThis).드러냄 || (/** @type {any} */ (globalThis).드러냄 = function (곳, e) { var g = /** @type {any} */ (globalThis), L = g.__드러냄 || (g.__드러냄 = []); L.push(String(곳) + ': ' + String((e && e.message) || e)); if (L.length > 200) L.shift(); });   // P1 없는 것도 보이게 — 삼킨 오류는 여기 남는다(docs/원칙.md)
/* 네이티브 코어 받침 — 앱(build/app.js)을 브라우저 없이 JavaScriptCore 에 올린다 (2026-09-28 iOS 3단계).
   tests/_harness.js 의 DOM 스텁(anything)·저장소를 옮겨 왔다 — node 전용(Buffer·vm) 없이. 화면은 그리지 않는다.
   저장소는 메모리 — 스위프트가 부팅 때 __boot_storage 로 채우고, 명령 성공 뒤 NativeCore.exportStorage() 를 파일로 쓴다. */
/* 자료(2026-11-29 햇살님 결정 4) — 앱 묶음(Resources/Core/app.js)의 «const FIXED = 자료('FIXED');» 자리를 실행 때 채운다.
   집(아이폰 CoreBridge·웹 core.js·안드로이드)이 코어보다 먼저 __자료글 = 자료 한 파일(coredata.json) 글을 넣는다. 한 번만 읽고, 다 읽으면 글은 놓는다.
   없거나 이름이 빠졌으면 __자료빠짐 에 적고 멈춘다 — 빈 자료로 조용히 돌지 않게(집이 __자료빠짐 을 보고 켜기를 실패로 친다). build/app.js 는 자료를 품고 있어 부르지 않는다 */
var __자료빠짐 = /** @type {string[]} */ ([]), __자료판 = /** @type {any} */ (null);
function 자료(/** @type {string} */ n) {
  var g = /** @type {any} */ (globalThis), t = typeof __자료글 === 'string' ? __자료글 : g.__자료글;
  if (!__자료판) { if (typeof t !== 'string') { __자료빠짐.push(n); throw new Error('자료 없음: ' + n + ' — 집이 __자료글(coredata.json)을 넣지 않음'); } __자료판 = JSON.parse(t); if (g.__자료글 === t) g.__자료글 = null; }
  if (!Object.prototype.hasOwnProperty.call(__자료판, n)) { __자료빠짐.push(n); throw new Error('자료 없음: ' + n); }
  return __자료판[n];
}
/* 코어 전용 Math — 판 난수(state.rng)를 코어 안에서만 바꾼다. 웹은 코어를 화면과 같은 페이지의 함수 안에서 올려서, 전역 Math 를 바꾸면 화면까지 판 난수를 먹는다(2026-10-05 «씨앗+명령 기록») */
var Math = Object.create(globalThis.Math);
function anything(name = 'el') {
  const el = function () { return anything(name + '()'); };
  el._name = name; el._attrs = {}; el.children = []; el.dataset = {};
  // style 은 CSSStyleDeclaration 흉내 — 앱이 CSS 변수를 setProperty/removeProperty 로 다룬다 (2026-09-20 역할 확인 아트 층)
  el.style = { setProperty(k, v){ this[k] = v; }, removeProperty(k){ const v = this[k]; delete this[k]; return v === undefined ? '' : v; },
    getPropertyValue(k){ return this[k] === undefined ? '' : this[k]; } };
  const cls = new Set();   // classList 를 실제로 기억 — 넘김·잠금 회귀를 단위 테스트가 본다 (2026-08-31)
  // toggle(c, force) 의 둘째 인자까지 흉내낸다 — 앱이 그 형태를 쓴다 (2026-08-31)
  el.classList = { add(c){ cls.add(c); }, remove(c){ cls.delete(c); },
    toggle(c, force){ const on = (force===undefined) ? !cls.has(c) : !!force; if(on) cls.add(c); else cls.delete(c); return on; },
    contains(c){ return cls.has(c); } };
  el.innerHTML = ''; el.textContent = ''; el.value = ''; el.checked = false;
  return new Proxy(el, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === Symbol.toPrimitive || k === 'toString' || k === 'valueOf') return () => '';
      if (k === 'then') return undefined;               // await 시 thenable로 오해 방지
      if (k === 'length') return 0;
      if (k === 'querySelectorAll' || k === 'getElementsByClassName') return () => [];
      if (k === 'querySelector' || k === 'getElementById' || k === 'closest' || k === 'appendChild' || k === 'createElement' || k === 'cloneNode') return () => anything(name + '.' + String(k));
      if (k === 'addEventListener' || k === 'removeEventListener' || k === 'setAttribute' || k === 'focus' || k === 'blur' || k === 'scrollIntoView' || k === 'insertAdjacentHTML' || k === 'remove') return () => {};
      if (k === 'getAttribute') return () => null;
      if (k === 'getBoundingClientRect') return () => ({ width: 800, height: 600, top: 0, left: 0 });
      return anything(name + '.' + String(k));
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
function makeStorage() { const m = new Map(); return {
  getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
  removeItem: k => m.delete(k), clear: () => m.clear(), key: i => [...m.keys()][i], get length() { return m.size; } }; }

var __timers = []; function setTimeout(f){ __timers.push(f); return __timers.length; } function clearTimeout(){} function setInterval(){ return 0; } function clearInterval(){}
function __flushTimers(){ for (var n = 0; n < 50 && __timers.length; n++) { var q = __timers.splice(0); q.forEach(function(f){ try { f(); } catch (e) { 드러냄('dom_stub.__flushTimers', e); } }); } }
var localStorage = makeStorage();
if (typeof __boot_storage === 'string' && __boot_storage) {   // 스위프트가 앱 폴더 파일에서 읽어 넘긴 저장본(마지막 정상 커밋)
  var __b = JSON.parse(__boot_storage); Object.keys(__b).forEach(function (k) { if (k !== '__rev') localStorage.setItem(k, __b[k]); });
}
/* 판 기록·마당 요약은 따로 된 파일(exportSplit 의 둘째 글) — 본 저장본에 없는 칸만 채운다(옛 한 파일 저장본이면 그쪽이 원본). 못 읽으면 표시만 남기고 판은 그대로 켠다: 스위프트가 깨진 파일을 옮겨 둔다(2026-12-24) */
function __기록넣기(t) {   // 못 읽는 글이면 아무것도 안 넣고 거짓 — 다리가 직전 판 기록(.prev)으로 한 번 더 부른다
  try { var l = JSON.parse(t); Object.keys(l).forEach(function (k) { if (k !== '__rev' && localStorage.getItem(k) === null) localStorage.setItem(k, l[k]); }); return true; }
  catch (e) { 드러냄('dom_stub.판 기록', e); return false; }
}
var __기록못읽음 = typeof __boot_logs === 'string' && !!__boot_logs && !__기록넣기(__boot_logs);
var sessionStorage = makeStorage();
var document = anything('document');
(function(){ var byId = new Map(); document.getElementById = function(id){ if (!byId.has(id)) byId.set(id, anything('#' + id)); return byId.get(id); }; })();
var navigator = { serviceWorker: { register: function(){ return Promise.resolve(); }, getRegistrations: async function(){ return []; } }, userAgent: 'dangsan-native', maxTouchPoints: 5, vibrate: function(){} };
var location = { href: 'app://dangsan/', search: '', hash: '', reload: function(){} };
var history = { replaceState: function(){}, pushState: function(){} };
var matchMedia = function(){ return { matches: false, addEventListener: function(){}, addListener: function(){} }; };
var screen = { width: 390, height: 844, orientation: { type: 'portrait-primary', addEventListener: function(){} } };
var innerWidth = 390, innerHeight = 844, devicePixelRatio = 3;
var requestAnimationFrame = function(f){ return setTimeout(f); }, cancelAnimationFrame = function(){};
/* 알림 — 아직 tell(코드)로 안 바꾼 코어 알림(창알림)은 화면에 못 내니 드러낸다(2026-11-28, 전엔 빈 함수라 기준선 295판 중 51판에서 흔적 없이 사라짐) */
var alert = function(m){ 드러냄('dom_stub.alert', new Error('코드 없는 알림: ' + String(m).slice(0, 40))); }, confirm = function(m){ 드러냄('dom_stub.confirm', new Error('코드 없는 확인: ' + String(m).slice(0, 40))); return true; }, prompt = function(){ return ''; };
var addEventListener = function(){}, removeEventListener = function(){}, dispatchEvent = function(){};
var getComputedStyle = function(){ return { getPropertyValue: function(){ return ''; } }; };
var URL = { createObjectURL: function(){ return 'blob:'; }, revokeObjectURL: function(){} };
var Blob = function(p){ this.parts = p; }, FileReader = function(){};
var crypto = { randomUUID: function(){ return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); },
  getRandomValues: function(a){ for (var i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); return a; } };
var performance = { now: function(){ return Date.now(); } }, caches = { keys: async function(){ return []; }, delete: async function(){ return true; } };
var CustomEvent = function(){}, Event = function(){};
var event = { target: anything('event.target'), preventDefault: function(){}, stopPropagation: function(){} };
var window = globalThis, self = globalThis;
