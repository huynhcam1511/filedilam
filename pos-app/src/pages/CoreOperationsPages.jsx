import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Clock,
  CheckCircle2,
  Plus,
  Search,
  Truck,
  X,
  ArrowDownToLine,
} from 'lucide-react';
import { db } from '../firebase';
import { getTodayKey } from '../services/quota';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

/**
 * CORE 5: MỞ / CHỐT CA & BÀN GIAO KÉT TIỀN
 */
export function ShiftsPage({
  user,
  wsId,
  orders = [],
  cashbook = [],
  shifts = [],
  onLocalShiftAdd,
  onLocalShiftUpdate,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openingCash, setOpeningCash] = useState('500000');
  const [staffName, setStaffName] = useState(user?.displayName || 'Thu ngân ca');
  const [closingCash, setClosingCash] = useState('');
  const [closeNote, setCloseNote] = useState('');
  const [msg, setMsg] = useState('');

  const activeShift = useMemo(
    () => (shifts || []).find((s) => s.status === 'open') || null,
    [shifts]
  );

  const shiftStats = useMemo(() => {
    const cashSales = (orders || [])
      .filter((o) => (o.paymentMethod || 'cash') === 'cash')
      .reduce((s, o) => s + (Number(o.total) || 0), 0);
    const qrSales = (orders || [])
      .filter((o) => o.paymentMethod === 'vietqr' || o.paymentMethod === 'qr')
      .reduce((s, o) => s + (Number(o.total) || 0), 0);
    const cashOut = (cashbook || [])
      .filter((c) => c.type === 'out')
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const openAmt = Number(activeShift?.openingCash) || 0;
    const expectedCash = openAmt + cashSales - cashOut;
    return { cashSales, qrSales, cashOut, openAmt, expectedCash };
  }, [orders, cashbook, activeShift]);

  const handleOpenShift = async (e) => {
    e.preventDefault();
    const id = `CA-${Date.now().toString().slice(-6)}`;
    const record = {
      id,
      status: 'open',
      staffName: staffName.trim() || 'Thu ngân',
      openingCash: Number(openingCash) || 0,
      openedAtStr: new Date().toLocaleString('vi-VN'),
      date: getTodayKey(),
    };
    if (typeof onLocalShiftAdd === 'function') onLocalShiftAdd(record);
    if (user?.uid && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId, 'shifts', id), {
        ...record,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    setDrawerOpen(false);
    setMsg(`Đã mở ca ${id} thành công.`);
    setTimeout(() => setMsg(''), 2500);
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    if (!activeShift) return;
    const actual = Number(closingCash || shiftStats.expectedCash) || 0;
    const diff = actual - shiftStats.expectedCash;
    const patch = {
      status: 'closed',
      cashSales: shiftStats.cashSales,
      qrSales: shiftStats.qrSales,
      cashOut: shiftStats.cashOut,
      expectedCash: shiftStats.expectedCash,
      closingCash: actual,
      diff,
      note: closeNote.trim(),
      closedAtStr: new Date().toLocaleString('vi-VN'),
    };
    if (typeof onLocalShiftUpdate === 'function') {
      onLocalShiftUpdate(activeShift.id, patch);
    }
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'shifts', activeShift.id),
        { ...patch, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    setClosingCash('');
    setCloseNote('');
    setDrawerOpen(false);
    setMsg(`Đã chốt ca ${activeShift.id} & lưu biên bản bàn giao.`);
    setTimeout(() => setMsg(''), 3000);
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <span className={`w-2 h-2 rounded-full ${activeShift ? 'bg-emerald-500' : 'bg-slate-300'}`} />
            {activeShift ? `Đang mở ca: ${activeShift.id} (${activeShift.staffName})` : 'Chưa mở ca làm việc'}
          </span>
          {msg && <span className="text-xs font-semibold text-emerald-700">{msg}</span>}
        </div>
        <div className="flex items-center gap-2">
          {activeShift ? (
            <button
              type="button"
              onClick={() => {
                setClosingCash(String(shiftStats.expectedCash));
                setDrawerOpen(true);
              }}
              className="h-8 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Chốt Ca &amp; Bàn giao
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5" /> Mở Ca Mới
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Mã Ca</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Nhân viên</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Trạng thái</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Đầu ca</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Bán tiền mặt</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">VietQR</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Thực đếm</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Chênh lệch</th>
            </tr>
          </thead>
          <tbody>
            {shifts.map((s) => (
              <tr
                key={s.id}
                className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_#10b981] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
              >
                <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">{s.id}</td>
                <td className="px-4 py-3 text-xs font-medium text-slate-900">
                  <div>{s.staffName}</div>
                  <div className="text-[11px] text-slate-400">{s.openedAtStr || s.date}</div>
                </td>
                <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${s.status === 'open' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    <span>{s.status === 'open' ? 'Đang mở' : 'Đã chốt'}</span>
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-right tabular-nums">{formatVnd(s.openingCash)}</td>
                <td className="px-4 py-3 text-xs text-right tabular-nums">
                  {s.status === 'open' ? formatVnd(shiftStats.cashSales) : formatVnd(s.cashSales)}
                </td>
                <td className="px-4 py-3 text-xs text-right tabular-nums text-blue-600">
                  {s.status === 'open' ? formatVnd(shiftStats.qrSales) : formatVnd(s.qrSales)}
                </td>
                <td className="px-4 py-3 text-xs font-bold text-right tabular-nums">
                  {s.status === 'open' ? '—' : formatVnd(s.closingCash)}
                </td>
                <td
                  className={`px-4 py-3 text-xs font-bold text-right tabular-nums ${
                    s.status === 'open'
                      ? 'text-slate-400'
                      : Number(s.diff) === 0
                      ? 'text-emerald-700'
                      : Number(s.diff) > 0
                      ? 'text-blue-600'
                      : 'text-rose-600'
                  }`}
                >
                  {s.status === 'open' ? '—' : Number(s.diff) === 0 ? 'Khớp' : formatVnd(s.diff)}
                </td>
              </tr>
            ))}
            {shifts.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-xs text-slate-400">
                  Chưa có ca làm việc nào được ghi nhận. Bấm "Mở Ca Mới" để bắt đầu kiểm soát tiền két.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 flex justify-end">
          <form
            onSubmit={activeShift ? handleCloseShift : handleOpenShift}
            className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between"
          >
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                {activeShift ? `Chốt Ca ${activeShift.id}` : 'Mở Ca Làm Việc Mới'}
              </span>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 flex-1 overflow-y-auto text-xs">
              {!activeShift ? (
                <>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Nhân viên nhận ca</label>
                    <input
                      type="text"
                      required
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Tiền lẻ đầu két (VNĐ)</label>
                    <input
                      type="number"
                      min="0"
                      value={openingCash}
                      onChange={(e) => setOpeningCash(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-bold tabular-nums"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl p-3 bg-slate-50">
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-600">Tiền đầu ca</span>
                      <span className="font-bold tabular-nums">{formatVnd(shiftStats.openAmt)}</span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-600">Bán hàng tiền mặt</span>
                      <span className="font-bold text-emerald-700 tabular-nums">+{formatVnd(shiftStats.cashSales)}</span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="text-slate-600">Chi tiền mặt trong ca</span>
                      <span className="font-bold text-rose-600 tabular-nums">-{formatVnd(shiftStats.cashOut)}</span>
                    </div>
                    <div className="py-2 flex justify-between font-bold text-slate-900">
                      <span>Tiền mặt phải có trong két</span>
                      <span className="tabular-nums">{formatVnd(shiftStats.expectedCash)}</span>
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Tiền mặt thực đếm được (VNĐ)</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={closingCash}
                      onChange={(e) => setClosingCash(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Ghi chú bàn giao</label>
                    <input
                      type="text"
                      value={closeNote}
                      onChange={(e) => setCloseNote(e.target.value)}
                      placeholder="VD: Đủ tiền lẻ, đã gửi ngân hàng..."
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                </>
              )}
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button type="button" onClick={() => setDrawerOpen(false)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold">
                Hủy
              </button>
              <button type="submit" className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">
                {activeShift ? 'Xác nhận Chốt Ca' : 'Xác nhận Mở Ca'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

/**
 * CORE 7: NHẬP HÀNG, CẬP NHẬT TỒN KHO & NHÀ CUNG CẤP
 */
export function StockInPage({
  user,
  wsId,
  products = [],
  stockIns = [],
  onLocalStockIn,
  preset,
}) {
  const [query, setQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [prodId, setProdId] = useState(() => products[0]?.id || '');
  const [qty, setQty] = useState('10');
  const [unitCost, setUnitCost] = useState('');
  const [supplier, setSupplier] = useState('');
  const [payMode, setPayMode] = useState('cash'); // 'cash' | 'debt'
  const [msg, setMsg] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return stockIns;
    return stockIns.filter(
      (s) =>
        (s.productName || '').toLowerCase().includes(q) ||
        (s.supplier || '').toLowerCase().includes(q) ||
        (s.id || '').toLowerCase().includes(q)
    );
  }, [stockIns, query]);

  const handleSubmitStockIn = async (e) => {
    e.preventDefault();
    const target = products.find((p) => p.id === prodId) || products[0];
    if (!target) return;
    const addQty = Math.max(1, Number(qty) || 1);
    const costVal = Math.max(0, Number(unitCost || target.cost || 0));
    const totalAmount = addQty * costVal;
    const id = `NK-${Date.now().toString().slice(-6)}`;
    const record = {
      id,
      productId: target.id,
      productName: target.displayName || target.name,
      qty: addQty,
      unitCost: costVal,
      totalAmount,
      supplier: supplier.trim() || 'Nhà cung cấp lẻ',
      payMode,
      date: getTodayKey(),
      timeStr: new Date().toLocaleString('vi-VN'),
    };

    if (typeof onLocalStockIn === 'function') {
      onLocalStockIn(record, target, addQty, costVal);
    }

    if (user?.uid && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId, 'stock_ins', id), {
        ...record,
        createdAt: serverTimestamp(),
      }).catch(() => {});

      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', target.id),
        {
          id: target.id,
          name: target.name || target.displayName || 'Sản phẩm',
          category: target.category || 'Sản phẩm',
          price: Number(target.price) || 0,
          cost: costVal,
          stock: Number(target.stock || 0) + addQty,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});

      if (totalAmount > 0) {
        const cbId = `CB-${Date.now().toString().slice(-6)}`;
        setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', cbId), {
          id: cbId,
          type: payMode === 'debt' ? 'debt' : 'out',
          title: `Nhập ${addQty} ${target.displayName || target.name}`,
          partner: record.supplier,
          amount: totalAmount,
          date: getTodayKey(),
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    }

    setQty('10');
    setUnitCost('');
    setSupplier('');
    setDrawerOpen(false);
    setMsg(`Đã nhập +${addQty} "${record.productName}" vào kho.`);
    setTimeout(() => setMsg(''), 3000);
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã phiếu, sản phẩm, NCC..."
              className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {msg && <span className="text-xs font-semibold text-emerald-700">{msg}</span>}
        </div>
        <button
          type="button"
          onClick={() => {
            if (!prodId && products[0]) setProdId(products[0].id);
            setDrawerOpen(true);
          }}
          className="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" /> {preset?.stockInLabel || 'Tạo Phiếu Nhập Kho'}
        </button>
      </header>

      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Mã Phiếu</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Ngày nhập</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Mặt hàng</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200">Nhà cung cấp</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Số lượng</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Giá vốn</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((s) => (
              <tr
                key={s.id}
                className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_#10b981] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
              >
                <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">{s.id}</td>
                <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{s.date}</td>
                <td className="px-4 py-3 text-xs font-semibold text-slate-900">{s.productName}</td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-slate-400" />
                    <span>{s.supplier}</span>
                  </span>
                </td>
                <td className="px-4 py-3 text-xs font-bold text-emerald-700 text-right tabular-nums">+{s.qty}</td>
                <td className="px-4 py-3 text-xs text-right tabular-nums">{formatVnd(s.unitCost)}</td>
                <td className="px-4 py-3 text-xs font-bold text-slate-900 text-right tabular-nums">{formatVnd(s.totalAmount)}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-xs text-slate-400">
                  Chưa có phiếu nhập kho nào. Bấm nút "+ {preset?.stockInLabel || 'Tạo Phiếu Nhập Kho'}" để nhập hàng và tự cộng tồn kho.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 flex justify-end">
          <form
            onSubmit={handleSubmitStockIn}
            className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between"
          >
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ArrowDownToLine className="w-4 h-4 text-emerald-600" /> Tạo Phiếu Nhập Kho
              </span>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 flex-1 overflow-y-auto text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Chọn mặt hàng nhập *</label>
                <select
                  value={prodId}
                  onChange={(e) => setProdId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm bg-white"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.displayName || p.name} (Tồn hiện tại: {p.stock ?? 0})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Số lượng nhập *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Giá vốn nhập / đơn vị</label>
                  <input
                    type="number"
                    min="0"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    placeholder="VD: 12000"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-bold tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nhà cung cấp / Đại lý</label>
                <input
                  type="text"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  placeholder="VD: Đại lý Minh Phát..."
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Thanh toán với NCC</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPayMode('cash')}
                    className={`h-9 rounded-lg border font-semibold ${
                      payMode === 'cash' ? 'bg-emerald-50 border-emerald-600 text-emerald-700' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Đã chi tiền mặt
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayMode('debt')}
                    className={`h-9 rounded-lg border font-semibold ${
                      payMode === 'debt' ? 'bg-amber-50 border-amber-500 text-amber-800' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    Ghi nợ NCC
                  </button>
                </div>
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button type="button" onClick={() => setDrawerOpen(false)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold">
                Hủy
              </button>
              <button type="submit" className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">
                Lưu &amp; Cộng Tồn Kho
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
