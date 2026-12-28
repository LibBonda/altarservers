# Altar Server Attendance

A full-screen page that opens the parish altar servers web app, so Google's Apps Script warning bar is not shown.

## Home-screen app: Polow Altar Servers

`manifest.webmanifest`, the icons and `sw.js` let phones add this page to the home screen as an app called "Polow Altar Servers".

- Android (Chrome): open the link and tap Install app, or menu > Add to Home screen.
- iPhone (Safari): open the link, tap Share, then Add to Home Screen.

`sw.js` keeps only this page and its icons. The register itself always loads live from Google.

## Phone alerts and the pop-ups on opening

`alerts.js` asks people to install the app and to turn on alerts ("Not now" waits a week), and passes the phone's alert address to the app, which stores it with the person signed in. `sw.js` shows an alert when one arrives and opens the app on the right page when it is tapped. The alerts are sent by the app itself (`live/Code.gs` in AltarServerDash, "PHONE ALERTS"). They never carry a name or any detail, because they show on locked screens.
