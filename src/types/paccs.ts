export type AreaUnit = 'Acre' | 'Hectare' | 'Cent';
export type UserRole = 'admin' | 'staff' | 'pending';
export type AccountStatus = 'active' | 'inactive';
export type LocationStatus = 'Active' | 'Inactive';
export type AppLanguage = 'en' | 'ta' | 'tanglish';
export type TypingLanguageMode = 'en' | 'ta' | 'tanglish';
export type NameDisplayPreference = 'ta' | 'en' | 'both';
export type ReportLanguageMode = 'en' | 'ta' | 'bilingual';

export interface LanguageSettings {
  defaultLanguage: AppLanguage;
  defaultTypingLanguage: TypingLanguageMode;
  defaultNameDisplayFormat: NameDisplayPreference;
  defaultReportLanguage: ReportLanguageMode;
  enableTanglish: boolean;
  enableBilingualDropdowns: boolean;
}

export interface LocationDistrict {
  id: string;
  districtCode: string;
  census2011Code?: string;
  districtNameEn: string;
  districtNameTa: string;
  stateName: string;
  status: LocationStatus;
}

export interface LocationTaluk {
  id: string;
  talukCode: string;
  census2011Code?: string;
  districtId: string;
  talukNameEn: string;
  talukNameTa: string;
  status: LocationStatus;
}

export interface LocationVillage {
  id: string;
  villageCode: string;
  census2011Code?: string;
  districtId: string;
  talukId: string;
  villageNameEn: string;
  villageNameTa: string;
  pincode?: string;
  status: LocationStatus;
}

export interface LocationImportHistory {
  id: string;
  dataSource: string;
  dataVersion: string;
  importDate: string;
  importedBy: string;
  importedByEmail?: string;
  recordsImported: number;
  recordsUpdated: number;
  remarks?: string;
}

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  employeeCode?: string;
  role: UserRole;
  status: AccountStatus;
  canApproveLoans?: boolean;
  canSanctionLoans?: boolean;
  canIssueLoans?: boolean;
  canManageScaleOfFinance?: boolean;
  canExportData?: boolean;
  preferredLanguage?: AppLanguage;
  preferredTypingMode?: TypingLanguageMode;
  preferredNameDisplay?: NameDisplayPreference;
  preferredReportLanguage?: ReportLanguageMode;
  inviteId?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName: string;
  employeeCode?: string;
  role: 'admin' | 'staff';
  status: AccountStatus;
  canApproveLoans: boolean;
  canSanctionLoans: boolean;
  canIssueLoans: boolean;
  canManageScaleOfFinance: boolean;
  canExportData: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface CalculationRuleComponent {
  id: string;
  label: string;
  type: 'addition' | 'deduction';
  mode: 'percentage' | 'fixed';
  value: number;
  active: boolean;
  description?: string;
}

export interface SocietyCalculationRules {
  formulaName: string;
  allowManualOverride: boolean;
  maxLoanCapPerApplication: number;
  components: CalculationRuleComponent[];
}

export interface SocietySettings {
  id: string;
  societyName: string;
  societyNameTa?: string;
  societyCode: string;
  registrationNo?: string;
  address?: string;
  addressTa?: string;
  stateName?: string;
  taluk?: string;
  talukTa?: string;
  district?: string;
  districtTa?: string;
  districtId?: string;
  talukId?: string;
  dccbBranch?: string;
  loanAccountPrefix: string;
  sanctionOrderPrefix: string;
  nextLoanSequence: number;
  defaultLoanPeriodMonths?: number;
  calculationRules?: SocietyCalculationRules;
  languageSettings?: LanguageSettings;
  updatedAt: string;
  updatedBy?: string;
}

