import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Edit2,
  Printer,
  Send,
  CheckCircle2,
  Eye,
  X,
  Ban,
  Paperclip,
  Trash2,
  Layers,
} from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import {
  AreaUnit,
  LandRecord,
  LoanApplication,
  LoanApplicationLandItem,
  LoanGuarantorSummary,
  ScaleOfFinance,
} from '../types/paccs';
import {
  batchDeleteRecords,
  batchWriteRecords,
  saveRecord,
} from '../services/paccsService';
import {
  calculateKccEligibleLoanFromLines,
  convertArea,
  formatDateDisplay,
  formatINR,
  formatNumber,
  formatSurveySubdivision,
  generateSafeId,
  getCurrentFinancialYear,
  resolveApplicationLandItems,
} from '../utils/paccsUtils';
import { DataTablePagination } from '../components/DataTablePagination';
import { StatusText } from '../components/StatusText';
import { PrintDocPayload, PrintDocumentModal } from '../components/PrintDocumentModal';
import {
  LoanDocumentsModal,
  LoanDocumentsSection,
} from '../components/LoanDocumentsSection';
import {
  PreparedScannedDocument,
  uploadApplicationDocument,
} from '../services/loanDocumentService';
import {
  TamilNaduAddressFields,
  TamilNaduAddressValue,
} from '../components/TamilNaduAddressFields';
import {
  formatAdministrativeAddressEn,
  formatAdministrativeAddressTa,
} from '../services/locationService';

const EMPTY_APPLICANT_LOC: TamilNaduAddressValue = {
  stateName: 'Tamil Nadu',
  districtId: '',
  district: '',
  districtNameTa: '',
  talukId: '',
  taluk: '',
  talukNameTa: '',
  villageId: '',
  village: '',
  villageNameTa: '',
  pinCode: '',
  address: '',
};

interface DraftSelectedLandRow {
  rowKey: string;
  landRecordId: string;
  cultivationId: string;
  cropName: string;
  seasonName: string;
  cultivatedArea: string;
  areaUnit: AreaUnit;
}

function findMatchingScaleOfFinance(
  allSof: ScaleOfFinance[],
  cropName: string,
  seasonName: string,
  financialYear: string,
  memberDistrict?: string
): ScaleOfFinance | null {
  const active = allSof.filter((s) => s.status === 'Active');
  return (
    active.find(
      (s) =>
        s.cropName === cropName &&
        s.seasonName === seasonName &&
        s.financialYear === financialYear &&
        (!memberDistrict || s.district.toLowerCase() === memberDistrict.toLowerCase())
    ) ||
    active.find(
      (s) =>
        s.cropName === cropName &&
        s.seasonName === seasonName &&
        s.financialYear === financialYear
    ) ||
    active.find((s) => s.cropName === cropName && s.financialYear === financialYear) ||
    null
  );
}

