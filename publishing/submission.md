# Submission checklist · Attricat Web Clipper

Upload `attricat-chromium-<version>.zip` to the Chrome Web Store or `attricat-firefox-<version>.zip` to Mozilla Add-ons. Both are unsigned. For Mozilla's separate source-code field, use `attricat-source-<version>.zip` and point reviewers to `publishing/BUILD.md`. Never upload the store materials ZIP as the extension.

## Listing

- Name: Attricat Web Clipper. Suggested Chrome category: Productivity / Workflow & Planning. Firefox: Bookmarks or Other. Target desktop, not Android.
- Use the locale summaries from `summary-en.txt` and `summary-pl.txt`, and the corresponding long descriptions from `en.txt` and `pl.txt`. The manifest includes both summaries.
- Chrome: upload images `en-1.png` through `en-3.png` in order, and the Polish set for the Polish listing. Use `small.png` and `marquee.png` for the promotional slots. The 128px icon is also in the package.
- Firefox: use one screenshot set and localize the captions. Use the 64px icon. The screenshots show the built Chromium popup over a sample supplier catalog with fictional data, not a live account.

| Image | English caption | Polish caption |
| --- | --- | --- |
| 1 | Check the bearing name, part number and supplier link before saving. | Sprawdź nazwę łożyska, numer części i link do strony dostawcy. |
| 2 | Use the CSS selector #sku to pick out the part number. | Użyj selektora CSS #sku, żeby pobrać numer części. |
| 3 | Attach the drawing to the bearing’s record. | Dołącz rysunek techniczny do rekordu łożyska. |

## Permission explanations

Single purpose: Create records from the current web page in the user's chosen Attricat workspace.

- activeTab: Read the current page and capture screenshots when the user opens the clipper and requests a capture.
- scripting: Read the page title, metadata, selection and configured elements, measure the viewport and scroll for a full-page screenshot.
- cookies: Read the Attricat anti-forgery cookie on the approved instance to authenticate write requests alongside the browser session.
- storage: Save preferences and field mappings locally, and keep drafts and upload status in session storage across popup closures.
- alarms: Remove expired drafts and save status periodically.
- Optional host access: Users can run Attricat on their own HTTPS domain or on loopback for local installations. The clipper requests access to their chosen host at runtime. Adding a suggested image may require access to its host.
- Remote code: None. The extension bundles its scripts, styles and fonts locally.

Disclose website content, active-page URLs/activity, account identifiers, session-based authentication and user-supplied data as applicable. Include searches, screenshots, attachments and optional shared configurations. Review the store questionnaires against `privacy.md` and the actual service's data handling. Do not claim that all data stays on device.

## Before submitting

1. Confirm the publisher identity, license, support contact, public support URL and rights to the bundled assets. Review `privacy.md`, add publisher/contact details and publish it at a public HTTPS URL for the store forms.
2. Provide reviewers with a disposable HTTPS instance, credentials and a published blueprint that accepts title, URL and an image. Give the account permission to create records. Supply these details privately in the reviewer portal, never in the ZIP or listing.
3. Test the toolbar, permission prompts, sign-in, screenshots and a real record write in both target browsers. Check the browser-specific data disclosures, including Firefox's required categories. Review lint warnings before submission.
4. Check the version is higher than any previous release. Upload only the matching ZIP. Store review and signing happen after submission.

## Reviewer instructions

Enter the supplied instance URL in the toolbar popup and click Open Attricat. Sign in with the supplied account. Open an HTTPS product page in another tab, reopen the clipper, click Connect and approve the host request if prompted. Choose the supplied blueprint. In the title field settings choose Page title and click Apply to this field. Check the link, then use Add field if necessary to select the file field. Click Visible area, review the attachment and click Create record. Open record opens the saved record in a new tab. To disconnect, open Settings and choose Disconnect or change instance.
