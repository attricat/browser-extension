# Attricat Web Clipper — popup-only record creation

> Original design proposal. The implemented scope also includes the items under “Later”. See [README.md](README.md) for current behavior, installation, limits and verification.

**Decision:** Create, validate and save a record entirely in the toolbar popup on desktop Chrome, Firefox, Brave and Chromium. Keep the website visible and unchanged. Never redirect to `/records/new`. Opening a saved record is optional. Build a WebExtension in this repo, not an Attricat server extension.

## What to borrow from Airtable

Airtable's [Web Clipper guide](https://support.airtable.com/articles/6750637608-adding-configuring-and-using-the-airtable-web-clipper-extension) describes configuring clip actions in a base, selecting one in Chrome, editing prefilled fields, adding a record and optionally showing it in Airtable. Its [CSS selector guide](https://support.airtable.com/articles/1190494391-web-clipper-extension-css-selector-examples) distinguishes text from HTML attributes and warns that site redesigns break selectors.

| Airtable pattern | Attricat decision |
| --- | --- |
| Named clip actions, each targeting a table | **Saved captures** target a blueprint. Configure them in the popup. Also allow a one-off capture without setup. |
| Choose which fields appear and how they fill | Start with the blueprint's `quick_create` view plus required fields. Allow optional fields, ordering and per-field sources. |
| Editable page title, URL, selection and fixed defaults | Fill actual record fields directly. Never require a separate mapping or preview step on repeat visits. |
| Add record → Show in Airtable | Create record → Record created, with optional Open record or Create another. |
| CSS text/attribute extraction, page images and screenshots | Later, after the basic flow works. Prefer site-scoped rules with a test preview and a visible fallback when a match disappears. |

## Popup flow

Example: the user highlights a passage, clicks the toolbar mark and chooses **Save article**. The first three fields are already filled; the user can change any of them or add a topic before creating the record.

```text
[mark]  Create record                     [Settings]
        Research · catalog.example.com

Capture      [ Save article                 ▾ ] [⋯]
Blueprint    Article

Title *                                     Page title
[ Designing for small screens                       ]
Website *                                    Page URL
[ https://example.org/design                        ]
Excerpt                                 Selected text
[ “Keep the primary action within reach…”           ]
Topic
[ Choose a topic                                  ▾ ]
+ Add field
─────────────────────────────────────────────────────
3 fields filled              Cancel   [Create record]
```

1. **Connect once.** Enter the Attricat instance URL and confirm the signed-in account and workspace. If needed, sign in through Attricat and reopen the clipper. No personal API token.
2. **Choose a destination.** If there is one saved capture, open its form immediately. Otherwise restore the last choice with a searchable switcher. Always offer “Choose blueprint…” for ad hoc use and “New capture”. Show the workspace and blueprint before saving. Never auto-submit.
3. **Configure once, if useful.** From a blueprint form choose “Save as capture”. Name it, reorder fields, and set each source: blank/manual, fixed value, page title, page URL or selected text. Preview using the current page. For example, “Save article” and “Save quotation” can both target Article with different fields. Never turn current page content into saved constants implicitly. Allow edit, duplicate and delete.
4. **Review in place.** For a one-off form, offer source choices beside compatible fields; suggest a URL only when unambiguous. Never assume codes like `name` or `url`. A missing selection leaves a manual field, not a previous excerpt. Never replace typed values on refetch. Confirm before discarding edits when switching captures or cancelling.
5. **Create record.** Validate in place; keep the footer visible while fields scroll. Focus the first invalid field. Lock submission during a write. Show success with the record label, **Open record** and **Create another**. The latter starts a fresh draft from the same capture without carrying manual edits. No new tab unless the user chooses Open record.
6. **Survive popup dismissal.** Browsers close a popup when focus leaves it. Restore an unfinished draft on reopening the same page; offer Discard. If the page changed, never mix the old draft into the new page. A pending save continues independently; reopening shows its outcome, not another Create button.

## Attricat integration

