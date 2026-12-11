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
- Browser-local task and calendar-event management, project CRUD, personal research notes with title/body/category/source-URL search and Markdown export, local memory controls, conversation history, home-card customization, manual local workflows, dark/light theme, and JSON backup/restore. Opt-in task-due and timed-event browser alerts are checked while the app is open only; there is no background scheduler. Research types categorize new notes only; no live search, citation discovery, or summarization provider is configured.
- Assistant task-draft flow: local helper recognizes explicit “add/create a task: …” requests, and a connected Gemini assistant can return a structured draft. Drafts are displayed as unsaved, can be edited or discarded, and are added to this device’s Tasks only after the user taps Confirm & add and approves the confirmation. The assistant has no direct task/calendar write tools. Other task changes and all calendar actions remain manual.
- New AI privacy controls let you opt individual task, upcoming-event, project, and saved-memory categories into Gemini prompts. All start off; memory sharing additionally requires local memory to be enabled. Gemini remains read-only: the app parses a constrained task-draft response and requires explicit user confirmation before any local save.
- Optional manual iCloud Calendar CalDAV sync through the Cloudflare Worker: choose one iCloud calendar, pull a rolling date range, and opt new/edited events into iCloud with a separate confirmation. Linked-event deletes also require confirmation. Remote writes check ETags before changes; if iCloud rejects a strong ETag condition, the Worker re-fetches and verifies the same ETag before one existence-conditional retry. Recurring series remain read-only and are not expanded. Tapping a calendar day now selects/highlights it and shows that day’s events; event creation remains on the explicit Add event buttons.
- PWA manifest, Home Screen icons, static asset caching, and an app-shell offline fallback. Existing local data may remain available offline in the same browser. Browser alerts are foreground checks only and cannot run as reliable background notifications. Live AI, online research, account services, and external integrations require a connection and are not implied to work offline.

Tasks, projects, memories, and other app records use this browser's local storage and do not sync between devices or GitHub. The selected iCloud calendar is the one opt-in exception and syncs manually when you initiate it. Export backups from **Settings → Data**. Deleting website data can erase local records and the local iCloud event cache.

## Not connected / future server work

GitHub Pages is static hosting; it cannot securely run the backend needed for user accounts, shared database sync, secret API keys, live AI providers, web/academic search and citation retrieval, Google Calendar/Gmail, scheduled workflows, or reliable background push notifications. The app can check local task/event reminder times while it is open, if browser permission is granted. Do not put provider API keys in the static files or frontend settings.

**iCloud Calendar is supported through the secure Worker when configured.** The integration uses CalDAV over HTTPS, with Apple Account email and an app-specific password held only as Cloudflare Worker secrets. It offers manual pull sync plus confirmed create/edit/delete writes. It does not run in the background. Recurring series are shown at their original start date only and are read-only (occurrences are not expanded); sync imports a rolling range (90 days past, 365 days ahead). The Worker retries missing event payloads with CalDAV `calendar-multiget`, then authenticated resource GETs if needed. Direct GET fallback is capped at 40 resources per sync to stay within Worker subrequest limits. After sync, Integrations shows privacy-safe query/multiget/GET counts to help troubleshoot zero-event results. Local-only events remain independent unless you opt to write them to the selected iCloud calendar. Never enter an Apple password or app-specific password in the app, browser storage, GitHub, or chat.

## Optional secure AI connection (Cloudflare Worker)

The app now includes a provider-neutral Worker adapter. GitHub Pages remains the mobile web front end; the Worker proxies chat requests to Gemini, OpenAI, or Anthropic. The provider keys are read only as Cloudflare runtime secrets and are never returned to the app. The app's separate personal passphrase is held in `sessionStorage` for the current browser tab and sent to the Worker for authorization. Use a long, unique passphrase and do not share it. This is a personal-use gate, not full user-account authentication. For explicit task-creation requests, the model may return a constrained task draft; client-side code strips the marker and presents editable details. Nothing is written until the user chooses Confirm & add and approves the browser confirmation. This does not give the model direct write access.

