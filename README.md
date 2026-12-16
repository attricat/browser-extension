# Attricat Web Clipper

Create a record on your own Attricat instance without leaving the website. The toolbar popup is the editor. Only **Sign in to Attricat** and **Open record** open another tab.

## Install locally

Use Node 24 and pnpm 12. From this directory:

```sh
pnpm install --frozen-lockfile
pnpm build
```

- **Chrome, Chromium and Brave** (Chromium 120+): open the browser’s Extensions page, enable Developer mode, choose **Load unpacked** and select `dist/chromium/`. Pin the extension. For Chrome use `chrome://extensions`, for Brave `brave://extensions`.
- **Firefox desktop 142+**: open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, select `dist/firefox/manifest.json`. Temporary installation lasts until restart. A permanent release requires Mozilla signing.

The build also creates `dist/attricat-chromium.zip` and `dist/attricat-firefox.zip`. These are unsigned developer packages, not store releases. The minimum versions are manifest targets, not a fully tested compatibility matrix.

## Connect

1. On a normal website, open the popup. **First enter the Attricat web URL**, such as `https://catalog.example.org` or `https://catalog.example.org:8443/attricat`. Do not append `/api` or a record path. The reverse proxy must expose the API at `<web URL>/api` without redirects. Use HTTPS with a trusted certificate. Plain HTTP is limited to `localhost` and `127.0.0.1` for development.
2. Choose **Connect** and approve access to the instance host. The extension uses your existing Attricat sign-in in this browser profile, not a personal API token. If prompted, select **Sign in to Attricat**, complete normal sign-in (including SSO), then reopen the popup on the source website. The URL is remembered. Cookie restrictions and non-default Firefox containers may prevent session sharing.
3. Check the workspace in the popup. The clipper verifies the current session on open and checks the account and workspace again before writes. **Settings → Disconnect or change instance** forgets the URL, clears drafts and removes the host permission without signing you out of Attricat. Saved configurations remain local.

## Capture a page

- Select a published blueprint. The form starts with `quick_create` fields plus required inputs, falling back to local label fields or editable fields. **Add field** exposes additional inputs. The default context is used. Owned child records must be created with their owner, not independently here.
- Use the sliders beside a field to choose a source and **Apply to this field**. Page title, URL, selection, author, meta description, site name, canonical URL, Open Graph title/description/image, fixed values, CSS text and CSS attributes are supported where compatible. Highlight text before opening the popup. The page URL source drops credentials, query and fragment by default. Review every field; other sources, such as a canonical link, may still contain private information.
- **Save as capture** stores a named mapping. For an article, map the headline to Page title, link to Page URL, and excerpt to Selected text. Enter an optional exact hostname (no scheme or path) to suggest it there. Reorder fields with the arrows. Saved captures can be edited, duplicated or deleted. **One-off** resets to a fresh blueprint form. Editing a record value never turns it into a saved constant.
- CSS rules use the first matching top-frame element. For example, use `article h1` for text or `meta[property="og:description"]` with `content` for an attribute. Sites change; review missing values and use manual entry. Use `img.cover` for a file image suggestion. Image downloads require a separate click, HTTPS and permission for that image host. Redirected and authenticated images may need a manual upload.
- Relationships search existing records. Choice, status, user/team, number, boolean, JSON, date and time inputs follow the blueprint contract. A time uses the browser time zone. The server validates final constraints, permissions and uniqueness. This is not a renderer for arbitrary Core view components or extension form assists.
- File fields accept local files, page images, a visible-tab screenshot, a cropped area drawn on its preview, or a full-page screenshot. Keep the popup open for full-page capture: it scrolls up to 24 screens and attempts to restore position. Sticky headers, lazy loading, animations and nested scrolling can affect stitching. Large screenshots are downscaled. Drafts are limited to 3 MB **including** base64 (roughly 2.2 MB of attachments), subject to browser session quotas and server file policies.
- **Create record** stages files and submits the record from the background context. If the popup closes, reopen it on that tab and URL to recover the draft or result. If creation cannot be confirmed, check Attricat first; the extension will not automatically repeat an uncertain write. **Create another** starts fresh.

## Workspace sharing

Sharing is optional and uses ordinary records, not a hosted service or a new backend. Ask an administrator to publish a dedicated record blueprint with two writable string fields named `name` and `configuration`, no other required inputs, sufficient length for JSON, and a `dropdown_option` label using `name`. Restrict access with normal workspace permissions.

Select a saved capture, then in **Settings → Workspace captures** select that blueprint and choose **Share**. Each share creates a snapshot. Teammates choose the same blueprint, search, review the rules, then **Save local copy**. Copies do not sync later edits. Only share trusted rules: fixed values, selectors and host preferences are included. Never put secrets in fixed values.

## Privacy and permissions

- `activeTab` and `scripting` read the current site's metadata and requested page content after the user opens the popup. No always-running content script, browsing history access or external analytics. Internal pages and some browser-protected sites restrict capture. Scripts are bundled locally.
- Optional host patterns support arbitrary self-hosted instances. The extension requests the chosen host at runtime; browsers grant host-wide access, not per port or path. API requests use the configured API prefix, include browser credentials and reject redirects. The `cookies` permission lets the background process read the `attricat_csrf` cookie to send `X-Attricat-Csrf` on POSTs. It never reads or copies the HttpOnly session cookie. Image downloads request the image origin separately, without cookies or referrer; the extension attempts to release that grant afterward unless it is also the Attricat host.
- `storage.local` holds the URL and configuration per instance/workspace/account. `storage.session` holds identity metadata, drafts and pending outcomes, not sign-in credentials or browser sync. Drafts are keyed by workspace, account, tab and URL digest. They expire after 30 minutes of inactivity with periodic cleanup via `alarms`; closing the tab clears its drafts. Browser storage is not a hardware-backed vault.
- Blueprint/lexicon reads, relationship searches and team lookups contact your instance. Page fields and staged files are sent when you submit. Sharing is a separate explicit write. A rejected create can leave unclaimed staged uploads until Attricat expires them.

## Verify

```sh
pnpm test
pnpm build
pnpm smoke                         # CHROMIUM=/path/to/chromium if needed
pnpm dlx web-ext lint -s dist/firefox
```

The smoke test loads an isolated Chromium extension with a loopback fixture host pre-granted, drives the popup document with another tab active, and checks configuration, validation, extraction, draft recovery, files, relationships, record creation and sharing against a mock API. It does not test native permission prompts or write to a real catalog. Before publishing, verify toolbar invocation, permission prompts, screenshots, interruption recovery and actual writes on a disposable instance across all four browsers. Check English/Polish and light/dark mode. The Firefox linter flags React DOM's bundled `innerHTML` implementation; the clipper renders extracted strings as text and does not use `dangerouslySetInnerHTML`.
