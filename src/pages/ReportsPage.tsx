import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import {
  computeMemberLandSummary,
  convertArea,
  formatDateDisplay,
  formatINR,
  formatNumber,
  formatSurveySubdivision,
  isRenewalDue,
  maskSensitiveValue,
  resolveApplicationLandItems,
  toAcres,
} from '../utils/paccsUtils';
import {
  ExportColumn,
  exportReportToExcel,
  exportReportToPDF,
} from '../utils/exportUtils';
import { logAudit } from '../services/paccsService';

type ReportCategory =
  | 'Member Master Report'
  | 'Active Member Report'
  | 'Inactive Member Report'
  | 'Member-wise Loan History'
  | 'Member-wise Survey Number Report'
  | 'Survey Number-wise Land Report'
  | 'Subdivision Number-wise Report'
  | 'Patta Number-wise Report'
  | 'Member-wise Total Land Extent Report'
  | 'Land Record Report'
  | 'Village-wise Land Report'
  | 'Member-wise Cultivation Report'
  | 'Survey Number-wise Cultivation Report'
  | 'Cultivation Record Report'
  | 'Crop-wise Cultivation Report'
  | 'Scale of Finance Master Report'
  | 'Guarantor Master Report'
  | 'Guarantor Commitment Report'
  | 'KCC Application Register'
  | 'KCC Loan Application Land Details Report'
  | 'Pending Application Report'
  | 'Approved Loan Report'
  | 'Rejected Application Report'
  | 'Loan Sanction Register'
  | 'Loan Issue Register'
  | 'Loan Renewal Due Report'
  | 'Loan Account Details Report';

const REPORT_LIST: { group: string; reports: ReportCategory[] }[] = [
  {
    group: 'Member Reports',
    reports: [
      'Member Master Report',
      'Active Member Report',
      'Inactive Member Report',
      'Member-wise Loan History',
    ],
  },
  {
    group: 'Survey, Subdivision, Patta & Land Reports',
    reports: [
      'Member-wise Survey Number Report',
      'Survey Number-wise Land Report',
      'Subdivision Number-wise Report',
      'Patta Number-wise Report',
      'Member-wise Total Land Extent Report',
      'Land Record Report',
      'Village-wise Land Report',
    ],
  },
  {
    group: 'Cultivation Reports',
    reports: [
      'Member-wise Cultivation Report',
      'Survey Number-wise Cultivation Report',
      'Cultivation Record Report',
      'Crop-wise Cultivation Report',
    ],
  },
  {
    group: 'Scale of Finance & Guarantors',
    reports: [
      'Scale of Finance Master Report',
      'Guarantor Master Report',
      'Guarantor Commitment Report',
    ],
  },
  {
    group: 'KCC Loan Reports',
    reports: [
      'KCC Application Register',
      'KCC Loan Application Land Details Report',
      'Pending Application Report',
      'Approved Loan Report',
      'Rejected Application Report',
      'Loan Sanction Register',
      'Loan Issue Register',
      'Loan Renewal Due Report',
      'Loan Account Details Report',
    ],
  },
];

