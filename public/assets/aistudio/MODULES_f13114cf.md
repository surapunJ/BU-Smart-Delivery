# BU Smart Delivery — Module 1–8 Source Map

| Module | Scope | Source locations |
|---|---|---|
| 1 — Foundation & UI | React shell, responsive navigation, Dashboard, Deliveries, Tracking, Hub, Admin, shared UI, demo data | `src/App.tsx`, `src/pages/`, `src/components/`, `src/data/`, `src/index.css` |
| 2 — Authentication & Registration | Google Sign-In, `@bu.ac.th` guard, staff directory exact lookup, pending registration through API | `src/firebase.ts`, `src/utils/authGuards.ts`, `src/services/firestoreDeliveryService.ts`, `backend/apps-script/Identity.gs` |
| 3 — Database & Security | Firestore REST adapter, server-side token validation, role checks, audit events, candidate rules | `backend/apps-script/Auth.gs`, `Firestore.gs`, `firestore.rules.proposed`, `SECURITY_REVIEW_REQUIRED.md` |
| 4 — Delivery Management | Create delivery, secure tracking ID, QR link, search/filter, tracking timeline | `backend/apps-script/Deliveries.gs`, `src/pages/TrackingDetailPage.tsx`, `src/utils/deliveryLogic.ts` |
| 5 — Central Hub Operations | Receive, sort, ready, dispatch, fail/return, role-specific state transitions | `src/pages/CentralHubPage.tsx`, `src/components/modals/StatusUpdateModal.tsx`, `backend/apps-script/Deliveries.gs` |
| 6 — Recipient & Proof of Delivery | Recipient email verification, signature canvas, private Drive storage, one-time DELIVERED transition | `src/components/modals/ProofOfDeliveryModal.tsx`, `src/modules/proof/`, `backend/apps-script/ProofOfDelivery.gs` |
| 7 — Notification & Reports | LINE push proxy, notification records, date-filtered reports, CSV export | `src/modules/notifications/`, `src/modules/reports/`, `backend/apps-script/Notifications.gs`, `Reports.gs` |
| 8 — Admin & Final QA | User approval/role changes, department management, settings, maintenance mode, sample seed, test/security checklist | `src/pages/AdminPage.tsx`, `src/modules/admin/`, `backend/apps-script/Admin.gs`, `SECURITY_REVIEW_REQUIRED.md` |

## API request contract

POST JSON to the Apps Script Web App URL using `Content-Type: text/plain;charset=utf-8`:

```json
{
  "action": "deliveries.create",
  "idToken": "FIREBASE_ID_TOKEN",
  "payload": { "description": "..." },
  "requestId": "client-generated-id"
}
```

All action authorization is re-evaluated in Apps Script. A role sent from the browser is never trusted. Server secrets are stored in Apps Script Script Properties.
