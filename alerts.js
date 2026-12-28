// Phone alerts and the pop-ups on opening (Version 79). Runs on the family page, next to the app from Google:
//   1. "Get the app": installs it on Android in one tap, or shows the two iPhone steps.
//   2. "Turn on alerts": asks the phone's permission, then hands this phone's alert address to the app, which stores it
//      with the person signed in and sends the alerts. Nothing about the person is kept here.
// "Not now" puts a question away for a week. It needs no names, keys or passwords: the app passes its public key.
(function () {
  'use strict';
  var WEEK = 7 * 864e5, app = null, appOrigin = '', key = '', sub = null, card = '', busy = false, go = '', timer = 0;
  var can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var GO = ['home', 'rota', 'notices', 'news'];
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
    send({ t: 'asa-alerts-state', can: can, perm: perm(), on: !!sub, sub: sub ? sub.toJSON() : null, ios: s.ios, standalone: s.standalone, asking: !!card || wants(), why: why || '' });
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
      return subscribe().then(function () { busy = false; tell('on'); show('on'); setTimeout(function () { if (card === 'on') hide(); }, 4000); });
    }).catch(function () { busy = false; sub = null; show('failed'); });
  }

  /* ---------- when to ask ---------- */
  function mobile() { return /Android|iPhone|iPad|iPod|Mobile/.test(navigator.userAgent) || state().ios; }
  function wantsInstall() { var s = state(); return mobile() && !s.standalone && !s.installed && (s.can || s.ios) && !waiting('install'); }
  function wantsAlerts() { return !!key && can && perm() === 'default' && !get('off') && !waiting('alerts') && (state().standalone || !state().ios); }
  function wants() { return wantsInstall() || wantsAlerts(); }
  function ask() {
    clearTimeout(timer);
    if (card || window.top !== window || /[?&]v=classic/.test(location.search)) return;
    timer = setTimeout(function () { if (card) return; if (wantsInstall()) show('install'); else if (wantsAlerts()) show('alerts'); }, 1200);
  }
  function install() {
    if (!offer) return hide();
    var o = offer; offer = null;
    o.prompt();
    o.userChoice.then(function (c) {
      if (!c || c.outcome !== 'accepted') { later('install'); hide(); return ask(); }
      installed = true;
      if (wantsAlerts()) turnOn(); else show(can && perm() === 'default' && !key ? 'signin' : 'done');
    }, hide);
  }

  /* ---------- the card ---------- */
  var BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 21h4"/></svg>';
  function btn(a, t, soft) { return '<button type="button" data-a="' + a + '"' + (soft ? ' class="soft"' : '') + '>' + t + '</button>'; }
  function view(k) {
    var s = state(), what = '<ul><li>new notices</li><li>the new parish newsletter</li><li>changes to your rota</li></ul>', dev = mobile() ? 'phone' : 'computer';
    if (k === 'install' && s.ios) return ['Put the app on your iPhone', '<p>It then opens in one tap, and can alert you to new notices and rota changes.</p>' + (s.safari
      ? '<ol class="pics"><li><span><b>1.</b> Tap the <b>Share</b> button. On some iPhones, tap <b>⋯</b> first.</span><img src="guide/iphone-step2.png" alt="The Share button"></li><li><span><b>2.</b> Tap <b>Add to Home Screen</b>, then <b>Add</b>.</span><img src="guide/iphone-step3.png" alt="Add to Home Screen in the list"></li><li><span><b>3.</b> Open <b>Polow Altar Servers</b> from your Home Screen and sign in there.</span></li></ol>'
      : '<ol><li><span>Open <b>libbonda.github.io/altarservers</b> in <b>Safari</b>.</span></li><li><span>Tap <b>Share</b>, then <b>Add to Home Screen</b>.</span></li><li><span>Open the app from your Home Screen and sign in there.</span></li></ol>'),
      btn('have', 'I\'ve already added it', 1) + btn('later-install', 'Not now', 1)];
    if (k === 'install') return ['Put the app on your phone', '<p>It opens in one tap and can alert you to:</p>' + what, btn('install', wantsAlerts() ? 'Install and turn on alerts' : 'Install the app') + btn('later-install', 'Not now', 1)];
    if (k === 'alerts') return ['Turn on alerts?', '<p>A message pops up on this ' + dev + ' when there is something new, even when the app is closed:</p>' + what + '<p class="s">When your ' + dev + ' asks, choose <b>Allow</b>. Alerts never show anyone\'s name.</p>', btn('on', 'Turn on alerts') + btn('later-alerts', 'Not now', 1)];
    if (k === 'working') return ['Turning on alerts…', '<p>One moment.</p>', ''];
    if (k === 'on') return ['Alerts are on', '<p>You\'ll hear about new notices, the newsletter and changes to your rota.</p>', btn('close', 'Done')];
    if (k === 'done') return ['The app is being installed', '<p>Look for <b>Polow Altar Servers</b> on your Home Screen.</p>', btn('close', 'Done')];
    if (k === 'signin') return ['The app is being installed', '<p>Next, sign in. We\'ll then ask once about alerts for new notices and rota changes.</p>', btn('close', 'OK')];
    if (k === 'failed') return ['Alerts could not be turned on', '<p>Please check you are online, then try again.</p>', btn('on', 'Try again') + btn('close', 'Close', 1)];
    // how: what to do when the phone will not let the app ask
    if (perm() === 'denied') return ['Alerts are blocked on this ' + dev, s.ios
      ? '<ol><li><span>Open the iPhone\'s <b>Settings</b>, then <b>Notifications</b>.</span></li><li><span>Tap <b>Polow Altar Servers</b> and switch on <b>Allow Notifications</b>.</span></li><li><span>Open the app again.</span></li></ol>'
      : '<ol><li><span>Press and hold the app\'s icon and tap <b>App info</b> (ⓘ). In a browser, tap the icon beside the web address instead.</span></li><li><span>Tap <b>Notifications</b> or <b>Permissions</b> and choose <b>Allow</b>.</span></li><li><span>Open the app again.</span></li></ol>', btn('close', 'OK')];
    if (s.ios && !s.standalone) return view('install');
    return ['Alerts don\'t work here', '<p>This browser can\'t show alerts. On an iPhone they need iOS 16.4 or later and the app on your Home Screen. On Android, use Chrome.</p>', btn('close', 'OK')];
  }
  function show(k) {
    card = k;
    var v = view(k), el = document.getElementById('pop');
    if (!el) { el = document.createElement('div'); el.id = 'pop'; document.body.appendChild(el); el.addEventListener('click', tap); }
    el.innerHTML = '<div class="box" role="dialog" aria-modal="true" aria-labelledby="pop-h"><div class="ic">' + BELL + '</div><h2 id="pop-h" tabindex="-1">' + v[0] + '</h2>' + v[1] + '<div class="b">' + v[2] + '</div></div>';
    document.getElementById('app').inert = true;
    try { el.querySelector('h2').focus({ preventScroll: true }); } catch (e) {}
  }
  function hide() { card = ''; var el = document.getElementById('pop'); if (el) el.remove(); document.getElementById('app').inert = false; }
  function tap(e) {
    var b = e.target.closest ? e.target.closest('button[data-a]') : null, a = b && b.getAttribute('data-a');
    if (!a) return;
    if (a === 'install') return install();
    if (a === 'on') return turnOn();
    if (a === 'later-install') later('install');
    if (a === 'have') later('install', 180 * 864e5);
    if (a === 'later-alerts') later('alerts');
    hide(); tell();
    if (a !== 'close') ask();
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && card && card !== 'working') { if (card === 'install' || card === 'alerts') later(card); hide(); tell(); } });
  window.askLater = ask;   // index.html calls this when Android offers the install
  ask();
})();
