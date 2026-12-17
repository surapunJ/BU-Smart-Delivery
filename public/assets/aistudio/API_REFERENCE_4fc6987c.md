# Private API Reference

All requests are POST JSON to the Apps Script Web App URL with `Content-Type: text/plain;charset=utf-8`. Each request includes a Firebase ID Token. The Backend verifies token signature/account state through Identity Toolkit, enforces `@bu.ac.th`, loads the trusted Firestore profile, and checks role/ownership before processing.

| Action | Required role / scope | Purpose |
|---|---|---|
| `auth.me` | Verified BU account | Return own identity and profile |
| `staff.lookup` | Verified BU account; own email only | Exact lookup in Sheets `DATA` |
| `registration.submit` | Verified BU account | Create pending user profile after staff lookup and PDPA acknowledgment |
| `deliveries.create` | Active Sender/Hub/Delivery/Admin | Create delivery and initial event |
| `deliveries.transition` | Active owner/Hub/Delivery/Admin | Enforce role-specific workflow transitions; cannot set DELIVERED |
| `deliveries.assign` | Active Hub Staff/System Admin | Assign an active Delivery Staff member |
| `hub.couriers.list` | Active Hub Staff/System Admin | List active Delivery Staff names/departments |
| `deliveries.proofOfDelivery` | Active user whose email matches recipientEmail | Verify recipient email, save signature privately, atomically set DELIVERED |
| `deliveries.proof.get` | Sender, recipient, active staff/admin | Retrieve private signature evidence after authorization |
| `deliveries.attachment.upload` | Sender, active staff/admin | Store PDF/PNG/JPEG privately in Drive |
| `admin.users.list` | System Admin | List user profiles |
| `admin.users.update` | System Admin | Approve account / change role |
| `admin.users.linkLine` | System Admin | Store verified LINE User ID in private userIntegrations collection |
| `admin.seedSamples` | System Admin | Create three sample deliveries in Firestore |
| `admin.departments.list` | System Admin | List departments |
| `admin.departments.upsert` | System Admin | Create/update a department |
| `admin.settings.get` | System Admin | Read non-secret system settings |
| `admin.settings.update` | System Admin | Toggle notifications / maintenance mode |
| `reports.summary` | System Admin | Aggregate delivery counts for a date range (max 5,000 docs per response) |
| `notifications.send` | Active delivery participant/staff | Send LINE push if enabled and recipient mapping/token exist |

No action accepts a trusted role from the client. Server secrets are Script Properties only. Apps Script API URL itself is not a secret.
