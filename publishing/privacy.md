# Attricat Web Clipper privacy notice

When you open the clipper, it reads the active tab’s address and the page content needed for your field settings. Depending on your choices, that can include metadata, selected text, text or attributes matched by a CSS selector, and image links. Screenshots can include everything visible in the selected area. Check the preview and fields for sensitive information before submitting. The default page URL source omits the query and fragment unless you include them.

## What leaves your browser

- When you connect or open the clipper, it contacts the Attricat instance you chose to check your sign-in and load workspace data. It uses your browser session and reads the Attricat anti-forgery cookie for requests that need it. It does not copy your session cookie into extension storage.
- Record and capture searches send search terms and filters to your instance. Team lookups and blueprint requests also contact that instance.
- When you create a record, the clipper sends the field values, record links and attachments to your instance. Files upload before the record is saved. If saving fails, the instance may retain staged uploads until they expire.
- Sharing a capture sends a copy of the configuration, including selectors, site preferences and fixed values, to your workspace. It does not include the draft. Don’t put secrets in fixed values.
- If you add a suggested image, the clipper requests the image from its host without cookies or a referrer. That host receives the image request and your network address.

The clipper has no advertising or analytics service. The operator of your Attricat instance controls access to stored records, shared captures and files. Ask that operator about retention or deletion. Disconnecting or removing the extension does not delete records from Attricat.

## What stays in your browser

The clipper stores your instance URL, language choice, blueprint preferences, field sources and saved captures locally. These settings can include site names, selectors and fixed values. The clipper does not sync them through your browser account.

Browser session storage holds account and workspace details, page drafts, attachments and save status. Drafts expire after 30 minutes of inactivity. The clipper periodically removes expired drafts and clears a tab’s drafts when you close it. Disconnecting clears session data and forgets the instance URL but keeps saved settings. Remove the extension to clear its local storage.

The clipper uses active-tab access after you open it. It does not read your browsing history or install a script that runs on every page.
