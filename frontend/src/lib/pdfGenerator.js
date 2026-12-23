import { jsPDF } from "jspdf";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

// Fetch a logo path from object storage and return { dataUrl, w, h } sized to fit a small square (~26mm).
export const fetchLogoDataUrl = async (logoPath) => {
  if (!logoPath) return null;
  try {
    const res = await fetch(`${BACKEND_URL}/api/public/libraries/photo/${logoPath}`);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.readAsDataURL(blob);
    });
    return { dataUrl, format: blob.type.includes("png") ? "PNG" : "JPEG" };
  } catch {
    return null;
  }
};

const drawLogo = (doc, logo) => {
  if (!logo) return;
  try { doc.addImage(logo.dataUrl, logo.format, 20, 10, 22, 22); } catch { /* ignore */ }
};

export const generateFeeReceipt = async (fee, user, libraryName, logoPath) => {
  const doc = new jsPDF();

  const header = libraryName
    || fee?.library_name
    || user?.library_name
    || user?.library?.name
    || "Library";
  const path = logoPath || fee?.library_logo_path || user?.library?.logo_path;
  const logo = await fetchLogoDataUrl(path);
  drawLogo(doc, logo);

  doc.setFontSize(22);
  doc.setTextColor(194, 65, 12);
  doc.text(header, 105, 20, { align: "center" });

  doc.setFontSize(12);
  doc.setTextColor(100, 116, 139);
  doc.text("Official Fee Receipt", 105, 28, { align: "center" });

  doc.setLineWidth(0.5);
  doc.setDrawColor(226, 232, 240);
  doc.line(20, 35, 190, 35);

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);

  const receiptNo = fee.receipt_number || `REC-TMP-${Math.floor(Math.random() * 10000)}`;
  const dateStr = fee.paid_at ? new Date(fee.paid_at).toLocaleDateString() : new Date().toLocaleDateString();

  doc.text(`Receipt No: ${receiptNo}`, 20, 45);
  doc.text(`Date: ${dateStr}`, 140, 45);

  doc.text("Student Information:", 20, 60);
  doc.setFontSize(10);
  doc.text(`Name: ${fee.user_name || user?.name || "Student"}`, 25, 68);
  doc.text(`Email: ${fee.user_email || user?.email || "N/A"}`, 25, 75);
  if (user?.student_number || fee.student_number) {
    doc.text(`Student ID: ${user?.student_number || fee.student_number}`, 25, 82);
  }

  doc.setFontSize(11);
  doc.text("Payment Details:", 20, 90);
  doc.setFontSize(10);
  doc.text(`Fee Month: ${fee.month}`, 25, 98);
  doc.text(`Amount Paid: Rs ${fee.amount.toFixed(2)}`, 25, 105);
  doc.text(`Payment Method: ${fee.payment_method || "CASH"}`, 25, 112);
  doc.text(`Status: ${fee.status}`, 25, 119);

  doc.setFontSize(12);
  doc.setTextColor(16, 185, 129);
  doc.text("Thank you for your payment!", 105, 140, { align: "center" });

  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text("This is an auto-generated digital receipt.", 105, 280, { align: "center" });

  const slug = header.replace(/[^A-Za-z0-9]+/g, "_");
  doc.save(`${receiptNo}_${slug}.pdf`);
};

export const generateBalanceSheet = async (sheet, library) => {
  const doc = new jsPDF();
  const header = library?.name || "Library";
  const logo = await fetchLogoDataUrl(library?.logo_path);
  drawLogo(doc, logo);

  doc.setFontSize(22); doc.setTextColor(194, 65, 12);
  doc.text(header, 105, 20, { align: "center" });
  doc.setFontSize(12); doc.setTextColor(100, 116, 139);
  const periodLabel = { monthly: "Monthly", quarterly: "Quarterly", yearly: "Yearly" }[sheet.period] || "";
  doc.text(`${periodLabel} Balance Sheet · ${sheet.year || ""}`, 105, 28, { align: "center" });

  doc.setLineWidth(0.5); doc.setDrawColor(226, 232, 240);
  doc.line(20, 35, 190, 35);

  // Totals block
  doc.setFontSize(11); doc.setTextColor(15, 23, 42);
  doc.text("Summary", 20, 45);
  doc.setFontSize(10);
  const totals = [
    ["Total Income", `Rs ${sheet.totals.income.toFixed(2)}`],
    ["Total Expense", `Rs ${sheet.totals.expense.toFixed(2)}`],
    ["Net " + (sheet.totals.net >= 0 ? "Profit" : "Loss"), `Rs ${Math.abs(sheet.totals.net).toFixed(2)}`],
    ["Accounts Receivable", `Rs ${(sheet.accounts_receivable?.amount || 0).toFixed(2)} (${sheet.accounts_receivable?.students || 0} students)`],
  ];
  let y = 53;
  totals.forEach(([k, v]) => { doc.text(k, 25, y); doc.text(v, 150, y, { align: "right" }); y += 7; });

  // Period breakdown
  y += 6; doc.line(20, y, 190, y); y += 8;
  doc.setFontSize(11); doc.text(`${periodLabel} Breakdown`, 20, y); y += 8;
  doc.setFontSize(9);
  doc.text("Period", 25, y); doc.text("Income", 90, y, { align: "right" });
  doc.text("Expense", 130, y, { align: "right" }); doc.text("Net", 180, y, { align: "right" });
  y += 4; doc.line(20, y, 190, y); y += 6;
  doc.setFontSize(10);
  (sheet.periods || []).forEach((p) => {
    if (y > 260) { doc.addPage(); y = 20; }
    doc.text(p.period, 25, y);
    doc.text(`Rs ${p.income.toFixed(2)}`, 90, y, { align: "right" });
    doc.text(`Rs ${p.expense.toFixed(2)}`, 130, y, { align: "right" });
    doc.text(`Rs ${p.net.toFixed(2)}`, 180, y, { align: "right" });
    y += 6;
  });

  // Categories
  y += 6; doc.line(20, y, 190, y); y += 8;
  doc.setFontSize(11); doc.text("Income by Category", 20, y); y += 6;
  doc.setFontSize(10);
  (sheet.income_categories || []).forEach((c) => {
    if (y > 275) { doc.addPage(); y = 20; }
    doc.text(c.category, 25, y); doc.text(`Rs ${c.amount.toFixed(2)}`, 180, y, { align: "right" }); y += 6;
  });
  y += 4;
  doc.setFontSize(11); doc.text("Expense by Category", 20, y); y += 6;
  doc.setFontSize(10);
  (sheet.expense_categories || []).forEach((c) => {
    if (y > 275) { doc.addPage(); y = 20; }
    doc.text(c.category, 25, y); doc.text(`Rs ${c.amount.toFixed(2)}`, 180, y, { align: "right" }); y += 6;
  });

  doc.setFontSize(9); doc.setTextColor(148, 163, 184);
  doc.text(`Generated ${new Date().toLocaleString()}`, 105, 288, { align: "center" });

  const slug = header.replace(/[^A-Za-z0-9]+/g, "_");
  doc.save(`BalanceSheet_${sheet.year || ""}_${slug}.pdf`);
};

