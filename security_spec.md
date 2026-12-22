# QQUERY Firestore Security Specification

## Data Invariants
1. Multi-tenant isolation: Every tenant record under `/workspaces/{workspaceId}/...` requires `workspaceId` to match the path wildcard and the caller to be a verified member listed in `/workspaces/{workspaceId}/members/{request.auth.uid}`.
2. PII isolation: `/users/{userId}` is strictly readable and writable only by the owning verified UID (`request.auth.uid == userId`).
3. Role hierarchy: Only `owner` and `admin` may update workspace settings, manage members, delete enquiries, or read immutable audit logs. Only `owner`, `admin`, and `sales_manager` may delete customers/leads or mutate automations.
4. Immutable ownership & temporal integrity: `createdBy`, `workspaceId`, and `createdAt` cannot change after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. Atomic owner bootstrap: Creating a workspace allows the owner to atomically create their own `role: 'owner'` member document using `getAfter()`.

## Dirty Dozen Adversarial Payloads Tested
1. Unauthenticated read on `/workspaces/ws1/customers` → DENIED (Master Gate).
2. Unverified email reading `/users/u1` → DENIED (`email_verified == true` required).
3. Cross-tenant query on `/workspaces/ws_other/leads` → DENIED (`isMember(ws_other)` false).
4. Shadow field injection `{ ...validLead, isSuperAdmin: true }` → DENIED (`hasOnly` check).
5. Role escalation updating `/members/u1` `{ role: 'owner' }` as `sales_rep` → DENIED (`isOwnerOrAdmin`).
6. Creating a customer with spoofed `createdBy: 'other_uid'` → DENIED (`createdBy == request.auth.uid`).
7. Creating a customer with mismatched `workspaceId: 'ws_other'` → DENIED (`d.workspaceId == wid`).
8. Injecting oversized 2KB document ID `workspaces/{junk}/...` → DENIED (`isValidId`).
9. Updating immutable `createdAt` on a lead → DENIED (`incoming().createdAt == existing().createdAt`).
10. Modifying/deleting an `auditLogs` entry → DENIED (`allow update, delete: if false`).
11. Negative `estimatedValue: -50000` on a lead → DENIED (`d.estimatedValue >= 0`).
12. `aiScore: 150` out of bounds on a lead → DENIED (`0 <= d.aiScore <= 100`).
