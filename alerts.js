// Phone alerts and the pop-ups on opening (Version 79). Runs on the family page, next to the app from Google:
//   1. "Get the app": installs it on Android in one tap, or shows the iPhone steps.
//   2. "Turn on alerts": asks the phone's permission, then hands this phone's alert address to the app, which stores it
//      with the person signed in and sends the alerts. Nothing about the person is kept here.
// "Not now" puts a question away for a week. It needs no names, keys or passwords: the app passes its public key.
(function () {
  'use strict';
  var WEEK = 7 * 864e5, app = null, appOrigin = '', key = '', sub = null, card = '', asked = false, busy = false, go = '', timer = 0;
  var can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var GO = ['home', 'rota', 'notices', 'news', 'log'];
  function get(k) { try { return localStorage.getItem('polow_' + k) || ''; } catch (e) { return ''; } }
  function put(k, v) { try { if (v) localStorage.setItem('polow_' + k, v); else localStorage.removeItem('polow_' + k); } catch (e) {} }
  function later(k, ms) { put('later_' + k, String(Date.now() + (ms || WEEK))); }
  function waiting(k) { return +get('later_' + k) > Date.now(); }
  function perm() { return can ? Notification.permission : 'none'; }
  function bytes(s) { return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); }); }
  function same(a, s) { if (!a) return false; var x = new Uint8Array(a), y = bytes(s); return x.length === y.length && x.every(function (b, i) { return b === y[i]; }); }

  /* ---------- talking to the app ---------- */
  function send(o) { if (app) try { app.postMessage(o, appOrigin); } catch (e) {} }
  function tell(why) {
    var s = state();   // from index.html: installed or not, iPhone or not
    send({ t: 'asa-alerts-state', can: can, perm: perm(), on: !!sub, sub: sub ? sub.toJSON() : null, ios: s.ios, standalone: s.standalone, asking: !!card || (!asked && wants()), why: why || '' });
  }
  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || typeof d.t !== 'string' || !okOrigin(e.origin) || !inside(e.source)) return;
    if (d.t === 'asa-alerts' && /^[A-Za-z0-9_-]{87}$/.test(d.key || '')) {   // the app is open and someone is signed in
      app = e.source; appOrigin = e.origin; key = d.key;
      if (go) { send({ t: 'asa-go', to: go }); go = ''; }
      ready().then(function () { tell(); ask(); });
    }
    if (d.t === 'asa-alerts-ask' && app) { put('off', ''); if (perm() === 'granted') turnOn(); else show(can && perm() !== 'denied' ? 'alerts' : 'how'); }
    if (d.t === 'asa-alerts-off' && app) { put('off', '1'); var s = sub; sub = null; (s ? s.unsubscribe() : Promise.resolve()).then(function () { tell('off'); }, function () { tell('off'); }); }
    if (d.t === 'asa-alerts-bye') { app = null; key = ''; }   // signed out: no more questions until someone signs in
  });
  // An alert was tapped while the app was already open.
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.t !== 'polow-go' || GO.indexOf(d.go) < 0) return;
    if (app) send({ t: 'asa-go', to: d.go }); else go = d.go;
  });
  // An alert was tapped while the app was closed: it opens with ?open=... on the end, which is remembered and tidied away.
  (function () { var m = /[?&]open=([a-z]+)/.exec(location.search); if (m && GO.indexOf(m[1]) > -1) { go = m[1]; try { history.replaceState(null, '', location.pathname); } catch (e) {} } })();

  /* ---------- turning alerts on ---------- */
  // Alerts already allowed on this phone: pick up (or quietly renew) its alert address.
  function ready() {
    if (!can || perm() !== 'granted' || get('off')) { sub = null; return Promise.resolve(); }
    return subscribe().catch(function () { sub = null; });
  }
  function subscribe() {
    return navigator.serviceWorker.ready.then(function (reg) {
      var fresh = function () { return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }); };
      return reg.pushManager.getSubscription().then(function (s) {
        if (s && same(s.options && s.options.applicationServerKey, key)) return s;
        return s ? s.unsubscribe().then(fresh) : fresh();
      });
    }).then(function (s) { sub = s; });
  }
  function permission() {   // older iPhones answer through a callback
    return new Promise(function (ok) { var p = Notification.requestPermission(ok); if (p && p.then) p.then(ok, function () { ok('default'); }); });
  }
  function turnOn() {
    if (busy) return; busy = true;
    var was = Date.now();
    // Asked straight from the tap: iPhones ignore the question otherwise.
    (perm() === 'granted' ? Promise.resolve('granted') : permission()).then(function (p) {
      if (p !== 'granted') {
        busy = false;
        if (p === 'denied') return show('how');
        if (Date.now() - was < 400) return show('alerts');   // the phone did not ask: offer the button again
        later('alerts'); hide(); return tell();
      }
      put('off', ''); show('working');
      return subscribe().then(function () { busy = false; tell('on'); show('on'); });
    }).catch(function () { busy = false; sub = null; show('failed'); });
  }

  /* ---------- when to ask ---------- */
  function mobile() { return /Android|iPhone|iPad|iPod|Mobile/.test(navigator.userAgent) || state().ios; }
  function wantsInstall() { var s = state(); return mobile() && !s.standalone && !s.installed && (s.can || s.ios) && !waiting('install'); }
  function wantsAlerts() { return !!key && can && perm() === 'default' && !get('off') && !waiting('alerts') && (state().standalone || !state().ios); }
  function wants() { return wantsInstall() || wantsAlerts(); }
  function ask() {
    clearTimeout(timer);
    if (card || asked || window.top !== window || /[?&]v=classic/.test(location.search)) return;
    timer = setTimeout(function () { if (card || asked) return; if (wantsInstall()) { asked = true; show('install'); } else if (wantsAlerts()) { asked = true; show('alerts'); } }, 1200);
  }
  function install() {
    if (!offer) return hide();
    var o = offer; offer = null;
    o.prompt();
    o.userChoice.then(function (c) {
      if (!c || c.outcome !== 'accepted') { later('install'); hide(); return tell(); }
      installed = true;
      if (wantsAlerts()) turnOn(); else show(can && perm() === 'default' && !key ? 'signin' : 'done');
    }, hide);
  }

  /* ---------- the card: small, at the bottom, and the app behind it still works ---------- */
  var SHARE = '<svg viewBox="0 0 24 24" role="img" aria-label="Share"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M7 11H5v10h14V11h-2"/></svg>', PLUS = '<svg viewBox="0 0 24 24" role="img" aria-label="Add"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  function btn(a, t, soft) { return '<button type="button" data-a="' + a + '"' + (soft ? ' class="soft"' : '') + '>' + t + '</button>'; }
  function steps(list) { return '<ol>' + list.map(function (x) { return '<li><span>' + x[0] + '</span>' + (x[1] || '') + '</li>'; }).join('') + '</ol>'; }
  // [heading, one line, buttons, steps, what the X does]
  function view(k) {
    var s = state(), dev = mobile() ? 'phone' : 'computer';
    if (k === 'install') return ['Add this app to your phone', 'Open it in one tap and hear when there\'s news.', btn('later-install', 'Not now', 1) + (s.ios ? btn('steps', 'Show me how') : btn('install', wantsAlerts() ? 'Add with alerts' : 'Add app')), '', 'later-install'];
    if (k === 'steps') return ['Add it in three steps', '', btn('have', 'I\'ve done this', 1) + btn('later-install', 'OK'), s.safari
      ? steps([['Tap <b>Share</b> (on some iPhones, <b>⋯</b> first)', SHARE], ['Tap <b>Add to Home Screen</b>', PLUS], ['Open the new icon and sign in']])
      : steps([['Open this page in <b>Safari</b>'], ['Tap <b>Share</b>, then <b>Add to Home Screen</b>', SHARE], ['Open the new icon and sign in']]), 'later-install'];
    if (k === 'alerts') return ['Hear when there\'s news?', 'New notices, the newsletter and your rota changes.', btn('later-alerts', 'Not now', 1) + btn('on', 'Turn on alerts'), '', 'later-alerts'];
    if (k === 'working') return ['Turning on alerts…', 'One moment.', '', '', 'close'];
    if (k === 'on') return ['Alerts are on ✓', 'We\'ll let you know when there\'s news.', '', '', 'close'];
    if (k === 'done') return ['Adding the app ✓', 'Look for Polow Altar Servers on your Home Screen.', '', '', 'close'];
    if (k === 'signin') return ['Adding the app ✓', 'Sign in next, then you can turn on alerts.', '', '', 'close'];
    if (k === 'failed') return ['That didn\'t work', 'Check you are online, then try again.', btn('on', 'Try again'), '', 'close'];
    // how: what to do when the phone will not let the app ask
    if (perm() === 'denied') return ['Alerts are blocked on this ' + dev, 'You can allow them in three steps.', '', s.ios
      ? steps([['Open iPhone <b>Settings</b> › <b>Notifications</b>'], ['Tap <b>Polow Altar Servers</b> and allow them'], ['Open this app again']])
      : steps([[mobile() ? 'Hold the app\'s icon and tap <b>App info</b>, or tap the icon beside the web address' : 'Click the icon beside the web address'], ['Set <b>Notifications</b> to <b>Allow</b>'], ['Open this app again']]), 'close'];
    if (s.ios && !s.standalone) return view('steps');
    return ['Alerts don\'t work here', s.ios ? 'They need iOS 16.4 or later.' : 'Try opening the app in Chrome.', '', '', 'close'];
  }
  function show(k) {
    card = k;
    var v = view(k), el = document.getElementById('pop');
    if (!el) { el = document.createElement('section'); el.id = 'pop'; el.setAttribute('aria-live', 'polite'); el.setAttribute('aria-label', 'App and alerts'); document.body.appendChild(el); el.addEventListener('click', tap); }
    el.className = key ? '' : 'low';
    el.innerHTML = '<div class="top"><img class="ic" src="icon-192.png" alt=""><div class="tx"><h2>' + v[0] + '</h2>' + (v[1] ? '<p>' + v[1] + '</p>' : '') + '</div><button type="button" class="x" data-a="' + v[4] + '" aria-label="Close">✕</button></div>' + v[3] + '<div class="b">' + v[2] + '</div>';
    if (k === 'on' || k === 'done' || k === 'signin') setTimeout(function () { if (card === k) { hide(); tell(); } }, 5000);
  }
  function hide() { card = ''; var el = document.getElementById('pop'); if (el) el.remove(); }
  function tap(e) {
    var b = e.target.closest ? e.target.closest('button[data-a]') : null, a = b && b.getAttribute('data-a');
    if (!a) return;
    if (a === 'install') return install();
    if (a === 'steps') return show('steps');
    if (a === 'on') return turnOn();
    if (a === 'later-install') later('install');
    if (a === 'have') later('install', 180 * 864e5);
    if (a === 'later-alerts') later('alerts');
    hide(); tell();
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && card && card !== 'working') { if (card === 'install' || card === 'steps') later('install'); if (card === 'alerts') later('alerts'); hide(); tell(); } });
  window.askLater = ask;   // index.html calls this when Android offers the install
  ask();
})();
