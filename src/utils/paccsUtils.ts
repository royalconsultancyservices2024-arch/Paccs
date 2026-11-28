import {
  AreaUnit,
  LoanCalculationBreakdown,
  SocietyCalculationRules,
} from '../types/paccs';

const ACRES_PER_UNIT: Record<AreaUnit, number> = {
  Acre: 1,
  Hectare: 2.47105,
  Cent: 0.01,
};

export function toAcres(value: number, unit: AreaUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Number((value * ACRES_PER_UNIT[unit]).toFixed(4));
}

export function convertArea(value: number, fromUnit: AreaUnit, toUnit: AreaUnit): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  if (fromUnit === toUnit) return Number(value.toFixed(4));
  const acres = toAcres(value, fromUnit);
  return Number((acres / ACRES_PER_UNIT[toUnit]).toFixed(4));
}

export function formatINR(amount: number | undefined | null): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatNumber(val: number | undefined | null, decimals = 2): string {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function maskSensitiveValue(value: string | undefined, visibleTail = 4): string {
  if (!value) return '—';
  const cleaned = value.trim();
  if (cleaned.length <= visibleTail) return cleaned;
  const maskedLen = cleaned.length - visibleTail;
  const maskedPart = 'X'.repeat(maskedLen);
  const combined = `${maskedPart}${cleaned.slice(-visibleTail)}`;
  if (cleaned.length === 12 && /^\d+$/.test(cleaned)) {
    return `${combined.slice(0, 4)}-${combined.slice(4, 8)}-${combined.slice(8, 12)}`;
  }
  return combined;
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function getCurrentFinancialYear(date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  if (month >= 4) {
    return `${year}-${String((year + 1) % 100).padStart(2, '0')}`;
  }
  return `${year - 1}-${String(year % 100).padStart(2, '0')}`;
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const d = isoDate ? new Date(isoDate) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function isRenewalDue(renewalDate: string | undefined, withinDays = 30): boolean {
  if (!renewalDate) return false;
  const target = new Date(renewalDate);
  if (Number.isNaN(target.getTime())) return false;
  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() + withinDays);
  return target <= cutoff;
}

export function calculateKccEligibleLoan(params: {
  totalEligibleAreaInSofUnit: number;
  sofUnit: AreaUnit;
  sofRatePerUnit: number;
  rules?: SocietyCalculationRules;
  calculatedBy: string;
}): LoanCalculationBreakdown {
  const { totalEligibleAreaInSofUnit, sofUnit, sofRatePerUnit, rules, calculatedBy } = params;
  const baseAmount = Math.round(totalEligibleAreaInSofUnit * sofRatePerUnit);
  let runningTotal = baseAmount;
  const adjustments: LoanCalculationBreakdown['adjustments'] = [];

  if (rules?.components?.length) {
    for (const comp of rules.components) {
      if (!comp.active) continue;
      const computed =
        comp.mode === 'percentage'
          ? Math.round((baseAmount * comp.value) / 100)
          : Math.round(comp.value);
      if (comp.type === 'addition') {
        runningTotal += computed;
      } else {
        runningTotal = Math.max(0, runningTotal - computed);
      }
      adjustments.push({
        label: comp.label,
        type: comp.type,
        mode: comp.mode,
        inputValue: comp.value,
        computedAmount: computed,
      });
    }
  }

  const grossCalculatedAmount = Math.max(0, runningTotal);
  const cap = rules?.maxLoanCapPerApplication && rules.maxLoanCapPerApplication > 0
    ? rules.maxLoanCapPerApplication
    : undefined;
  const finalEligibleAmount = cap ? Math.min(grossCalculatedAmount, cap) : grossCalculatedAmount;

  return {
    formulaLabel: rules?.formulaName || 'Eligible Cultivated Area × Approved Scale of Finance',
    sofUnit,
    sofRatePerUnit,
    totalEligibleAreaInSofUnit: Number(totalEligibleAreaInSofUnit.toFixed(4)),
    baseAmount,
    adjustments,
    grossCalculatedAmount,
    appliedCap: cap,
    finalEligibleAmount,
    calculatedAt: new Date().toISOString(),
    calculatedBy,
  };
}

export function formatDateDisplay(iso: string | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatSurveySubdivision(
  surveyNumber?: string,
  subdivisionNumber?: string
): string {
  const sf = (surveyNumber || '').trim();
  const sub = (subdivisionNumber || '').trim();
  if (!sf) return '—';
  if (!sub) return sf;
  if (sf.toLowerCase().endsWith(`/${sub.toLowerCase()}`)) return sf;
  return `${sf} / ${sub}`;
}

export function normalizeTextKey(val?: string): string {
  return (val || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export interface LandDuplicateCheckInput {
  memberId: string;
  surveyNumber: string;
  subdivisionNumber?: string;
  village: string;
  taluk?: string;
  district?: string;
  status?: 'Active' | 'Inactive';
}

export function buildLandCompositeKey(input: LandDuplicateCheckInput): string {
  return [
    normalizeTextKey(input.memberId),
    normalizeTextKey(input.surveyNumber),
    normalizeTextKey(input.subdivisionNumber),
    normalizeTextKey(input.village),
    normalizeTextKey(input.taluk),
    normalizeTextKey(input.district),
  ].join('||');
}

export interface MemberLandSummaryStats {
  totalSurveyRecords: number;
  totalDistinctSurveyNumbers: number;
  totalExtentAcres: number;
  totalExtentHectares: number;
  totalExtentCents: number;
  totalCultivableAcres: number;
  totalCultivableHectares: number;
  totalCultivableCents: number;
}

export function computeMemberLandSummary(
  records: {
    surveyNumber: string;
    totalLandExtent: number;
    extentUnit: AreaUnit;
    totalExtentAcres?: number;
    cultivableArea: number;
    cultivableAreaAcres?: number;
    status?: string;
  }[]
): MemberLandSummaryStats {
  const active = records.filter((r) => (r.status || 'Active') === 'Active');
  const totalExtentAcres = Number(
    active
      .reduce(
        (acc, l) =>
          acc + (l.totalExtentAcres ?? toAcres(Number(l.totalLandExtent || 0), l.extentUnit)),
        0
      )
      .toFixed(4)
  );
  const totalCultivableAcres = Number(
    active
      .reduce(
        (acc, l) =>
          acc + (l.cultivableAreaAcres ?? toAcres(Number(l.cultivableArea || 0), l.extentUnit)),
        0
      )
      .toFixed(4)
  );
  const distinctSurveys = new Set(
    active.map((r) => normalizeTextKey(r.surveyNumber)).filter(Boolean)
  );

  return {
    totalSurveyRecords: active.length,
    totalDistinctSurveyNumbers: distinctSurveys.size,
    totalExtentAcres,
    totalExtentHectares: convertArea(totalExtentAcres, 'Acre', 'Hectare'),
    totalExtentCents: convertArea(totalExtentAcres, 'Acre', 'Cent'),
    totalCultivableAcres,
    totalCultivableHectares: convertArea(totalCultivableAcres, 'Acre', 'Hectare'),
    totalCultivableCents: convertArea(totalCultivableAcres, 'Acre', 'Cent'),
  };
}

export function calculateKccEligibleLoanFromLines(params: {
  baseAmountSum: number;
  totalEligibleAreaInSofUnit: number;
  sofUnit: AreaUnit;
  effectiveSofRatePerUnit: number;
  rules?: SocietyCalculationRules;
  calculatedBy: string;
}): LoanCalculationBreakdown {
  const {
    baseAmountSum,
    totalEligibleAreaInSofUnit,
    sofUnit,
    effectiveSofRatePerUnit,
    rules,
    calculatedBy,
  } = params;
  const baseAmount = Math.round(baseAmountSum);
  let runningTotal = baseAmount;
  const adjustments: LoanCalculationBreakdown['adjustments'] = [];

  if (rules?.components?.length) {
    for (const comp of rules.components) {
      if (!comp.active) continue;
      const computed =
        comp.mode === 'percentage'
          ? Math.round((baseAmount * comp.value) / 100)
          : Math.round(comp.value);
      if (comp.type === 'addition') {
        runningTotal += computed;
      } else {
        runningTotal = Math.max(0, runningTotal - computed);
      }
      adjustments.push({
        label: comp.label,
        type: comp.type,
        mode: comp.mode,
        inputValue: comp.value,
        computedAmount: computed,
      });
    }
  }

  const grossCalculatedAmount = Math.max(0, runningTotal);
  const cap =
    rules?.maxLoanCapPerApplication && rules.maxLoanCapPerApplication > 0
      ? rules.maxLoanCapPerApplication
      : undefined;
  const finalEligibleAmount = cap ? Math.min(grossCalculatedAmount, cap) : grossCalculatedAmount;

  return {
    formulaLabel:
      rules?.formulaName || 'Sum of (Survey Eligible Area × Applicable Scale of Finance)',
    sofUnit,
    sofRatePerUnit: Math.round(effectiveSofRatePerUnit),
    totalEligibleAreaInSofUnit: Number(totalEligibleAreaInSofUnit.toFixed(4)),
    baseAmount,
    adjustments,
    grossCalculatedAmount,
    appliedCap: cap,
    finalEligibleAmount,
    calculatedAt: new Date().toISOString(),
    calculatedBy,
  };
}

export function resolveApplicationLandItems<
  T extends {
    id: string;
    landDetails?: import('../types/paccs').LoanApplicationLandItem[];
  },
  D extends import('../types/paccs').LoanApplicationLandDetail
>(app: T, allNormalizedDetails: D[]): import('../types/paccs').LoanApplicationLandItem[] {
  const normalized = allNormalizedDetails.filter((d) => d.applicationId === app.id);
  if (normalized.length > 0) return normalized;
  return app.landDetails || [];
}

