# FeedbackBee PRD

Status: v1.0 (build target). Owner: Ashik Nesin.

## Problem

Shipping a feedback button into a web, Android, iOS, macOS or React Native app today means either a heavy SaaS widget, a form that emails a mailbox nobody reads, or nothing at all. The feedback that matters most arrives with context: the screen the user was on, what they circled, what they saw happen. That context is exactly what a GitHub issue needs to be actionable, and exactly what existing lightweight tools drop.

FeedbackBee gives any project a five-minute feedback loop. Embed one script tag (or one Gradle dependency), let users annotate and record, and every submission becomes a labeled GitHub issue with the media attached.

## Goals

1. One `feedbackbee()` call renders a working feedback widget in any web app.
2. Feedback becomes a GitHub issue within seconds, tagged by kind, with screenshot or recording attached.
3. A dashboard to create projects, define target repos and labels, and read everything that arrived.
4. Native SDKs (Android, iOS, macOS and a React Native module) with shake-to-feedback on phones and a Help menu item on the Mac, that capture a screenshot and upload to the same endpoint.
5. Runs entirely on the Cloudflare free tier. Self-hostable by anyone with one `wrangler deploy`.

## Non-goals for v1

- Boards, voting, roadmaps, changelogs, or a public feedback portal. Issues are the workspace.
- Manual GitHub credential entry and OAuth device flows. GitHub access uses a
  private GitHub App registered from the Dashboard Settings manifest.
