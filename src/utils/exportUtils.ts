import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { SocietySettings } from '../types/paccs';

export interface ExportColumn {
  header: string;
  key: string;
  align?: 'left' | 'right' | 'center';
  isNumeric?: boolean;
}

export interface ExportReportOptions {
  title: string;
  fileName: string;
  society: SocietySettings | null;
  filtersSummary: string;
  columns: ExportColumn[];
  rows: Record<string, string | number>[];
  totalsRow?: Record<string, string | number>;
  includeSignatures?: boolean;
}

export function exportReportToExcel(options: ExportReportOptions): void {
  const { title, fileName, society, filtersSummary, columns, rows, totalsRow } = options;
  const generatedAt = new Date().toLocaleString('en-IN');

  const aoa: (string | number)[][] = [
    [society?.societyName || 'Primary Agricultural Cooperative Credit Society (PACCS)'],
    [
      [
        society?.societyCode ? `Society Code: ${society.societyCode}` : '',
        society?.address || '',
        society?.district ? `District: ${society.district}` : '',
      ]
        .filter(Boolean)
        .join(' | '),
    ],
    [`Report: ${title}`],
    [`Filters: ${filtersSummary || 'All Records'}`],
    [`Generated On: ${generatedAt}`],
    [],
    columns.map((c) => c.header),
    ...rows.map((r) => columns.map((c) => r[c.key] ?? '')),
  ];

  if (totalsRow) {
    aoa.push(columns.map((c) => totalsRow[c.key] ?? ''));
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = columns.map((c) => ({
    wch: Math.max(c.header.length + 4, 16),
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Report');
  XLSX.writeFile(wb, `${fileName}.xlsx`);
}

export function exportReportToPDF(options: ExportReportOptions): void {
  const {
    title,
    fileName,
    society,
    filtersSummary,
    columns,
    rows,
    totalsRow,
    includeSignatures = true,
  } = options;

  const landscape = columns.length > 7;
  const doc = new jsPDF({
    orientation: landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const generatedAt = new Date().toLocaleString('en-IN');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(society?.societyName || 'Primary Agricultural Cooperative Credit Society (PACCS)', 14, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const subHeader = [
    society?.societyCode ? `Code: ${society.societyCode}` : '',
    society?.address || '',
    society?.taluk ? `Taluk: ${society.taluk}` : '',
    society?.district ? `District: ${society.district}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  if (subHeader) {
    doc.text(subHeader, 14, 19.5);
  }

  doc.setDrawColor(200, 210, 220);
  doc.line(14, 22, pageWidth - 14, 22);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(title, 14, 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Filters: ${filtersSummary || 'All Records'}`, 14, 33);
  doc.text(`Generated: ${generatedAt}`, pageWidth - 14, 33, { align: 'right' });
  doc.setTextColor(15, 23, 42);

  const bodyRows = rows.map((r) => columns.map((c) => String(r[c.key] ?? '')));
  if (totalsRow) {
    bodyRows.push(columns.map((c) => String(totalsRow[c.key] ?? '')));
  }

  const columnStyles: Record<number, { halign: 'left' | 'right' | 'center' }> = {};
  columns.forEach((c, idx) => {
    columnStyles[idx] = { halign: c.align || (c.isNumeric ? 'right' : 'left') };
  });

  autoTable(doc, {
    startY: 37,
    head: [columns.map((c) => c.header)],
    body: bodyRows,
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
    },
    headStyles: {
      fillColor: [15, 81, 50],
      textColor: 255,
      fontStyle: 'bold',
    },
    columnStyles,
    didParseCell: (data) => {
      if (totalsRow && data.section === 'body' && data.row.index === bodyRows.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = [241, 245, 249];
      }
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        pageWidth - 14,
        doc.internal.pageSize.getHeight() - 8,
        { align: 'right' }
      );
      doc.text(
        society?.societyName || 'PACCS KCC Loan Management System',
        14,
        doc.internal.pageSize.getHeight() - 8
      );
    },
  });

  if (includeSignatures) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 120;
    const pageHeight = doc.internal.pageSize.getHeight();
    let sigY = finalY + 18;
    if (sigY + 18 > pageHeight - 15) {
      doc.addPage();
      sigY = 30;
    }
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.line(14, sigY, 64, sigY);
    doc.text('Prepared By (Clerk / Staff)', 14, sigY + 5);

    doc.line(pageWidth / 2 - 25, sigY, pageWidth / 2 + 25, sigY);
    doc.text('Verified By (Accountant)', pageWidth / 2 - 25, sigY + 5);

    doc.line(pageWidth - 64, sigY, pageWidth - 14, sigY);
    doc.text('Authorized Signatory / Secretary', pageWidth - 64, sigY + 5);
  }

  doc.save(`${fileName}.pdf`);
}
