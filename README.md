# PACCS KCC Loan Management Web Application

A production-ready web application for **Primary Agricultural Cooperative Credit Societies (PACS / PACCS)** to manage agricultural members, land holdings, seasonal crop cultivation, configurable Scale of Finance rates, guarantors (Pinaiyatharar), KCC loan applications, loan sanctions, loan issues, renewals, audit logs, and exportable registers.

## Key Modules Implemented

1. **Authentication & Role-Based Access (`Users`, `StaffInvites`)**
   - Google Sign-In via Firebase Authentication with automatic bootstrap Administrator provisioning and pre-authorized Staff Operator invites.
   - Granular staff permissions (`canApproveLoans`, `canSanctionLoans`, `canIssueLoans`, `canManageScaleOfFinance`, `canExportData`) enforced in both UI and Firestore Security Rules.
   - Operational **Audit Logs** recording creates, updates, deletions, sanctions, issues, overrides, and exports.

2. **Executive Dashboard**
   - Live KPI cards for Total Members, Active Members, Land Records, Cultivation Records, KCC Applications, Pending Applications, Approved Loans, Loans Issued, Total Issued Amount, Renewal Due Loans, and Rejected Applications.
   - Interactive filters by **Financial Year**, **Crop**, **Season**, and **Loan Status**, plus Recharts visualizations and a Renewal Due watchlist.

3. **Member Master**
   - Complete 18-field member registry with unique Member Number enforcement, active/inactive status, and masking of sensitive identifiers (Aadhaar Number, PAN Number, DCCB Bank Account Number) with explicit reveal logging. No Aadhaar OTP verification is included.
   - Member 360° drawer showing linked Land Records, Cultivation Records, Loan History, and Guarantor commitments.

4. **Land Record Master**
   - Multiple land parcels per member across Survey, Subdivision, and Patta numbers.
   - Automatic unit conversions between **Acre**, **Hectare**, and **Cent** (`1 Hectare = 2.47105 Acres`, `1 Acre = 100 Cents`) distinguishing total land extent vs. eligible cultivable area.

5. **Cultivation Records**
   - Tracks seasonal crop cultivation (**Kuruvai**, **Samba**, **Thaladi**, **Navarai**, **Other**) by financial year.
   - Validates cultivated area against eligible land cultivable area, requiring an authorized override with a documented reason when exceeded.

6. **Scale of Finance Master**
   - Configurable official Scale of Finance rates by Crop, Season, Financial Year, District, and Area Unit.
   - Supports **Excel / CSV bulk import**, template download, historical Financial Year tracking, and strict separation from hardcoded assumptions.

7. **Guarantor (Pinaiyatharar) Master**
   - Supports both member-linked and non-member guarantors, multiple guarantors per loan, multiple loans per guarantor, and live exposure/commitment summaries.

8. **KCC Loan Lifecycle**
   - **Loan Applications**: Auto-loads Member, Land, Cultivation, and Scale of Finance records; computes configurable KCC loan eligibility breakdown (Crop Finance + Additional % + Margin Deduction + Society Cap) and saves the full calculation snapshot for auditability.
   - **Approval & Sanction**: Supports Approve, Sanction, and Reject (with mandatory reason), auto-generated configurable Sanction Order Numbers and Loan Account Numbers, Loan Period / Renewal Due Date, and printable Sanction Orders.
   - **Loan Issue**: Restricted strictly to Sanctioned applications; prevents duplicate disbursement for the same application; generates printable Issue Receipts.
   - **Loan Renewal**: Tracks due/overdue renewals and maintains immutable renewal history records.

9. **Reports & Exports**
   - Member, Land, Cultivation, Scale of Finance, Guarantor, and KCC Loan Registers.
   - Multi-sheet/structured **Excel (`.xlsx`)**, **PDF (`.pdf`)** with society header, filter summary, column totals, page numbers, and signature blocks, plus Print views.

10. **Settings, Backup & Restore**
    - Configurable Society Profile, Document Numbering Prefixes, KCC Calculation Rules, Crop Master, and Season Master.
    - Full JSON database export and restore with backup history tracking.

---

## Live Cloud Backend vs. On-Premise PostgreSQL Reference

- **Live Runtime Database**: Uses provisioned **Firebase Firestore** (`firebase-applet-config.json`) with deployed hardened security rules (`firestore.rules`) so all modules persist real data immediately across browsers and sessions.
- **PostgreSQL Reference DDL**: For societies deploying on an on-premise PostgreSQL server, the normalized relational DDL for all 16 core tables is included at `scripts/postgres_schema.sql`.

### Manual PostgreSQL Backup & Restore Commands (On-Premise Reference)
```bash
# Backup database to compressed custom dump
pg_dump -h localhost -U postgres -d paccs_kcc -F c -f paccs_kcc_backup.dump

# Restore database from dump
pg_restore -h localhost -U postgres -d paccs_kcc --clean --if-exists paccs_kcc_backup.dump
```

---

## Running on Windows Desktop

1. Install **Node.js 20 LTS** or newer from `https://nodejs.org/`.
2. Double-click `scripts\start.bat` (or run from Command Prompt):
   ```cmd
   scripts\start.bat
   ```
   This installs dependencies if needed, builds the production bundle, and starts the server on `http://localhost:3000`.
3. Open **Google Chrome** or **Microsoft Edge** and navigate to `http://localhost:3000`.
4. To stop the server cleanly, run `scripts\stop.bat`.

---

## Demonstration Data Disclaimer

Any initial records loaded via the **Load Demonstration Data** action (or initial admin bootstrap) are strictly labeled as demonstration sample records (`isDemoData: true`). Scale of Finance values included in sample data are illustrative only and **do not represent official government, NABARD, or DCCB approved rates**. Administrators should import or enter official district/society Scale of Finance schedules before production use.
