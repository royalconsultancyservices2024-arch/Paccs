-- PACCS KCC Loan Management System
-- Normalized PostgreSQL Reference Schema (21 Tables)
-- Suitable for on-premise PostgreSQL 15+ deployments (UTF-8 / Tamil Unicode ready)

SET client_encoding = 'UTF8';

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 0. Tamil Nadu Administrative Location Master Tables (State -> District -> Taluk -> Village)
CREATE TABLE IF NOT EXISTS districts (
  district_id VARCHAR(64) PRIMARY KEY,
  district_code VARCHAR(32) UNIQUE NOT NULL,
  district_name_en VARCHAR(120) NOT NULL,
  district_name_ta VARCHAR(180) NOT NULL,
  state_name VARCHAR(80) NOT NULL DEFAULT 'Tamil Nadu',
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS taluks (
  taluk_id VARCHAR(64) PRIMARY KEY,
  taluk_code VARCHAR(32) UNIQUE NOT NULL,
  district_id VARCHAR(64) NOT NULL REFERENCES districts(district_id) ON DELETE RESTRICT,
  taluk_name_en VARCHAR(120) NOT NULL,
  taluk_name_ta VARCHAR(180) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS villages (
  village_id VARCHAR(64) PRIMARY KEY,
  village_code VARCHAR(32) UNIQUE NOT NULL,
  district_id VARCHAR(64) NOT NULL REFERENCES districts(district_id) ON DELETE RESTRICT,
  taluk_id VARCHAR(64) NOT NULL REFERENCES taluks(taluk_id) ON DELETE RESTRICT,
  village_name_en VARCHAR(160) NOT NULL,
  village_name_ta VARCHAR(220) NOT NULL,
  pincode VARCHAR(10),
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS location_import_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data_source VARCHAR(200) NOT NULL,
  data_version VARCHAR(60) NOT NULL,
  import_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  imported_by VARCHAR(150) NOT NULL,
  imported_by_email VARCHAR(180),
  records_imported INT NOT NULL DEFAULT 0,
  records_updated INT NOT NULL DEFAULT 0,
  remarks TEXT
);

-- 1. Users & Role Permissions
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(80) UNIQUE NOT NULL,
  email VARCHAR(180) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name VARCHAR(150) NOT NULL,
  employee_code VARCHAR(40),
  role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'staff', 'pending')),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  can_approve_loans BOOLEAN NOT NULL DEFAULT FALSE,
  can_sanction_loans BOOLEAN NOT NULL DEFAULT FALSE,
  can_issue_loans BOOLEAN NOT NULL DEFAULT FALSE,
  can_manage_scale_of_finance BOOLEAN NOT NULL DEFAULT FALSE,
  can_export_data BOOLEAN NOT NULL DEFAULT TRUE,
  preferred_language VARCHAR(16) NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'ta', 'tanglish')),
  preferred_typing_mode VARCHAR(16) NOT NULL DEFAULT 'en' CHECK (preferred_typing_mode IN ('en', 'ta', 'tanglish')),
  preferred_name_display VARCHAR(16) NOT NULL DEFAULT 'both' CHECK (preferred_name_display IN ('ta', 'en', 'both')),
  preferred_report_language VARCHAR(16) NOT NULL DEFAULT 'bilingual' CHECK (preferred_report_language IN ('en', 'ta', 'bilingual')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Society Settings
CREATE TABLE IF NOT EXISTS society_settings (
  id VARCHAR(40) PRIMARY KEY DEFAULT 'main',
  society_name VARCHAR(200) NOT NULL,
  society_name_ta VARCHAR(240),
  society_code VARCHAR(60) NOT NULL,
  registration_number VARCHAR(80),
  district VARCHAR(100) NOT NULL,
  taluk VARCHAR(100),
  village VARCHAR(100),
  address TEXT,
  address_ta TEXT,
  dccb_branch_name VARCHAR(150),
  application_prefix VARCHAR(20) NOT NULL DEFAULT 'KCC-APP',
  sanction_prefix VARCHAR(20) NOT NULL DEFAULT 'KCC-SANC',
  loan_account_prefix VARCHAR(20) NOT NULL DEFAULT 'KCC-LN',
  issue_prefix VARCHAR(20) NOT NULL DEFAULT 'KCC-ISS',
  additional_expense_percent NUMERIC(5,2) NOT NULL DEFAULT 10.00,
  margin_deduction_percent NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  max_kcc_cap_amount NUMERIC(14,2) NOT NULL DEFAULT 300000.00,
  default_loan_period_months INT NOT NULL DEFAULT 12,
  default_interest_rate NUMERIC(5,2) NOT NULL DEFAULT 7.00,
  default_language VARCHAR(16) NOT NULL DEFAULT 'en',
  default_typing_language VARCHAR(16) NOT NULL DEFAULT 'tanglish',
  default_name_display VARCHAR(16) NOT NULL DEFAULT 'both',
  default_report_language VARCHAR(16) NOT NULL DEFAULT 'bilingual',
  enable_tanglish BOOLEAN NOT NULL DEFAULT TRUE,
  enable_bilingual_dropdowns BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Crop Master
CREATE TABLE IF NOT EXISTS crops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crop_name VARCHAR(120) UNIQUE NOT NULL,
  crop_name_ta VARCHAR(180),
  crop_category VARCHAR(80) NOT NULL,
  default_duration_months INT NOT NULL DEFAULT 6,
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Season Master
CREATE TABLE IF NOT EXISTS seasons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  season_name VARCHAR(80) UNIQUE NOT NULL,
  season_name_ta VARCHAR(140),
  typical_months VARCHAR(100),
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Member Master
CREATE TABLE IF NOT EXISTS members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_number VARCHAR(60) UNIQUE NOT NULL,
  member_name VARCHAR(160),
  member_name_ta VARCHAR(200),
  father_or_husband_name VARCHAR(160),
  father_or_husband_name_ta VARCHAR(200),
  date_of_birth DATE,
  gender VARCHAR(20) NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
  mobile_number VARCHAR(20) NOT NULL,
  door_number VARCHAR(60),
  street_name VARCHAR(160),
  street_name_ta VARCHAR(220),
  post_office VARCHAR(120),
  post_office_ta VARCHAR(180),
  pin_code VARCHAR(10),
  address TEXT,
  address_ta TEXT,
  state_name VARCHAR(80) NOT NULL DEFAULT 'Tamil Nadu',
  district_id VARCHAR(64) REFERENCES districts(district_id),
  taluk_id VARCHAR(64) REFERENCES taluks(taluk_id),
  village_id VARCHAR(64) REFERENCES villages(village_id),
  village VARCHAR(100) NOT NULL,
  taluk VARCHAR(100) NOT NULL,
  district VARCHAR(100) NOT NULL,
  membership_date DATE NOT NULL,
  membership_status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (membership_status IN ('Active', 'Inactive')),
  aadhaar_number VARCHAR(20),
  dccb_account_number VARCHAR(40),
  pan_number VARCHAR(20),
  ration_card_number VARCHAR(40),
  remarks TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (COALESCE(NULLIF(TRIM(member_name), ''), NULLIF(TRIM(member_name_ta), '')) IS NOT NULL)
);

-- 6. Land Record Master (Separate row per Member + Survey Number + Subdivision Number)
CREATE TABLE IF NOT EXISTS land_records (
  land_record_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  survey_number VARCHAR(60) NOT NULL,
  subdivision_number VARCHAR(40) NOT NULL DEFAULT '',
  patta_number VARCHAR(60) NOT NULL,
  state_name VARCHAR(80) NOT NULL DEFAULT 'Tamil Nadu',
  district_id VARCHAR(64) REFERENCES districts(district_id),
  taluk_id VARCHAR(64) REFERENCES taluks(taluk_id),
  village_id VARCHAR(64) REFERENCES villages(village_id),
  village VARCHAR(100) NOT NULL,
  taluk VARCHAR(100) NOT NULL DEFAULT '',
  district VARCHAR(100) NOT NULL DEFAULT '',
  ownership_type VARCHAR(40) NOT NULL DEFAULT 'Self Owned' CHECK (ownership_type IN ('Self Owned', 'Joint Patta', 'Leased / Tenant', 'Ancestral', 'Owned', 'Joint', 'Leasehold', 'Inherited')),
  land_owner_name VARCHAR(160),
  land_extent NUMERIC(12,4) NOT NULL CHECK (land_extent > 0),
  extent_unit VARCHAR(20) NOT NULL CHECK (extent_unit IN ('Acre', 'Hectare', 'Cent')),
  cultivable_area NUMERIC(12,4) NOT NULL CHECK (cultivable_area >= 0 AND cultivable_area <= land_extent),
  irrigation_type VARCHAR(60),
  soil_type VARCHAR(60),
  land_classification VARCHAR(80),
  land_record_reference_number VARCHAR(80),
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  remarks TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Allow same survey_number across different subdivisions and different members;
-- prevent active duplicates only for identical Member + Survey + Subdivision + Location.
CREATE UNIQUE INDEX IF NOT EXISTS uq_land_member_survey_subdiv_loc
  ON land_records (
    member_id,
    LOWER(TRIM(survey_number)),
    LOWER(TRIM(COALESCE(subdivision_number, ''))),
    LOWER(TRIM(village)),
    LOWER(TRIM(COALESCE(taluk, ''))),
    LOWER(TRIM(COALESCE(district, '')))
  )
  WHERE status = 'Active';

-- 7. Cultivation Records (Linked to Member + specific Survey/Subdivision Land Record)
CREATE TABLE IF NOT EXISTS cultivation_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  land_record_id UUID NOT NULL REFERENCES land_records(land_record_id) ON DELETE RESTRICT,
  survey_number VARCHAR(60) NOT NULL,
  subdivision_number VARCHAR(40) NOT NULL DEFAULT '',
  patta_number VARCHAR(60),
  state_name VARCHAR(80) NOT NULL DEFAULT 'Tamil Nadu',
  district_id VARCHAR(64) REFERENCES districts(district_id),
  taluk_id VARCHAR(64) REFERENCES taluks(taluk_id),
  village_id VARCHAR(64) REFERENCES villages(village_id),
  village VARCHAR(100),
  taluk VARCHAR(100),
  district VARCHAR(100),
  crop VARCHAR(120) NOT NULL,
  crop_category VARCHAR(80) NOT NULL,
  season VARCHAR(60) NOT NULL,
  financial_year VARCHAR(20) NOT NULL,
  cultivated_area NUMERIC(12,4) NOT NULL CHECK (cultivated_area > 0),
  area_unit VARCHAR(20) NOT NULL CHECK (area_unit IN ('Acre', 'Hectare', 'Cent')),
  irrigation_type VARCHAR(60) NOT NULL,
  cultivation_date DATE NOT NULL,
  area_override_reason TEXT,
  area_override_by UUID REFERENCES users(id),
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  remarks TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Scale of Finance Master
CREATE TABLE IF NOT EXISTS scale_of_finance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  crop VARCHAR(120) NOT NULL,
  crop_category VARCHAR(80) NOT NULL,
  season VARCHAR(60) NOT NULL,
  financial_year VARCHAR(20) NOT NULL,
  district VARCHAR(100) NOT NULL,
  paccs_society VARCHAR(160),
  unit_of_area VARCHAR(20) NOT NULL CHECK (unit_of_area IN ('Acre', 'Hectare', 'Cent')),
  approved_amount_per_unit NUMERIC(12,2) NOT NULL CHECK (approved_amount_per_unit > 0),
  effective_from_date DATE NOT NULL,
  effective_to_date DATE NOT NULL,
  approval_reference VARCHAR(120) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  remarks TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Guarantor (Pinaiyatharar) Master
CREATE TABLE IF NOT EXISTS guarantors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guarantor_code VARCHAR(60) UNIQUE NOT NULL,
  guarantor_name VARCHAR(160),
  guarantor_name_ta VARCHAR(200),
  father_or_husband_name VARCHAR(160),
  father_or_husband_name_ta VARCHAR(200),
  is_member BOOLEAN NOT NULL DEFAULT FALSE,
  member_id UUID REFERENCES members(id) ON DELETE SET NULL,
  mobile_number VARCHAR(20) NOT NULL,
  door_number VARCHAR(60),
  street_name VARCHAR(160),
  street_name_ta VARCHAR(220),
  post_office VARCHAR(120),
  post_office_ta VARCHAR(180),
  pin_code VARCHAR(10),
  address TEXT,
  address_ta TEXT,
  state_name VARCHAR(80) NOT NULL DEFAULT 'Tamil Nadu',
  district_id VARCHAR(64) REFERENCES districts(district_id),
  taluk_id VARCHAR(64) REFERENCES taluks(taluk_id),
  village_id VARCHAR(64) REFERENCES villages(village_id),
  village VARCHAR(100) NOT NULL,
  taluk VARCHAR(100),
  district VARCHAR(100),
  aadhaar_number VARCHAR(20),
  relationship_with_applicant VARCHAR(80),
  status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  remarks TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (COALESCE(NULLIF(TRIM(guarantor_name), ''), NULLIF(TRIM(guarantor_name_ta), '')) IS NOT NULL)
);

-- 10. KCC Loan Applications
CREATE TABLE IF NOT EXISTS loan_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_number VARCHAR(60) UNIQUE NOT NULL,
  application_date DATE NOT NULL,
  financial_year VARCHAR(20) NOT NULL,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  applicant_state_name VARCHAR(80) DEFAULT 'Tamil Nadu',
  applicant_district_id VARCHAR(64),
  applicant_taluk_id VARCHAR(64),
  applicant_village_id VARCHAR(64),
  applicant_district VARCHAR(100),
  applicant_taluk VARCHAR(100),
  applicant_village VARCHAR(100),
  crop VARCHAR(120) NOT NULL,
  season VARCHAR(60) NOT NULL,
  scale_of_finance_id UUID REFERENCES scale_of_finance(id),
  applied_amount NUMERIC(14,2) NOT NULL CHECK (applied_amount >= 0),
  calculated_base_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  additional_expense_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  margin_deduction_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  eligible_loan_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  calculation_breakdown JSONB NOT NULL DEFAULT '{}'::JSONB,
  status VARCHAR(30) NOT NULL CHECK (status IN ('Draft', 'Submitted', 'Under Verification', 'Approved', 'Sanctioned', 'Issued', 'Rejected', 'Cancelled')),
  rejection_reason TEXT,
  remarks TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Loan Application Land Details (Unlimited Normalized Survey/Cultivation Line Items)
CREATE TABLE IF NOT EXISTS loan_application_land_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id UUID NOT NULL REFERENCES loan_applications(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  land_record_id UUID NOT NULL REFERENCES land_records(land_record_id) ON DELETE RESTRICT,
  cultivation_record_id UUID REFERENCES cultivation_records(id) ON DELETE SET NULL,
  survey_number VARCHAR(60) NOT NULL,
  subdivision_number VARCHAR(40) NOT NULL DEFAULT '',
  patta_number VARCHAR(60) NOT NULL,
  state_name VARCHAR(80) DEFAULT 'Tamil Nadu',
  district_id VARCHAR(64),
  taluk_id VARCHAR(64),
  village_id VARCHAR(64),
  village VARCHAR(100) NOT NULL,
  taluk VARCHAR(100),
  district VARCHAR(100),
  total_land_extent NUMERIC(12,4) NOT NULL DEFAULT 0,
  extent_unit VARCHAR(20) NOT NULL CHECK (extent_unit IN ('Acre', 'Hectare', 'Cent')),
  cultivable_area NUMERIC(12,4) NOT NULL DEFAULT 0,
  crop VARCHAR(120),
  season VARCHAR(60),
  cultivated_area NUMERIC(12,4) NOT NULL DEFAULT 0,
  eligible_area NUMERIC(12,4) NOT NULL,
  area_unit VARCHAR(20) NOT NULL CHECK (area_unit IN ('Acre', 'Hectare', 'Cent')),
  converted_area_in_sof_unit NUMERIC(12,4) NOT NULL,
  scale_of_finance_id UUID REFERENCES scale_of_finance(id),
  scale_amount_per_unit NUMERIC(12,2) NOT NULL,
  line_eligible_amount NUMERIC(14,2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_app_land_cult_line
  ON loan_application_land_details (
    loan_application_id,
    land_record_id,
    COALESCE(cultivation_record_id, '00000000-0000-0000-0000-000000000000'::UUID)
  );

-- 12. Loan Application Guarantors (Normalized Junction)
CREATE TABLE IF NOT EXISTS loan_application_guarantors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id UUID NOT NULL REFERENCES loan_applications(id) ON DELETE CASCADE,
  guarantor_id UUID NOT NULL REFERENCES guarantors(id) ON DELETE RESTRICT,
  UNIQUE (loan_application_id, guarantor_id)
);

-- 13. Loan Sanctions
CREATE TABLE IF NOT EXISTS loan_sanctions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id UUID UNIQUE NOT NULL REFERENCES loan_applications(id) ON DELETE RESTRICT,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  sanction_order_number VARCHAR(60) UNIQUE NOT NULL,
  loan_account_number VARCHAR(60) UNIQUE NOT NULL,
  sanction_date DATE NOT NULL,
  sanctioned_amount NUMERIC(14,2) NOT NULL CHECK (sanctioned_amount > 0),
  interest_rate NUMERIC(5,2),
  loan_period_months INT NOT NULL DEFAULT 12,
  renewal_due_date DATE NOT NULL,
  sanctioned_by_name VARCHAR(150) NOT NULL,
  sanctioned_by_uid UUID REFERENCES users(id),
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Loan Issues (Disbursements)
CREATE TABLE IF NOT EXISTS loan_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id UUID UNIQUE NOT NULL REFERENCES loan_applications(id) ON DELETE RESTRICT,
  loan_sanction_id UUID NOT NULL REFERENCES loan_sanctions(id) ON DELETE RESTRICT,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  issue_reference_number VARCHAR(60) UNIQUE NOT NULL,
  issue_date DATE NOT NULL,
  issued_amount NUMERIC(14,2) NOT NULL CHECK (issued_amount > 0),
  disbursement_mode VARCHAR(40) NOT NULL CHECK (disbursement_mode IN ('DCCB Account Transfer', 'NEFT / RTGS', 'Cheque', 'Cash Voucher', 'Kind / Input Credit')),
  bank_reference_number VARCHAR(80),
  issued_by_name VARCHAR(150) NOT NULL,
  issued_by_uid UUID REFERENCES users(id),
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Loan Renewals (Immutable History)
CREATE TABLE IF NOT EXISTS loan_renewals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id UUID NOT NULL REFERENCES loan_applications(id) ON DELETE RESTRICT,
  loan_sanction_id UUID NOT NULL REFERENCES loan_sanctions(id) ON DELETE RESTRICT,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  previous_due_date DATE NOT NULL,
  new_due_date DATE NOT NULL,
  renewal_date DATE NOT NULL,
  revised_sanctioned_amount NUMERIC(14,2) NOT NULL CHECK (revised_sanctioned_amount > 0),
  renewed_by_name VARCHAR(150) NOT NULL,
  renewed_by_uid UUID REFERENCES users(id),
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Operational Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_uid UUID REFERENCES users(id),
  actor_name VARCHAR(150) NOT NULL,
  actor_email VARCHAR(180) NOT NULL,
  actor_role VARCHAR(40),
  action VARCHAR(80) NOT NULL,
  operation_type VARCHAR(30),
  module VARCHAR(80) NOT NULL,
  collection_name VARCHAR(80),
  record_id VARCHAR(128) NOT NULL,
  record_label VARCHAR(200),
  changed_fields TEXT[],
  changes_summary TEXT,
  severity VARCHAR(20) NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'sensitive', 'critical')),
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. KCC Loan Application Supporting Documents
CREATE TABLE IF NOT EXISTS loan_application_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id UUID NOT NULL REFERENCES loan_applications(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES members(id) ON DELETE RESTRICT,
  document_category VARCHAR(80) NOT NULL,
  file_name VARCHAR(200) NOT NULL,
  mime_type VARCHAR(80) NOT NULL,
  file_size_bytes INT NOT NULL CHECK (file_size_bytes > 0),
  storage_uri TEXT NOT NULL,
  remarks TEXT,
  uploaded_by_uid UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_taluks_district ON taluks(district_id, status);
CREATE INDEX IF NOT EXISTS idx_villages_taluk ON villages(taluk_id, status);
CREATE INDEX IF NOT EXISTS idx_villages_district ON villages(district_id, status);
CREATE INDEX IF NOT EXISTS idx_members_number ON members(member_number);
CREATE INDEX IF NOT EXISTS idx_members_location ON members(district_id, taluk_id, village_id);
CREATE INDEX IF NOT EXISTS idx_land_member ON land_records(member_id);
CREATE INDEX IF NOT EXISTS idx_land_location ON land_records(district_id, taluk_id, village_id);
CREATE INDEX IF NOT EXISTS idx_land_survey_subdiv_patta ON land_records(survey_number, subdivision_number, patta_number);
CREATE INDEX IF NOT EXISTS idx_cultivation_member_fy ON cultivation_records(member_id, financial_year);
CREATE INDEX IF NOT EXISTS idx_cultivation_land ON cultivation_records(land_record_id);
CREATE INDEX IF NOT EXISTS idx_sof_lookup ON scale_of_finance(crop, season, financial_year, status);
CREATE INDEX IF NOT EXISTS idx_loan_apps_member_status ON loan_applications(member_id, status, financial_year);
CREATE INDEX IF NOT EXISTS idx_loan_app_land_app ON loan_application_land_details(loan_application_id);
CREATE INDEX IF NOT EXISTS idx_loan_app_land_survey ON loan_application_land_details(survey_number, subdivision_number, patta_number);
CREATE INDEX IF NOT EXISTS idx_loan_docs_app ON loan_application_documents(loan_application_id);
CREATE INDEX IF NOT EXISTS idx_loan_sanctions_due ON loan_sanctions(renewal_due_date);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs(created_at DESC);