export function LoanApplicationsPage() {
  const {
    members,
    landRecords,
    cultivationRecords,
    scaleOfFinance,
    guarantors,
    loanApplications,
    loanApplicationLandDetails,
    loanApplicationDocuments,
    crops,
    seasons,
    society,
  } = useData();
  const { profile } = useAuth();
  const { notify } = useToast();
  const [searchParams] = useSearchParams();

  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LoanApplication | null>(null);
  const [saving, setSaving] = useState(false);

  // Form states
  const [applicationNumber, setApplicationNumber] = useState('');
  const [applicationDate, setApplicationDate] = useState(new Date().toISOString().slice(0, 10));
  const [memberId, setMemberId] = useState('');
  const [financialYear, setFinancialYear] = useState(getCurrentFinancialYear());
  const [seasonName, setSeasonName] = useState('Samba');
  const [cropName, setCropName] = useState('Paddy');

  // Dynamic multi-survey selection rows
  const [selectedLandRows, setSelectedLandRows] = useState<DraftSelectedLandRow[]>([]);
  const [pickerSelection, setPickerSelection] = useState('');

  const [selectedGuarantorIds, setSelectedGuarantorIds] = useState<string[]>([]);
  const [requestedLoanAmount, setRequestedLoanAmount] = useState<number>(0);
  const [loanPurpose, setLoanPurpose] = useState('Seasonal Agricultural Crop Cultivation');
  const [remarks, setRemarks] = useState('');
  const [applicantLoc, setApplicantLoc] = useState<TamilNaduAddressValue>(EMPTY_APPLICANT_LOC);

  const [viewingApp, setViewingApp] = useState<LoanApplication | null>(null);
  const [viewAddrLang, setViewAddrLang] = useState<'en' | 'ta'>('en');
  const [docsModalApp, setDocsModalApp] = useState<LoanApplication | null>(null);
  const [pendingDocs, setPendingDocs] = useState<PreparedScannedDocument[]>([]);
  const [printPayload, setPrintPayload] = useState<PrintDocPayload | null>(null);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q) setSearchTerm(q);
  }, [searchParams]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return loanApplications.filter((a) => {
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (!q) return true;
      const items = resolveApplicationLandItems(a, loanApplicationLandDetails);
      const matchesLand = items.some((li) => {
        const sfCombined = formatSurveySubdivision(li.surveyNumber, li.subdivisionNumber).toLowerCase();
        return (
          (li.surveyNumber || '').toLowerCase().includes(q) ||
          (li.subdivisionNumber || '').toLowerCase().includes(q) ||
          sfCombined.includes(q) ||
          (li.pattaNumber || '').toLowerCase().includes(q)
        );
      });
      return (
        a.applicationNumber.toLowerCase().includes(q) ||
        a.memberNumber.toLowerCase().includes(q) ||
        a.memberName.toLowerCase().includes(q) ||
        a.cropName.toLowerCase().includes(q) ||
        (a.loanAccountNumber || '').toLowerCase().includes(q) ||
        matchesLand
      );
    });
  }, [loanApplications, loanApplicationLandDetails, searchTerm, statusFilter]);

  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const selectedMember = useMemo(
    () => members.find((m) => m.id === memberId) || null,
    [members, memberId]
  );

  const memberLands = useMemo(
    () => landRecords.filter((l) => l.memberId === memberId && l.status === 'Active'),
    [landRecords, memberId]
  );

  const memberCultivations = useMemo(
    () =>
      cultivationRecords.filter(
        (c) => c.memberId === memberId && c.status === 'Active'
      ),
    [cultivationRecords, memberId]
  );

  const primaryMatchedSof = useMemo(
    () =>
      findMatchingScaleOfFinance(
        scaleOfFinance,
        cropName,
        seasonName,
        financialYear,
        applicantLoc.district || selectedMember?.district
      ),
    [scaleOfFinance, cropName, seasonName, financialYear, applicantLoc.district, selectedMember]
  );

  // Build selectable options for the "Add Land" dropdown:
  // Any cultivation record for the member (prioritized by FY), plus any member land not covered by that option.
  const pickerOptions = useMemo(() => {
    const options: {
      value: string;
      land: LandRecord;
      cultivationId: string;
      cropName: string;
      seasonName: string;
      cultivatedArea: number;
      areaUnit: AreaUnit;
      label: string;
      alreadyAdded: boolean;
    }[] = [];

    memberLands.forEach((l) => {
      const cultsForLand = memberCultivations.filter(
        (c) => c.landRecordId === l.id && c.financialYear === financialYear
      );
      if (cultsForLand.length > 0) {
        cultsForLand.forEach((c) => {
          const val = `${l.id}::${c.id}`;
          const alreadyAdded = selectedLandRows.some(
            (r) => r.landRecordId === l.id && r.cultivationId === c.id
          );
          options.push({
            value: val,
            land: l,
            cultivationId: c.id,
            cropName: c.cropName,
            seasonName: c.seasonName,
            cultivatedArea: c.cultivatedArea,
            areaUnit: c.areaUnit,
            alreadyAdded,
            label: `SF ${formatSurveySubdivision(l.surveyNumber, l.subdivisionNumber)} · Patta ${l.pattaNumber} · ${c.cropName} (${c.seasonName}, ${c.cultivatedArea} ${c.areaUnit})`,
          });
        });
      } else {
        const val = `${l.id}::`;
        const alreadyAdded = selectedLandRows.some((r) => r.landRecordId === l.id);
        options.push({
          value: val,
          land: l,
          cultivationId: '',
          cropName,
          seasonName,
          cultivatedArea: l.cultivableArea,
          areaUnit: l.extentUnit,
          alreadyAdded,
          label: `SF ${formatSurveySubdivision(l.surveyNumber, l.subdivisionNumber)} · Patta ${l.pattaNumber} · ${l.village} (Cultivable ${l.cultivableArea} ${l.extentUnit})`,
        });
      }
    });

    return options;
  }, [memberLands, memberCultivations, financialYear, cropName, seasonName, selectedLandRows]);

  const computedLineItems = useMemo(() => {
    const fallbackUnit: AreaUnit = primaryMatchedSof?.unitOfArea || 'Acre';

    return selectedLandRows.map((row) => {
      const land =
        memberLands.find((l) => l.id === row.landRecordId) ||
        landRecords.find((l) => l.id === row.landRecordId);
      const rowSof = findMatchingScaleOfFinance(
        scaleOfFinance,
        row.cropName,
        row.seasonName,
        financialYear,
        land?.district || applicantLoc.district || selectedMember?.district
      );
      const targetUnit: AreaUnit = rowSof?.unitOfArea || fallbackUnit;
      const areaVal = Math.max(0, Number(row.cultivatedArea || 0));
      const converted = convertArea(areaVal, row.areaUnit, targetUnit);
      const sofRate = rowSof?.amountPerUnit || 0;
      const lineEligibleAmount = Math.round(converted * sofRate);

      const item: LoanApplicationLandItem = {
        landRecordId: row.landRecordId,
        cultivationId: row.cultivationId || '',
        surveyNumber: land?.surveyNumber || '',
        subdivisionNumber: land?.subdivisionNumber || '',
        pattaNumber: land?.pattaNumber || '',
        stateName: land?.stateName || 'Tamil Nadu',
        districtId: land?.districtId || applicantLoc.districtId || '',
        talukId: land?.talukId || applicantLoc.talukId || '',
        villageId: land?.villageId || applicantLoc.villageId || '',
        districtNameTa: land?.districtNameTa || applicantLoc.districtNameTa || '',
        talukNameTa: land?.talukNameTa || applicantLoc.talukNameTa || '',
        villageNameTa: land?.villageNameTa || applicantLoc.villageNameTa || '',
        village: land?.village || '',
        taluk: land?.taluk || applicantLoc.taluk || '',
        district: land?.district || applicantLoc.district || '',
        totalLandExtent: land?.totalLandExtent ?? 0,
        extentUnit: land?.extentUnit || row.areaUnit,
        cultivableArea: land?.cultivableArea ?? 0,
        cropName: row.cropName,
        seasonName: row.seasonName,
        cultivatedArea: areaVal,
        eligibleArea: areaVal,
        areaUnit: row.areaUnit,
        convertedAreaInSofUnit: converted,
        scaleOfFinanceId: rowSof?.id || '',
        ...(rowSof?.unitOfArea ? { scaleOfFinanceUnit: rowSof.unitOfArea } : {}),
        scaleOfFinanceRate: sofRate,
        lineEligibleAmount,
      };

      return {
        row,
        land,
        rowSof,
        item,
      };
    });
  }, [
    selectedLandRows,
    memberLands,
    landRecords,
    scaleOfFinance,
    financialYear,
    selectedMember,
    primaryMatchedSof,
  ]);

  const landCalculationItems: LoanApplicationLandItem[] = useMemo(
    () => computedLineItems.map((x) => x.item),
    [computedLineItems]
  );

  const calculationBreakdown = useMemo(() => {
    const sofUnit: AreaUnit = primaryMatchedSof?.unitOfArea || 'Acre';
    const totalInSofUnit = landCalculationItems.reduce(
      (acc, item) => acc + convertArea(item.eligibleArea, item.areaUnit, sofUnit),
      0
    );
    const baseAmountSum = landCalculationItems.reduce(
      (acc, item) => acc + (item.lineEligibleAmount || 0),
      0
    );
    const effectiveRate =
      totalInSofUnit > 0
        ? baseAmountSum / totalInSofUnit
        : primaryMatchedSof?.amountPerUnit || 0;

    return calculateKccEligibleLoanFromLines({
      baseAmountSum,
      totalEligibleAreaInSofUnit: totalInSofUnit,
      sofUnit,
      effectiveSofRatePerUnit: effectiveRate,
      rules: society?.calculationRules,
      calculatedBy: profile?.displayName || 'System',
    });
  }, [landCalculationItems, primaryMatchedSof, society, profile]);

  const openAdd = () => {
    setEditing(null);
    const seq = String(loanApplications.length + 1).padStart(3, '0');
    setApplicationNumber(`KCC-APP-${new Date().getFullYear()}-${seq}`);
    setApplicationDate(new Date().toISOString().slice(0, 10));
    setMemberId('');
    setFinancialYear(getCurrentFinancialYear());
    setSeasonName(seasons[0]?.seasonName || 'Samba');
    setCropName(crops[0]?.cropName || 'Paddy');
    setSelectedLandRows([]);
    setPickerSelection('');
    setSelectedGuarantorIds([]);
    setRequestedLoanAmount(0);
    setLoanPurpose('Seasonal Agricultural Crop Cultivation');
    setRemarks('');
    setApplicantLoc(EMPTY_APPLICANT_LOC);
    setPendingDocs([]);
    setFormOpen(true);
  };

  const openEditDraft = (a: LoanApplication) => {
    setEditing(a);
    setApplicationNumber(a.applicationNumber);
    setApplicationDate(a.applicationDate);
    setMemberId(a.memberId);
    setFinancialYear(a.financialYear);
    setSeasonName(a.seasonName);
    setCropName(a.cropName);
    const m = members.find((x) => x.id === a.memberId);
    setApplicantLoc({
      stateName: a.applicantStateName || m?.stateName || 'Tamil Nadu',
      districtId: a.applicantDistrictId || m?.districtId || '',
      district: a.applicantDistrict || m?.district || '',
      districtNameTa: a.applicantDistrictTa || m?.districtNameTa || '',
      talukId: a.applicantTalukId || m?.talukId || '',
      taluk: a.applicantTaluk || m?.taluk || '',
      talukNameTa: a.applicantTalukTa || m?.talukNameTa || '',
      villageId: a.applicantVillageId || m?.villageId || '',
      village: a.applicantVillage || m?.village || '',
      villageNameTa: a.applicantVillageTa || m?.villageNameTa || '',
      pinCode: a.applicantPinCode || m?.pinCode || '',
      address: a.applicantAddress || m?.address || '',
    });

    const existingItems = resolveApplicationLandItems(a, loanApplicationLandDetails);
    setSelectedLandRows(
      existingItems.map((li) => ({
        rowKey: generateSafeId('lrow'),
        landRecordId: li.landRecordId,
        cultivationId: li.cultivationId || '',
        cropName: li.cropName || a.cropName,
        seasonName: li.seasonName || a.seasonName,
        cultivatedArea: String(li.cultivatedArea ?? li.eligibleArea ?? 0),
        areaUnit: li.areaUnit || 'Acre',
      }))
    );
    setPickerSelection('');
    setSelectedGuarantorIds(a.guarantorIds || []);
    setRequestedLoanAmount(a.requestedLoanAmount);
    setLoanPurpose(a.loanPurpose || '');
    setRemarks(a.remarks || '');
    setPendingDocs([]);
    setFormOpen(true);
  };

  const handleAddLand = () => {
    if (!memberId) {
      notify('Please select a Member first.', 'error');
      return;
    }
    const candidate = pickerOptions.find((o) => o.value === pickerSelection) ||
      pickerOptions.find((o) => !o.alreadyAdded);

    if (!candidate) {
      notify('All available survey records for this member are already added.', 'info');
      return;
    }

    const isDuplicate = selectedLandRows.some((r) =>
      candidate.cultivationId
        ? r.landRecordId === candidate.land.id && r.cultivationId === candidate.cultivationId
        : r.landRecordId === candidate.land.id
    );
    if (isDuplicate) {
      notify('This survey / cultivation record has already been added to the application.', 'error');
      return;
    }

    setSelectedLandRows((prev) => [
      ...prev,
      {
        rowKey: generateSafeId('lrow'),
        landRecordId: candidate.land.id,
        cultivationId: candidate.cultivationId,
        cropName: candidate.cropName,
        seasonName: candidate.seasonName,
        cultivatedArea: String(candidate.cultivatedArea),
        areaUnit: candidate.areaUnit,
      },
    ]);
    setPickerSelection('');
  };

  const handleAddAllMemberLands = () => {
    const toAdd = pickerOptions.filter((o) => !o.alreadyAdded);
    if (toAdd.length === 0) {
      notify('All available survey records for this member are already added.', 'info');
      return;
    }
    setSelectedLandRows((prev) => [
      ...prev,
      ...toAdd.map((opt) => ({
        rowKey: generateSafeId('lrow'),
        landRecordId: opt.land.id,
        cultivationId: opt.cultivationId,
        cropName: opt.cropName,
        seasonName: opt.seasonName,
        cultivatedArea: String(opt.cultivatedArea),
        areaUnit: opt.areaUnit,
      })),
    ]);
    setPickerSelection('');
  };

  const updateSelectedLandRow = (rowKey: string, patch: Partial<DraftSelectedLandRow>) => {
    setSelectedLandRows((prev) =>
      prev.map((r) => (r.rowKey === rowKey ? { ...r, ...patch } : r))
    );
  };

  const removeSelectedLandRow = (rowKey: string) => {
    setSelectedLandRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const toggleGuarantor = (gid: string) => {
    setSelectedGuarantorIds((prev) =>
      prev.includes(gid) ? prev.filter((x) => x !== gid) : [...prev, gid]
    );
  };

  const handleSaveApplication = async (submitImmediately: boolean) => {
    if (!profile) return;
    if (!selectedMember) {
      notify('Please select a Member.', 'error');
      return;
    }
    if (!applicantLoc.district.trim() || !applicantLoc.taluk.trim() || !applicantLoc.village.trim()) {
      notify('Please select Applicant District, Taluk, and Village.', 'error');
      return;
    }
    if (selectedLandRows.length === 0) {
      notify('Please add at least one Survey / Land Record using the Add Land button.', 'error');
      return;
    }

    // Validate duplicate lines and row SoF/area
    const seenPairs = new Set<string>();
    for (let i = 0; i < computedLineItems.length; i += 1) {
      const entry = computedLineItems[i];
      const pairKey = `${entry.row.landRecordId}::${entry.row.cultivationId || ''}`;
      if (seenPairs.has(pairKey)) {
        notify('Duplicate land / cultivation entry found in application lines.', 'error');
        return;
      }
      seenPairs.add(pairKey);

      if (Number(entry.row.cultivatedArea || 0) <= 0) {
        notify(
          `Row #${i + 1} (SF ${formatSurveySubdivision(entry.item.surveyNumber, entry.item.subdivisionNumber)}): Cultivated area must be greater than zero.`,
          'error'
        );
        return;
      }
      if (!entry.rowSof) {
        notify(
          `No active Scale of Finance found for ${entry.row.cropName} · ${entry.row.seasonName} (${financialYear}) on SF ${formatSurveySubdivision(entry.item.surveyNumber, entry.item.subdivisionNumber)}.`,
          'error'
        );
        return;
      }
    }

    if (requestedLoanAmount <= 0) {
      notify('Requested loan amount must be greater than zero.', 'error');
      return;
    }
    if (submitImmediately && selectedGuarantorIds.length === 0) {
      notify('Please link at least one Guarantor (Pinaiyatharar) before submitting.', 'error');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const id = editing ? editing.id : generateSafeId('app');

      const guarantorSummaries: LoanGuarantorSummary[] = selectedGuarantorIds
        .map((gid) => {
          const g = guarantors.find((x) => x.id === gid);
          if (!g) return null;
          return {
            guarantorId: g.id,
            guarantorNumber: g.guarantorNumber,
            guarantorName: g.guarantorName,
            mobileNumber: g.mobileNumber,
            relationship: g.relationshipWithBorrower || '',
            isMember: Boolean(g.isMember),
          };
        })
        .filter(Boolean) as LoanGuarantorSummary[];

      const status = submitImmediately ? 'Submitted' : 'Draft';
      const fallbackSof = primaryMatchedSof || computedLineItems[0]?.rowSof;
      const payload = {
        applicationNumber: applicationNumber.trim(),
        applicationDate,
        memberId: selectedMember.id,
        memberNumber: selectedMember.memberNumber,
        memberName: selectedMember.memberName,
        applicantStateName: applicantLoc.stateName || 'Tamil Nadu',
        applicantDistrictId: applicantLoc.districtId || '',
        applicantTalukId: applicantLoc.talukId || '',
        applicantVillageId: applicantLoc.villageId || '',
        applicantDistrict: applicantLoc.district.trim(),
        applicantTaluk: applicantLoc.taluk.trim(),
        applicantVillage: applicantLoc.village.trim(),
        applicantDistrictTa: applicantLoc.districtNameTa || '',
        applicantTalukTa: applicantLoc.talukNameTa || '',
        applicantVillageTa: applicantLoc.villageNameTa || '',
        applicantAddress: (applicantLoc.address || selectedMember.address || '').trim(),
        applicantPinCode: (applicantLoc.pinCode || selectedMember.pinCode || '').trim(),
        financialYear,
        seasonName,
        cropName,
        landDetails: landCalculationItems.length <= 200 ? landCalculationItems : [],
        guarantorIds: selectedGuarantorIds,
        guarantorSummaries,
        totalEligibleArea: calculationBreakdown.totalEligibleAreaInSofUnit,
        areaUnit: calculationBreakdown.sofUnit,
        scaleOfFinanceId: fallbackSof?.id || '',
        scaleOfFinanceRate: calculationBreakdown.sofRatePerUnit,
        calculationBreakdown,
        calculatedEligibleAmount: calculationBreakdown.finalEligibleAmount,
        requestedLoanAmount: Number(requestedLoanAmount),
        loanPurpose,
        remarks,
        status,
        isDemoData: editing?.isDemoData ?? false,
        createdAt: editing ? editing.createdAt : now,
        updatedAt: now,
        createdBy: editing?.createdBy || profile.uid,
        updatedBy: profile.uid,
      };

      // 1. Save parent loanApplications doc FIRST (required by Firestore rules before writing loanApplicationLandDetails)
      await saveRecord('loanApplications', id, payload, !editing, {
        action: submitImmediately ? 'SUBMIT_KCC_APPLICATION' : editing ? 'UPDATE_KCC_DRAFT' : 'CREATE_KCC_DRAFT',
        recordLabel: `${payload.applicationNumber} (${selectedMember.memberName})`,
        details: `${landCalculationItems.length} survey parcel(s), Crop ${cropName}, Eligible ${formatINR(payload.calculatedEligibleAmount)}, Requested ${formatINR(payload.requestedLoanAmount)}, Status: ${status}`,
      });

      // 2. Replace normalized loanApplicationLandDetails lines cleanly (supports unlimited survey records)
      if (editing) {
        const stale = loanApplicationLandDetails.filter((d) => d.applicationId === id);
        if (stale.length > 0) {
          await batchDeleteRecords(
            stale.map((d) => ({ collectionName: 'loanApplicationLandDetails', id: d.id }))
          );
        }
      }

      const detailItems = landCalculationItems.map((li) => ({
        collectionName: 'loanApplicationLandDetails',
        id: generateSafeId('lapp_land'),
        data: {
          applicationId: id,
          applicationNumber: payload.applicationNumber,
          memberId: selectedMember.id,
          memberNumber: selectedMember.memberNumber,
          memberName: selectedMember.memberName,
          financialYear,
          ...li,
          createdAt: now,
          updatedAt: now,
        } as Record<string, unknown>,
      }));

      if (detailItems.length > 0) {
        await batchWriteRecords(detailItems, { skipAudit: true });
      }

      if (!editing && pendingDocs.length > 0) {
        for (const pDoc of pendingDocs) {
          await uploadApplicationDocument({
            application: {
              id,
              applicationNumber: payload.applicationNumber,
              memberId: payload.memberId,
              memberNumber: payload.memberNumber,
              memberName: payload.memberName,
            },
            prepared: pDoc,
            user: profile,
          });
        }
      }

      notify(`Application ${payload.applicationNumber} saved as ${status} (${landCalculationItems.length} survey parcels).`);
      setPendingDocs([]);
      setFormOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save application.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusTransition = async (app: LoanApplication, nextStatus: 'Submitted' | 'Under Verification' | 'Cancelled') => {
    if (!profile) return;
    try {
      const now = new Date().toISOString();
      const update: Record<string, unknown> = {
        status: nextStatus,
        updatedAt: now,
        updatedBy: profile.uid,
      };
      if (nextStatus === 'Under Verification') {
        update.verifiedBy = profile.displayName;
        update.verifiedAt = now;
      }
      await saveRecord('loanApplications', app.id, update, false, {
        recordLabel: app.applicationNumber,
        details: `Transitioned from ${app.status} to ${nextStatus}`,
      });
      notify(`Application ${app.applicationNumber} moved to ${nextStatus}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const viewingAppLandItems = useMemo(() => {
    if (!viewingApp) return [];
    return resolveApplicationLandItems(viewingApp, loanApplicationLandDetails);
  }, [viewingApp, loanApplicationLandDetails]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Search App No, Member, Crop, Survey No, Patta..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
          >
            <option value="All">All Statuses</option>
            {['Draft', 'Submitted', 'Under Verification', 'Approved', 'Sanctioned', 'Issued', 'Rejected', 'Cancelled'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New KCC Application
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Application No</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Member</th>
                <th className="px-4 py-3 font-semibold">Crop / Season / Surveys</th>
                <th className="px-4 py-3 font-semibold text-right">Eligible Amount</th>
                <th className="px-4 py-3 font-semibold text-right">Requested</th>
                <th className="px-4 py-3 font-semibold text-center">Docs</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((a) => {
                const docCount = loanApplicationDocuments.filter((d) => d.applicationId === a.id).length;
                const appLands = resolveApplicationLandItems(a, loanApplicationLandDetails);
                const surveyList = appLands
                  .map((li) => formatSurveySubdivision(li.surveyNumber, li.subdivisionNumber))
                  .join(', ');
                return (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-emerald-900">{a.applicationNumber}</td>
                  <td className="px-4 py-3">{formatDateDisplay(a.applicationDate)}</td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-900 block">{a.memberName}</span>
                    <span className="font-mono text-slate-500">{a.memberNumber}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-slate-800">{a.cropName}</span>
                    <span className="text-slate-500 block">{a.seasonName} · {a.financialYear}</span>
                    {appLands.length > 0 && (
                      <span className="text-[11px] font-mono text-emerald-800 block truncate max-w-[230px]" title={surveyList}>
                        {appLands.length} Survey{appLands.length === 1 ? '' : 's'}: {surveyList}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatINR(a.calculatedEligibleAmount)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-medium">{formatINR(a.requestedLoanAmount)}</td>
                  <td className="px-4 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => setDocsModalApp(a)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono font-medium text-slate-700 hover:text-emerald-900 hover:bg-slate-100 rounded"
                      title="Attach or View Scanned Documents"
                    >
                      <Paperclip className="w-3 h-3" />
                      {docCount}
                    </button>
                  </td>
                  <td className="px-4 py-3"><StatusText status={a.status} /></td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setViewingApp(a)}
                        className="p-1.5 text-slate-600 hover:text-emerald-900 rounded hover:bg-slate-100"
                        title="View Calculation & Details"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDocsModalApp(a)}
                        className="p-1.5 text-slate-600 hover:text-emerald-900 rounded hover:bg-slate-100"
                        title="Attach / Manage Documents"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                      </button>
                      {a.status === 'Draft' && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditDraft(a)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                            title="Edit Draft"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleStatusTransition(a, 'Submitted')}
                            className="p-1.5 text-emerald-800 hover:bg-emerald-50 rounded"
                            title="Submit Application"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {a.status === 'Submitted' && (
                        <button
                          type="button"
                          onClick={() => void handleStatusTransition(a, 'Under Verification')}
                          className="p-1.5 text-amber-700 hover:bg-amber-50 rounded"
                          title="Mark Under Verification"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {['Draft', 'Submitted'].includes(a.status) && (
                        <button
                          type="button"
                          onClick={() => void handleStatusTransition(a, 'Cancelled')}
                          className="p-1.5 text-red-700 hover:bg-red-50 rounded"
                          title="Cancel Application"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPrintPayload({
                            type: 'application',
                            application: a,
                            member: members.find((m) => m.id === a.memberId),
                          })
                        }
                        className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100"
                        title="Print Application"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
              })}
              {paged.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                    No KCC loan applications found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <DataTablePagination
          totalItems={filtered.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Application Form Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-6xl w-full shadow-xl my-4 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {editing ? `Edit KCC Draft — ${editing.applicationNumber}` : 'New KCC Loan Application'}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-6 overflow-y-auto flex-1 text-xs">
              {/* Basic Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Application Number *</label>
                  <input
                    type="text"
                    disabled={Boolean(editing)}
                    value={applicationNumber}
                    onChange={(e) => setApplicationNumber(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Application Date *</label>
                  <input
                    type="date"
                    value={applicationDate}
                    onChange={(e) => setApplicationDate(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Member *</label>
                  <select
                    disabled={Boolean(editing)}
                    value={memberId}
                    onChange={(e) => {
                      const nextMid = e.target.value;
                      setMemberId(nextMid);
                      setSelectedLandRows([]);
                      setPickerSelection('');
                      const m = members.find((x) => x.id === nextMid);
                      if (m) {
                        setApplicantLoc({
                          stateName: m.stateName || 'Tamil Nadu',
                          districtId: m.districtId || '',
                          district: m.district || '',
                          districtNameTa: m.districtNameTa || '',
                          talukId: m.talukId || '',
                          taluk: m.taluk || '',
                          talukNameTa: m.talukNameTa || '',
                          villageId: m.villageId || '',
                          village: m.village || '',
                          villageNameTa: m.villageNameTa || '',
                          pinCode: m.pinCode || '',
                          address: m.address || '',
                        });
                      } else {
                        setApplicantLoc(EMPTY_APPLICANT_LOC);
                      }
                    }}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white disabled:bg-slate-100"
                  >
                    <option value="">Select Member...</option>
                    {members.filter((m) => m.membershipStatus === 'Active').map((m) => (
                      <option key={m.id} value={m.id}>{m.memberNumber} — {m.memberName} ({m.village})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Financial Year *</label>
                  <input
                    type="text"
                    value={financialYear}
                    onChange={(e) => setFinancialYear(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Primary Season *</label>
                  <select
                    value={seasonName}
                    onChange={(e) => setSeasonName(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    {seasons.filter((s) => s.status === 'Active').map((s) => (
                      <option key={s.id} value={s.seasonName}>{s.seasonName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Primary Crop *</label>
                  <select
                    value={cropName}
                    onChange={(e) => setCropName(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white"
                  >
                    {crops.filter((c) => c.status === 'Active').map((c) => (
                      <option key={c.id} value={c.cropName}>{c.cropName}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Applicant Tamil Nadu Location Snapshot */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                <TamilNaduAddressFields
                  compact={true}
                  showPostalFields={false}
                  required={true}
                  title="Applicant Revenue Location (Tamil Nadu Snapshot preserved with Application)"
                  value={applicantLoc}
                  onChange={setApplicantLoc}
                />
              </div>

              {/* 1. Multi-Survey Land & Cultivation Selector with Add Land Button */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-semibold text-slate-900">
                    1. Select Member Survey Numbers &amp; Cultivation Parcels ({selectedLandRows.length} Added)
                  </h4>
                  {memberId && memberLands.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAddAllMemberLands}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Add All Available Surveys
                    </button>
                  )}
                </div>

                {!memberId ? (
                  <p className="text-slate-500 p-3 border border-slate-200 rounded-lg bg-slate-50">
                    Select a member above to load their registered survey numbers and cultivation records.
                  </p>
                ) : memberLands.length === 0 ? (
                  <p className="text-amber-800 p-3 border border-amber-200 rounded-lg bg-amber-50">
                    This member has no active land survey records. Register land under Land Records first.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {/* Add Land Picker Row */}
                    <div className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <select
                        value={pickerSelection}
                        onChange={(e) => setPickerSelection(e.target.value)}
                        className="flex-1 min-w-[260px] text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white"
                      >
                        <option value="">Select Member Survey / Cultivation Record to Add...</option>
                        {pickerOptions.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            disabled={opt.alreadyAdded}
                          >
                            {opt.alreadyAdded ? `[Already Added] ${opt.label}` : opt.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddLand}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Land
                      </button>
                    </div>

                    {/* Selected Survey Parcels Table (All 10 Required Fields) */}
                    <div className="border border-slate-200 rounded-lg overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="px-3 py-2.5 font-semibold">Survey No</th>
                            <th className="px-3 py-2.5 font-semibold">Subdiv</th>
                            <th className="px-3 py-2.5 font-semibold">Patta No</th>
                            <th className="px-3 py-2.5 font-semibold text-right">Total Extent</th>
                            <th className="px-3 py-2.5 font-semibold text-right">Eligible Cultivable</th>
                            <th className="px-3 py-2.5 font-semibold">Crop</th>
                            <th className="px-3 py-2.5 font-semibold">Season</th>
                            <th className="px-3 py-2.5 font-semibold">Cultivated Area</th>
                            <th className="px-3 py-2.5 font-semibold text-right">Scale of Finance</th>
                            <th className="px-3 py-2.5 font-semibold text-right">Eligible Amt</th>
                            <th className="px-3 py-2.5 font-semibold text-right">Remove</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {computedLineItems.map(({ row, land, rowSof, item }) => (
                            <tr key={row.rowKey} className="hover:bg-slate-50/70">
                              <td className="px-3 py-2 font-mono font-semibold text-slate-900">
                                {item.surveyNumber || '—'}
                              </td>
                              <td className="px-3 py-2 font-mono text-slate-700">
                                {item.subdivisionNumber || '—'}
                              </td>
                              <td className="px-3 py-2 font-mono text-slate-700">
                                {item.pattaNumber || '—'}
                              </td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                                {land ? `${land.totalLandExtent} ${land.extentUnit}` : `${item.totalLandExtent || 0} ${item.extentUnit || item.areaUnit}`}
                              </td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                                {land ? `${land.cultivableArea} ${land.extentUnit}` : `${item.cultivableArea || 0} ${item.extentUnit || item.areaUnit}`}
                              </td>
                              <td className="px-3 py-2">
                                <select
                                  value={row.cropName}
                                  onChange={(e) =>
                                    updateSelectedLandRow(row.rowKey, { cropName: e.target.value })
                                  }
                                  className="border border-slate-300 rounded px-2 py-1 bg-white text-xs min-w-[105px]"
                                >
                                  {crops
                                    .filter((c) => c.status === 'Active')
                                    .map((c) => (
                                      <option key={c.id} value={c.cropName}>
                                        {c.cropName}
                                      </option>
                                    ))}
                                </select>
                              </td>
                              <td className="px-3 py-2">
                                <select
                                  value={row.seasonName}
                                  onChange={(e) =>
                                    updateSelectedLandRow(row.rowKey, { seasonName: e.target.value })
                                  }
                                  className="border border-slate-300 rounded px-2 py-1 bg-white text-xs min-w-[95px]"
                                >
                                  {seasons
                                    .filter((s) => s.status === 'Active')
                                    .map((s) => (
                                      <option key={s.id} value={s.seasonName}>
                                        {s.seasonName}
                                      </option>
                                    ))}
                                </select>
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    value={row.cultivatedArea}
                                    onChange={(e) =>
                                      updateSelectedLandRow(row.rowKey, {
                                        cultivatedArea: e.target.value,
                                      })
                                    }
                                    className="w-20 border border-slate-300 rounded px-2 py-1 font-mono text-right bg-white"
                                  />
                                  <select
                                    value={row.areaUnit}
                                    onChange={(e) =>
                                      updateSelectedLandRow(row.rowKey, {
                                        areaUnit: e.target.value as AreaUnit,
                                      })
                                    }
                                    className="border border-slate-300 rounded px-1.5 py-1 bg-white text-xs"
                                  >
                                    <option value="Acre">Ac</option>
                                    <option value="Hectare">Ha</option>
                                    <option value="Cent">Ct</option>
                                  </select>
                                </div>
                              </td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                                {rowSof ? (
                                  <span className="text-slate-800">
                                    {formatINR(rowSof.amountPerUnit)} / {rowSof.unitOfArea}
                                  </span>
                                ) : (
                                  <span className="text-red-700 font-sans font-medium">
                                    No SoF Match
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-900 tabular-nums whitespace-nowrap">
                                {formatINR(item.lineEligibleAmount || 0)}
                              </td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => removeSelectedLandRow(row.rowKey)}
                                  className="p-1 text-red-600 hover:bg-red-50 rounded"
                                  title="Remove survey parcel"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                          {computedLineItems.length === 0 && (
                            <tr>
                              <td colSpan={11} className="px-4 py-6 text-center text-slate-500">
                                No survey numbers added yet. Choose a survey parcel above and click &ldquo;Add Land&rdquo;.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Automatic Scale of Finance & Calculation Breakdown */}
              <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-semibold text-slate-900">2. Automatic KCC Loan Calculation Breakdown</h4>
                  <span className="font-mono text-emerald-900 font-medium">
                    {landCalculationItems.length} Survey Record{landCalculationItems.length === 1 ? '' : 's'} Linked
                  </span>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1.5 tabular-nums">
                  <div className="flex justify-between text-slate-600">
                    <span>Formula:</span>
                    <span>{calculationBreakdown.formulaLabel}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Eligible Area ({calculationBreakdown.sofUnit} eq.):</span>
                    <strong className="font-mono">
                      {formatNumber(calculationBreakdown.totalEligibleAreaInSofUnit, 4)} {calculationBreakdown.sofUnit}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Sum of Survey Line Eligible Amounts:</span>
                    <strong className="font-mono">{formatINR(calculationBreakdown.baseAmount)}</strong>
                  </div>
                  {calculationBreakdown.adjustments.map((adj, idx) => (
                    <div key={idx} className="flex justify-between text-slate-600">
                      <span>
                        {adj.type === 'addition' ? '+' : '−'} {adj.label} ({adj.mode === 'percentage' ? `${adj.inputValue}%` : 'Fixed'})
                      </span>
                      <span className="font-mono">{formatINR(adj.computedAmount)}</span>
                    </div>
                  ))}
                  {calculationBreakdown.appliedCap && (
                    <div className="flex justify-between text-slate-500">
                      <span>Configured Application Limit Cap:</span>
                      <span className="font-mono">{formatINR(calculationBreakdown.appliedCap)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm">
                    <span className="font-semibold text-slate-900">Total Calculated Eligible Loan Amount:</span>
                    <strong className="font-mono text-emerald-900">{formatINR(calculationBreakdown.finalEligibleAmount)}</strong>
                  </div>
                </div>
              </div>

              {/* Guarantors Multi-Select */}
              <div className="space-y-2">
                <h4 className="font-semibold text-slate-900">3. Link Guarantors (Pinaiyatharar)</h4>
                <div className="border border-slate-200 rounded-lg max-h-40 overflow-y-auto divide-y divide-slate-100">
                  {guarantors.filter((g) => g.guarantorStatus === 'Active').map((g) => (
                    <label key={g.id} className="flex items-center justify-between p-2.5 hover:bg-slate-50 cursor-pointer">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedGuarantorIds.includes(g.id)}
                          onChange={() => toggleGuarantor(g.id)}
                        />
                        <span className="font-mono text-emerald-900">{g.guarantorNumber}</span>
                        <span className="font-medium text-slate-900">{g.guarantorName}</span>
                        <span className="text-slate-500">· {g.mobileNumber} {g.isMember ? '(Member)' : '(Non-Member)'}</span>
                      </div>
                    </label>
                  ))}
                  {guarantors.length === 0 && (
                    <p className="p-3 text-slate-500">No active guarantors available. Add guarantors in Guarantor Master first.</p>
                  )}
                </div>
              </div>

              {/* Requested Amount & Purpose */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Requested Loan Amount (INR) *
                    <button
                      type="button"
                      onClick={() => setRequestedLoanAmount(calculationBreakdown.finalEligibleAmount)}
                      className="ml-2 text-emerald-800 hover:underline font-normal"
                    >
                      Use Eligible ({formatINR(calculationBreakdown.finalEligibleAmount)})
                    </button>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={requestedLoanAmount || ''}
                    onChange={(e) => setRequestedLoanAmount(Number(e.target.value))}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Loan Purpose</label>
                  <input
                    type="text"
                    value={loanPurpose}
                    onChange={(e) => setLoanPurpose(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Remarks</label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
                  />
                </div>
              </div>

              {/* 4. Scanned Supporting Documents */}
              <div className="border-t border-slate-200 pt-4">
                <LoanDocumentsSection
                  application={editing}
                  pendingDocs={pendingDocs}
                  onAddPendingDoc={(d) => setPendingDocs((prev) => [...prev, d])}
                  onRemovePendingDoc={(idx) =>
                    setPendingDocs((prev) => prev.filter((_, i) => i !== idx))
                  }
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveApplication(false)}
                className="px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveApplication(true)}
                className="px-5 py-2 text-sm font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
              >
                {saving ? 'Submitting...' : 'Submit Application'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Application Detail & Calculation Audit Modal */}
      {viewingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-5xl w-full shadow-xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {viewingApp.applicationNumber} — {viewingApp.memberName}
                </h3>
                <p className="text-xs text-slate-500">
                  {viewingApp.cropName} · {viewingApp.seasonName} · {viewingApp.financialYear}
                </p>
              </div>
              <button type="button" onClick={() => setViewingApp(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-5 text-xs max-h-[78vh] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 border border-slate-200 rounded-lg">
                <div><span className="text-slate-500 block">Status</span><StatusText status={viewingApp.status} /></div>
                <div><span className="text-slate-500 block">Eligible Amount</span><strong className="font-mono">{formatINR(viewingApp.calculatedEligibleAmount)}</strong></div>
                <div><span className="text-slate-500 block">Requested Amount</span><strong className="font-mono text-emerald-900">{formatINR(viewingApp.requestedLoanAmount)}</strong></div>
                <div><span className="text-slate-500 block">Loan Account No</span><strong className="font-mono">{viewingApp.loanAccountNumber || 'Pending Sanction'}</strong></div>
                <div><span className="text-slate-500 block">Sanction Order No</span><strong className="font-mono">{viewingApp.sanctionOrderNumber || '—'}</strong></div>
                <div><span className="text-slate-500 block">Verified By</span><strong>{viewingApp.verifiedBy || '—'}</strong></div>
                {(viewingApp.applicantVillage || viewingApp.applicantDistrict) && (
                  <div className="col-span-2 sm:col-span-3 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-slate-500 block">
                        Preserved Applicant Location Snapshot ({viewAddrLang === 'en' ? 'English' : 'தமிழ்'})
                      </span>
                      <strong className="text-slate-900">
                        {viewAddrLang === 'en'
                          ? formatAdministrativeAddressEn({
                              village: viewingApp.applicantVillage,
                              taluk: viewingApp.applicantTaluk,
                              district: viewingApp.applicantDistrict,
                              stateName: viewingApp.applicantStateName || 'Tamil Nadu',
                            })
                          : formatAdministrativeAddressTa({
                              villageNameTa: viewingApp.applicantVillageTa,
                              talukNameTa: viewingApp.applicantTalukTa,
                              districtNameTa: viewingApp.applicantDistrictTa,
                              village: viewingApp.applicantVillage,
                              taluk: viewingApp.applicantTaluk,
                              district: viewingApp.applicantDistrict,
                            })}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewAddrLang((p) => (p === 'en' ? 'ta' : 'en'))}
                      className="px-2.5 py-1 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                    >
                      {viewAddrLang === 'en' ? 'தமிழ்' : 'English'}
                    </button>
                  </div>
                )}
              </div>

              {viewingApp.rejectionReason && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800">
                  <strong>Rejection Reason:</strong> {viewingApp.rejectionReason}
                </div>
              )}

              {/* Attached Survey Parcels Breakdown */}
              <div>
                <h4 className="font-semibold text-slate-900 mb-2">
                  Linked Survey &amp; Cultivation Details ({viewingAppLandItems.length})
                </h4>
                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">Survey No</th>
                        <th className="p-2.5">Subdiv</th>
                        <th className="p-2.5">Patta No</th>
                        <th className="p-2.5">Village</th>
                        <th className="p-2.5">Crop / Season</th>
                        <th className="p-2.5 text-right">Eligible Area</th>
                        <th className="p-2.5 text-right">Scale of Finance</th>
                        <th className="p-2.5 text-right">Line Eligible</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewingAppLandItems.map((li, i) => (
                        <tr key={`${li.landRecordId}_${i}`}>
                          <td className="p-2.5 font-mono font-semibold">{li.surveyNumber}</td>
                          <td className="p-2.5 font-mono">{li.subdivisionNumber || '—'}</td>
                          <td className="p-2.5 font-mono">{li.pattaNumber}</td>
                          <td className="p-2.5">{li.village}</td>
                          <td className="p-2.5">
                            {li.cropName || viewingApp.cropName} · {li.seasonName || viewingApp.seasonName}
                          </td>
                          <td className="p-2.5 text-right font-mono tabular-nums">
                            {li.eligibleArea} {li.areaUnit}
                          </td>
                          <td className="p-2.5 text-right font-mono tabular-nums">
                            {li.scaleOfFinanceRate
                              ? `${formatINR(li.scaleOfFinanceRate)} / ${li.scaleOfFinanceUnit || viewingApp.areaUnit || 'Acre'}`
                              : viewingApp.scaleOfFinanceRate
                                ? `${formatINR(viewingApp.scaleOfFinanceRate)} / ${viewingApp.areaUnit || 'Acre'}`
                                : '—'}
                          </td>
                          <td className="p-2.5 text-right font-mono font-semibold text-emerald-900 tabular-nums">
                            {formatINR(
                              li.lineEligibleAmount ??
                                Math.round(
                                  li.convertedAreaInSofUnit * (viewingApp.scaleOfFinanceRate || 0)
                                )
                            )}
                          </td>
                        </tr>
                      ))}
                      {viewingAppLandItems.length === 0 && (
                        <tr>
                          <td colSpan={8} className="p-4 text-center text-slate-500">
                            No survey records linked.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {viewingApp.calculationBreakdown && (
                <div className="border border-slate-200 rounded-lg p-4 space-y-1.5">
                  <h4 className="font-semibold text-slate-900 mb-2">Audited Calculation Breakdown</h4>
                  <div className="flex justify-between"><span>Formula:</span><span>{viewingApp.calculationBreakdown.formulaLabel}</span></div>
                  <div className="flex justify-between"><span>Eligible Area:</span><span className="font-mono">{viewingApp.calculationBreakdown.totalEligibleAreaInSofUnit} {viewingApp.calculationBreakdown.sofUnit}</span></div>
                  <div className="flex justify-between"><span>Effective SoF Rate:</span><span className="font-mono">{formatINR(viewingApp.calculationBreakdown.sofRatePerUnit)} / {viewingApp.calculationBreakdown.sofUnit}</span></div>
                  <div className="flex justify-between"><span>Base Amount:</span><span className="font-mono">{formatINR(viewingApp.calculationBreakdown.baseAmount)}</span></div>
                  {viewingApp.calculationBreakdown.adjustments.map((adj, i) => (
                    <div key={i} className="flex justify-between text-slate-600">
                      <span>{adj.type === 'addition' ? '+' : '−'} {adj.label}</span>
                      <span className="font-mono">{formatINR(adj.computedAmount)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-2 border-t border-slate-200 font-semibold">
                    <span>Final Calculated Eligible Amount:</span>
                    <span className="font-mono text-emerald-900">{formatINR(viewingApp.calculationBreakdown.finalEligibleAmount)}</span>
                  </div>
                </div>
              )}

              <div className="border-t border-slate-200 pt-4">
                <LoanDocumentsSection application={viewingApp} />
              </div>
            </div>
          </div>
        </div>
      )}

      <LoanDocumentsModal
        application={docsModalApp}
        onClose={() => setDocsModalApp(null)}
      />

      <PrintDocumentModal
        payload={printPayload}
        society={society}
        onClose={() => setPrintPayload(null)}
      />
    </div>
  );
}
