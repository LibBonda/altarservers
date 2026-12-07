# Altar Server Attendance

A full-screen page that opens the parish altar servers web app, so Google's Apps Script warning bar is not shown.

## Home-screen app: Polow Altar Servers

`manifest.webmanifest`, the icons and `sw.js` let phones add this page to the home screen as an app called "Polow Altar Servers".

- Android (Chrome): open the link and tap Install app, or menu > Add to Home screen.
- iPhone (Safari): open the link, tap Share, then Add to Home Screen.

`sw.js` keeps only this page and its icons. The register itself always loads live from Google.