export interface CropMaster {
  id: string;
  cropCode: string;
  cropName: string;
  cropNameTa?: string;
  cropCategory: string;
  defaultUnit: AreaUnit;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface SeasonMaster {
  id: string;
  seasonCode: string;
  seasonName: string;
  seasonNameTa?: string;
  startMonth?: string;
  endMonth?: string;
  status: 'Active' | 'Inactive';
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface Member {
  id: string;
  memberNumber: string;
  memberName: string;
  memberNameTa?: string;
  fatherOrHusbandName: string;
  fatherOrHusbandNameTa?: string;
  dob?: string;
  gender?: 'Male' | 'Female' | 'Other';
  mobileNumber: string;
  doorNumber?: string;
  streetName?: string;
  streetNameTa?: string;
  postOffice?: string;
  postOfficeTa?: string;
  pinCode?: string;
  address?: string;
  addressTa?: string;
  stateName?: string;
  villageId?: string;
  talukId?: string;
  districtId?: string;
  villageNameTa?: string;
  talukNameTa?: string;
  districtNameTa?: string;
  village: string;
  taluk: string;
  district: string;
  membershipDate: string;
  membershipStatus: 'Active' | 'Inactive' | 'Suspended';
  aadhaarNumber?: string;
  dccbAccountNumber?: string;
  panNumber?: string;
  rationCardNumber?: string;
  remarks?: string;
  isDemoData?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface LandRecord {
  id: string;
  memberId: string;
  memberNumber: string;
  memberName: string;
  memberNameTa?: string;
  surveyNumber: string;
  subdivisionNumber?: string;
  pattaNumber: string;
  stateName?: string;
  villageId?: string;
  talukId?: string;
  districtId?: string;
  villageNameTa?: string;
  talukNameTa?: string;
  districtNameTa?: string;
  village: string;
  taluk?: string;
  district?: string;
  ownershipType?: 'Self Owned' | 'Joint Patta' | 'Leased / Tenant' | 'Ancestral';
  landOwnerName?: string;
  landOwnerNameTa?: string;
  totalLandExtent: number;
  extentUnit: AreaUnit;
  totalExtentAcres?: number;
  cultivableArea: number;
  cultivableAreaAcres?: number;
  irrigationType?: string;
  soilType?: string;
  landClassification?: string;
  referenceNumber?: string;
  remarks?: string;
  status: 'Active' | 'Inactive';
  isDemoData?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface CultivationRecord {
  id: string;
  memberId: string;
  memberNumber?: string;
  memberName?: string;
  memberNameTa?: string;
  landRecordId: string;
  surveyNumber?: string;
  subdivisionNumber?: string;
  pattaNumber?: string;
  stateName?: string;
  villageId?: string;
  talukId?: string;
  districtId?: string;
  villageNameTa?: string;
  talukNameTa?: string;
  districtNameTa?: string;
  village?: string;
  taluk?: string;
  district?: string;
  cropName: string;
  cropNameTa?: string;
  cropCategory?: string;
  seasonName: string;
  seasonNameTa?: string;
  financialYear: string;
  cultivatedArea: number;
  areaUnit: AreaUnit;
  cultivatedAreaAcres?: number;
  irrigationType?: string;
  cultivationDate: string;
  overrideApproved?: boolean;
  overrideReason?: string;
  remarks?: string;
  status: 'Active' | 'Inactive';
  isDemoData?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface ScaleOfFinance {
  id: string;
  cropName: string;
  cropNameTa?: string;
  cropCategory?: string;
  seasonName: string;
  seasonNameTa?: string;
  financialYear: string;
  district: string;
  districtNameTa?: string;
  paccsName?: string;
  unitOfArea: AreaUnit;
  amountPerUnit: number;
  effectiveFrom: string;
  effectiveTo: string;
  approvalReference?: string;
  remarks?: string;
  status: 'Active' | 'Inactive';
  isDemoData?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface Guarantor {
  id: string;
  guarantorNumber: string;
  guarantorName: string;
  guarantorNameTa?: string;
  fatherOrHusbandName: string;
  fatherOrHusbandNameTa?: string;
  dob?: string;
  gender?: 'Male' | 'Female' | 'Other';
  mobileNumber: string;
  doorNumber?: string;
  streetName?: string;
  streetNameTa?: string;
  postOffice?: string;
  postOfficeTa?: string;
  pinCode?: string;
  address?: string;
  addressTa?: string;
  stateName?: string;
  villageId?: string;
  talukId?: string;
  districtId?: string;
  villageNameTa?: string;
  talukNameTa?: string;
  districtNameTa?: string;
  village?: string;
  taluk?: string;
  district?: string;
  aadhaarNumber?: string;
  dccbAccountNumber?: string;
  panNumber?: string;
  rationCardNumber?: string;
  relationshipWithBorrower?: string;
  isMember?: boolean;
  linkedMemberId?: string;
  linkedMemberNumber?: string;
  guarantorStatus: 'Active' | 'Inactive';
  remarks?: string;
  isDemoData?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface LoanApplicationLandItem {
  landRecordId: string;
  cultivationId?: string;
  surveyNumber: string;
  subdivisionNumber?: string;
  pattaNumber: string;
  stateName?: string;
  villageId?: string;
  talukId?: string;
  districtId?: string;
  villageNameTa?: string;
  talukNameTa?: string;
  districtNameTa?: string;
  village: string;
  taluk?: string;
  district?: string;
  totalLandExtent?: number;
  extentUnit?: AreaUnit;
  cultivableArea?: number;
  cropName?: string;
  cropNameTa?: string;
  seasonName?: string;
  seasonNameTa?: string;
  cultivatedArea?: number;
  eligibleArea: number;
  areaUnit: AreaUnit;
  convertedAreaInSofUnit: number;
  scaleOfFinanceId?: string;
  scaleOfFinanceUnit?: AreaUnit;
  scaleOfFinanceRate?: number;
  lineEligibleAmount?: number;
}

export interface LoanApplicationLandDetail extends LoanApplicationLandItem {
  id: string;
  applicationId: string;
  applicationNumber?: string;
  memberId: string;
  memberNumber?: string;
  memberName?: string;
  memberNameTa?: string;
  financialYear?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LoanGuarantorSummary {
  guarantorId: string;
  guarantorNumber: string;
  guarantorName: string;
  guarantorNameTa?: string;
  mobileNumber: string;
  relationship?: string;
  isMember?: boolean;
}

export interface LoanCalculationBreakdown {
  formulaLabel: string;
  sofUnit: AreaUnit;
  sofRatePerUnit: number;
  totalEligibleAreaInSofUnit: number;
  baseAmount: number;
  adjustments: {
    label: string;
    type: 'addition' | 'deduction';
    mode: 'percentage' | 'fixed';
    inputValue: number;
    computedAmount: number;
  }[];
  grossCalculatedAmount: number;
  appliedCap?: number;
  finalEligibleAmount: number;
  calculatedAt: string;
  calculatedBy: string;
}

export type LoanApplicationStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Verification'
  | 'Approved'
  | 'Rejected'
  | 'Sanctioned'
  | 'Issued'
  | 'Cancelled';

export interface LoanApplication {
  id: string;
  applicationNumber: string;
  applicationDate: string;
  memberId: string;
  memberNumber: string;
  memberName: string;
  memberNameTa?: string;
  applicantStateName?: string;
  applicantDistrictId?: string;
  applicantTalukId?: string;
  applicantVillageId?: string;
  applicantDistrict?: string;
  applicantTaluk?: string;
  applicantVillage?: string;
  applicantDistrictTa?: string;
  applicantTalukTa?: string;
  applicantVillageTa?: string;
  applicantAddress?: string;
  applicantAddressTa?: string;
  applicantPinCode?: string;
  financialYear: string;
  seasonName: string;
  seasonNameTa?: string;
  cropName: string;
  cropNameTa?: string;
  landDetails?: LoanApplicationLandItem[];
  guarantorIds?: string[];
  guarantorSummaries?: LoanGuarantorSummary[];
  totalEligibleArea?: number;
  areaUnit?: AreaUnit;
  scaleOfFinanceId?: string;
  scaleOfFinanceRate?: number;
  calculationBreakdown?: LoanCalculationBreakdown;
  calculatedEligibleAmount: number;
  requestedLoanAmount: number;
  loanPurpose?: string;
  remarks?: string;
  status: LoanApplicationStatus;
  rejectionReason?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  approvedAmount?: number;
  sanctionedAmount?: number;
  approvalDate?: string;
  sanctionDate?: string;
  approvingOfficer?: string;
  sanctionOrderNumber?: string;
  loanAccountNumber?: string;
  loanPeriodMonths?: number;
  renewalDate?: string;
  interestRate?: number;
  isDemoData?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
  updatedBy?: string;
}

export interface LoanSanction {
  id: string;
  applicationId: string;
  applicationNumber: string;
  memberId: string;
  memberNumber?: string;
  memberName?: string;
  memberNameTa?: string;
  financialYear?: string;
  seasonName?: string;
  seasonNameTa?: string;
  cropName?: string;
  cropNameTa?: string;
  recommendedAmount?: number;
  approvedAmount?: number;
  sanctionedAmount: number;
  approvalDate?: string;
  sanctionDate: string;
  approvingOfficer?: string;
  sanctionOrderNumber: string;
  loanAccountNumber: string;
  loanPeriodMonths?: number;
  renewalDate?: string;
  interestRate?: number;
  remarks?: string;
  status: 'Sanctioned' | 'Issued' | 'Cancelled';
  isDemoData?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface LoanIssue {
  id: string;
  sanctionId: string;
  applicationId: string;
  applicationNumber?: string;
  loanAccountNumber: string;
  memberId: string;
  memberNumber?: string;
  memberName?: string;
  memberNameTa?: string;
  sanctionedAmount: number;
  issuedAmount: number;
  issueDate: string;
  renewalDate?: string;
  dccbAccountNumber?: string;
  paymentMode: 'DCCB Account Transfer' | 'NEFT / RTGS' | 'Cheque' | 'Cash Voucher';
  transactionReference?: string;
  financialYear?: string;
  seasonName?: string;
  seasonNameTa?: string;
  cropName?: string;
  cropNameTa?: string;
  loanStatus: 'Active' | 'Renewed' | 'Closed' | 'Cancelled';
  remarks?: string;
  isDemoData?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface LoanRenewal {
  id: string;
  issueId: string;
  sanctionId?: string;
  applicationId?: string;
  loanAccountNumber: string;
  memberId: string;
  memberNumber?: string;
  memberName?: string;
  memberNameTa?: string;
  financialYear: string;
  previousRenewalDate?: string;
  newRenewalDate: string;
  renewalApplicationDate: string;
  renewalApprovalDate?: string;
  renewedAmount: number;
  status: 'Applied' | 'Approved' | 'Cancelled';
  approvingOfficer?: string;
  remarks?: string;
  createdAt: string;
  createdBy?: string;
}

export type AuditOperationType =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'STATUS_CHANGE'
  | 'APPROVAL'
  | 'SETTINGS_UPDATE'
  | 'BULK_IMPORT'
  | 'ACCESS';

export type AuditSeverity = 'info' | 'sensitive' | 'critical';

export interface AuditLog {
  id: string;
  action: string;
  operationType?: AuditOperationType;
  module: string;
  collectionName?: string;
  recordId: string;
  recordLabel?: string;
  details?: string;
  changedFields?: string[];
  changesSummary?: string;
  severity?: AuditSeverity;
  performedByUid: string;
  performedByEmail: string;
  performedByName?: string;
  performedByRole?: string;
  createdAt: string;
}

export interface BackupHistory {
  id: string;
  fileName: string;
  backupType: 'Export' | 'Restore';
  totalRecords: number;
  createdAt: string;
  createdBy: string;
  createdByEmail?: string;
}

export type LoanDocumentCategory =
  | 'Land Record (Patta / Chitta)'
  | 'ID Proof (Aadhaar / PAN / Voter ID)'
  | 'Signed KCC Application Form'
  | 'Cultivation / Adangal Proof'
  | 'Guarantor Identity / Consent'
  | 'DCCB Bank Passbook'
  | 'Other Supporting Document';

export interface LoanApplicationDocument {
  id: string;
  applicationId: string;
  applicationNumber?: string;
  memberId: string;
  memberNumber?: string;
  memberName?: string;
  memberNameTa?: string;
  documentCategory: LoanDocumentCategory;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  fileSizeBytes: number;
  remarks?: string;
  uploadedByUid: string;
  uploadedByName?: string;
  createdAt: string;
  updatedAt: string;
}
