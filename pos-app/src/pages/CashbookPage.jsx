import React, { useMemo, useState } from 'react';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { MoreVertical, Plus, Search, Trash2, X } from 'lucide-react';
import { db } from '../firebase';
import { EXPENSE_GROUPS, classifyExpenseGroup } from './CoreOperationsPages';

export default function CashbookPage({ wsId, cashbook, catalogs, isDemoMode, onLocalAdd, onLocalDelete }) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);

  const [type, setType] = useState('in');
  const [expenseGroup, setExpenseGroup] = useState('Nhập hàng');
  const [accountLabel, setAccountLabel] = useState(() => {
    const defAcc = (catalogs?.paymentAccounts || []).find((a) => a.isDefault) || (catalogs?.paymentAccounts || [])[0];
    return defAcc?.label || 'Tiền mặt tại két';
  });
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [partner, setPartner] = useState('');

  const dynamicExpenses = useMemo(() => {
    if (Array.isArray(catalogs?.expenseCategories) && catalogs.expenseCategories.length) {
      return catalogs.expenseCategories;
    }
    return EXPENSE_GROUPS.map((g, i) => ({ id: `EXP-${i}`, name: g, kind: ['Mặt bằng', 'Nhân viên', 'Điện nước', 'Internet & POS'].includes(g) ? 'fixed' : 'variable' }));
  }, [catalogs]);

  const fixedExpenses = useMemo(() => dynamicExpenses.filter((e) => e.kind === 'fixed'), [dynamicExpenses]);
  const variableExpenses = useMemo(() => dynamicExpenses.filter((e) => e.kind !== 'fixed'), [dynamicExpenses]);
  const incomeSources = useMemo(
    () => (Array.isArray(catalogs?.incomeSources) && catalogs.incomeSources.length ? catalogs.incomeSources : ['Thu nợ khách', 'Thu đặt tiệc / ship', 'Hoàn tiền NCC', 'Thu khác']),
    [catalogs]
  );
  const paymentAccounts = useMemo(
    () => (Array.isArray(catalogs?.paymentAccounts) && catalogs.paymentAccounts.length ? catalogs.paymentAccounts : [{ id: 'cash', label: 'Tiền mặt tại két' }, { id: 'bank', label: 'Tài khoản VietQR chính' }]),
    [catalogs]
  );

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';
  const formatDateVN = (val) => {
    const s = String(val || '').trim();
    if (!s) return '';
    const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[3].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[1]}`;
    return s;
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (cashbook || []).filter((c) => {
      if (c.type !== 'in' && c.type !== 'out') return false;
      const matchType = typeFilter === 'ALL' || c.type === typeFilter;
      const matchQ =
        !q ||
        (c.title || '').toLowerCase().includes(q) ||
        (c.partner || '').toLowerCase().includes(q);
      return matchType && matchQ;
    });
  }, [cashbook, query, typeFilter]);

  const cashTotals = useMemo(() => {
    const totalIn = filtered.filter((c) => c.type === 'in').reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const totalOut = filtered.filter((c) => c.type === 'out').reduce((s, c) => s + (Number(c.amount) || 0), 0);
    return { totalIn, totalOut, net: totalIn - totalOut };
  }, [filtered]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !amount) return;
    const prefix = type === 'debt' ? 'DEB' : 'TXN';
    const id = `${prefix}-${Date.now().toString().slice(-6)}`;
    const entry = {
      id,
      type,
      ...(type === 'out' ? { expenseGroup } : {}),
      accountLabel,
      title: title.trim(),
      amount: Number(amount) || 0,
      partner: partner.trim() || 'Khách lẻ',
      date: new Date().toISOString().slice(0, 10).split('-').reverse().join('/'),
    };
    if (isDemoMode) {
      onLocalAdd(entry);
    } else {
      await setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', id), {
        ...entry,
        createdAt: serverTimestamp(),
      });
    }
    setTitle('');
    setAmount('');
    setPartner('');
    setDrawerOpen(false);
  };

  const handleDelete = async (id) => {
    setOpenMenuId(null);
    if (isDemoMode) {
      onLocalDelete(id);
    } else {
      await deleteDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', id));
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng chuẩn Full-Bleed SaaS */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              name="cashbook-search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm nội dung, đối tác..."
              className="h-9 w-60 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-500 transition"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'in', label: 'Sổ Thu' },
              { id: 'out', label: 'Sổ Chi' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`h-9 px-3 rounded-lg text-xs font-medium border transition ${
                  typeFilter === f.id
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0"
        >
          <Plus className="w-3.5 h-3.5" /> Ghi Thu / Chi
        </button>
      </header>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-5 py-3 border-b border-slate-100 bg-slate-50/50 flex-shrink-0">
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Tổng Thu</p>
          <p className="text-base font-bold font-heading text-emerald-700 tabular-nums mt-0.5">
            {formatVnd(cashTotals.totalIn)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Tổng Chi</p>
          <p className="text-base font-bold font-heading text-rose-600 tabular-nums mt-0.5">
            {formatVnd(cashTotals.totalOut)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Chênh lệch Thu – Chi</p>
          <p className={`text-base font-bold font-heading tabular-nums mt-0.5 ${cashTotals.net >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
            {formatVnd(cashTotals.net)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Số phiếu Thu / Chi</p>
          <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">{filtered.length} phiếu</p>
        </div>
      </div>

      {/* Full-Bleed Table */}
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">Mã phiếu</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">Ngày</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">Phân loại</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">Nội dung</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">Đối tác</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200 text-right">Số tiền</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr
                key={c.id}
                className="group align-middle hover:bg-slate-50/70 [&>td]:border-b [&>td]:border-slate-100 transition-colors"
              >
                <td className="px-3 py-2 text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                  {c.id || '-'}
                </td>
                <td className="px-3 py-2 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                  {c.dateStr || formatDateVN(c.date) || '-'}
                </td>
                <td className="px-3 py-2 text-xs font-medium whitespace-nowrap">
                  <span
                    className={
                      c.type === 'in'
                        ? 'text-emerald-600'
                        : c.type === 'out'
                        ? 'text-rose-500'
                        : 'text-amber-600'
                    }
                  >
                    {c.type === 'in' ? 'Thu tiền' : c.type === 'out' ? 'Chi tiền' : 'Công nợ'}
                  </span>
                </td>
                <td className="px-3 py-2 text-xs font-normal text-slate-800">{c.title}</td>
                <td className="px-3 py-2 text-xs font-normal text-slate-500">{c.partner || 'Khách lẻ'}</td>
                <td
                  className={`px-3 py-2 text-right text-xs font-normal tabular-nums whitespace-nowrap ${
                    c.type === 'in'
                      ? 'text-emerald-600'
                      : c.type === 'out'
                      ? 'text-rose-500'
                      : 'text-amber-600'
                  }`}
                >
                  {formatVnd(c.amount)}
                </td>
                <td className="px-3 py-2 text-right relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenuId(openMenuId === c.id ? null : c.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {openMenuId === c.id && (
                    <div className="absolute right-4 top-10 z-40 w-36 rounded-2xl border border-slate-200/90 bg-white shadow-xl p-1.5 text-left">
                      <button
                        type="button"
                        onClick={() => handleDelete(c.id)}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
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
                <td colSpan={6} className="px-4 py-12 text-center text-xs text-slate-400">
                  Chưa có giao dịch thu chi nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Side Drawer trượt phải chuẩn ALOCAL */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30">
          <div className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col justify-between shadow-2xl">
            <form onSubmit={handleSubmit} className="flex flex-col h-full justify-between">
              <div className="p-5 space-y-4 overflow-y-auto">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                  <h3 className="text-base font-bold text-slate-900">Ghi Phiếu Thu / Chi</h3>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Loại giao dịch</label>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'in', label: 'Thu tiền' },
                      { id: 'out', label: 'Chi tiền' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setType(opt.id)}
                        className={`h-9 rounded-lg text-xs font-semibold border ${
                          type === opt.id
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                            : 'bg-white border-slate-200 text-slate-600'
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
                      <select
                        value={expenseGroup}
                        onChange={(e) => setExpenseGroup(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-emerald-600"
                      >
                        {variableExpenses.length > 0 && (
                          <optgroup label="Biến phí">
                            {variableExpenses.map((grp) => (
                              <option key={grp.id || grp.name} value={grp.name}>{grp.name}</option>
                            ))}
                          </optgroup>
                        )}
                        {fixedExpenses.length > 0 && (
                          <optgroup label="Định phí">
                            {fixedExpenses.map((grp) => (
                              <option key={grp.id || grp.name} value={grp.name}>{grp.name}</option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                  )}

                  {type === 'in' && incomeSources.length > 0 && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Chọn nhanh nguồn thu</label>
                      <div className="flex flex-wrap gap-1.5">
                        {incomeSources.map((src) => (
                          <button
                            key={src}
                            type="button"
                            onClick={() => setTitle(src)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                              title === src
                                ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {src}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tài khoản / Quỹ thanh toán</label>
                    <select
                      value={accountLabel}
                      onChange={(e) => setAccountLabel(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-emerald-600"
                    >
                      {paymentAccounts.map((acc) => (
                        <option key={acc.id || acc.label} value={acc.label}>{acc.label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Nhập hàng, Trả tiền điện..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Số tiền</label>
                  <input
                    type="number"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Đối tác / Khách hàng</label>
                  <input
                    type="text"
                    value={partner}
                    onChange={(e) => setPartner(e.target.value)}
                    placeholder="VD: NCC Minh Phát..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  Lưu Giao Dịch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