- iOS, Flutter, React Native SDKs.
- Video transcoding, GIF conversion, or frame-accurate trimming.
- Email notifications (GitHub already notifies the repo's watchers). Push notifications go through Pushover only.

## Success metrics

- Widget adds < 10 KB gzipped to a host page.
- Widget `init` to first paint < 50 ms (no blocking requests).
- Feedback submit to GitHub issue created < 5 s p95 (measured from submit response).
- Zero paid Cloudflare dependencies. Everything on free-tier ceilings.

## Personas

**Ashik (owner).** Runs several small apps. Wants bug reports with context in his GitHub repos without wiring a SaaS into each one.

**A visitor (reporter).** Non-technical. Hits a bug, wants to tell someone, will not create a GitHub account to do it. Will write two sentences and circle a thing if the tool makes it obvious.

## Product surface

### 1. Projects

The unit of tenancy. Creating a project captures the GitHub wiring up front.

| Field         | Type      | Notes                                                                                    |
| ------------- | --------- | ---------------------------------------------------------------------------------------- |
| `id`          | uuid      |                                                                                          |
| `name`        | text      | Human name, e.g. "myapp.dev"                                                             |
| `slug`        | text      | URL-safe, unique, used in the embed snippet                                              |
| `github_repo` | text      | `owner/repo` selected from a GitHub App installation, required to create issues          |
| `labels_map`  | json      | Feedback kind to GitHub label. Defaults: bug→`bug`, idea→`enhancement`, other→`feedback` |
| `created_at`  | timestamp |                                                                                          |

The embed snippet is generated per project.

```html
<script src="https://your-barn.workers.dev/embed.js" data-project="myapp" async></script>
```

### 2. Web widget (`/embed.js`)

Vanilla JS, one IIFE, served by the Worker (the screenshot library is a separate lazy-loaded script). No framework assumptions on the host page. Minimal single-screen flow, optimized for time-to-send:

1. Launcher bottom-right (position configurable). Click opens the panel with the note field already focused (on pointer devices), so the user can type immediately.
2. One screen: Issue / Idea / Other chips (defaults to Other; arrow keys move between them), the note field, an optional email field, and one row with camera, screen-record and voice buttons plus a Send button that stays disabled until there is text. Cmd/Ctrl+Enter sends. The success state auto-closes after a few seconds.
3. The camera button screenshots the visible page in-place (DOM rendered to canvas by the lazily loaded `/embed-capture.js`, no screen-picker prompt), then a small card offers **Annotate** or **Attach**. The annotation editor is a floating toolbar with arrow, rectangle, ellipse, pen, highlighter, text, step numbers and pixelate (masking), plus colors, undo/redo and keyboard shortcuts. If a page blocks in-page capture, the card falls back to `getDisplayMedia` (preferring the current tab).
4. Optional page recording with no permission prompt: rrweb (lazy-loaded `/embed-record.js`) records the page's DOM, mutations, scrolls and pointer; the panel steps aside for a floating timer pill with Stop and Discard. Capped at 5 minutes (300 s). Passwords are masked and the widget's own UI is excluded. Uploaded as gzipped rrweb JSON and watched at `/replay/<key>` (rrweb-player, strict CSP).
5. Submit sends multipart form data: project id, kind, text, optional email, and media. Anonymous by default.
6. The done screen thanks the user. It never links the GitHub issue, since the repo may be private. Footer: "Widget by FeedbackBee".

Captures standard context automatically: URL, browser, OS, viewport size, and screen resolution.

### 3. Android SDK

A tiny Kotlin library (`io.nesin:feedbackbee`) an app installs in one call.

```kotlin
FeedbackBee.init(this, projectId = "myapp", endpoint = "https://your-barn.workers.dev")
```

The website or Worker base URL (`endpoint`) is required; the SDK never selects a default server.

Features:

- `ShakeDetector` on the main activity's sensor events. Three shakes inside 1.5 s opens the feedback sheet.
- Screenshot capture of the activity's window via `PixelCopy` from a `View` reference.
- Annotation on a canvas overlay: pen, box, arrow, undo.
- Screen recording up to 5 minutes via `MediaProjection` with a system prompt and a visible notification.
- Uploads multipart to the same `/api/feedback` endpoint as the web widget. Auto-collects app version, Android version, device model, and screen size.
- The confidential-content rule applies: the SDK never reads notification, SMS, or system logs. Only the app's own window is captured.

### 3b. Apple SDK (iOS + macOS)

One Swift package (`apple/`, library `FeedbackBee`, iOS 15+ and macOS 12+, no third-party dependencies) that follows the Android SDK: same screens, same upload contract, same privacy rules. See `apple/README.md`.

```swift
try FeedbackBee.configure(projectId: "myapp", endpoint: "https://your-barn.workers.dev")
```

- The upload contract, state machine, metadata rules, screenshot encoding and annotation geometry are shared code; only the UI differs (UIKit on iOS, AppKit on macOS).
- iOS: shake to report is on by default (`shake: false` turns it off); the sheet opens in its own window over UIKit or SwiftUI screens. `FeedbackBee.open()` opens it from a button.
- macOS: Macs don't shake, so apps add **Help → Send Feedback…** with `FeedbackBee.menuItem()` or `FeedbackBee.open()`. A sandboxed app needs the `com.apple.security.network.client` entitlement.
- Screenshot, annotation (pen, box, arrow, undo) and optional voice notes (`NSMicrophoneUsageDescription`; the mic button is hidden without it).
- Not published yet: added from a checkout as a local Swift package. CI compiles and unit-tests it; it has not been driven on devices.

### 3c. React Native module

`react-native/` (`react-native-feedbackbee`) is a TurboModule over the native iOS and Android SDKs, for React Native 0.76+ with the New Architecture. See `react-native/README.md`.

```ts
FeedbackBee.init({ projectId: "myapp", endpoint: "https://your-barn.workers.dev" });
FeedbackBee.open(); // or shake
```

- The sheet, screenshot, annotation, recording and upload are native; nothing renders in React while the sheet is open and large attachments never cross into JS.
- Five calls: `init`, `open`, `identify`, `setContext`, `reset`.
- Not on npm yet: installed from a tarball built from a checkout, then `pod install`. It vendors the `apple/` and `android/` sources. CI typechecks and runs codegen; it has not been driven on devices.

### 4. Dashboard (SPA)

Email and password login for the owner. Single owner in v1 (no team seats).

Pages:

- **Projects.** A sidebar list (a picker on phones) plus a "New project" dialog; the project id is derived from the name and stays stable. No per-project tokens. The last opened project is remembered.
- **Project inbox.** One list filtered by type (All, Issues, Ideas, Other). Each row shows the message, time, page and reporter, with chips for screenshot, replay, voice note and issue state. A row expands to the screenshot, voice player, links to the GitHub issue and replay, a mailto reply, and the device context. Paged with "Load more".
- **Status.** Each report has a status (Open, In progress, Done, Won't fix), filterable in the inbox and kept in sync with its GitHub issue both ways: open, open + `in progress` label, closed as completed, closed as not planned. Changing it in the dashboard updates the issue; GitHub changes arrive by webhook, and **Sync from GitHub** catches up on missed ones. Reports whose issue was never filed keep a local status.
- **Setup.** Hidden behind a button (open by default while a project has no feedback): web, Android, iOS & macOS and React Native snippets plus an AI prompt, with copy buttons, the target repo, and delete project.
- **Settings.** GitHub App, push notifications, and change password.
- **Push notifications.** Optional, through Pushover: the keys are the `PUSHOVER_USER_KEY` / `PUSHOVER_API_TOKEN` env vars (nothing is sent without both). Settings chooses when (new feedback, a GitHub issue that could not be filed, a status change on GitHub, quiet hours that deliver silently or skip), for which feedback (kinds, projects) and what the message shows (text, reporter, page and device; the reporter is off by default because it leaves the deployment), plus the Pushover priority and a test button. Sending runs after the response (`waitUntil`) and a Pushover failure never affects the report.

### 5. GitHub integration

On each feedback submission:

1. Upload media (if any) to R2 under `p/<project>/f/<feedback-id>/<filename>`.
2. Insert the feedback row in D1 with state `pending`.
3. Create the GitHub issue via REST (`POST /repos/{owner}/{repo}/issues`) with a body template: reporter text, context block (key/value table), media links (the R2 public URLs), and the recorder's email if given.
4. Link attachments from R2 in the issue body. Refresh the installation token once after a definitive 401; do not replay ambiguous network or 5xx failures, which could duplicate an issue. Keep failed reports as `issue_error` with a sanitized GitHub error.
5. Update the row with `issue_number`, `issue_url`, and state `created`.

Labels: the project's `labels_map` maps the widget kind to repo labels. GitHub auto-creates labels it does not find when the token has push access; otherwise the issue is created unlabeled and the state records the label failure.

### 6. Data model (D1)

```sql
project(id, name, slug, github_repo, labels_map, created_at)
feedback(
  id, project_id, kind, text, reporter_email,
  url, user_agent, viewport_w, viewport_h, screen_w, screen_h,
  media_kind, media_key, media_seconds,
  app_version, os_name, os_version, device_model,
  issue_number, issue_url, state, issue_error,
  created_at
)
admin(id, email, password_hash)
```

`state` is one of `pending`, `created`, `issue_error`, `deleted`.

`media_kind` is one of `none`, `screenshot`, `recording`.

### 7. API

Every API response is groot's envelope: `{"success":true,"data":...}` or
`{"success":false,"error":{"code","message"}}`.

Public (the submit endpoint answers CORS `*`, rate-limited by IP via D1 counter rows):

| Method | Path               | Purpose                                    |
| ------ | ------------------ | ------------------------------------------ |
| GET    | `/embed.js`        | The widget script                          |
| POST   | `/api/v1/feedback` | Multipart submit ([contract](CONTRACT.md)) |
| GET    | `/f/<key>`         | Public R2 media passthrough                |
| GET    | `/replay/<key>`    | Session replay viewer                      |
| GET    | `/demo`            | Demo host page                             |

Authenticated (groot's JWT cookie; passkeys optional):

| Method | Path                                            | Purpose                                                             |
| ------ | ----------------------------------------------- | ------------------------------------------------------------------- |
| POST   | `/api/v1/auth/setup`                            | Create the owner (public; refused once an account exists)           |
| POST   | `/api/v1/auth/login`                            | Sign in (the first sign-in creates the owner)                       |
| POST   | `/api/v1/auth/logout`                           | ends every session of the account, on every device                  |
| GET    | `/api/v1/auth/me`                               | The signed-in user                                                  |
| GET    | `/api/v1/projects`                              | List                                                                |
| POST   | `/api/v1/projects`                              | Create                                                              |
| GET    | `/api/v1/projects/:id`                          | One project                                                         |
| PATCH  | `/api/v1/projects/:id`                          | Edit (name, repo, labels)                                           |
| DELETE | `/api/v1/projects/:id`                          | Delete project + feedback rows (media kept)                         |
| GET    | `/api/v1/projects/:id/feedback?before=&status=` | Paged list, newest first (cursor: epoch ms), optional status filter |
| GET    | `/api/v1/projects/:id/feedback/:fid`            | One report                                                          |
| PATCH  | `/api/v1/projects/:id/feedback/:fid`            | Edit status, kind or text; updates its GitHub issue, if filed       |
| DELETE | `/api/v1/projects/:id/feedback/:fid`            | Delete a report (its GitHub issue and media stay)                   |
| POST   | `/api/v1/projects/:id/sync`                     | Pull issue statuses from GitHub (newest 500)                        |
| POST   | `/api/v1/github/webhook`                        | GitHub `issues` webhook (signature-verified)                        |

### 8. Security

- Each deployment registers one private GitHub App from **Settings → GitHub**. The owner may be a personal account or an organization. The manifest grants Issues write and only GitHub's mandatory repository metadata permission, and subscribes to the `issues` webhook for status sync. Webhook requests are accepted only with a valid `X-Hub-Signature-256` (the GitHub-generated secret is stored encrypted like the private key) and are treated as a signal: the issue's current state is read back from GitHub. No GitHub credentials are pasted manually.
- `FEEDBACKBEE_ENCRYPTION_KEY` is a required random base64-encoded 32-byte Worker secret (`openssl rand -base64 32`). The server exchanges the manifest registration code and encrypts the App private key in D1 with this key. Keep the secret outside D1 and its backups. Installation access is discovered by refreshing from GitHub; users install the App on selected repositories and choose a repository for each project. Installation tokens remain in memory, expire, and are refreshed automatically.
- One App is supported per deployment; multiple installations are usable when GitHub's private App ownership rules permit them. Disconnect removes the local connection only: it does not uninstall or delete the GitHub App and does not remove existing feedback. Reconnect by connecting again and selecting the same repositories. Losing `FEEDBACKBEE_ENCRYPTION_KEY` requires disconnecting and re-registering; key rotation is not supported, so the existing key must not be casually changed.
- The registration callback must use the deployment's canonical public HTTPS `ORIGIN`. The Worker can infer `ORIGIN` from the first request, but production should configure it explicitly before registering. Local registration requires a public HTTPS tunnel and an explicit tunnel `ORIGIN`.
- Media uploads are capped (screenshot 10 MB, recording 200 MB, 5 min). Type sniffed at the boundary by magic bytes, not extension.
- `/embed.js` sets `rendered` state only after the project slug resolves. Unknown slugs render a friendly "project not found" note, never an error.
- Rate limit: 20 submissions per IP per hour per project, tracked in D1. Excess returns 429 with a plain message.
- Allowed origins (per project, optional): browsers on other sites get 403; native apps, which send no `Origin`, are not affected. See CONTRACT.md.
- The feedback endpoint never reflects user text back unescaped into HTML. All dashboard rendering escapes by default (React).

## Free-tier fit

| Resource | Free ceiling                    | FeedbackBee use                     |
| -------- | ------------------------------- | ----------------------------------- |
| Workers  | 100k req/day                    | Widget + API calls                  |
| D1       | 5 GB, 5M rows read/day          | Projects, feedback, rate limits     |
| R2       | 10 GB storage, 1M class-A/month | Screenshots (KBs), recordings (MBs) |
| CPU      | 10 ms/req (free)                | GitHub call is I/O bound, fits      |

Recordings are the pressure point. 200 MB caps and 5-minute limits keep a self-hoster inside R2's 10 GB for realistic volumes. A pruning note lands in the ops README later.

## Release plan

Sequenced as verifiable units. Each milestone ends in a state you can run and check.

1. **M1 API core.** Worker boots, D1 migrated, project CRUD, feedback submit with media to R2, media serve. Verified with vitest in workerd against `SELF.fetch()`.
2. **M2 GitHub bridge.** Issue creation on submit, states, label mapping, token renewal and retained delivery errors. Verified with a stubbed GitHub REST endpoint in tests.
3. **M3 Widget.** `/embed.js` with panel, screenshot + annotate, recording with cap, upload. Verified by driving it in a real browser against the local Worker.
4. **M4 Dashboard.** Login, projects, feedback list, snippet copy. Verified in the browser.
5. **M5 Android SDK.** Init, shake detect, screenshot + annotate, upload. Verified by compiling the AAR and driving the demo app in an emulator.
6. **M6 Deploy + docs.** `wrangler deploy` green, README complete, GitHub App registration documented.

7. **M7 Apple SDK.** Swift package for iOS and macOS: configure, shake (iOS), Help menu item (macOS), screenshot + annotate, voice note, upload. Verified by compiling and running its unit tests in CI; not yet driven on a device.
8. **M8 React Native module.** TurboModule bridging the native SDKs: `init`, `open`, `identify`, `setContext`, `reset`. Verified by typecheck and codegen in CI; not yet driven in an app.

## Open decisions

- **In-app annotation library for Android.** Build pen/box/arrow on raw `Canvas` (chosen) versus wrapping a third-party annotation lib. Raw Canvas keeps the SDK dependency-free.
- **Recording codec.** WebM/VP9 everywhere (chosen). H.264 would need a transcode path, which is a non-goal.
- **Issue media attach.** Try the upload-then-embed path when the GitHub App installation allows; always include R2 links. The fallback is the contract.
- **Multi-owner teams.** Deferred. The schema anticipates it (owner id on project) but v1 ships single-owner.