1. In GitHub's web UI, replace the deployed app with the files in this package and commit. Keep `worker.js`, `caldav.js`, `wrangler.toml`, and `package.json` together at the repository root alongside the static page.
2. Create a free Cloudflare account on your iPhone, open **Workers & Pages → Create → Connect to Git**, and select this same repository and `main` branch. Use the repository root and deploy command `npx wrangler deploy`. Cloudflare's Git integration uses the included Wrangler config. The Worker source is `worker.js`.
3. In that Worker, open **Settings → Variables and Secrets**. Add a plain-text runtime variable `APP_ORIGIN` with the exact origin of your Pages site, for example `https://your-github-name.github.io` (origin only; do not add `/personal-command-center/`). Add runtime secrets: `APP_PASSWORD` (a unique, random passphrase of at least 24 characters that you will enter in the app; no leading/trailing spaces) and, only if you have independently verified that your account is on an eligible no-cost tier and billing cannot incur charges, `GEMINI_API_KEY` (create a key in [Google AI Studio](https://aistudio.google.com/apikey), then paste it only into Cloudflare's secret field). Do not add paid-provider secrets or provider keys as GitHub files or build-time variables. The app blocks Claude/OpenAI requests unless you explicitly change the source; do not do so unless you later authorize paid use.
4. Copy the Worker URL ending in `.workers.dev`. In the app, open **Settings → AI & privacy**, enter the Worker URL, enter the same personal passphrase, choose Gemini, keep `gemini-4-hydrogen`, and tap **Test & save connection**.

### Enable iCloud Calendar (iPhone-friendly)

1. In Safari, open [account.apple.com](https://account.apple.com), sign in, and go to **Sign-In and Security → App-Specific Passwords → Generate an app-specific password**. Apple requires two-factor authentication. Make a separate password for this app; do not use your normal Apple Account password.
2. In Cloudflare, open **Workers & Pages → personal-command-center-ai → Settings → Variables and Secrets**. Add two **Secret** values (not plain-text variables): `ICLOUD_USERNAME` = your Apple Account email, and `ICLOUD_APP_PASSWORD` = the app-specific password you just generated. Do not place either secret in GitHub, the app, browser storage, a screenshot, or chat. Save and redeploy the Worker if Cloudflare does not automatically deploy after adding secrets.
3. In Personal Command Center, go to **Settings → AI & privacy**, re-enter the Worker URL and `APP_PASSWORD`, and tap **Test & save connection**. This records approval for the Worker in the current browser tab only. Then open **Settings → Integrations → Check connection & load calendars**, select the calendar, and tap **Sync selected calendar now**.
4. Sync imports events from the selected calendar from 90 days in the past through 365 days ahead. Changes made on iPhone appear in this app the next time you manually sync. When you create or edit an app event, the iCloud checkbox is on by default after a calendar is selected, but the app still asks for a separate confirmation before writing. Deleting a linked event also requires confirmation. Recurring series are read-only to avoid altering an entire series by mistake.
5. To revoke access later, remove that app-specific password at [account.apple.com](https://account.apple.com) under **Sign-In and Security → App-Specific Passwords**, and remove the two iCloud secrets from Cloudflare. Apple can revoke all app-specific passwords if you change/reset your main Apple Account password.

Apple’s guides: [Access iCloud Mail, Calendar, and Contacts in third-party apps](https://support.apple.com/en-us/121539) and [App-specific passwords](https://support.apple.com/en-us/102654). This CalDAV setup uses the app-specific-password path; Apple Account authorization is not currently built into this web app.

Cloudflare lists a Free Workers plan with up to 100,000 requests/day, subject to its limits [Cloudflare Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/). Google lists a free Gemini API tier for certain models, but eligibility, model availability, and quotas can change. Google says content submitted on its free tier may be used to improve its products; avoid sending sensitive or confidential information. See [Gemini API pricing and terms](https://ai.google.dev/gemini-api/docs/pricing). OpenAI and Anthropic API use generally requires paid credits or an eligible trial; selecting those providers does not make their usage free.

The Worker accepts only the configured Pages origin and requires the passphrase, but it is not a replacement for a full account/authentication system. Anyone with both the Worker URL and passphrase could make requests from another client. Rotate the passphrase and provider keys if they are exposed. No requests are logged by this code, but external providers apply their own terms and retention rules.

## Image assets and attribution

- `osu-mark-reference.png` is a crop of the OSU-style mark from the screenshot supplied by the user, used solely to match that provided visual reference.
- `campus-photo.jpg` is **“Old Central - Oklahoma State University.jpg” by DBinfo**, from Wikimedia Commons. The file page marks the image public domain. Source: [Wikimedia Commons file page](https://commons.wikimedia.org/wiki/File:Old_Central_-_Oklahoma_State_University.jpg). The CSS darkens/crops it for the hero background.
- Interface icons are inline vector paths so they stay crisp at phone sizes, instead of emoji placeholders.

## Main files

- `index.html` — entry point and PWA metadata
- `styles.css` — responsive design and image-backed hero
- `app.js` — screens, interactions, local storage, and calendar sync UI
- `worker.js` — authenticated AI/calendar API endpoints
- `caldav.js` — server-side iCloud CalDAV discovery, event reads, and conditional writes
- `manifest.webmanifest`, `sw.js`, `icon*.png`, `icon.svg` — install/offline support
- `osu-mark-reference.png`, `campus-photo.jpg` — image assets
