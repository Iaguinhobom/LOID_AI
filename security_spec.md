# LOID AI Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`/private/{docId}`, `/settings/{docId}`, `/conversations/{convId}`, `/projects/{projectId}`, `/knowledge/{docId}`) belongs strictly to the authenticated user whose `request.auth.uid == userId`.
2. PII (`email`, `phone`) is isolated in `/users/{userId}/private/contact` and never stored on `/users/{userId}` or synced workspace collections.
3. No API keys, OAuth secrets, or bearer tokens are ever stored in Firestore client workspace documents; secrets stay exclusively in the server AES-256-GCM encrypted vault.
4. `uid` and `createdAt` are immutable once created (`incoming().uid == existing().uid && incoming().createdAt == existing().createdAt`).
5. Both `createdAt` and `updatedAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on updates.
6. Every `allow list` operation on owner-scoped subcollections enforces `isOwner(userId) && resource.data.uid == request.auth.uid`.
7. All arrays in synced conversation documents are strictly size-bounded (`messages.size() <= 80`) and type-guarded.

## 2. Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read or write on `/users/{userId}` or any subcollection.
2. Cross-user read/list/write on `/users/{otherUid}/conversations/{convId}` or `/users/{otherUid}/projects/{projectId}`.
3. Cross-user `list` scrape on `/users`.
4. Spoofed `uid` field in `create` payload (`uid != request.auth.uid`).
5. Ghost/shadow field injection (`isAdmin: true`, `apiKey: 'sk-...'`, `role: 'admin'`) on `create` or `update`.
6. Oversized `displayName` (> 48 chars), oversized `title` (> 160 chars), or empty required fields.
7. Invalid `method` enum (`method: 'superuser'`) or invalid `mode` enum (`mode: 'godmode'`).
8. Invalid path variable poisoning (`userId`, `convId`, `projectId`, or `docId` > 128 chars or with invalid characters).
9. Backdated/forged `createdAt` or `updatedAt` not matching `request.time`.
10. Mutating immutable `uid` or `createdAt` during `update`.
11. Unbounded `messages` array (> 80 items) or invalid element type inside `conversations/{convId}`.
12. Accessing any undeclared collection path (blocked by global catch-all `allow read, write: if false`).
