import React, { useState } from 'react';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { Plus, Trash2 } from 'lucide-react';
import { db } from '../firebase';

export default function CashbookPage({ wsId, cashbook, isDemoMode, onLocalAdd, onLocalDelete }) {
  const [type, setType] = useState('in');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [partner, setPartner] = useState('');

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !amount) return;
    const id = `cb-${Date.now().toString().slice(-6)}`;
    const entry = {
      id,
      type,
      title: title.trim(),
      amount: Number(amount) || 0,
      partner: partner.trim() || 'Khách lẻ',
      date: new Date().toISOString().slice(0, 10),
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
  };

  const handleDelete = async (id) => {
    if (isDemoMode) {
      onLocalDelete(id);
    } else {
      await deleteDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', id));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-4 bg-white rounded-lg border border-slate-200 p-4 space-y-3"
      >
        <div className="text-xs font-bold text-slate-900 uppercase tracking-wide">
          Ghi Phiếu Thu / Chi / Công Nợ
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'in', label: 'Thu tiền' },
            { id: 'out', label: 'Chi tiền' },
            { id: 'debt', label: 'Ghi nợ' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setType(opt.id)}
              className={`h-8 rounded-lg text-xs font-semibold border ${
                type === opt.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Nội dung (VD: Nhập đá viên, Trả tiền điện...)"
          className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
        />
        <input
          type="number"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Số tiền (VNĐ)"
          className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums"
        />
        <input
          type="text"
          value={partner}
          onChange={(e) => setPartner(e.target.value)}
          placeholder="Đối tác / Khách hàng (tùy chọn)"
          className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
        />
        <button
          type="submit"
          className="w-full h-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" /> Lưu Giao Dịch
        </button>
      </form>

      <div className="lg:col-span-8 bg-white rounded-lg border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900 uppercase tracking-wide">
            Sổ Thu – Chi &amp; Công nợ ({(cashbook || []).length})
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase">
              <tr>
                <th className="px-4 py-2.5">Ngày</th>
                <th className="px-4 py-2.5">Loại</th>
                <th className="px-4 py-2.5">Nội dung &amp; Đối tác</th>
                <th className="px-4 py-2.5 text-right">Số tiền</th>
                <th className="px-4 py-2.5 text-right">Xóa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(cashbook || []).map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{c.date || '-'}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        c.type === 'in'
                          ? 'bg-emerald-50 text-emerald-700'
                          : c.type === 'out'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {c.type === 'in' ? 'Thu' : c.type === 'out' ? 'Chi' : 'Nợ'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">{c.title}</div>
                    <div className="text-[11px] text-slate-400">{c.partner}</div>
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-bold tabular-nums whitespace-nowrap ${
                      c.type === 'in'
                        ? 'text-emerald-600'
                        : c.type === 'out'
                        ? 'text-rose-600'
                        : 'text-amber-600'
                    }`}
                  >
                    {formatVnd(c.amount)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5 inline" />
                    </button>
                  </td>
                </tr>
              ))}
              {(!cashbook || cashbook.length === 0) && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    Chưa có giao dịch thu chi nào.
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
