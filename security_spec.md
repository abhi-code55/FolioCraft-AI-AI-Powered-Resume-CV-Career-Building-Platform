# Security Specification & Threat Model

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`resumes`, `coverLetters`, `analysisReports`, `interviewSessions`, `careerChats`, `supportFeedback`, `activityLogs`) MUST store `userId == request.auth.uid` on creation and NEVER allow `userId` to change on update.
2. **Privilege Isolation**: Users CANNOT self-assign `role: 'admin'` in `/users/{userId}` or write to `/admins/{adminUid}`. Admin privileges are checked exclusively via `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or verified bootstrap admin email (`request.auth.token.email == 'abhisheksoraon9@gmail.com' && request.auth.token.email_verified == true`).
3. **PII Isolation**: `/users/{userId}` contains private PII (`email`, `displayName`, `targetRole`) and is readable only by the owner or verified admin. No blanket `isSignedIn()` read/list is permitted on user PII or personal resume collections.
4. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps MUST equal `request.time` on creation; `createdAt` is immutable on update and `updatedAt` MUST equal `request.time`.
5. **Path & Size Guarding**: All document IDs must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` chars. Every string and array is bounded in size to prevent resource poisoning.
6. **Verified Email**: Standard write operations require `request.auth.token.email_verified == true`.
7. **Template Integrity**: `/templates/{templateId}` is read-only for regular users and writable exclusively by verified admins.
8. **Terminal Ticket Protection**: Resolved support tickets (`status == 'resolved'`) cannot be reopened or mutated by non-admin users.
9. **Version History Master Gate & Immutability**: `/resumes/{resumeId}/versions/{versionId}` snapshots require the parent `/resumes/{resumeId}` document to exist and be owned by `request.auth.uid`, enforce `resumeId` path binding, and forbid updates (`allow update: if false;`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Admin Escalation**: `CREATE /users/attackerUid` with `{ role: "admin", ... }` -> `PERMISSION_DENIED`.
2. **Cross-User Resume Read**: `GET /resumes/victimResumeId` by `attackerUid` -> `PERMISSION_DENIED`.
3. **Blanket Resume List Scraping without owner filter**: `LIST /resumes` without `where("userId", "==", auth.uid)` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: `CREATE /resumes/res1` with extra ghost field `isVerified: true` -> `PERMISSION_DENIED`.
5. **Owner Hijack on Update**: `UPDATE /resumes/res1` changing `userId` to `victimUid` -> `PERMISSION_DENIED`.
6. **Client Timestamp Spoofing**: `CREATE /coverLetters/cl1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
7. **Unverified Email Spoofing**: `CREATE /resumes/res1` where `token.email == "abhisheksoraon9@gmail.com"` and `token.email_verified == false` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: `CREATE /resumes/bad$id..with..slashes` or 500-char ID -> `PERMISSION_DENIED`.
9. **Non-Admin Template Tampering**: `UPDATE /templates/modern-exec` by non-admin user -> `PERMISSION_DENIED`.
10. **Support Ticket Status Tampering**: `UPDATE /supportFeedback/t1` by ticket author changing `status: "resolved"` or `adminNote: "approved"` -> `PERMISSION_DENIED`.
11. **Terminal State Bypass**: `UPDATE /supportFeedback/t1` by non-admin when `existing().status == "resolved"` -> `PERMISSION_DENIED`.
12. **PII Blanket Read on Users**: `LIST /users` by regular signed-in user -> `PERMISSION_DENIED`.
13. **Cross-Owner Version Snapshot Creation**: `CREATE /resumes/victimResumeId/versions/v1` by `attackerUid` -> `PERMISSION_DENIED` (Master Gate parent ownership check).
14. **Immutable Version Tampering**: `UPDATE /resumes/res1/versions/v1` by owner -> `PERMISSION_DENIED`.