Reference: [Attricat Core](https://github.com/attricat/attricat). Follow `AGENTS.md`, `docs/frontend.md`, `docs/authentication.md` and `docs/api.md`. V1 targets existing APIs without a Core receiver or page bridge.

- **Authentication:** use the existing browser session and verify `GET /api/auth/session` on popup open and before writes. Only read the synchronizer cookie `attricat_csrf` to supply `X-Attricat-Csrf` on POST requests. Never copy or store the session cookie. Disconnect locally without logging out of Attricat.
- **Schema:** use `GET /api/blueprints`, `/api/blueprints/by-code/{code}` and `/api/contexts`. Follow `apps/web/src/features/records/quickCreate.ts`: quick-create fields plus missing required fields, then label fields if neither exists, then the eligible detail fields. Match Core default-context handling. Resolve localized names consistently with `attributeLabel`/lexicon; codes are stable identifiers, not labels.
- **V1 editors:** start with plain text, multiline text, website, supported choice fields, numbers and booleans. Verify actual type contracts and serializers in Core before committing support. Limit automatic page sources to compatible text/URL fields. Include all required user inputs; never offer generated, restricted or read-only fields for editing. If an unsupported required relationship, file, context or other constraint prevents creation, explain which field blocks it before entry. Do not silently drop it or redirect to the full app.
- **Saved captures:** store versioned configuration locally by instance, workspace and user: name, blueprint code/revision, ordered field codes, source choices and explicit non-sensitive constants. No snapshot data. On revision or permission changes revalidate fields, options and required inputs; offer repair in the popup. Never apply a stale mapping to a different type.
- **Writes:** mirror `apps/web/src/features/records/api.ts` and the create payload assembled by `components/RecordCreateForm.tsx`. Validate contracts with Zod. `POST /api/v1/records` once on explicit submit; no page content sent while configuring or typing. Verify how omitted defaults and required schema rules interact. Map structured server errors to English/Polish messages and retain edits for correction. Server permissions, validation and uniqueness remain authoritative. Do not claim parity with Core form assists or complex custom views.
- **Recovery:** bind short-lived session drafts to instance, workspace, user, source tab/document and capture. Clear on success, explicit discard, tab close, disconnect or expiry. Keep pending/outcome state separate from editable drafts. On ambiguous timeout or worker interruption, show “Could not confirm creation”; never automatically retry a potentially committed write. Verify whether Core supports reliable reconciliation before promising duplicate prevention.

## Browser and data boundaries

- One pnpm/TypeScript, React, MUI, TanStack Form and Vite project. Shared Manifest V3 source with Chromium-family service worker and Firefox background scripts. Bundle code, fonts, icons and design assets locally. No runtime dependency on a sibling checkout.
- Use `activeTab`, `scripting`, `storage`, `alarms` and `cookies`; request optional site access at runtime. No blanket installed site access, persistent source scripts, history or clipboard permissions. Remove obsolete grants on disconnect or instance change.
- Read title and URL on invocation. Read selected plain text from the top frame only when configured or explicitly requested; exclude editable controls. Verify the source document still matches. If scripting is denied, keep available metadata and manual entry. Explain restricted pages. Never send tokens, blueprint data or draft values to the source site.
- Accept HTTP(S) sources only. Strip URL credentials, omit query/fragment by default and let the user deliberately include them after review. Treat page data as bounded, untrusted text; no HTML rendering, scripts, whole-page uploads, external asset fetches or telemetry. Show truncation and allow correction before submission.

## Attricat design

Use [STYLE.md and MUI patterns](https://github.com/attricat/design/tree/568a8687bc1c6b73ce4461628eebc5ed4a90618b) and `apps/web/src/app/theme.ts`. Pin tokens and logo assets with provenance as in `apps/web/design/README.md`. Use the current medium outlined input pattern, not the older small-field defaults.

- Start at 400px wide with 16px insets on the 4px grid. Single scroll column, stacked `RecordFieldRow`-style labels, compact sticky action bar. Adapt to browser height limits and zoom. Flat semantic surfaces, subtle dividers, one azure primary action. Inter section heading 18px, body 14px, labels 13px, captions 12px. Lucide icons with accessible names.
- Distinguish source hints from user edits. Use `action.changed` bars and changed count for manual edits, not untouched prefill. Keep Create enabled for validation except while submitting or blocked by an unavailable destination. Error summary, inline feedback, first-editable focus and keyboard-only operation. Test English and Polish, light and dark, long URLs, large text and focus visibility.

## Delivery and release gates

1. **Prove popup-only creation.** In unpacked Chromium and Firefox builds, connect with minimum grants, load a real published blueprint and create a title + URL record. Verify the request contract, default context, optional host permissions, background lifetime and session storage. Confirm no tab opens and the source page is unchanged.
2. **Build the repeat workflow.** One-off blueprint picker, saved capture editor, selected text, manual fields, validation, success and draft restoration. Test two unrelated blueprints and two captures for one blueprint. Repeat capture should require only toolbar click → review → Create record.
3. **Harden.** Unit-test mappings, serialization and URL handling; compare quick-create selection with Core fixtures. Test denied permissions, missing selection, stale schemas, duplicate errors, session expiry, account changes, popup dismissal during save, worker suspension and uncertain network outcomes. Verify no cross-tab draft leaks and no record write on Cancel.
4. **Release.** Automated installed-extension Chromium flow plus manual checks on Chrome, Chromium, Brave with default Shields and Firefox. Produce Chromium ZIP and Firefox signing package, setup and permission documentation, privacy disclosure and minimum supported versions.

**Later:** domain-based capture suggestions, meta description and Open Graph sources, site-specific selector previews, relationships, image picking, screenshot attachments and shared workspace captures. Do not require these for the first useful release.
