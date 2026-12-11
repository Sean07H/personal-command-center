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

GitHub Pages is static hosting; it cannot securely run the backend needed for user accounts, shared database sync, secret API keys, live AI providers, web/academic search and citation retrieval, Google Calendar/Gmail, scheduled workflows, or real push notifications. Do not put provider API keys in the static files or frontend settings.

## Optional secure AI connection (Cloudflare Worker)

The app now includes a provider-neutral Worker adapter. GitHub Pages remains the mobile web front end; the Worker proxies chat requests to Gemini, OpenAI, or Anthropic. The provider keys are read only as Cloudflare runtime secrets and are never returned to the app. The app's separate personal passphrase is held in `sessionStorage` for the current browser tab and sent to the Worker for authorization. Use a long, unique passphrase and do not share it. This is a personal-use gate, not full user-account authentication.

1. In GitHub's web UI, replace the deployed app with the files in this package and commit. This adds `worker.js`, `wrangler.toml`, and `package.json` alongside the static page.
2. Create a free Cloudflare account on your iPhone, open **Workers & Pages → Create → Connect to Git**, and select this same repository and `main` branch. Use the repository root and deploy command `npx wrangler deploy`. Cloudflare's Git integration uses the included Wrangler config. The Worker source is `worker.js`.
3. In that Worker, open **Settings → Variables and Secrets**. Add a plain-text runtime variable `APP_ORIGIN` with the exact origin of your Pages site, for example `https://your-github-name.github.io` (origin only; do not add `/personal-command-center/`). Add runtime secrets: `APP_PASSWORD` (a unique, random passphrase of at least 24 characters that you will enter in the app; no leading/trailing spaces) and `GEMINI_API_KEY` (create a key in [Google AI Studio](https://aistudio.google.com/apikey), then paste it only into Cloudflare's secret field). Add `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` only if you later choose a provider with eligible credits/billing. Do not add provider keys as GitHub files or build-time variables.
4. Copy the Worker URL ending in `.workers.dev`. In the app, open **Settings → AI & privacy**, enter the Worker URL, enter the same personal passphrase, choose Gemini, keep `gemini-4-hydrogen`, and tap **Test & save connection**.

Cloudflare lists a Free Workers plan with up to 100,000 requests/day, subject to its limits [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/). Google lists a free Gemini API tier for certain models, but eligibility, model availability, and quotas can change. Google says content submitted on its free tier may be used to improve its products; avoid sending sensitive or confidential information. See [Gemini API pricing and terms](https://ai.google.dev/gemini-api/docs/pricing). OpenAI and Anthropic API use generally requires paid credits or an eligible trial; selecting those providers does not make their usage free.

The Worker accepts only the configured Pages origin and requires the passphrase, but it is not a replacement for a full account/authentication system. Anyone with both the Worker URL and passphrase could make requests from another client. Rotate the passphrase and provider keys if they are exposed. No requests are logged by this code, but external providers apply their own terms and retention rules.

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
