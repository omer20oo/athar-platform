/* Athar Web Push — bell + preferences UI, subscription management.
   Requires: supabase-js, config.js, supa.js (window.sb), i18n.js (window.LANG). */
(function () {
  'use strict';
  var VAPID_PUBLIC = 'BFF54ojid3Ou2PcAMJbZy-CuuhUIaGAo81tMvRz_iJc0tKZxE6aHlLeSZt1JSx8_JNVJZ2IGzUugspuvM1cu_I4';
  var LS = 'athar_push_prefs';
  var SUPPORTED = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) && !window.MSStream;
  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  var STR = {
    ar: { bell: 'الإشعارات', title: 'الإشعارات', intro: 'فعّل الإشعارات ليصلك جديد المؤسسة مباشرة على جهازك.',
      news: 'أخبار المؤسسة', offices_q: 'من أي المكاتب؟', all_offices: 'كل المكاتب',
      team: 'رسائل وإشعارات الفريق', enable: 'تفعيل الإشعارات', save: 'حفظ التفضيلات', off: 'إيقاف الإشعارات',
      unsupported: 'متصفحك لا يدعم الإشعارات.', denied: 'الإشعارات محظورة في إعدادات المتصفح — فعّلها من إعدادات الموقع.',
      done: 'تم تفعيل الإشعارات ✓', saved: 'تم حفظ التفضيلات ✓', stopped: 'تم إيقاف الإشعارات',
      ios: 'على آيفون: أضِف الموقع إلى الشاشة الرئيسية أولاً، ثم افتح الموقع منها وفعّل الإشعارات.',
      close: 'إغلاق', err: 'تعذّر إكمال العملية، حاول مجدداً.', pick: 'اختر مكتباً واحداً على الأقل.',
      before_title: 'قبل التفعيل', before_lead: 'خطوة أخيرة لتصلك الإشعارات:',
      before_l1: 'سيطلب منك المتصفح السماح بالإشعارات — اختر «السماح».',
      before_l2: 'لن تصلك إلا الإشعارات التي اخترتها، بلا إزعاج.',
      before_l3: 'يمكنك تغيير اختياراتك أو إيقاف الإشعارات في أي وقت.',
      cont: 'متابعة', back: 'رجوع' },
    en: { bell: 'Notifications', title: 'Notifications', intro: 'Turn on notifications to get Athar updates straight to your device.',
      news: 'Foundation news', offices_q: 'Which offices?', all_offices: 'All offices',
      team: 'Team messages & alerts', enable: 'Enable notifications', save: 'Save preferences', off: 'Turn off',
      unsupported: 'Your browser does not support notifications.', denied: 'Notifications are blocked — enable them in your site settings.',
      done: 'Notifications enabled ✓', saved: 'Preferences saved ✓', stopped: 'Notifications turned off',
      ios: 'On iPhone: add the site to your Home Screen first, then open it from there and enable notifications.',
      close: 'Close', err: 'Could not complete, please try again.', pick: 'Pick at least one office.',
      before_title: 'Before you turn on', before_lead: 'One last step to start receiving alerts:',
      before_l1: 'Your browser will ask for permission — choose "Allow".',
      before_l2: 'You\'ll only get the notifications you picked, no spam.',
      before_l3: 'You can change your choices or turn them off anytime.',
      cont: 'Continue', back: 'Back' }
  };
  function curLang() { var l = window.LANG || document.documentElement.getAttribute('lang') || 'ar'; return l === 'en' ? 'en' : 'ar'; }
  function L() { return STR[curLang()] || STR.ar; }

  function u8(b64) {
    var pad = '='.repeat((4 - b64.length % 4) % 4);
    var s = (b64 + pad).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(s), arr = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
    return arr;
  }
  function loadPrefs() { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (_) { return {}; } }
  function savePrefs(p) { try { localStorage.setItem(LS, JSON.stringify(p)); } catch (_) {} }

  function reg() { return navigator.serviceWorker.register('/sw.js', { scope: '/' }); }
  function currentSub() {
    return navigator.serviceWorker.getRegistration('/').then(function (r) {
      return r ? r.pushManager.getSubscription() : null;
    }).catch(function () { return null; });
  }

  function subscribe() {
    return reg().then(function (r) {
      return navigator.serviceWorker.ready.then(function () {
        return r.pushManager.getSubscription().then(function (s) {
          return s || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(VAPID_PUBLIC) });
        });
      });
    });
  }

  function saveToDB(sub, prefs, user) {
    var j = sub.toJSON();
    // عبر دالة SECURITY DEFINER على السيرفر: الجدول لا يملك سياسة SELECT، فالـupsert
    // المباشر (return=representation) كان يفشل بخطأ RLS عند الحفظ.
    return window.sb.rpc('save_push_subscription', {
      p_endpoint: j.endpoint,
      p_p256dh: j.keys.p256dh,
      p_auth: j.keys.auth,
      p_news: !!prefs.news,
      p_office_ids: (prefs.offices === 'all') ? null : prefs.offices,
      p_messages: user ? !!prefs.messages : false,
      p_ua: navigator.userAgent.slice(0, 200)
    });
  }

  function removeSub() {
    return currentSub().then(function (s) {
      if (!s) return;
      var ep = s.endpoint;
      return s.unsubscribe().catch(function () {}).then(function () {
        return window.sb.from('push_subscriptions').delete().eq('endpoint', ep);
      });
    });
  }

  // ---------- UI ----------
  var css = '' +
    '.push-bell{background:var(--snow);border:1px solid var(--line);color:var(--ink);width:38px;height:38px;border-radius:50%;cursor:pointer;display:grid;place-items:center;padding:0;transition:background .18s,transform .18s}' +
    '.push-bell:hover{transform:translateY(-1px)}.push-bell svg{width:19px;height:19px}' +
    '.push-ov{position:fixed;inset:0;background:rgba(10,25,40,.55);display:none;align-items:center;justify-content:center;z-index:9999;padding:18px}' +
    '.push-ov.open{display:flex}' +
    '.push-modal{background:var(--card,#fff);color:var(--ink);width:100%;max-width:420px;border-radius:22px;border:1px solid var(--line);box-shadow:0 30px 70px rgba(0,0,0,.4);max-height:88vh;overflow:auto;padding:26px}' +
    '.push-modal h3{font-size:1.3rem;margin:0 0 6px}.push-modal .pm-intro{color:var(--gray);font-size:.96rem;line-height:1.7;margin-bottom:18px}' +
    '.push-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-top:1px solid var(--line)}' +
    '.push-row{cursor:pointer}.push-row>span:first-child{font-weight:600;font-size:1rem}' +
    '.push-sw{position:relative;width:46px;height:26px;flex:none}.push-sw input{opacity:0;width:0;height:0;position:absolute}' +
    '.push-sw span{position:absolute;inset:0;background:var(--line);border-radius:30px;cursor:pointer;transition:.2s}' +
    '.push-sw span::before{content:"";position:absolute;height:20px;width:20px;inset-inline-start:3px;top:3px;background:#fff;border-radius:50%;transition:.2s}' +
    '.push-sw input:checked+span{background:var(--gold)}.push-sw input:checked+span::before{transform:translateX(20px)}' +
    'html[dir=rtl] .push-sw input:checked+span::before{transform:translateX(-20px)}' +
    '.push-offs{margin:4px 0 2px;display:grid;gap:9px}' +
    '.push-offs .po{display:flex;align-items:center;gap:10px;font-size:.95rem;color:var(--ink);cursor:pointer}' +
    '.push-offs .po input{width:18px;height:18px;accent-color:var(--gold);flex:none}' +
    '.push-q{font-size:.9rem;color:var(--gray);margin:14px 0 8px;font-weight:600}' +
    '.push-actions{display:flex;gap:10px;margin-top:20px}' +
    '.push-actions button{flex:1;border:none;border-radius:40px;padding:13px;font-family:inherit;font-weight:600;font-size:1rem;cursor:pointer}' +
    '.push-primary{background:var(--gold);color:#0E3A5C}.push-off{background:transparent;color:var(--gray);border:1px solid var(--line)!important;flex:0 0 auto!important;padding:13px 18px!important}' +
    '.push-msg{font-size:.92rem;margin-top:12px;color:var(--gray);line-height:1.6}.push-msg.ok{color:#1E9E5A}.push-msg.bad{color:#D9534F}' +
    '.push-hint{font-size:.85rem;color:var(--gray);margin-top:14px;line-height:1.6;background:var(--snow);padding:10px 12px;border-radius:12px}' +
    '.push-lead{color:var(--ink);font-weight:600;font-size:1rem;margin:2px 0 14px}' +
    '.push-explain{list-style:none;margin:0 0 4px;padding:0;display:grid;gap:13px}' +
    '.push-explain li{display:flex;gap:11px;align-items:flex-start;font-size:.97rem;line-height:1.65;color:var(--ink)}' +
    '.push-explain .pc{flex:none;width:24px;height:24px;border-radius:50%;background:var(--gold);color:#0E3A5C;display:grid;place-items:center;font-size:.82rem;font-weight:800;margin-top:1px}' +
    '.push-x{background:none;border:none;color:var(--gray);font-size:1.5rem;cursor:pointer;float:inline-end;line-height:1;margin:-6px -6px 0 0}';

  function injectCSS() {
    if (document.getElementById('push-css')) return;
    var st = document.createElement('style'); st.id = 'push-css'; st.textContent = css;
    document.head.appendChild(st);
  }

  var overlay, offices = null, currentUser = null;

  function bellSVG() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
  }

  function buildOverlay() {
    overlay = document.createElement('div');
    overlay.className = 'push-ov';
    overlay.innerHTML = '<div class="push-modal" role="dialog" aria-modal="true"></div>';
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    document.body.appendChild(overlay);
  }
  function open() { render(); overlay.classList.add('open'); }
  function close() { overlay.classList.remove('open'); }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function render() {
    var t = L(), p = loadPrefs(), modal = overlay.querySelector('.push-modal');
    if (!SUPPORTED) {
      modal.innerHTML = '<button class="push-x" aria-label="' + t.close + '">×</button><h3>' + t.title + '</h3><p class="push-intro">' + t.unsupported + '</p>';
      modal.querySelector('.push-x').onclick = close; return;
    }
    Promise.all([
      currentSub(),
      (offices ? Promise.resolve(offices) : (window.Athar ? window.Athar.offices() : window.sb.from('offices').select('*').order('sort').then(function (r) { return r.data || []; }))),
      window.sb.auth.getUser().then(function (r) { return r.data.user; }).catch(function () { return null; })
    ]).then(function (res) {
      var sub = res[0]; offices = res[1] || []; currentUser = res[2];
      var subscribed = !!sub && Notification.permission === 'granted';
      var en = curLang() === 'en';
      var selectedAll = !(p.offices && p.offices !== 'all' && p.offices.length);
      var selIds = selectedAll ? [] : p.offices;
      var newsOn = p.news !== false; // default on

      var offHtml = offices.map(function (o) {
        var nm = esc(en ? (o.name_en || o.name_ar) : o.name_ar);
        var ck = selectedAll || selIds.indexOf(o.id) > -1 ? 'checked' : '';
        return '<label class="po"><input type="checkbox" class="po-off" value="' + o.id + '" ' + ck + '><span>' + nm + '</span></label>';
      }).join('');

      var teamHtml = currentUser ? (
        '<label class="push-row"><span>' + t.team + '</span><span class="push-sw"><input type="checkbox" id="pf-msg" ' + (p.messages ? 'checked' : '') + '><span></span></span></label>'
      ) : '';

      var btns = subscribed
        ? '<button class="push-primary" id="pf-save">' + t.save + '</button><button class="push-off" id="pf-off">' + t.off + '</button>'
        : '<button class="push-primary" id="pf-enable">' + t.enable + '</button>';

      var iosHint = (isIOS && !standalone) ? '<div class="push-hint">' + t.ios + '</div>' : '';

      modal.innerHTML =
        '<button class="push-x" aria-label="' + t.close + '">×</button>' +
        '<h3>' + t.title + '</h3><p class="pm-intro">' + t.intro + '</p>' +
        '<label class="push-row"><span>' + t.news + '</span><span class="push-sw"><input type="checkbox" id="pf-news" ' + (newsOn ? 'checked' : '') + '><span></span></span></label>' +
        '<div id="pf-offwrap" style="' + (newsOn ? '' : 'display:none') + '">' +
          '<div class="push-q">' + t.offices_q + '</div>' +
          '<div class="push-offs">' +
            '<label class="po"><input type="checkbox" id="pf-all" ' + (selectedAll ? 'checked' : '') + '><span>' + t.all_offices + '</span></label>' +
            offHtml +
          '</div>' +
        '</div>' +
        teamHtml +
        '<div class="push-actions">' + btns + '</div>' +
        '<div class="push-msg" id="pf-msgline"></div>' +
        iosHint;

      wire(modal, subscribed);
    }).catch(function () {
      modal.innerHTML = '<button class="push-x">×</button><h3>' + t.title + '</h3><p class="pm-intro">' + t.err + '</p>';
      modal.querySelector('.push-x').onclick = close;
    });
  }

  function readPrefsFromUI(modal) {
    var news = modal.querySelector('#pf-news').checked;
    var all = modal.querySelector('#pf-all') && modal.querySelector('#pf-all').checked;
    var picked = Array.prototype.map.call(modal.querySelectorAll('.po-off:checked'), function (x) { return x.value; });
    var msgEl = modal.querySelector('#pf-msg');
    return {
      news: news,
      offices: (all || picked.length === 0) ? 'all' : picked,
      messages: msgEl ? msgEl.checked : false
    };
  }

  function msg(modal, text, cls) {
    var m = modal.querySelector('#pf-msgline');
    if (m) { m.textContent = text; m.className = 'push-msg ' + (cls || ''); }
  }

  function wire(modal, subscribed) {
    var t = L();
    modal.querySelector('.push-x').onclick = close;
    var newsCb = modal.querySelector('#pf-news');
    var offWrap = modal.querySelector('#pf-offwrap');
    newsCb.onchange = function () { offWrap.style.display = newsCb.checked ? '' : 'none'; };
    var allCb = modal.querySelector('#pf-all');
    var offCbs = modal.querySelectorAll('.po-off');
    if (allCb) allCb.onchange = function () { if (allCb.checked) offCbs.forEach(function (c) { c.checked = true; }); };
    offCbs.forEach(function (c) { c.onchange = function () { if (!c.checked && allCb) allCb.checked = false; var all = Array.prototype.every.call(offCbs, function (x) { return x.checked; }); if (allCb) allCb.checked = all; }; });

    var enableBtn = modal.querySelector('#pf-enable');
    var saveBtn = modal.querySelector('#pf-save');
    var offBtn = modal.querySelector('#pf-off');

    function persist(prefs, okText, btn) {
      btn.disabled = true;
      return subscribe().then(function (sub) {
        if (Notification.permission !== 'granted') throw new Error('denied');
        return saveToDB(sub, prefs, currentUser).then(function (r) {
          if (r && r.error) throw r.error;
          savePrefs(prefs); msg(modal, okText, 'ok');
          setTimeout(function () { render(); }, 900);
        });
      }).catch(function (e) {
        btn.disabled = false;
        if (Notification.permission === 'denied') msg(modal, t.denied, 'bad');
        else msg(modal, t.err, 'bad');
      });
    }

    function showExplainer(prefs) {
      var iosHint = (isIOS && !standalone) ? '<div class="push-hint">' + t.ios + '</div>' : '';
      modal.innerHTML =
        '<button class="push-x" aria-label="' + t.close + '">×</button>' +
        '<h3>' + t.before_title + '</h3>' +
        '<p class="push-lead">' + t.before_lead + '</p>' +
        '<ul class="push-explain">' +
          '<li><span class="pc">1</span><span>' + t.before_l1 + '</span></li>' +
          '<li><span class="pc">2</span><span>' + t.before_l2 + '</span></li>' +
          '<li><span class="pc">✓</span><span>' + t.before_l3 + '</span></li>' +
        '</ul>' +
        iosHint +
        '<div class="push-actions">' +
          '<button class="push-primary" id="pf-continue">' + t.cont + '</button>' +
          '<button class="push-off" id="pf-back">' + t.back + '</button>' +
        '</div>' +
        '<div class="push-msg" id="pf-msgline"></div>';
      modal.querySelector('.push-x').onclick = close;
      modal.querySelector('#pf-back').onclick = function () { render(); };
      var cont = modal.querySelector('#pf-continue');
      cont.onclick = function () { persist(prefs, t.done, cont); };
    }

    if (enableBtn) enableBtn.onclick = function () {
      showExplainer(readPrefsFromUI(modal));
    };
    if (saveBtn) saveBtn.onclick = function () {
      var prefs = readPrefsFromUI(modal);
      persist(prefs, t.saved, saveBtn);
    };
    if (offBtn) offBtn.onclick = function () {
      offBtn.disabled = true;
      removeSub().then(function () {
        var p = loadPrefs(); p.news = false; savePrefs(p);
        msg(modal, t.stopped, 'ok'); setTimeout(function () { render(); }, 900);
      }).catch(function () { offBtn.disabled = false; msg(modal, t.err, 'bad'); });
    };
  }

  function placeBell() {
    var anchor = document.getElementById('themeBtn');
    var holder = document.querySelector('.navtools') || (anchor && anchor.parentNode);
    if (!holder) return;
    if (document.getElementById('pushBell')) return;
    var b = document.createElement('button');
    b.id = 'pushBell'; b.className = 'push-bell'; b.type = 'button';
    b.setAttribute('aria-label', L().bell); b.title = L().bell;
    b.innerHTML = bellSVG();
    b.addEventListener('click', open);
    if (anchor && anchor.parentNode === holder) holder.insertBefore(b, anchor);
    else holder.appendChild(b);
  }

  window.AtharPush = {
    open: function () { injectCSS(); if (!overlay) buildOverlay(); open(); },
    supported: SUPPORTED,
    isIOS: isIOS,
    standalone: standalone,
    permission: function () { return (window.Notification && Notification.permission) || 'default'; },
    enabled: function () { return SUPPORTED && window.Notification && Notification.permission === 'granted'; }
  };

  function init() {
    injectCSS(); buildOverlay(); placeBell();
    // keep bell label in sync when the site language toggles (i18n.js calls window.onLangChange)
    var prevOLC = window.onLangChange;
    window.onLangChange = function () {
      try { if (typeof prevOLC === 'function') prevOLC.apply(this, arguments); } catch (e) {}
      var b = document.getElementById('pushBell');
      if (b) { b.setAttribute('aria-label', L().bell); b.title = L().bell; }
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
