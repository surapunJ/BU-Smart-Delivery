# BU Smart Delivery — Firestore Security Specification (Phase 0)

## 1. Data Invariants

1. **Verified Identity**: All authenticated reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
2. **PII Isolation (`/users/{userId}`)**: User profiles contain `email`. Only the profile owner (`userId == request.auth.uid`) or a verified System Admin may `get` or `list` user documents. Self-registration cannot assign `Hub Staff`, `Delivery Staff`, or `System Admin` roles (`role == 'Sender'` and `accountStatus == 'PENDING'` for non-admin signups).
3. **Delivery Ownership & RBAC (`/deliveries/{deliveryId}`)**:
   - Creating a delivery requires `senderUid == request.auth.uid`, `status == 'PENDING_DROP_OFF'`, valid field sizes, and `createdAt == request.time && updatedAt == request.time`.
   - Reading (`get`/`list`) deliveries is restricted to Admins, active Hub/Delivery Staff, the Sender (`senderUid == request.auth.uid`), or the Recipient (`recipientEmail == request.auth.token.email`).
   - Senders may only cancel their own delivery while `status == 'PENDING_DROP_OFF'` (`affectedKeys().hasOnly(['status', 'updatedAt'])`).
   - Active Hub/Delivery Staff may advance workflow statuses and assign a courier (`affectedKeys().hasOnly(['status', 'assignedCourier', 'updatedAt'])`) only while the delivery is not in a terminal state (`DELIVERED`, `RETURNED`, `CANCELLED`).
4. **Immutable Audit Events (`/deliveries/{deliveryId}/events/{eventId}`)**:
   - Events require parent delivery existence (`existsAfter` / `getAfter`) and `actorUid == request.auth.uid`.
   - Events cannot be updated or deleted once written (`allow update, delete: if false;`).
5. **Path ID & Payload Guardrails**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string has explicit `.size()` bounds matching `firebase-blueprint.json`, and `keys().hasOnly(...)` blocks shadow fields.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Unauthenticated Read**: Read `/deliveries/del-1` with `auth == null`.
2. **Unverified Email Write**: Create `/deliveries/del-1` with `email_verified: false`.
3. **Self-Assigned Admin Role**: Non-admin user creates `/users/{uid}` with `role: 'System Admin'`, `accountStatus: 'ACTIVE'`.
4. **Privilege Escalation Update**: Regular user updates own `/users/{uid}` changing `role` to `'Hub Staff'` or `accountStatus` to `'ACTIVE'`.
5. **PII Blanket Read**: Non-admin user calls `get('/users/other-uid')` or `list('/users')` without filtering by own `uid`.
6. **Sender Identity Spoofing**: User A creates `/deliveries/del-2` with `senderUid: 'user-b'`.
7. **Status Shortcutting on Create**: Sender creates `/deliveries/del-3` with `status: 'DELIVERED'` instead of `'PENDING_DROP_OFF'`.
8. **Shadow Field Injection**: User creates `/deliveries/del-4` including unexpected ghost key `isApproved: true`.
9. **Client Timestamp Forgery**: User creates `/deliveries/del-5` with backdated `createdAt` (`!= request.time`).
10. **Terminal State Tampering**: Hub Staff updates `/deliveries/del-delivered` (where `status == 'DELIVERED'`) back to `'OUT_FOR_DELIVERY'`.
11. **Path ID Poisoning**: User creates `/deliveries/bad id with spaces and $$$` or >128 chars.
12. **Audit History Mutation**: Any user or staff attempts `update` or `delete` on `/deliveries/del-1/events/ev-1`.
