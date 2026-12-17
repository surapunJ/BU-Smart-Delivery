# BU Smart Delivery — Security Review Required Before Production

**Status: NOT APPROVED FOR PRODUCTION.** This document records known gaps and required operator decisions. The original `firestore.rules` file is intentionally unchanged.

## 1. Critical findings in the supplied rules

1. `isVerifiedUser()` checks only `email_verified`; it does not restrict the account to `@bu.ac.th`.
2. Delivery creation requires a verified user but does not require an approved (`ACTIVE`) user profile.
3. The supplied delivery update rule allows active staff/admin to change workflow status without enforcing the strict role-specific sequence. In particular, a client with staff privileges can set `DELIVERED` directly without proof-of-delivery evidence.
4. The existing rules use a single `role` string per user profile, while the Blueprint says a user may have multiple roles. The current code follows the existing single-role schema; do not migrate silently.
5. The bootstrap administrator email is hard-coded in the supplied rules. The application UI and Apps Script backend now use environment/Script Properties; these values must be configured consistently.

`firestore.rules.proposed` is a review candidate only. It has not been validated with the Firebase Emulator Suite and must not be deployed until reviewed, approved, and tested. The original `firestore.rules` remains untouched.

## 2. Firebase project verification

The checked-in `firebase-applet-config.json` points to a Google AI Studio-generated project (`gen-lang-client-0495810719`) and a generated database ID. Do not assume this is the university's production Firebase project. Before deployment:

- Create/select the approved BU Firebase project.
- Confirm the project owner and data controller.
- Confirm Firestore database ID and region; region selection is effectively irreversible.
- Configure Google Authentication provider and authorized domains.
- Restrict the Firebase Web API key to the approved web origins and required APIs.
- Populate the `VITE_FIREBASE_*` and `VITE_FIRESTORE_DATABASE_ID` values in Netlify.
- Confirm Spark plan quota suitability. Do not enable billing or paid services without approval.

## 3. Apps Script Private API setup

The Apps Script endpoint is an authenticated API, not a network-private endpoint. Deployment as a Web App may expose a public URL, but every operation requires a Firebase ID token that is checked with Identity Toolkit and restricted to verified `@bu.ac.th` accounts. This is not equivalent to a VPN/private network. If network-level isolation is required, deploy behind an approved private access layer; that may require infrastructure outside the no-billing plan.

Set these Script Properties (never commit them):

| Property | Purpose |
|---|---|
| `FIREBASE_PROJECT_ID` | Approved BU Firebase project ID |
| `FIRESTORE_DATABASE_ID` | Approved Firestore database ID; `(default)` if default database |
| `FIREBASE_WEB_API_KEY` | Firebase Web API key used by Identity Toolkit token lookup (not a service-account secret) |
| `BOOTSTRAP_ADMIN_EMAILS` | Comma-separated initial admin email(s), lower-case `@bu.ac.th` |
| `STAFF_SPREADSHEET_ID` | University staff directory spreadsheet ID |
| `STAFF_SHEET_NAME` | Sheet tab name; Blueprint specifies `DATA` |
| `PRIVATE_DRIVE_FOLDER_ID` | Private Drive folder for attachments/signatures |
| `LINE_CHANNEL_ACCESS_TOKEN` | LINE Messaging API channel access token; keep only in Script Properties |
| `SAMPLE_SEED_DONE` | Set automatically after one-time demo seed; reset only when an admin intentionally needs to reseed |

The staff sheet must have a header row with an email column (`Email`, `E-mail`, `อีเมล`, or `อีเมล์`), plus name and department columns for best results. The API performs exact-email lookup only; it does not expose the full staff directory.

Deploy Apps Script as Web App:
- Execute as: the script owner/service owner.
- Access: anyone can reach the endpoint URL; authentication and authorization are enforced inside every request. Do not interpret this as a private network.
- Enable Firestore API for the linked Google Cloud project and grant the script owner least-privilege access to the target Firestore project.
- Authorize the manifest scopes in `backend/apps-script/appsscript.json`.
- Test cross-origin `fetch` from the Netlify origin. Apps Script ContentService CORS/redirect behavior must be verified in the actual browser before production.

## 4. Google Drive and LINE

- The Drive folder must be private and owned by the account executing the Apps Script.
- Attachments are limited to PDF, PNG, JPEG and 8 MB; signature images are limited separately.
- Files are created with private sharing. The source stores file IDs, not public URLs.
- LINE push requires `LINE_CHANNEL_ACCESS_TOKEN` and a trusted `lineUserId` mapped in the restricted `userIntegrations/{uid}` collection by an approved administrator. The source provides an admin-only manual mapping field for LINE User ID, but does not implement a LINE webhook/identity-linking flow. The university must define a trusted way to obtain and verify the LINE User ID before mapping it; otherwise notification requests remain pending and no LINE message is sent.

## 5. Privacy and operations

- The current PDPA notice is a prototype text, not an institutionally approved privacy notice. Obtain review from the university's privacy/legal owner.
- Define retention and deletion schedules for delivery records, signatures, attachments, and audit logs.
- Confirm who may view signature/attachment evidence and establish an incident response process.
- Review Apps Script quotas and Firestore read/write quotas under expected usage.
- Verify backup/export and recovery responsibilities.

## 6. Required tests before production

- Firebase Emulator Suite tests for the 12 adversarial payloads in `security_spec.md`, plus domain restriction, inactive profile, invalid role transition, direct `DELIVERED` attempt, forged event, and recipient mismatch.
- Backend tests for invalid/expired token, non-BU domain, inactive user, privilege escalation, replayed proof-of-delivery, oversized upload, rate limit, and maintenance mode.
- Browser tests for Apps Script CORS, Google Sign-In, mobile layout, QR tracking links, file upload, signature capture, reports export, and admin operations.
- Confirm no secrets in Git history, browser bundles, console logs, or error messages.

**Do not deploy until all critical findings are resolved and the approved rules are tested.**

## 7. Remaining product decisions

- The Blueprint leaves Buddhist Era (พ.ศ.) versus Gregorian year (ค.ศ.) display undecided. The current source preserves its existing Thai locale display; do not treat this as a final institutional decision.
- The Blueprint says one user may hold multiple roles, while the supplied Firestore schema and current source store one `role` string. A multi-role migration requires a separate approved schema/rules change.
