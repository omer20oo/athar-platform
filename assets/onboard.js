/* Athar — install + notifications onboarding.
   Shown once a staff member enters their dashboard: platform-aware install
   instructions (iOS / Android / desktop) + a prompt to turn on notifications.
   Reuses window.AtharPush (push.js) for the notification flow.
   Requires: i18n.js (window.LANG) optional. */
(function () {
  'use strict';
  var LS = 'athar_onboard_v1';
  // resolve the icon relative to THIS script's own URL, so it works both on the
  // public site (/assets/..) and inside the dashboard (/app/ -> ../assets/..)
  var SELF = document.currentScript;
  var BASE = SELF && SELF.src ? SELF.src.replace(/[^/]*$/, '') : 'assets/';
  var ICON = BASE + 'img/icon-192.png?v=2';
  // public pages = visitors (news/forum); /app/ = staff dashboard
  var PUBLIC = !/\/app\//.test(location.pathname || '');
  var ua = navigator.userAgent || '';
  var isIOS = (/iP(hone|ad|od)/.test(ua) && !window.MSStream) ||
              (/Macintosh/.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document);
  var isAndroid = /Android/.test(ua);
  var isDesktop = !isIOS && !isAndroid;
  var isFirefox = /Firefox|FxiOS/.test(ua);
  var isChromium = /(Chrome|Chromium|CriOS|Edg|EdgiOS|OPR|OPiOS|SamsungBrowser)/.test(ua) && !isFirefox;
  // real iOS Safari carries a "Version/" token; in-app WKWebViews (LinkedIn, Pinterest, Gmail…) usually don't
  var isSafari = isIOS && /Version\/\d/.test(ua) && /Safari/.test(ua) && !/(CriOS|FxiOS|EdgiOS|OPiOS|Chrome|GSA)/.test(ua);
  var isDesktopSafari = isDesktop && /Safari/.test(ua) && !isChromium && !isFirefox;
  var inApp = /(FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat|LinkedInApp|Pinterest|GSA\/|; wv\))/.test(ua);
  function standalone() {
    return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) ||
           window.navigator.standalone === true;
  }

  var STR = {
    ar: {
      title: 'ثبّت تطبيق أثر على جهازك',
      lead: 'أضِف أثر إلى شاشتك الرئيسية وفعّل الإشعارات لتصلك مهامك وأخبار المؤسسة فوراً — مثل أي تطبيق.',
      title_pub: 'ثبّت موقع أثر كتطبيق',
      lead_pub: 'أضِف أثر إلى شاشتك الرئيسية وفعّل الإشعارات لتصلك آخر الأخبار ومواضيع المنتدى وكل جديد فوراً — مثل أي تطبيق.',
      s1: 'التثبيت على الشاشة الرئيسية',
      s2: 'تفعيل الإشعارات',
      install: 'تثبيت التطبيق',
      onetap: 'بضغطة واحدة:',
      firefox: 'متصفح فايرفوكس لا يدعم تثبيت التطبيقات — افتح الموقع في Chrome أو Edge لتثبيته.',
      desktop_safari: 'من شريط قوائم Safari: «ملف» ← «إضافة إلى Dock» (Add to Dock).',
      enable: 'تفعيل الإشعارات',
      later: 'لاحقاً',
      done: 'تم',
      dont: 'لا تُظهر هذه مجدداً',
      ok_inst: 'التطبيق مثبّت ومفتوح كتطبيق ✓',
      ok_notif: 'الإشعارات مفعّلة ✓',
      ios_safari: 'اضغط زر المشاركة %s في شريط Safari بالأسفل، ثم اختر «إضافة إلى الشاشة الرئيسية».',
      ios_other: 'افتح هذا الموقع في متصفح Safari، ثم اضغط «مشاركة» %s ← «إضافة إلى الشاشة الرئيسية».',
      android_menu: 'افتح قائمة المتصفح (⋮) بالأعلى، ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».',
      desktop_menu: 'اضغط أيقونة التثبيت في شريط العنوان، أو قائمة المتصفح ← «تثبيت أثر».',
      inapp: 'افتح الموقع في متصفح جهازك (Chrome أو Safari) حتى تقدر تثبّته.',
      ios_notif: 'الإشعارات على آيفون تعمل بعد تثبيت التطبيق وفتحه من الشاشة الرئيسية. ثبّته أولاً، ثم فعّل الإشعارات من داخله.',
      unsupported: 'متصفحك لا يدعم إشعارات الويب.'
    },
    en: {
      title: 'Install the Athar app',
      lead: 'Add Athar to your home screen and turn on notifications to get your tasks and updates instantly — just like an app.',
      title_pub: 'Install Athar as an app',
      lead_pub: 'Add Athar to your home screen and turn on notifications to get the latest news, forum topics and updates instantly — just like an app.',
      s1: 'Add to home screen',
      s2: 'Turn on notifications',
      install: 'Install app',
      onetap: 'One tap:',
      firefox: 'Firefox does not support installing apps — open this site in Chrome or Edge to install.',
      desktop_safari: 'In Safari: "File" menu → "Add to Dock".',
      enable: 'Turn on notifications',
      later: 'Later',
      done: 'Done',
      dont: "Don't show this again",
      ok_inst: 'App installed and running ✓',
      ok_notif: 'Notifications are on ✓',
      ios_safari: 'Tap the Share button %s in the Safari bar below, then choose "Add to Home Screen".',
      ios_other: 'Open this site in Safari, then tap Share %s → "Add to Home Screen".',
      android_menu: 'Open the browser menu (⋮) at the top, then choose "Install app" or "Add to Home screen".',
      desktop_menu: 'Click the install icon in the address bar, or browser menu → "Install Athar".',
      inapp: 'Open this site in your device browser (Chrome or Safari) to install it.',
      ios_notif: 'On iPhone, notifications work after you install the app and open it from the home screen. Install first, then turn them on from inside.',
      unsupported: 'Your browser does not support web notifications.'
    }
  };
  function lang() { var l = window.LANG || document.documentElement.getAttribute('lang') || 'ar'; return l === 'en' ? 'en' : 'ar'; }
  function L() { return STR[lang()] || STR.ar; }

  function state() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (_) { return {}; } }
  function save(s) { try { localStorage.setItem(LS, JSON.stringify(s)); } catch (_) {} }

  var shareSVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px"><path d="M12 15V3"/><path d="m8 7 4-4 4 4"/><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/></svg>';

  var CSS = '' +
    '.ob-ov{position:fixed;inset:0;background:rgba(10,25,40,.6);display:none;align-items:center;justify-content:center;z-index:10000;padding:18px}' +
    '.ob-ov.open{display:flex}' +
    '.ob-modal{background:var(--card,#fff);color:var(--ink);width:100%;max-width:440px;border-radius:24px;border:1px solid var(--line);box-shadow:0 30px 80px rgba(0,0,0,.45);max-height:90vh;overflow:auto;padding:0}' +
    '.ob-head{background:linear-gradient(150deg,#1A5B8C,#0E3A5C 70%);color:#fff;padding:26px 24px 22px;text-align:center;border-radius:24px 24px 0 0;position:relative}' +
    '.ob-head img{width:72px;height:72px;border-radius:18px;box-shadow:0 10px 26px rgba(0,0,0,.35);margin-bottom:12px}' +
    '.ob-head h3{margin:0 0 6px;font-size:1.35rem;color:#fff}' +
    '.ob-head p{margin:0;font-size:.95rem;line-height:1.7;color:rgba(255,255,255,.85)}' +
    '.ob-x{position:absolute;top:12px;inset-inline-end:14px;background:rgba(255,255,255,.14);border:none;color:#fff;width:32px;height:32px;border-radius:50%;font-size:1.3rem;cursor:pointer;line-height:1}' +
    '.ob-body{padding:20px 22px 22px}' +
    '.ob-step{display:flex;gap:13px;padding:14px 0;border-top:1px solid var(--line)}' +
    '.ob-step:first-child{border-top:0}' +
    '.ob-num{flex:none;width:30px;height:30px;border-radius:50%;background:var(--gold);color:#0E3A5C;display:grid;place-items:center;font-weight:800;font-size:.95rem}' +
    '.ob-num.ok{background:#1E9E5A;color:#fff}' +
    '.ob-sc{flex:1;min-width:0}' +
    '.ob-sc h4{margin:3px 0 7px;font-size:1.03rem;color:var(--ink)}' +
    '.ob-sc p{margin:0 0 10px;font-size:.93rem;line-height:1.7;color:var(--gray)}' +
    '.ob-btn{border:none;border-radius:40px;padding:12px 20px;font-family:inherit;font-weight:700;font-size:.98rem;cursor:pointer;background:var(--gold);color:#0E3A5C}' +
    '.ob-btn:disabled{opacity:.5;cursor:default}' +
    '.ob-okline{color:#1E9E5A;font-weight:700;font-size:.97rem}' +
    '.ob-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line)}' +
    '.ob-later{background:transparent;border:1px solid var(--line);border-radius:40px;padding:11px 20px;font-family:inherit;font-weight:600;cursor:pointer;color:var(--ink)}' +
    '.ob-dont{background:none;border:none;color:var(--gray);font-size:.86rem;cursor:pointer;text-decoration:underline;font-family:inherit;padding:4px}';

  var ov, deferred = null;

  function injectCSS() {
    if (document.getElementById('ob-css')) return;
    var st = document.createElement('style'); st.id = 'ob-css'; st.textContent = CSS; document.head.appendChild(st);
  }
  function build() {
    ov = document.createElement('div'); ov.className = 'ob-ov';
    ov.innerHTML = '<div class="ob-modal" role="dialog" aria-modal="true"></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) later(); });
    document.body.appendChild(ov);
  }
  function close() { if (ov) ov.classList.remove('open'); }
  function later() { var s = state(); s.snooze = (s.snooze || 0) + 1; save(s); close(); }
  function finish() { var s = state(); s.done = true; save(s); close(); }

  function installStep() {
    var t = L();
    if (standalone()) return { ok: true, html: '<span class="ob-okline">' + t.ok_inst + '</span>' };
    if (inApp) return { ok: false, html: '<p>' + t.inapp + '</p>' };
    if (deferred) return { ok: false, html: '<p style="margin-bottom:8px">' + t.onetap + '</p><button class="ob-btn" id="ob-install">' + t.install + '</button>' };
    if (isIOS && isSafari) return { ok: false, html: '<p>' + t.ios_safari.replace('%s', shareSVG) + '</p>' };
    if (isIOS) return { ok: false, html: '<p>' + t.ios_other.replace('%s', shareSVG) + '</p>' };
    if (isAndroid) return { ok: false, html: '<p>' + t.android_menu + '</p>' };
    if (isFirefox) return { ok: false, html: '<p>' + t.firefox + '</p>' };
    if (isDesktopSafari) return { ok: false, html: '<p>' + t.desktop_safari + '</p>' };
    return { ok: false, html: '<p>' + t.desktop_menu + '</p>' };
  }
  function notifStep() {
    var t = L();
    var P = window.AtharPush;
    if (!P || !P.supported) return { ok: false, html: '<p>' + t.unsupported + '</p>' };
    if (P.enabled()) return { ok: true, html: '<span class="ob-okline">' + t.ok_notif + '</span>' };
    if (isIOS && !standalone()) return { ok: false, html: '<p>' + t.ios_notif + '</p>' };
    return { ok: false, html: '<button class="ob-btn" id="ob-enable">' + t.enable + '</button>' };
  }

  function render() {
    var t = L(), m = ov.querySelector('.ob-modal');
    var inst = installStep(), notif = notifStep();
    var allDone = inst.ok && notif.ok;
    var title = (PUBLIC && t.title_pub) ? t.title_pub : t.title;
    var lead = (PUBLIC && t.lead_pub) ? t.lead_pub : t.lead;
    m.innerHTML =
      '<div class="ob-head"><button class="ob-x" aria-label="close">×</button>' +
      '<img src="' + ICON + '" alt="Athar">' +
      '<h3>' + title + '</h3><p>' + lead + '</p></div>' +
      '<div class="ob-body">' +
        '<div class="ob-step"><div class="ob-num' + (inst.ok ? ' ok' : '') + '">' + (inst.ok ? '✓' : '1') + '</div>' +
          '<div class="ob-sc"><h4>' + t.s1 + '</h4>' + inst.html + '</div></div>' +
        '<div class="ob-step"><div class="ob-num' + (notif.ok ? ' ok' : '') + '">' + (notif.ok ? '✓' : '2') + '</div>' +
          '<div class="ob-sc"><h4>' + t.s2 + '</h4>' + notif.html + '</div></div>' +
        '<div class="ob-foot">' +
          (allDone
            ? '<button class="ob-btn" id="ob-done" style="flex:1">' + t.done + '</button>'
            : '<button class="ob-later" id="ob-later">' + t.later + '</button><button class="ob-dont" id="ob-dont">' + t.dont + '</button>') +
        '</div>' +
      '</div>';
    wire(m);
    if (allDone) finish(); // persist done flag when everything is set
  }

  function wire(m) {
    m.querySelector('.ob-x').onclick = later;
    var later_ = m.querySelector('#ob-later'); if (later_) later_.onclick = later;
    var dont = m.querySelector('#ob-dont'); if (dont) dont.onclick = finish;
    var doneB = m.querySelector('#ob-done'); if (doneB) doneB.onclick = finish;
    var inst = m.querySelector('#ob-install');
    if (inst) inst.onclick = function () {
      if (!deferred) return;
      inst.disabled = true;
      deferred.prompt();
      deferred.userChoice.then(function (c) {
        if (c && c.outcome === 'accepted') { deferred = null; window._deferredInstall = null; }
        else inst.disabled = false;
        setTimeout(render, 400);
      });
    };
    var en = m.querySelector('#ob-enable');
    if (en) en.onclick = function () {
      later();  // count engagement so we don't nag forever if they bail; if they enable, maybeShow marks done
      if (window.AtharPush && window.AtharPush.open) window.AtharPush.open();
    };
  }

  function show() { injectCSS(); if (!ov) build(); render(); ov.classList.add('open'); }

  function maybeShow() {
    var s = state();
    if (s.done) return;
    var P = window.AtharPush;
    // main goal met once notifications are on (install is optional) — stop and remember
    if (P && P.enabled && P.enabled()) { s.done = true; save(s); return; }
    if ((s.snooze || 0) >= 3) return;           // stop nagging; bell stays available
    setTimeout(function () { if (document.getElementById('app') && !document.getElementById('app').classList.contains('hidden')) show(); }, 1300);
  }

  // Visitors on the public site: prompt only once the visitor shows interest
  // (scrolls into the page or lingers ~22s), and never nag beyond the snooze cap.
  function maybeShowPublic() {
    var s = state();
    if (s.done) return;
    if (standalone()) return;                    // already installed as an app
    var P = window.AtharPush;
    if (P && P.enabled && P.enabled()) { s.done = true; save(s); return; }
    if ((s.snooze || 0) >= 3) return;            // bell stays available
    var fired = false, tmr;
    function go() { if (fired) return; fired = true; cleanup(); show(); }
    function onScroll() { if ((window.scrollY || window.pageYOffset || 0) > 500) go(); }
    function cleanup() { window.removeEventListener('scroll', onScroll); clearTimeout(tmr); }
    window.addEventListener('scroll', onScroll, { passive: true });
    tmr = setTimeout(go, 22000);
  }

  // capture install prompt if the page didn't already; upgrade an open modal to the native Install button
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; window._deferredInstall = e; if (ov && ov.classList.contains('open')) render(); });
  window.addEventListener('appinstalled', function () { deferred = null; window._deferredInstall = null; if (ov && ov.classList.contains('open')) render(); });
  if (window._deferredInstall) deferred = window._deferredInstall;

  window.AtharOnboard = { maybeShow: maybeShow, maybeShowPublic: maybeShowPublic, show: show };

  // On the public site, arm the visitor prompt automatically. The dashboard calls
  // maybeShow() itself from enterApp(), so don't auto-arm there.
  if (PUBLIC) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', maybeShowPublic);
    else maybeShowPublic();
  }
})();