export const generatePayslip = async (payroll, staff) => {
  const doc = new jsPDF();

  const header = payroll?.library_name || "Library";
  const logo = await fetchLogoDataUrl(payroll?.library_logo_path);
  drawLogo(doc, logo);

  doc.setFontSize(22);
  doc.setTextColor(194, 65, 12);
  doc.text(header, 105, 20, { align: "center" });

  doc.setFontSize(12);
  doc.setTextColor(100, 116, 139);
  doc.text("Staff Payslip", 105, 28, { align: "center" });

  doc.setLineWidth(0.5);
  doc.setDrawColor(226, 232, 240);
  doc.line(20, 35, 190, 35);

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Payslip No: ${payroll.payslip_number}`, 20, 45);
  doc.text(`Period: ${payroll.month_label}`, 140, 45);

  doc.setFontSize(11);
  doc.text("Library:", 20, 58);
  doc.setFontSize(10);
  doc.text(payroll.library_name || "—", 25, 66);
  if (payroll.library_code) doc.text(`Code: ${payroll.library_code}`, 25, 73);
  if (payroll.library_city) doc.text(`City: ${payroll.library_city}`, 25, 80);
  if (payroll.library_phone) doc.text(`Phone: ${payroll.library_phone}`, 25, 87);

  doc.setFontSize(11);
  doc.text("Staff:", 110, 58);
  doc.setFontSize(10);
  doc.text(`Name: ${staff.name}`, 115, 66);
  doc.text(`Role: ${staff.role || "Staff"}`, 115, 73);
  if (staff.phone) doc.text(`Phone: ${staff.phone}`, 115, 80);
  if (staff.email) doc.text(`Email: ${staff.email}`, 115, 87);

  doc.setLineWidth(0.3);
  doc.setDrawColor(226, 232, 240);
  doc.line(20, 100, 190, 100);

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text("Attendance", 20, 110);

  doc.setFontSize(10);
  const rows = [
    ["Days in month", `${payroll.days_in_month}`],
    ["Days present", `${payroll.present_days}`],
    ["Days absent", `${payroll.absent_days}`],
  ];
  let y = 120;
  rows.forEach(([k, v]) => {
    doc.text(k, 25, y);
    doc.text(v, 100, y);
    y += 7;
  });

  doc.setLineWidth(0.3);
  doc.line(20, y + 2, 190, y + 2);
  y += 12;

  doc.setFontSize(11);
  doc.text("Payroll", 20, y);
  y += 10;
  doc.setFontSize(10);
  const money = [
    ["Gross monthly wage", `Rs ${payroll.gross_wage.toFixed(2)}`],
    ["Per-day rate", `Rs ${payroll.per_day_rate.toFixed(2)}`],
    [`Deduction (${payroll.absent_days} absent day${payroll.absent_days === 1 ? "" : "s"})`, `- Rs ${payroll.deduction.toFixed(2)}`],
  ];
  money.forEach(([k, v]) => {
    doc.text(k, 25, y);
    doc.text(v, 150, y, { align: "right" });
    y += 7;
  });

  y += 4;
  doc.setLineWidth(0.5);
  doc.setDrawColor(15, 23, 42);
  doc.line(20, y, 190, y);
  y += 10;

  doc.setFontSize(13);
  doc.setTextColor(16, 185, 129);
  doc.text("Net Pay", 25, y);
  doc.text(`Rs ${payroll.net_pay.toFixed(2)}`, 185, y, { align: "right" });

  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text("Auto-generated payslip · Please retain for your records.", 105, 280, { align: "center" });

  doc.save(`${payroll.payslip_number}_${staff.name.replace(/\s+/g, "_")}.pdf`);
};
