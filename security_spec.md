# Swing Haven Security Specification (Phase 0)

## 1. Data Invariants
1. Public visitors can read `/events/{eventId}` and `/meta/{metaId}` (seed marker), and can submit bounded forms (`create` only) to `/subscribers`, `/volunteers`, and `/contact_messages`.
2. Public visitors and non-admin authenticated users can NEVER read, list, update, or delete `/subscribers`, `/volunteers`, `/contact_messages`, or `/admins` list entries, nor create/update/delete `/events`.
3. Admin status is restricted to verified email accounts (`request.auth.token.email_verified == true`) matching the club's bootstrapped organizer emails (`swinghaven2024@gmail.com`, `kyle@swinghavendanceclub.com`) or an allowlist document in `/admins/{adminId}` created by an existing admin.
4. Every `create` operation requires server-generated `request.time` for `createdAt`, exact schema allowlists (`hasAll` + `hasOnly`), bounded string/list lengths, and valid document IDs (`^[a-zA-Z0-9_\-]+$`, max 128 chars).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated `create` on `/events/ev-1` -> Denied (`isAdmin()` false).
2. Signed-in non-admin `create` on `/events/ev-1` -> Denied (`isAdmin()` false).
3. Signed-in user with `email_verified: false` spoofing `kyle@swinghavendanceclub.com` -> Denied (`hasVerifiedEmail()` false).
4. Signed-in non-admin `list` or `get` on `/subscribers` -> Denied (PII isolated to `isAdmin()`).
5. Signed-in non-admin `list` or `get` on `/volunteers` -> Denied (PII isolated to `isAdmin()`).
6. Signed-in non-admin `list` or `get` on `/contact_messages` -> Denied (PII isolated to `isAdmin()`).
7. Non-admin self-escalation `create` on `/admins/{uid}` (`{ email: "attacker@example.com", addedBy: "self" }`) -> Denied (`isAdmin()` required).
8. Shadow field injection on `/subscribers/{id}` adding `{ isAdmin: true }` -> Denied (`keys().hasOnly(...)`).
9. Client-forged timestamp on `/contact_messages/{id}` (`createdAt: "2020-01-01T00:00:00Z"`) -> Denied (`incoming().createdAt == request.time`).
10. Oversized payload on `/contact_messages/{id}` (`message` > 3000 chars) -> Denied (`.size() <= 3000`).
11. Unbounded/invalid `roles` array on `/volunteers/{id}` (`roles: ["arbitrary-hack"]` or `roles.size() > 6`) -> Denied (`roles.hasOnly(...)` + size bound).
12. Poisoned document ID (`/events/invalid!id` or > 128 chars) -> Denied (`isValidId()`).
13. Unsafe or oversized `coverImage` (`javascript:...` URI, > 260,000 chars, or non-admin cover update) -> Denied (`isValidCoverImage()` + `isAdmin()`).
14. Non-admin read/write or non-HTTPS URL write on `/settings/importer` -> Denied (`isAdmin()` + `isValidImporterSettings()`).