export function ReportsPage() {
  const {
    society,
    members,
    landRecords,
    cultivationRecords,
    scaleOfFinance,
    guarantors,
    loanApplications,
    loanApplicationLandDetails,
    loanSanctions,
    loanIssues,
    crops,
    seasons,
  } = useData();
  const { profile, isAdmin } = useAuth();
  const { notify } = useToast();

  const canExport = isAdmin || (profile?.canExportData ?? true);

  const [selectedReport, setSelectedReport] = useState<ReportCategory>('KCC Application Register');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [fy, setFy] = useState('All');
  const [season, setSeason] = useState('All');
  const [crop, setCrop] = useState('All');
  const [memberQuery, setMemberQuery] = useState('');
  const [surveyQuery, setSurveyQuery] = useState('');
  const [subdivQuery, setSubdivQuery] = useState('');
  const [pattaQuery, setPattaQuery] = useState('');
  const [village, setVillage] = useState('');
  const [loanStatus, setLoanStatus] = useState('All');

  const fyOptions = useMemo(() => {
    const s = new Set<string>();
    loanApplications.forEach((a) => a.financialYear && s.add(a.financialYear));
    scaleOfFinance.forEach((x) => x.financialYear && s.add(x.financialYear));
    cultivationRecords.forEach((c) => c.financialYear && s.add(c.financialYear));
    return ['All', ...Array.from(s).sort().reverse()];
  }, [loanApplications, scaleOfFinance, cultivationRecords]);

  const inDateRange = (dateStr?: string) => {
    if (!dateStr) return true;
    const d = dateStr.slice(0, 10);
    if (fromDate && d < fromDate) return false;
    if (toDate && d > toDate) return false;
    return true;
  };

  const matchMember = (mNum?: string, mName?: string) => {
    const q = memberQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      (mNum || '').toLowerCase().includes(q) ||
      (mName || '').toLowerCase().includes(q)
    );
  };

  const matchLandKeys = (survey?: string, subdiv?: string, patta?: string) => {
    const sq = surveyQuery.trim().toLowerCase();
    const sdq = subdivQuery.trim().toLowerCase();
    const pq = pattaQuery.trim().toLowerCase();
    if (sq) {
      const combined = formatSurveySubdivision(survey, subdiv).toLowerCase();
      if (!(survey || '').toLowerCase().includes(sq) && !combined.includes(sq)) {
        return false;
      }
    }
    if (sdq && !(subdiv || '').toLowerCase().includes(sdq)) {
      return false;
    }
    if (pq && !(patta || '').toLowerCase().includes(pq)) {
      return false;
    }
    return true;
  };

  const reportData = useMemo((): {
    columns: ExportColumn[];
    rows: Record<string, string | number>[];
    totalsRow?: Record<string, string | number>;
  } => {
    const vq = village.trim().toLowerCase();

    if (
      selectedReport === 'Member Master Report' ||
      selectedReport === 'Active Member Report' ||
      selectedReport === 'Inactive Member Report'
    ) {
      const list = members.filter((m) => {
        if (selectedReport === 'Active Member Report' && m.membershipStatus !== 'Active') return false;
        if (selectedReport === 'Inactive Member Report' && m.membershipStatus === 'Active') return false;
        if (!inDateRange(m.membershipDate)) return false;
        if (!matchMember(m.memberNumber, m.memberName)) return false;
        if (vq && !m.village.toLowerCase().includes(vq)) return false;
        return true;
      });
      return {
        columns: [
          { header: 'Member No', key: 'memberNumber' },
          { header: 'Member Name', key: 'memberName' },
          { header: 'Father / Husband', key: 'father' },
          { header: 'Mobile', key: 'mobile' },
          { header: 'Village', key: 'village' },
          { header: 'Taluk', key: 'taluk' },
          { header: 'Aadhaar', key: 'aadhaar' },
          { header: 'Status', key: 'status' },
        ],
        rows: list.map((m) => ({
          memberNumber: m.memberNumber,
          memberName: m.memberName,
          father: m.fatherOrHusbandName,
          mobile: m.mobileNumber,
          village: m.village,
          taluk: m.taluk,
          aadhaar: maskSensitiveValue(m.aadhaarNumber),
          status: m.membershipStatus,
        })),
      };
    }

    // Report 1, 2, 3, 4 & Land Record Report
    if (
      selectedReport === 'Member-wise Survey Number Report' ||
      selectedReport === 'Survey Number-wise Land Report' ||
      selectedReport === 'Subdivision Number-wise Report' ||
      selectedReport === 'Patta Number-wise Report' ||
      selectedReport === 'Land Record Report'
    ) {
      let list = landRecords.filter((l) => {
        if (!matchMember(l.memberNumber, l.memberName)) return false;
        if (!matchLandKeys(l.surveyNumber, l.subdivisionNumber, l.pattaNumber)) return false;
        if (vq && !l.village.toLowerCase().includes(vq)) return false;
        return true;
      });

      list = [...list].sort((a, b) => {
        if (selectedReport === 'Member-wise Survey Number Report') {
          return (
            a.memberNumber.localeCompare(b.memberNumber) ||
            a.surveyNumber.localeCompare(b.surveyNumber, undefined, { numeric: true }) ||
            (a.subdivisionNumber || '').localeCompare(b.subdivisionNumber || '')
          );
        }
        if (selectedReport === 'Survey Number-wise Land Report') {
          return (
            a.surveyNumber.localeCompare(b.surveyNumber, undefined, { numeric: true }) ||
            (a.subdivisionNumber || '').localeCompare(b.subdivisionNumber || '') ||
            a.memberNumber.localeCompare(b.memberNumber)
          );
        }
        if (selectedReport === 'Subdivision Number-wise Report') {
          return (
            (a.subdivisionNumber || '').localeCompare(b.subdivisionNumber || '') ||
            a.surveyNumber.localeCompare(b.surveyNumber, undefined, { numeric: true }) ||
            a.memberNumber.localeCompare(b.memberNumber)
          );
        }
        if (selectedReport === 'Patta Number-wise Report') {
          return (
            a.pattaNumber.localeCompare(b.pattaNumber, undefined, { numeric: true }) ||
            a.surveyNumber.localeCompare(b.surveyNumber, undefined, { numeric: true }) ||
            (a.subdivisionNumber || '').localeCompare(b.subdivisionNumber || '')
          );
        }
        return a.memberNumber.localeCompare(b.memberNumber);
      });

      const activeStats = computeMemberLandSummary(list);
      return {
        columns: [
          { header: 'Member No', key: 'memberNumber' },
          { header: 'Member Name', key: 'memberName' },
          { header: 'Survey No', key: 'surveyNumber' },
          { header: 'Subdivision', key: 'subdivisionNumber' },
          { header: 'Patta No', key: 'pattaNumber' },
          { header: 'Village', key: 'village' },
          { header: 'Ownership', key: 'ownership' },
          { header: 'Extent (Orig)', key: 'origExtent' },
          { header: 'Total Extent (Ac)', key: 'totalAcres', isNumeric: true },
          { header: 'Cultivable (Ac)', key: 'cultAcres', isNumeric: true },
          { header: 'Status', key: 'status' },
        ],
        rows: list.map((l) => ({
          memberNumber: l.memberNumber,
          memberName: l.memberName,
          surveyNumber: l.surveyNumber,
          subdivisionNumber: l.subdivisionNumber || '—',
          pattaNumber: l.pattaNumber,
          village: l.village,
          ownership: l.ownershipType || 'Self Owned',
          origExtent: `${l.totalLandExtent} ${l.extentUnit}`,
          totalAcres: formatNumber(l.totalExtentAcres ?? toAcres(l.totalLandExtent, l.extentUnit)),
          cultAcres: formatNumber(l.cultivableAreaAcres ?? toAcres(l.cultivableArea, l.extentUnit)),
          status: l.status,
        })),
        totalsRow: {
          memberNumber: 'ACTIVE TOTAL',
          memberName: `${activeStats.totalSurveyRecords} Active Records (${activeStats.totalDistinctSurveyNumbers} Distinct Surveys)`,
          totalAcres: formatNumber(activeStats.totalExtentAcres),
          cultAcres: formatNumber(activeStats.totalCultivableAcres),
        },
      };
    }

    // Report 5: Member-wise Total Land Extent Report
    if (selectedReport === 'Member-wise Total Land Extent Report') {
      const filteredMembers = members.filter((m) => {
        if (!matchMember(m.memberNumber, m.memberName)) return false;
        if (vq && !m.village.toLowerCase().includes(vq)) return false;
        const mLands = landRecords.filter((l) => l.memberId === m.id);
        if (surveyQuery || subdivQuery || pattaQuery) {
          return mLands.some((l) =>
            matchLandKeys(l.surveyNumber, l.subdivisionNumber, l.pattaNumber)
          );
        }
        return true;
      });

      const memberSummaries = filteredMembers.map((m) => {
        const mLands = landRecords.filter(
          (l) =>
            l.memberId === m.id &&
            l.status === 'Active' &&
            matchLandKeys(l.surveyNumber, l.subdivisionNumber, l.pattaNumber)
        );
        const stats = computeMemberLandSummary(mLands);
        const surveyList = mLands
          .map((l) => formatSurveySubdivision(l.surveyNumber, l.subdivisionNumber))
          .join(', ');
        return { m, stats, surveyList };
      });

      const grandTotalRecords = memberSummaries.reduce((a, x) => a + x.stats.totalSurveyRecords, 0);
      const grandTotalAcres = memberSummaries.reduce((a, x) => a + x.stats.totalExtentAcres, 0);
      const grandTotalCult = memberSummaries.reduce((a, x) => a + x.stats.totalCultivableAcres, 0);

      return {
        columns: [
          { header: 'Member No', key: 'memberNumber' },
          { header: 'Member Name', key: 'memberName' },
          { header: 'Village', key: 'village' },
          { header: 'Active Survey Records', key: 'recordCount', isNumeric: true },
          { header: 'Distinct Survey Nos', key: 'distinctCount', isNumeric: true },
          { header: 'Survey Numbers', key: 'surveyList' },
          { header: 'Total Extent (Ac)', key: 'totalAcres', isNumeric: true },
          { header: 'Total Extent (Ha)', key: 'totalHectares', isNumeric: true },
          { header: 'Total Extent (Cents)', key: 'totalCents', isNumeric: true },
          { header: 'Cultivable (Ac)', key: 'cultAcres', isNumeric: true },
        ],
        rows: memberSummaries.map(({ m, stats, surveyList }) => ({
          memberNumber: m.memberNumber,
          memberName: m.memberName,
          village: m.village,
          recordCount: stats.totalSurveyRecords,
          distinctCount: stats.totalDistinctSurveyNumbers,
          surveyList: surveyList || '—',
          totalAcres: formatNumber(stats.totalExtentAcres),
          totalHectares: formatNumber(stats.totalExtentHectares),
          totalCents: formatNumber(stats.totalExtentCents, 0),
          cultAcres: formatNumber(stats.totalCultivableAcres),
        })),
        totalsRow: {
          memberNumber: 'TOTAL',
          memberName: `${memberSummaries.length} Members`,
          recordCount: grandTotalRecords,
          totalAcres: formatNumber(grandTotalAcres),
          totalHectares: formatNumber(convertArea(grandTotalAcres, 'Acre', 'Hectare')),
          totalCents: formatNumber(convertArea(grandTotalAcres, 'Acre', 'Cent'), 0),
          cultAcres: formatNumber(grandTotalCult),
        },
      };
    }

    if (selectedReport === 'Village-wise Land Report') {
      const map = new Map<string, { parcels: number; total: number; cult: number }>();
      landRecords
        .filter(
          (l) =>
            l.status === 'Active' &&
            (!vq || l.village.toLowerCase().includes(vq)) &&
            matchMember(l.memberNumber, l.memberName) &&
            matchLandKeys(l.surveyNumber, l.subdivisionNumber, l.pattaNumber)
        )
        .forEach((l) => {
          const cur = map.get(l.village) || { parcels: 0, total: 0, cult: 0 };
          cur.parcels += 1;
          cur.total += l.totalExtentAcres ?? toAcres(l.totalLandExtent, l.extentUnit);
          cur.cult += l.cultivableAreaAcres ?? toAcres(l.cultivableArea, l.extentUnit);
          map.set(l.village, cur);
        });
      const rows = Array.from(map.entries()).map(([v, data]) => ({
        village: v,
        parcels: data.parcels,
        totalAcres: formatNumber(data.total),
        cultAcres: formatNumber(data.cult),
      }));
      return {
        columns: [
          { header: 'Village', key: 'village' },
          { header: 'Active Land Parcels', key: 'parcels', isNumeric: true },
          { header: 'Total Extent (Ac)', key: 'totalAcres', isNumeric: true },
          { header: 'Cultivable Area (Ac)', key: 'cultAcres', isNumeric: true },
        ],
        rows,
      };
    }

    // Report 6, 7 + Cultivation Reports
    if (
      selectedReport === 'Member-wise Cultivation Report' ||
      selectedReport === 'Survey Number-wise Cultivation Report' ||
      selectedReport === 'Cultivation Record Report' ||
      selectedReport === 'Crop-wise Cultivation Report'
    ) {
      let list = cultivationRecords.filter((c) => {
        const land = landRecords.find((l) => l.id === c.landRecordId);
        const sf = c.surveyNumber || land?.surveyNumber;
        const sub = c.subdivisionNumber || land?.subdivisionNumber;
        const patta = c.pattaNumber || land?.pattaNumber;
        const vName = c.village || land?.village || '';
        if (fy !== 'All' && c.financialYear !== fy) return false;
        if (season !== 'All' && c.seasonName !== season) return false;
        if (crop !== 'All' && c.cropName !== crop) return false;
        if (!inDateRange(c.cultivationDate)) return false;
        if (!matchMember(c.memberNumber, c.memberName)) return false;
        if (!matchLandKeys(sf, sub, patta)) return false;
        if (vq && !vName.toLowerCase().includes(vq)) return false;
        return true;
      });

      list = [...list].sort((a, b) => {
        if (selectedReport === 'Survey Number-wise Cultivation Report') {
          return (
            (a.surveyNumber || '').localeCompare(b.surveyNumber || '', undefined, { numeric: true }) ||
            (a.subdivisionNumber || '').localeCompare(b.subdivisionNumber || '') ||
            (a.memberNumber || '').localeCompare(b.memberNumber || '')
          );
        }
        return (
          (a.memberNumber || '').localeCompare(b.memberNumber || '') ||
          (a.surveyNumber || '').localeCompare(b.surveyNumber || '', undefined, { numeric: true })
        );
      });

      const totalAcres = list.reduce(
        (a, c) => a + (c.cultivatedAreaAcres ?? toAcres(c.cultivatedArea, c.areaUnit)),
        0
      );

      return {
        columns: [
          { header: 'Member No', key: 'memberNumber' },
          { header: 'Member Name', key: 'memberName' },
          { header: 'Survey No', key: 'surveyNumber' },
          { header: 'Subdivision', key: 'subdivisionNumber' },
          { header: 'Patta No', key: 'pattaNumber' },
          { header: 'Crop', key: 'cropName' },
          { header: 'Season', key: 'seasonName' },
          { header: 'FY', key: 'fy' },
          { header: 'Area (Orig)', key: 'origArea' },
          { header: 'Area (Ac)', key: 'areaAcres', isNumeric: true },
          { header: 'Date', key: 'date' },
        ],
        rows: list.map((c) => {
          const land = landRecords.find((l) => l.id === c.landRecordId);
          return {
            memberNumber: c.memberNumber || '',
            memberName: c.memberName || '',
            surveyNumber: c.surveyNumber || land?.surveyNumber || '—',
            subdivisionNumber: c.subdivisionNumber || land?.subdivisionNumber || '—',
            pattaNumber: c.pattaNumber || land?.pattaNumber || '—',
            cropName: c.cropName,
            seasonName: c.seasonName,
            fy: c.financialYear,
            origArea: `${c.cultivatedArea} ${c.areaUnit}`,
            areaAcres: formatNumber(
              c.cultivatedAreaAcres ?? toAcres(c.cultivatedArea, c.areaUnit)
            ),
            date: formatDateDisplay(c.cultivationDate),
          };
        }),
        totalsRow: {
          memberNumber: 'TOTAL',
          memberName: `${list.length} Records`,
          areaAcres: formatNumber(totalAcres),
        },
      };
    }

    // Report 8: KCC Loan Application Land Details Report (1 row per survey record attached to an application!)
    if (selectedReport === 'KCC Loan Application Land Details Report') {
      const expandedRows: {
        appNo: string;
        date: string;
        memberNo: string;
        memberName: string;
        surveyNumber: string;
        subdivisionNumber: string;
        pattaNumber: string;
        village: string;
        totalExtent: string;
        cultivableArea: string;
        cropName: string;
        seasonName: string;
        fy: string;
        cultivatedArea: string;
        sofRate: string;
        lineEligible: string;
        lineEligibleNum: number;
        status: string;
      }[] = [];

      loanApplications.forEach((a) => {
        if (loanStatus !== 'All' && a.status !== loanStatus) return;
        if (fy !== 'All' && a.financialYear !== fy) return;
        if (!inDateRange(a.applicationDate)) return;
        if (!matchMember(a.memberNumber, a.memberName)) return;

        const items = resolveApplicationLandItems(a, loanApplicationLandDetails);
        items.forEach((li) => {
          const lineCrop = li.cropName || a.cropName;
          const lineSeason = li.seasonName || a.seasonName;
          if (season !== 'All' && lineSeason !== season) return;
          if (crop !== 'All' && lineCrop !== crop) return;
          if (!matchLandKeys(li.surveyNumber, li.subdivisionNumber, li.pattaNumber)) return;
          if (vq && !(li.village || '').toLowerCase().includes(vq)) return;

          const land = landRecords.find((l) => l.id === li.landRecordId);
          const totExtent = li.totalLandExtent ?? land?.totalLandExtent ?? 0;
          const totUnit = li.extentUnit || land?.extentUnit || li.areaUnit;
          const cultCap = li.cultivableArea ?? land?.cultivableArea ?? li.eligibleArea;
          const sofRateVal = li.scaleOfFinanceRate ?? a.scaleOfFinanceRate ?? 0;
          const sofUnitVal = li.scaleOfFinanceUnit || a.areaUnit || 'Acre';
          const lineEligVal =
            li.lineEligibleAmount ??
            Math.round((li.convertedAreaInSofUnit || 0) * sofRateVal);

          expandedRows.push({
            appNo: a.applicationNumber,
            date: formatDateDisplay(a.applicationDate),
            memberNo: a.memberNumber,
            memberName: a.memberName,
            surveyNumber: li.surveyNumber,
            subdivisionNumber: li.subdivisionNumber || land?.subdivisionNumber || '—',
            pattaNumber: li.pattaNumber,
            village: li.village,
            totalExtent: `${totExtent} ${totUnit}`,
            cultivableArea: `${cultCap} ${totUnit}`,
            cropName: lineCrop,
            seasonName: lineSeason,
            fy: a.financialYear,
            cultivatedArea: `${li.cultivatedArea ?? li.eligibleArea} ${li.areaUnit}`,
            sofRate: sofRateVal ? `${formatINR(sofRateVal)} / ${sofUnitVal}` : '—',
            lineEligible: formatINR(lineEligVal),
            lineEligibleNum: lineEligVal,
            status: a.status,
          });
        });
      });

      const totalLineElig = expandedRows.reduce((acc, r) => acc + r.lineEligibleNum, 0);
      return {
        columns: [
          { header: 'Application No', key: 'appNo' },
          { header: 'Member No', key: 'memberNo' },
          { header: 'Member Name', key: 'memberName' },
          { header: 'Survey No', key: 'surveyNumber' },
          { header: 'Subdivision', key: 'subdivisionNumber' },
          { header: 'Patta No', key: 'pattaNumber' },
          { header: 'Village', key: 'village' },
          { header: 'Land Extent', key: 'totalExtent' },
          { header: 'Cultivable', key: 'cultivableArea' },
          { header: 'Crop / Season / FY', key: 'cropSeasonFy' },
          { header: 'Cultivated Area', key: 'cultivatedArea' },
          { header: 'Scale of Finance', key: 'sofRate' },
          { header: 'Eligible Amt', key: 'lineEligible', isNumeric: true },
          { header: 'Status', key: 'status' },
        ],
        rows: expandedRows.map((r) => ({
          appNo: r.appNo,
          memberNo: r.memberNo,
          memberName: r.memberName,
          surveyNumber: r.surveyNumber,
          subdivisionNumber: r.subdivisionNumber,
          pattaNumber: r.pattaNumber,
          village: r.village,
          totalExtent: r.totalExtent,
          cultivableArea: r.cultivableArea,
          cropSeasonFy: `${r.cropName} · ${r.seasonName} · ${r.fy}`,
          cultivatedArea: r.cultivatedArea,
          sofRate: r.sofRate,
          lineEligible: r.lineEligible,
          status: r.status,
        })),
        totalsRow: {
          appNo: 'TOTAL',
          memberName: `${expandedRows.length} Survey Rows`,
          lineEligible: formatINR(totalLineElig),
        },
      };
    }

    if (selectedReport === 'Scale of Finance Master Report') {
      const list = scaleOfFinance.filter((s) => {
        if (fy !== 'All' && s.financialYear !== fy) return false;
        if (season !== 'All' && s.seasonName !== season) return false;
        if (crop !== 'All' && s.cropName !== crop) return false;
        return true;
      });
      return {
        columns: [
          { header: 'Crop', key: 'cropName' },
          { header: 'Season', key: 'seasonName' },
          { header: 'FY', key: 'fy' },
          { header: 'District', key: 'district' },
          { header: 'Unit', key: 'unit' },
          { header: 'Amount / Unit', key: 'amount', isNumeric: true },
          { header: 'Approval Ref', key: 'ref' },
          { header: 'Status', key: 'status' },
        ],
        rows: list.map((s) => ({
          cropName: s.cropName,
          seasonName: s.seasonName,
          fy: s.financialYear,
          district: s.district,
          unit: s.unitOfArea,
          amount: formatINR(s.amountPerUnit),
          ref: s.approvalReference || '—',
          status: s.status,
        })),
      };
    }

    if (selectedReport === 'Guarantor Master Report' || selectedReport === 'Guarantor Commitment Report') {
      const list = guarantors.filter((g) =>
        matchMember(g.guarantorNumber, g.guarantorName) && (!vq || (g.village || '').toLowerCase().includes(vq))
      );
      return {
        columns: [
          { header: 'Guarantor No', key: 'guarantorNumber' },
          { header: 'Name', key: 'guarantorName' },
          { header: 'Mobile', key: 'mobile' },
          { header: 'Member Link', key: 'memberLink' },
          { header: 'Linked Loans', key: 'loanCount', isNumeric: true },
          { header: 'Total Guaranteed Exposure', key: 'exposure', isNumeric: true },
          { header: 'Status', key: 'status' },
        ],
        rows: list.map((g) => {
          const linked = loanApplications.filter(
            (a) => (a.guarantorIds || []).includes(g.id) && a.status !== 'Rejected' && a.status !== 'Cancelled'
          );
          const exposure = linked.reduce((acc, a) => acc + (a.sanctionedAmount || a.requestedLoanAmount || 0), 0);
          return {
            guarantorNumber: g.guarantorNumber,
            guarantorName: g.guarantorName,
            mobile: g.mobileNumber,
            memberLink: g.isMember ? `Member (${g.linkedMemberNumber})` : 'Non-Member',
            loanCount: linked.length,
            exposure: formatINR(exposure),
            status: g.guarantorStatus,
          };
        }),
      };
    }

    const getAppLandMeta = (applicationId?: string) => {
      const app = loanApplications.find((a) => a.id === applicationId);
      if (!app) return { items: [], surveys: '—', pattas: '—' };
      const items = resolveApplicationLandItems(app, loanApplicationLandDetails);
      const surveys =
        items.length > 0
          ? items.map((li) => formatSurveySubdivision(li.surveyNumber, li.subdivisionNumber)).join(', ')
          : '—';
      const pattas =
        items.length > 0
          ? Array.from(new Set(items.map((li) => li.pattaNumber).filter(Boolean))).join(', ')
          : '—';
      return { items, surveys, pattas };
    };

    const appMatchesLandFilters = (applicationId?: string) => {
      if (!surveyQuery.trim() && !subdivQuery.trim() && !pattaQuery.trim() && !vq) return true;
      const app = loanApplications.find((a) => a.id === applicationId);
      if (!app) return false;
      const items = resolveApplicationLandItems(app, loanApplicationLandDetails);
      return items.some(
        (li) =>
          matchLandKeys(li.surveyNumber, li.subdivisionNumber, li.pattaNumber) &&
          (!vq || (li.village || '').toLowerCase().includes(vq))
      );
    };

    if (selectedReport === 'Loan Sanction Register') {
      const list = loanSanctions.filter((s) => {
        if (fy !== 'All' && s.financialYear !== fy) return false;
        if (season !== 'All' && s.seasonName !== season) return false;
        if (crop !== 'All' && s.cropName !== crop) return false;
        if (!inDateRange(s.sanctionDate)) return false;
        if (!matchMember(s.memberNumber, s.memberName)) return false;
        if (!appMatchesLandFilters(s.applicationId)) return false;
        return true;
      });
      const totalSanctioned = list.reduce((a, s) => a + (s.sanctionedAmount || 0), 0);
      return {
        columns: [
          { header: 'Sanction Order', key: 'orderNo' },
          { header: 'Loan Account', key: 'accountNo' },
          { header: 'Member No', key: 'memberNo' },
          { header: 'Member Name', key: 'memberName' },
          { header: 'Survey Numbers', key: 'surveys' },
          { header: 'Crop / FY', key: 'cropFy' },
          { header: 'Sanction Date', key: 'date' },
          { header: 'Sanctioned Amount', key: 'amount', isNumeric: true },
          { header: 'Status', key: 'status' },
        ],
        rows: list.map((s) => {
          const meta = getAppLandMeta(s.applicationId);
          return {
            orderNo: s.sanctionOrderNumber,
            accountNo: s.loanAccountNumber,
            memberNo: s.memberNumber || '',
            memberName: s.memberName || '',
            surveys: meta.surveys,
            cropFy: `${s.cropName || ''} (${s.financialYear || ''})`,
            date: formatDateDisplay(s.sanctionDate),
            amount: formatINR(s.sanctionedAmount),
            status: s.status,
          };
        }),
        totalsRow: {
          orderNo: 'TOTAL',
          accountNo: `${list.length} Sanctions`,
          amount: formatINR(totalSanctioned),
        },
      };
    }

    if (
      selectedReport === 'Loan Issue Register' ||
      selectedReport === 'Loan Renewal Due Report' ||
      selectedReport === 'Loan Account Details Report'
    ) {
      const list = loanIssues.filter((i) => {
        if (selectedReport === 'Loan Renewal Due Report' && !isRenewalDue(i.renewalDate, 60)) return false;
        if (fy !== 'All' && i.financialYear !== fy) return false;
        if (season !== 'All' && i.seasonName !== season) return false;
        if (crop !== 'All' && i.cropName !== crop) return false;
        if (!inDateRange(i.issueDate)) return false;
        if (!matchMember(i.memberNumber, i.memberName)) return false;
        if (!appMatchesLandFilters(i.applicationId)) return false;
        return true;
      });
      const totalIssued = list.reduce((a, i) => a + (i.issuedAmount || 0), 0);
      return {
        columns: [
          { header: 'Loan Account', key: 'accountNo' },
          { header: 'Member No', key: 'memberNo' },
          { header: 'Member Name', key: 'memberName' },
          { header: 'Survey Numbers', key: 'surveys' },
          { header: 'Crop / Season / FY', key: 'crop' },
          { header: 'Issue Date', key: 'issueDate' },
          { header: 'Renewal Due', key: 'renewalDate' },
          { header: 'Payment Mode', key: 'mode' },
          { header: 'Issued Amount', key: 'amount', isNumeric: true },
          { header: 'Status', key: 'status' },
        ],
        rows: list.map((i) => {
          const meta = getAppLandMeta(i.applicationId);
          return {
            accountNo: i.loanAccountNumber,
            memberNo: i.memberNumber || '',
            memberName: i.memberName || '',
            surveys: meta.surveys,
            crop: `${i.cropName || ''} · ${i.seasonName || ''} · ${i.financialYear || ''}`,
            issueDate: formatDateDisplay(i.issueDate),
            renewalDate: formatDateDisplay(i.renewalDate),
            mode: i.paymentMode,
            amount: formatINR(i.issuedAmount),
            status: i.loanStatus,
          };
        }),
        totalsRow: {
          accountNo: 'TOTAL',
          memberNo: `${list.length} Loans`,
          amount: formatINR(totalIssued),
        },
      };
    }

    // Default: KCC Application Register / Pending / Approved / Rejected / Member-wise Loan History
    const list = loanApplications.filter((a) => {
      if (selectedReport === 'Pending Application Report' && !['Draft', 'Submitted', 'Under Verification'].includes(a.status)) return false;
      if (selectedReport === 'Approved Loan Report' && !['Approved', 'Sanctioned', 'Issued'].includes(a.status)) return false;
      if (selectedReport === 'Rejected Application Report' && a.status !== 'Rejected') return false;
      if (loanStatus !== 'All' && a.status !== loanStatus) return false;
      if (fy !== 'All' && a.financialYear !== fy) return false;
      if (season !== 'All' && a.seasonName !== season) return false;
      if (crop !== 'All' && a.cropName !== crop) return false;
      if (!inDateRange(a.applicationDate)) return false;
      if (!matchMember(a.memberNumber, a.memberName)) return false;
      if (!appMatchesLandFilters(a.id)) return false;
      return true;
    });
    const totalElig = list.reduce((acc, a) => acc + (a.calculatedEligibleAmount || 0), 0);
    const totalReq = list.reduce((acc, a) => acc + (a.requestedLoanAmount || 0), 0);
    return {
      columns: [
        { header: 'Application No', key: 'appNo' },
        { header: 'Date', key: 'date' },
        { header: 'Member No', key: 'memberNo' },
        { header: 'Member Name', key: 'memberName' },
        { header: 'All Survey Numbers', key: 'surveys' },
        { header: 'Patta Nos', key: 'pattas' },
        { header: 'Crop / Season / FY', key: 'crop' },
        { header: 'Eligible Amount', key: 'eligible', isNumeric: true },
        { header: 'Requested Amount', key: 'requested', isNumeric: true },
        { header: 'Status', key: 'status' },
      ],
      rows: list.map((a) => {
        const meta = getAppLandMeta(a.id);
        return {
          appNo: a.applicationNumber,
          date: formatDateDisplay(a.applicationDate),
          memberNo: a.memberNumber,
          memberName: a.memberName,
          surveys: meta.surveys,
          pattas: meta.pattas,
          crop: `${a.cropName} · ${a.seasonName} · ${a.financialYear}`,
          eligible: formatINR(a.calculatedEligibleAmount),
          requested: formatINR(a.requestedLoanAmount),
          status: a.status,
        };
      }),
      totalsRow: {
        appNo: 'TOTAL',
        date: `${list.length} Apps`,
        eligible: formatINR(totalElig),
        requested: formatINR(totalReq),
      },
    };
  }, [
    selectedReport,
    members,
    landRecords,
    cultivationRecords,
    scaleOfFinance,
    guarantors,
    loanApplications,
    loanApplicationLandDetails,
    loanSanctions,
    loanIssues,
    fromDate,
    toDate,
    fy,
    season,
    crop,
    memberQuery,
    surveyQuery,
    subdivQuery,
    pattaQuery,
    village,
    loanStatus,
  ]);

  const filtersSummary = [
    fy !== 'All' ? `FY: ${fy}` : '',
    season !== 'All' ? `Season: ${season}` : '',
    crop !== 'All' ? `Crop: ${crop}` : '',
    loanStatus !== 'All' ? `Status: ${loanStatus}` : '',
    fromDate ? `From: ${fromDate}` : '',
    toDate ? `To: ${toDate}` : '',
    memberQuery ? `Member: ${memberQuery}` : '',
    surveyQuery ? `Survey: ${surveyQuery}` : '',
    subdivQuery ? `Subdiv: ${subdivQuery}` : '',
    pattaQuery ? `Patta: ${pattaQuery}` : '',
    village ? `Village: ${village}` : '',
  ]
    .filter(Boolean)
    .join(' | ') || 'All Records';

  const handleExportExcel = async () => {
    if (!canExport) {
      notify('You do not have permission to export reports.', 'error');
      return;
    }
    exportReportToExcel({
      title: selectedReport,
      fileName: `${selectedReport.replace(/[^a-zA-Z0-9]+/g, '_')}_${new Date().toISOString().slice(0, 10)}`,
      society,
      filtersSummary,
      columns: reportData.columns,
      rows: reportData.rows,
      totalsRow: reportData.totalsRow,
    });
    await logAudit({
      action: 'EXPORT_EXCEL_REPORT',
      operationType: 'ACCESS',
      module: 'Reports',
      recordId: selectedReport,
      recordLabel: selectedReport,
      details: `Filters: ${filtersSummary} (${reportData.rows.length} rows)`,
      severity: 'sensitive',
      user: profile,
    });
    notify('Excel (.xlsx) report downloaded.');
  };

  const handleExportPDF = async () => {
    if (!canExport) {
      notify('You do not have permission to export reports.', 'error');
      return;
    }
    exportReportToPDF({
      title: selectedReport,
      fileName: `${selectedReport.replace(/[^a-zA-Z0-9]+/g, '_')}_${new Date().toISOString().slice(0, 10)}`,
      society,
      filtersSummary,
      columns: reportData.columns,
      rows: reportData.rows,
      totalsRow: reportData.totalsRow,
      includeSignatures: true,
    });
    await logAudit({
      action: 'EXPORT_PDF_REPORT',
      operationType: 'ACCESS',
      module: 'Reports',
      recordId: selectedReport,
      recordLabel: selectedReport,
      details: `Filters: ${filtersSummary} (${reportData.rows.length} rows)`,
      severity: 'sensitive',
      user: profile,
    });
    notify('PDF report downloaded.');
  };

  return (
    <div className="space-y-5">
      {/* Report Selector & Export Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 no-print">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-[280px] flex-1 max-w-md">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Select Report</label>
            <select
              value={selectedReport}
              onChange={(e) => setSelectedReport(e.target.value as ReportCategory)}
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white font-medium"
            >
              {REPORT_LIST.map((grp) => (
                <optgroup key={grp.group} label={grp.group}>
                  {grp.reports.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleExportExcel()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Export Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => void handleExportPDF()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-900 rounded-lg hover:bg-emerald-800"
            >
              <FileText className="w-4 h-4" />
              Export PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
          </div>
        </div>

        {/* Common Report Filters (including Survey No, Subdivision No, Patta No) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 pt-3 border-t border-slate-100 text-xs">
          <div>
            <label className="block text-slate-600 mb-1">Member No / Name</label>
            <input type="text" value={memberQuery} onChange={(e) => setMemberQuery(e.target.value)} placeholder="Member No or Name..." className="w-full border border-slate-300 rounded px-2 py-1.5" />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Survey Number</label>
            <input type="text" value={surveyQuery} onChange={(e) => setSurveyQuery(e.target.value)} placeholder="e.g. 125" className="w-full border border-slate-300 rounded px-2 py-1.5 font-mono" />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Subdivision No</label>
            <input type="text" value={subdivQuery} onChange={(e) => setSubdivQuery(e.target.value)} placeholder="e.g. 1A" className="w-full border border-slate-300 rounded px-2 py-1.5 font-mono" />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Patta Number</label>
            <input type="text" value={pattaQuery} onChange={(e) => setPattaQuery(e.target.value)} placeholder="e.g. 500" className="w-full border border-slate-300 rounded px-2 py-1.5 font-mono" />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Village</label>
            <input type="text" value={village} onChange={(e) => setVillage(e.target.value)} placeholder="Village..." className="w-full border border-slate-300 rounded px-2 py-1.5" />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Financial Year</label>
            <select value={fy} onChange={(e) => setFy(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
              {fyOptions.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Season</label>
            <select value={season} onChange={(e) => setSeason(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
              <option value="All">All</option>
              {seasons.map((s) => <option key={s.id} value={s.seasonName}>{s.seasonName}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Crop</label>
            <select value={crop} onChange={(e) => setCrop(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
              <option value="All">All</option>
              {crops.map((c) => <option key={c.id} value={c.cropName}>{c.cropName}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">Loan Status</label>
            <select value={loanStatus} onChange={(e) => setLoanStatus(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white">
              <option value="All">All</option>
              {['Draft', 'Submitted', 'Under Verification', 'Approved', 'Sanctioned', 'Issued', 'Rejected', 'Cancelled'].map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-600 mb-1">From Date</label>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1.5" />
          </div>
          <div>
            <label className="block text-slate-600 mb-1">To Date</label>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full border border-slate-300 rounded px-2 py-1.5" />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                setFromDate('');
                setToDate('');
                setFy('All');
                setSeason('All');
                setCrop('All');
                setMemberQuery('');
                setSurveyQuery('');
                setSubdivQuery('');
                setPattaQuery('');
                setVillage('');
                setLoanStatus('All');
              }}
              className="w-full px-2.5 py-1.5 text-slate-600 bg-slate-50 border border-slate-300 rounded hover:bg-slate-100"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </div>

      {/* Report Preview Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{selectedReport}</h3>
            <p className="text-xs text-slate-500">
              {society?.societyName} · Filters: {filtersSummary}
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">{reportData.rows.length} rows</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                {reportData.columns.map((c) => (
                  <th key={c.key} className={`px-4 py-3 font-semibold whitespace-nowrap ${c.isNumeric ? 'text-right' : ''}`}>
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reportData.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  {reportData.columns.map((c) => (
                    <td
                      key={c.key}
                      className={`px-4 py-2.5 ${c.isNumeric ? 'text-right font-mono tabular-nums' : ''}`}
                    >
                      {row[c.key] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
              {reportData.totalsRow && (
                <tr className="bg-slate-100 font-semibold border-t border-slate-300">
                  {reportData.columns.map((c) => (
                    <td
                      key={c.key}
                      className={`px-4 py-3 ${c.isNumeric ? 'text-right font-mono tabular-nums' : ''}`}
                    >
                      {reportData.totalsRow?.[c.key] ?? ''}
                    </td>
                  ))}
                </tr>
              )}
              {reportData.rows.length === 0 && (
                <tr>
                  <td colSpan={reportData.columns.length} className="px-4 py-10 text-center text-slate-500">
                    No records match the selected report filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
