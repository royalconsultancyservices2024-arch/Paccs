# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Strict Authentication & Email Verification**: All reads and writes across every collection require `request.auth != null && request.auth.token.email_verified == true`. Unauthenticated or unverified requests are rejected.
2. **No Self-Assigned Privilege Escalation**: A user creating their own `/users/{uid}` document cannot assign `role: 'admin'` or `role: 'staff'` unless they match the bootstrapped Admin email (`royalconsultancyservices2024@gmail.com`). Other users can only register as `role: 'pending', status: 'inactive'` until activated by an Admin.
3. **PII Isolation**: `members` and `guarantors` (containing Aadhaar, PAN, DCCB Account Numbers, Mobile Numbers, Addresses) are strictly unreadable to unauthenticated or `pending`/`inactive` users. Only active Admin/Staff roles may read or mutate them.
4. **Master-Child Referential Integrity**:
   - `landRecords` require `exists(/databases/$(database)/documents/members/$(incoming().memberId))`.
   - `cultivationRecords` require both `memberId` and `landRecordId` to exist.
   - `loanApplications` require `memberId` to exist.
   - `loanSanctions` require `applicationId` and `memberId` to exist.
   - `loanIssues` require `sanctionId`, `applicationId`, and `memberId` to exist, and `issuedAmount <= sanctionedAmount`.
   - `loanRenewals` require `issueId` and `memberId` to exist.
5. **Financial Record Immutability**: Approved/Sanctioned/Issued financial records (`loanSanctions`, `loanIssues`, `loanRenewals`, `auditLogs`) cannot be permanently deleted via client SDKs; status changes (`Cancelled`, `Closed`, `Renewed`) are tracked with audit logs.
6. **Strict Key & Size Boundaries**: Every collection enforces exact `hasAll` and `hasOnly` key checks, `.size()` bounds on all strings and arrays, and `isValidId(id)` regex checks on document path variables.
7. **Immutable Audit & Renewal Trails**: `auditLogs` and `loanRenewals` are append-only (`allow update, delete: if false` on `auditLogs`; `allow delete: if false` on `loanRenewals`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on User Registration**: Non-admin user attempts `POST /users/{uid}` with `role: 'admin', status: 'active'`. -> Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection on Member**: Authenticated staff attempts `POST /members/{id}` with extra undocumented key `isVerified: true`. -> Expected: `PERMISSION_DENIED`.
3. **ID Poisoning**: Attempt `PUT /members/<2000-char-invalid-id!@#>` -> Expected: `PERMISSION_DENIED`.
4. **Orphaned Land Record**: Attempt `POST /landRecords/{id}` with non-existent `memberId: 'ghost_member'`. -> Expected: `PERMISSION_DENIED`.
5. **Orphaned Loan Issue (Bypassing Sanction)**: Attempt `POST /loanIssues/{id}` with non-existent `sanctionId: 'fake_sanction'`. -> Expected: `PERMISSION_DENIED`.
6. **Over-Disbursement Attack**: Attempt `POST /loanIssues/{id}` where `issuedAmount > sanctionedAmount`. -> Expected: `PERMISSION_DENIED`.
7. **Immutable Field Mutation**: Staff attempts `PATCH /members/{id}` changing `createdAt` or `createdBy`. -> Expected: `PERMISSION_DENIED`.
8. **Audit Log Tampering**: Even Admin attempts `UPDATE` or `DELETE` on `/auditLogs/{id}`. -> Expected: `PERMISSION_DENIED`.
9. **Permanent Deletion of Issued Loan**: Staff attempts `DELETE /loanIssues/{id}`. -> Expected: `PERMISSION_DENIED`.
10. **Staff Changing Scale of Finance Without Permission**: Inactive/Pending user attempts `POST /scaleOfFinance/{id}`. -> Expected: `PERMISSION_DENIED`.
11. **Unverified Email Spoofing**: Request with `email: 'royalconsultancyservices2024@gmail.com'` and `email_verified: false`. -> Expected: `PERMISSION_DENIED`.
12. **Array Overflow / DoS**: Attempt `POST /loanApplications/{id}` with `guarantorIds` array of 25 elements (exceeds max 10). -> Expected: `PERMISSION_DENIED`.
