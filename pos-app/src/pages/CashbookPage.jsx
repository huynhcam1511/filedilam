import React, { useEffect, useMemo, useState } from 'react';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { ChevronDown, MoreVertical, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { db } from '../firebase';
import { EXPENSE_GROUPS } from './CoreOperationsPages';
import SaasSelect from '../components/SaaSSelect';
import FilterDropdown from '../components/FilterDropdown';
import SideDrawer from '../components/SideDrawer';
import ConfirmDialog from '../components/ConfirmDialog';

const PARTNER_TYPE_OPTIONS = [
  { value: 'customer', label: 'Khách hàng' },
  { value: 'supplier', label: 'Nhà cung cấp (NCC)' },
  { value: 'staff', label: 'Nhân viên' },
  { value: 'other', label: 'Khác' },
];

const PARTNER_TYPE_LABELS = {
  customer: 'Khách hàng',
  supplier: 'NCC',
  staff: 'Nhân viên',
  other: 'Khác',
};

const PARTNER_DEFAULT_NAMES = {
  customer: 'Khách lẻ',
  supplier: 'Nhà cung cấp',
  staff: 'Nhân viên',
  other: 'Đối tác khác',
};

function getTodayDmy() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function getCurrentTimeHm() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function parseDmyStrict(val) {
  const s = String(val || '').trim();
  if (!s) return null;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return null;
  }
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return null;
  }
  return null;
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default function CashbookPage({
  user = null,
  wsId,
  cashbook,
  catalogs,
  partners = [],
  orders = [],
  stockIns = [],
  branchId = '',
  isDemoMode,
  onLocalAdd,
  onLocalDelete,
  defaultCollectorName = '',
}) {
  const resolvedDefaultCollector = (defaultCollectorName || '').trim() || 'Chủ cửa hàng';

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [confirmDeleteRow, setConfirmDeleteRow] = useState(null);

  const [type, setType] = useState('in');
  const [expenseGroup, setExpenseGroup] = useState('Nhập hàng');
  const [accountLabel, setAccountLabel] = useState(() => {
    const defAcc = (catalogs?.paymentAccounts || []).find((a) => a.isDefault) || (catalogs?.paymentAccounts || [])[0];
    return defAcc?.label || 'Tiền mặt tại két';
  });
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [partnerType, setPartnerType] = useState('customer');
  const [partnerId, setPartnerId] = useState('');
  const [partner, setPartner] = useState('');
  const [includeInPnl, setIncludeInPnl] = useState(true);

  const [showExtended, setShowExtended] = useState(false);
  const [docDate, setDocDate] = useState(() => getTodayDmy());
  const [collectorName, setCollectorName] = useState(resolvedDefaultCollector);
  const [refCode, setRefCode] = useState('');
  const [txnNote, setTxnNote] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!drawerOpen) {
      setCollectorName(resolvedDefaultCollector);
    }
  }, [resolvedDefaultCollector, drawerOpen]);

  const dynamicExpenses = useMemo(() => {
    if (Array.isArray(catalogs?.expenseCategories) && catalogs.expenseCategories.length) {
      return catalogs.expenseCategories;
    }
    return EXPENSE_GROUPS.map((g, i) => ({
      id: `EXP-${i}`,
      name: g,
      kind: ['Mặt bằng', 'Nhân viên', 'Điện nước', 'Internet & POS'].includes(g) ? 'fixed' : 'variable',
    }));
  }, [catalogs]);

  const fixedExpenses = useMemo(() => dynamicExpenses.filter((e) => e.kind === 'fixed'), [dynamicExpenses]);
  const variableExpenses = useMemo(() => dynamicExpenses.filter((e) => e.kind !== 'fixed'), [dynamicExpenses]);
  const incomeSources = useMemo(
    () =>
      Array.isArray(catalogs?.incomeSources) && catalogs.incomeSources.length
        ? catalogs.incomeSources
        : ['Thu nợ khách', 'Thu đặt tiệc / ship', 'Hoàn tiền NCC', 'Thu khác'],
    [catalogs]
  );
  const paymentAccounts = useMemo(
    () =>
      Array.isArray(catalogs?.paymentAccounts) && catalogs.paymentAccounts.length
        ? catalogs.paymentAccounts
        : [
            { id: 'cash', label: 'Tiền mặt tại két' },
            { id: 'bank', label: 'Tài khoản VietQR chính' },
          ],
    [catalogs]
  );

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  const formatDateVN = (val) => {
    const parsed = parseDmyStrict(val);
    if (parsed) return parsed;
    const s = String(val || '').trim();
    return s;
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (cashbook || []).filter((c) => {
      if (c.type !== 'in' && c.type !== 'out') return false;
      const matchType = typeFilter === 'ALL' || c.type === typeFilter;
      const matchQ =
        !q ||
        (c.id || '').toLowerCase().includes(q) ||
        (c.title || '').toLowerCase().includes(q) ||
        (c.partner || '').toLowerCase().includes(q) ||
        (c.collectorName || '').toLowerCase().includes(q) ||
        (c.refCode || '').toLowerCase().includes(q);
      return matchType && matchQ;
    });
  }, [cashbook, query, typeFilter]);

  const cashTotals = useMemo(() => {
    const totalIn = filtered.filter((c) => c.type === 'in').reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const totalOut = filtered.filter((c) => c.type === 'out').reduce((s, c) => s + (Number(c.amount) || 0), 0);
    return { totalIn, totalOut, net: totalIn - totalOut };
  }, [filtered]);

  const printCashVoucher = (entry) => {
    const win = window.open('', '_blank', 'width=460,height=680');
    if (!win) return;
    const isOut = entry.type === 'out';
    const voucherHeading = isOut ? 'PHIẾU CHI TIỀN' : 'PHIẾU THU TIỀN';
    const partnerRole = PARTNER_TYPE_LABELS[entry.partnerType] || 'Đối tượng';
    const pnlLabel = entry.includeInPnl === false ? 'Không hạch toán Lãi / Lỗ' : 'Có hạch toán Lãi / Lỗ';

    win.document.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(voucherHeading)} ${escapeHtml(entry.id)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; font-size: 12px; color: #0f172a; max-width: 420px; margin: 0 auto; }
    .header { text-align: center; border-bottom: 1px dashed #cbd5e1; padding-bottom: 12px; margin-bottom: 12px; }
    .header h2 { margin: 0 0 4px; font-size: 16px; letter-spacing: 0.4px; }
    .meta { font-size: 11px; color: #475569; }
    .row { display: flex; justify-content: space-between; gap: 12px; padding: 4px 0; }
    .label { color: #64748b; }
    .value { font-weight: 600; text-align: right; }
    .amount-box { margin: 12px 0; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; }
    .amount-val { font-size: 16px; font-weight: 700; }
    .signs { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 24px; text-align: center; font-size: 11px; color: #475569; }
    .sign-line { margin-top: 42px; font-weight: 600; color: #0f172a; }
    hr { border: none; border-top: 1px dashed #cbd5e1; margin: 10px 0; }
  </style>
</head>
<body>
  <div class="header">
    <h2>${escapeHtml(voucherHeading)}</h2>
    <div class="meta">Mã phiếu: <strong>${escapeHtml(entry.id)}</strong> • Ngày: ${escapeHtml(entry.date)}</div>
  </div>
  <div class="row"><span class="label">Nội dung:</span><span class="value">${escapeHtml(entry.title)}</span></div>
  ${entry.expenseGroup ? `<div class="row"><span class="label">Nhóm chi phí:</span><span class="value">${escapeHtml(entry.expenseGroup)}</span></div>` : ''}
  <div class="row"><span class="label">${escapeHtml(partnerRole)}:</span><span class="value">${escapeHtml(entry.partner || 'Khách lẻ')}</span></div>
  <div class="row"><span class="label">Người lập phiếu:</span><span class="value">${escapeHtml(entry.collectorName || 'Chủ cửa hàng')}</span></div>
  <div class="row"><span class="label">Quỹ / Tài khoản:</span><span class="value">${escapeHtml(entry.accountLabel || 'Tiền mặt tại két')}</span></div>
  <div class="row"><span class="label">Hạch toán P&amp;L:</span><span class="value">${escapeHtml(pnlLabel)}</span></div>
  ${entry.refCode ? `<div class="row"><span class="label">Mã tham chiếu:</span><span class="value">${escapeHtml(entry.refCode)}</span></div>` : ''}
  ${entry.note ? `<div class="row"><span class="label">Ghi chú:</span><span class="value">${escapeHtml(entry.note)}</span></div>` : ''}
  <div class="amount-box">
    <span class="label">Số tiền (${isOut ? 'Chi' : 'Thu'}):</span>
    <span class="amount-val">${escapeHtml(formatVnd(entry.amount))}</span>
  </div>
  <div class="signs">
    <div>
      <div>Người ${isOut ? 'nhận tiền' : 'nộp tiền'}</div>
      <div class="sign-line">${escapeHtml(entry.partner || '')}</div>
    </div>
    <div>
      <div>Người lập phiếu</div>
      <div class="sign-line">${escapeHtml(entry.collectorName || 'Chủ cửa hàng')}</div>
    </div>
  </div>
  <script>window.print();</script>
</body>
</html>`);
    win.document.close();
  };

  const resetForm = () => {
    setTitle('');
    setAmount('');
    setPartnerType('customer');
    setPartnerId('');
    setPartner('');
    setIncludeInPnl(true);
    setShowExtended(false);
    setDocDate(getTodayDmy());
    setCollectorName(resolvedDefaultCollector);
    setRefCode('');
    setTxnNote('');
    setFormError('');
  };

  const openNewDrawer = () => {
    setFormError('');
    setDocDate((prev) => prev || getTodayDmy());
    setCollectorName(resolvedDefaultCollector);
    setShowExtended(false);
    setDrawerOpen(true);
  };

  const saveEntry = async ({ shouldPrint = false } = {}) => {
    if (saving) return;
    const cleanTitle = title.trim();
    const numericAmount = Number(amount);
    if (!cleanTitle) {
      setFormError('Vui lòng nhập nội dung giao dịch.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Vui lòng nhập số tiền hợp lệ lớn hơn 0.');
      return;
    }
    const rawDate = docDate.trim();
    const parsedDate = rawDate ? parseDmyStrict(rawDate) : getTodayDmy();
    if (!parsedDate) {
      setFormError('Ngày chứng từ phải đúng định dạng dd/mm/yyyy (ví dụ: 25/12/2026).');
      setShowExtended(true);
      return;
    }

    setFormError('');
    setSaving(true);
    try {
      const id = `TXN-${Date.now().toString().slice(-6)}`;
      const cleanRef = refCode.trim();
      const matchedOrder = (orders || []).find((o) => o.id === cleanRef);
      const matchedStockIn = (stockIns || []).find((s) => s.id === cleanRef);
      const refOrderId = matchedOrder?.id || (/^(POS|DH)-/i.test(cleanRef) ? cleanRef : '');
      const refStockInId = matchedStockIn?.id || (/^(STK|MFG|EXP|CHK)-/i.test(cleanRef) ? cleanRef : '');
      const matchedAccount = paymentAccounts.find((a) => a.label === accountLabel);
      const matchedExpCat =
        type === 'out' ? dynamicExpenses.find((e) => e.name === expenseGroup) : null;
      const matchedPartner =
        (partnerId && (partners || []).find((p) => p.id === partnerId)) ||
        (partners || []).find(
          (p) => partner.trim() && String(p.name || '').toLowerCase() === partner.trim().toLowerCase()
        );

      const entry = {
        id,
        type,
        ...(type === 'out' ? { expenseGroup, categoryId: matchedExpCat?.id || expenseGroup } : { categoryId: title.trim() || 'CAT-THU-KHAC' }),
        accountId: matchedAccount?.id || (accountLabel.toLowerCase().includes('vietqr') ? 'bank' : 'cash'),
        accountLabel,
        title: cleanTitle,
        amount: numericAmount,
        partnerType,
        partnerId: matchedPartner?.id || partnerId || '',
        partner: partner.trim() || PARTNER_DEFAULT_NAMES[partnerType] || 'Khách lẻ',
        staffId: user?.uid || '',
        collectorName: collectorName.trim() || resolvedDefaultCollector,
        branchId: branchId || '',
        includeInPnl: Boolean(includeInPnl),
        refCode: cleanRef,
        refOrderId,
        refStockInId,
        note: txnNote.trim(),
        date: parsedDate,
        dateStr: parsedDate,
        time: getCurrentTimeHm(),
      };

      if (!isDemoMode && wsId && user?.uid) {
        await setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', id), {
          ...entry,
          createdAt: serverTimestamp(),
        });
      }
      onLocalAdd?.(entry);

      if (shouldPrint) {
        printCashVoucher(entry);
      }

      resetForm();
      setDrawerOpen(false);
    } catch (err) {
      setFormError('Không thể lưu giao dịch: ' + (err?.message || 'Thử lại sau'));
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await saveEntry({ shouldPrint: false });
  };

  const handleDelete = async (id) => {
    setOpenMenuId(null);
    if (!isDemoMode && wsId && user?.uid) {
      await deleteDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', id));
    }
    onLocalDelete?.(id);
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng chuẩn Full-Bleed SaaS */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã phiếu, nội dung, đối tượng..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <FilterDropdown
            label="Phân loại"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: 'ALL', label: 'Tất cả' },
              { value: 'in', label: 'Sổ Thu' },
              { value: 'out', label: 'Sổ Chi' },
            ]}
          />
        </div>

        <button
          type="button"
          onClick={openNewDrawer}
          className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Ghi Thu / Chi
        </button>
      </header>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-5 py-3 border-b border-slate-100 bg-slate-50/50 flex-shrink-0">
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-light text-slate-900">Tổng Thu</p>
          <p className="text-base font-bold font-heading text-emerald-700 tabular-nums mt-0.5">
            {formatVnd(cashTotals.totalIn)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-light text-slate-900">Tổng Chi</p>
          <p className="text-base font-bold font-heading text-rose-600 tabular-nums mt-0.5">
            {formatVnd(cashTotals.totalOut)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-light text-slate-900">Chênh lệch Thu – Chi</p>
          <p className={`text-base font-bold font-heading tabular-nums mt-0.5 ${cashTotals.net >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
            {formatVnd(cashTotals.net)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-light text-slate-900">Số phiếu Thu / Chi</p>
          <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">{filtered.length} phiếu</p>
        </div>
      </div>

      {/* Full-Bleed Table */}
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700">
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">Mã phiếu</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">Ngày</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">Phân loại</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">Nội dung</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">Đối tượng</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right">Số tiền</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr
                key={c.id}
                className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
              >
                <td className="px-3.5 py-2.5 text-xs font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                  {c.id || '-'}
                </td>
                <td className="px-3.5 py-2.5 text-xs font-light text-slate-900 tabular-nums whitespace-nowrap">
                  {c.dateStr || formatDateVN(c.date) || '-'}
                </td>
                <td className="px-3.5 py-2.5 text-xs font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        c.type === 'in'
                          ? 'bg-emerald-600'
                          : c.type === 'out'
                          ? 'bg-rose-500'
                          : 'bg-amber-500'
                      }`}
                    />
                    <span
                      className={
                        c.type === 'in'
                          ? 'text-emerald-700'
                          : c.type === 'out'
                          ? 'text-rose-600'
                          : 'text-amber-600'
                      }
                    >
                      {c.type === 'in' ? 'Thu tiền' : c.type === 'out' ? 'Chi tiền' : 'Công nợ'}
                    </span>
                  </span>
                </td>
                <td className="px-3.5 py-2.5 text-xs font-normal text-slate-900">
                  <div>{c.title}</div>
                  {c.source === 'pos_order' && (c.refOrderId || c.orderId) ? (
                    <div className="text-[11px] font-mono font-light text-slate-900 mt-0.5">
                      Đơn hàng: {c.refOrderId || c.orderId}
                    </div>
                  ) : c.includeInPnl === false ? (
                    <div className="text-[11px] font-light text-slate-900 mt-0.5">Không tính Lãi/Lỗ</div>
                  ) : (c.refOrderId || c.refStockInId) ? (
                    <div className="text-[11px] font-mono font-light text-slate-900 mt-0.5">
                      Tham chiếu: {c.refOrderId || c.refStockInId}
                    </div>
                  ) : null}
                </td>
                <td className="px-3.5 py-2.5 text-xs font-normal text-slate-900">
                  <div>{c.partner || 'Khách lẻ'}</div>
                  {c.collectorName && (
                    <div className="text-[11px] font-light text-slate-900 mt-0.5">Người lập: {c.collectorName}</div>
                  )}
                </td>
                <td
                  className={`px-3.5 py-2.5 text-right text-xs font-medium tabular-nums whitespace-nowrap ${
                    c.type === 'in'
                      ? 'text-emerald-700'
                      : c.type === 'out'
                      ? 'text-rose-600'
                      : 'text-amber-600'
                  }`}
                >
                  {formatVnd(c.amount)}
                </td>
                <td className="px-3.5 py-2.5 text-right relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenuId(openMenuId === c.id ? null : c.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                    aria-label="Tùy chọn phiếu"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {openMenuId === c.id && (
                    <div className="absolute right-4 top-10 z-40 w-max min-w-[168px] rounded-xl border border-slate-200/90 bg-white shadow-xl p-1.5 text-left whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          printCashVoucher(c);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="w-3.5 h-3.5 text-slate-500" />
                        <span>In phiếu Thu / Chi</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          setConfirmDeleteRow(c);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa giao dịch</span>
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                  Chưa có giao dịch thu chi nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Ghi Phiếu Thu / Chi"
        subtitle="Ghi nhận dòng tiền và hạch toán sổ quỹ"
        onSubmit={handleSubmit}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => saveEntry({ shouldPrint: true })}
              className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] hover:opacity-90 text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Lưu &amp; In phiếu</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold disabled:opacity-60"
            >
              Lưu Giao Dịch
            </button>
          </>
        }
      >
        {formError && (
          <div className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-700">
            {formError}
          </div>
        )}

        {/* Tier 1: Always visible */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Loại giao dịch</label>
          <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-slate-100 p-0.5">
            {[
              { id: 'in', label: 'Thu tiền' },
              { id: 'out', label: 'Chi tiền' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setType(opt.id)}
                className={`h-8 rounded-md text-xs font-semibold transition ${
                  type === opt.id
                    ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {type === 'out' && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nhóm chi phí</label>
            <SaasSelect
              value={expenseGroup}
              size="md"
              onChange={setExpenseGroup}
              options={[
                ...variableExpenses.map((grp) => ({ value: grp.name, label: `Biến phí • ${grp.name}` })),
                ...fixedExpenses.map((grp) => ({ value: grp.name, label: `Định phí • ${grp.name}` })),
              ]}
            />
          </div>
        )}

        {type === 'in' && incomeSources.length > 0 && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Chọn nhanh nguồn thu</label>
            <SaasSelect
              value={incomeSources.includes(title) ? title : ''}
              size="md"
              placeholder="Chọn nguồn thu..."
              onChange={setTitle}
              options={incomeSources.map((src) => ({ value: src, label: src }))}
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={type === 'in' ? 'VD: Thu tiền đặt cọc, hoàn tiền...' : 'VD: Trả tiền điện, mua nguyên liệu...'}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Số tiền *</label>
            <input
              type="number"
              required
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Đối tượng nộp / nhận</label>
            <SaasSelect
              value={partnerType}
              size="md"
              onChange={(val) => {
                setPartnerType(val);
                setPartnerId('');
              }}
              options={PARTNER_TYPE_OPTIONS}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tên đối tượng</label>
            <input
              type="text"
              value={partner}
              onChange={(e) => {
                setPartner(e.target.value);
                setPartnerId('');
              }}
              placeholder={PARTNER_DEFAULT_NAMES[partnerType] || 'Nhập tên đối tượng'}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {(partnerType === 'customer' || partnerType === 'supplier') &&
              (partners || []).some((p) => (partnerType === 'supplier' ? p.kind === 'supplier' : p.kind !== 'supplier')) && (
                <div className="mt-1">
                  <SaasSelect
                    value={partnerId}
                    size="sm"
                    placeholder="Chọn từ danh bạ..."
                    onChange={(pid) => {
                      setPartnerId(pid);
                      const found = (partners || []).find((p) => p.id === pid);
                      if (found) setPartner(found.name || '');
                    }}
                    options={(partners || [])
                      .filter((p) => (partnerType === 'supplier' ? p.kind === 'supplier' : p.kind !== 'supplier'))
                      .map((p) => ({ value: p.id, label: `${p.name}${p.phone ? ` (${p.phone})` : ''}` }))}
                  />
                </div>
              )}
          </div>
        </div>

        <label className="flex items-center gap-2.5 pt-3 border-t border-slate-100 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeInPnl}
            onChange={(e) => setIncludeInPnl(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 accent-[var(--fdl-primary)]"
          />
          <span className="text-xs font-medium text-slate-900">Hạch toán vào Báo cáo Lãi / Lỗ</span>
        </label>

        {/* Tier 2: Collapsible Extended Info (closed by default) */}
        <div className="border-t border-slate-200 pt-3">
          <button
            type="button"
            aria-expanded={showExtended}
            onClick={() => setShowExtended((prev) => !prev)}
            className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-slate-700 hover:text-[var(--fdl-primary-text)] transition"
          >
            <span>Thông tin mở rộng</span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                showExtended ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showExtended && (
            <div className="mt-3 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tài khoản / Quỹ thanh toán</label>
                <SaasSelect
                  value={accountLabel}
                  size="md"
                  onChange={setAccountLabel}
                  options={paymentAccounts.map((acc) => ({ value: acc.label, label: acc.label }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày chứng từ (dd/mm/yyyy)</label>
                  <input
                    type="text"
                    value={docDate}
                    maxLength={10}
                    onChange={(e) => setDocDate(e.target.value)}
                    onBlur={() => {
                      const parsed = parseDmyStrict(docDate);
                      if (parsed) setDocDate(parsed);
                    }}
                    placeholder="dd/mm/yyyy"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Người lập phiếu</label>
                  <input
                    type="text"
                    value={collectorName}
                    onChange={(e) => setCollectorName(e.target.value)}
                    placeholder="Chủ cửa hàng"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã tham chiếu / Số HĐ</label>
                  <input
                    type="text"
                    value={refCode}
                    onChange={(e) => setRefCode(e.target.value)}
                    placeholder="VD: HD-0012"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú chi tiết</label>
                  <input
                    type="text"
                    value={txnNote}
                    onChange={(e) => setTxnNote(e.target.value)}
                    placeholder="Ghi chú thêm..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(confirmDeleteRow)}
        tone="danger"
        title="Xác nhận xóa giao dịch Thu – Chi"
        description={
          confirmDeleteRow
            ? `Bạn chắc chắn muốn xóa giao dịch ${confirmDeleteRow.id} ("${confirmDeleteRow.title}" — ${formatVnd(confirmDeleteRow.amount)})? Thao tác này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa giao dịch"
        onClose={() => setConfirmDeleteRow(null)}
        onConfirm={() => {
          if (confirmDeleteRow) handleDelete(confirmDeleteRow.id);
        }}
      />
    </div>
  );
}
