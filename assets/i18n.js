/* Athar shared i18n + theme engine.
   A page sets window.PAGE_I18N = {ar:{...}, en:{...}} BEFORE loading this file,
   and may define window.onLangChange(lang) to re-render dynamic content.
   Use window.T('key') for strings and window.LANG for the current language. */
(function(){
  var SHARED={
    ar:{lang_aria:"تغيير اللغة",theme_aria:"تغيير الثيم",menu:"القائمة",nav_brand:"مؤسسة أثر",
        nav_home:"الرئيسية",nav_offices:"المكاتب",nav_news:"الأخبار",nav_about:"عن المؤسسة",nav_contact:"تواصل",nav_join:"انضم إلينا",nav_support:"الدعم",nav_team:"دخول الفريق"},
    en:{lang_aria:"Switch language",theme_aria:"Switch theme",menu:"Menu",nav_brand:"Athar Foundation",
        nav_home:"Home",nav_offices:"Offices",nav_news:"News",nav_about:"About",nav_contact:"Contact",nav_join:"Join us",nav_support:"Support",nav_team:"Team login"}
  };
  var P=window.PAGE_I18N||{ar:{},en:{}};
  var DICT={ar:Object.assign({},SHARED.ar,P.ar||{}),en:Object.assign({},SHARED.en,P.en||{})};
  window.LANG=(document.documentElement.lang==='en')?'en':'ar';
  window.T=function(k){var d=DICT[window.LANG]||{};return d[k]!=null?d[k]:k;};
  function apply(lang){
    window.LANG=(lang==='en')?'en':'ar';
    var h=document.documentElement; h.lang=window.LANG; h.dir=(window.LANG==='ar')?'rtl':'ltr';
    var d=DICT[window.LANG]||{};
    if(d.__title) document.title=d.__title;
    document.querySelectorAll('[data-i18n]').forEach(function(el){var k=el.getAttribute('data-i18n'); if(d[k]!=null) el.textContent=d[k];});
    document.querySelectorAll('[data-i18n-ph]').forEach(function(el){var k=el.getAttribute('data-i18n-ph'); if(d[k]!=null) el.placeholder=d[k];});
    document.querySelectorAll('[data-i18n-aria]').forEach(function(el){var k=el.getAttribute('data-i18n-aria'); if(d[k]!=null) el.setAttribute('aria-label',d[k]);});
    document.querySelectorAll('img[data-logo-ar][data-logo-en]').forEach(function(el){var s=el.getAttribute(window.LANG==='en'?'data-logo-en':'data-logo-ar'); if(s) el.src=s;});
    var lb=document.getElementById('langBtn'); if(lb) lb.textContent=(window.LANG==='ar')?'EN':'ع';
    try{localStorage.setItem('athar_lang',window.LANG);}catch(e){}
    if(typeof window.onLangChange==='function') window.onLangChange(window.LANG);
  }
  window.applyLang=apply;
  window.toggleLang=function(){apply(window.LANG==='ar'?'en':'ar');};
  function applyTheme(t){
    t=(t==='dark')?'dark':'light';
    document.documentElement.setAttribute('data-theme',t);
    var m=document.querySelector('meta[name=theme-color]'); if(m) m.content=(t==='dark')?'#0B1F30':'#0E3A5C';
    var tb=document.getElementById('themeBtn'); if(tb) tb.textContent=(t==='dark')?'☀️':'🌙';
    try{localStorage.setItem('athar_theme',t);}catch(e){}
  }
  window.applyTheme=applyTheme;
  window.toggleTheme=function(){var cur=document.documentElement.getAttribute('data-theme')==='dark'?'dark':'light';applyTheme(cur==='dark'?'light':'dark');};
  function boot(){ applyTheme(document.documentElement.getAttribute('data-theme')||'light'); apply(document.documentElement.lang||'ar'); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot); else boot();
})();
