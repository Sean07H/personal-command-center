# Personal Command Center

A mobile-first static PWA inspired by the user's supplied OSU-themed interface references. Independent personal project; not an official Oklahoma State University product.

## Publish from an iPhone with GitHub Pages

No Python, terminal, package install, localhost server, or build step is needed.

1. Download `command-center-github-pages.zip` to the iPhone's Files app and tap it once to extract it. (You can also upload the individual project files.)
2. In Safari, open GitHub and create a new **public** repository, for example `personal-command-center`.
3. In the repository, choose **Add file → Upload files**. Upload all extracted files together; every file is at the same level, so no folder selection is needed. Commit the upload to the `main` branch.
4. In the repository, open **Settings → Pages**. Set **Build and deployment** to **Deploy from a branch**, choose `main` and `/(root)`, then Save.
5. Wait for GitHub Pages to publish. Open the HTTPS address shown under Pages in Safari on the iPhone.
6. In Safari choose **Share → Add to Home Screen**. Launch it from the Home Screen for standalone display. iOS creates the splash presentation from the app icon and theme metadata.
7. To update the app later, use GitHub's web file editor or upload the changed files from Safari and commit them. Pages redeploys automatically.

This app uses relative asset URLs and a scoped service worker so it can be hosted from either a user site or a repository subpath on GitHub Pages.

## What works in this foundation

- Responsive Home, Assistant, Organizer/Tasks, Calendar, Research, Automation, Projects, AI Memory, and Settings sections.
- Touch-first navigation and safe-area spacing; reference-inspired orange/dark style.
- Browser-local task and calendar-event management, project CRUD, personal research notes, local memory controls, conversation history, home-card customization, manual local workflows, dark/light theme, and JSON backup/restore.
- PWA manifest, Home Screen icons, static asset caching, and an app-shell offline fallback. Existing local data may remain available offline in the same browser. Live AI, online research, account services, and external integrations require a connection and are not implied to work offline.

All app records use this browser's local storage and do not sync between devices or GitHub. Export backups from **Settings → Data**. Deleting website data can erase local records.

## Not connected / future server work

GitHub Pages is static hosting; it cannot securely run the backend needed for user accounts, shared database sync, secret API keys, live AI providers, web/academic search and citation retrieval, Google Calendar/Gmail, scheduled workflows, or real push notifications. The assistant remains in clearly labeled local-helper mode; research notes are user-authored; workflow runs only inspect local records. Do not put API keys or passwords in these static files.

## Image assets and attribution

- `osu-mark-reference.png` is a crop of the OSU-style mark from the screenshot supplied by the user, used solely to match that provided visual reference.
- `campus-photo.jpg` is **“Old Central - Oklahoma State University.jpg” by DBinfo**, from Wikimedia Commons. The file page marks the image public domain. Source: [Wikimedia Commons file page](https://commons.wikimedia.org/wiki/File:Old_Central_-_Oklahoma_State_University.jpg). The CSS darkens/crops it for the hero background.
- Interface icons are inline vector paths so they stay crisp at phone sizes, instead of emoji placeholders.

## Main files

- `index.html` — entry point and PWA metadata
- `styles.css` — responsive design and image-backed hero
- `app.js` — screens, interactions, and local storage
- `manifest.webmanifest`, `sw.js`, `icon*.png`, `icon.svg` — install/offline support
- `osu-mark-reference.png`, `campus-photo.jpg` — image assets
