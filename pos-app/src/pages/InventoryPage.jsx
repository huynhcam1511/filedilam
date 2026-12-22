import React, { useState } from 'react';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { Plus, Trash2, FileSpreadsheet, Shield, AlertTriangle, Save } from 'lucide-react';
import { db } from '../firebase';
import { canCreateProduct } from '../services/quota';
import { encryptText } from '../services/crypto';
import { deleteWorkspaceCompletely, trackQuotaHitTelemetry } from '../services/posStore';

export default function InventoryPage({
  user,
  wsId,
  workspace,
  products,
  orders,
  limits,
  privacyPin,
  setPrivacyPin,
}) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('20');
  const [shopName, setShopName] = useState(workspace?.shopName || '');
  const [bankBin, setBankBin] = useState(workspace?.bankBin || '970422');
  const [accountNo, setAccountNo] = useState(workspace?.accountNo || '');
  const [accountName, setAccountName] = useState(workspace?.accountName || '');
  const [pinInput, setPinInput] = useState(privacyPin || '');
  const [msg, setMsg] = useState('');

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (!canCreateProduct(products.length, limits)) {
      await trackQuotaHitTelemetry(user.uid);
      setMsg('Đã chạm giới hạn số sản phẩm của gói hiện tại.');
      return;
    }

    const id = `sp-${Date.now().toString().slice(-6)}`;
    const storedName = privacyPin ? await encryptText(name.trim(), privacyPin) : name.trim();
    await setDoc(doc(db, 'webapp_workspaces', wsId, 'products', id), {
      id,
      name: storedName,
      price: Number(price) || 0,
      cost: Number(cost) || 0,
      stock: Number(stock) || 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setName('');
    setPrice('');
    setCost('');
    setStock('20');
    setMsg('Đã thêm sản phẩm mới.');
  };

  const handleDeleteProduct = async (id) => {
    await deleteDoc(doc(db, 'webapp_workspaces', wsId, 'products', id));
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    await setDoc(
      doc(db, 'webapp_workspaces', wsId),
      {
        shopName: shopName.trim() || 'Cửa hàng của tôi',
        bankBin: bankBin.trim(),
        accountNo: accountNo.trim(),
        accountName: accountName.trim(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    setMsg('Đã lưu thông tin cửa hàng & VietQR.');
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const prodRows = products.map((p) => ({
      Ma: p.id,
      TenSanPham: p.displayName || p.name,
      GiaBan: p.price || 0,
      GiaVon: p.cost || 0,
      TonKho: p.stock || 0,
    }));
    const orderRows = (orders || []).map((o) => ({
      MaDon: o.id,
      TongTien: o.total || 0,
      GiamGia: o.discount || 0,
      PhuongThuc: o.paymentMethod || 'cash',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prodRows), 'SanPham');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(orderRows), 'DonHang');
    XLSX.writeFile(wb, `FileDiLam_POS_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleDeleteAll = async () => {
    if (!window.confirm('Xác nhận XÓA VĨNH VIỄN toàn bộ sản phẩm và đơn hàng của shop? Không thể hoàn tác!')) {
      return;
    }
    await deleteWorkspaceCompletely(user);
    window.location.reload();
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleAddProduct}
          className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 h-fit"
        >
          <h3 className="font-bold text-slate-900 text-sm">
            Thêm sản phẩm ({products.length}
            {limits.maxProducts === -1 ? '' : `/${limits.maxProducts}`})
          </h3>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên sản phẩm..."
            className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Giá bán"
              className="h-10 px-2.5 rounded-lg border border-slate-200 text-xs"
            />
            <input
              type="number"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              placeholder="Giá vốn"
              className="h-10 px-2.5 rounded-lg border border-slate-200 text-xs"
            />
            <input
              type="number"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              placeholder="Tồn kho"
              className="h-10 px-2.5 rounded-lg border border-slate-200 text-xs"
            />
          </div>
          <button
            type="submit"
            className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Lưu Sản Phẩm
          </button>
        </form>

        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm">Danh sách Kho hàng</h3>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Xuất Excel
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Sản phẩm</th>
                  <th className="px-4 py-2.5">Giá bán</th>
                  <th className="px-4 py-2.5">Tồn kho</th>
                  <th className="px-4 py-2.5 text-right">Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {p.displayName || p.name}
                    </td>
                    <td className="px-4 py-2.5 text-emerald-600 font-bold">
                      {new Intl.NumberFormat('vi-VN').format(p.price || 0)}đ
                    </td>
                    <td className="px-4 py-2.5">{p.stock ?? 0}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4 inline" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h3 className="font-bold text-slate-900 text-sm">Cửa hàng &amp; Tài khoản VietQR</h3>
          <input
            type="text"
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            placeholder="Tên cửa hàng in trên phiếu..."
            className="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={bankBin}
              onChange={(e) => setBankBin(e.target.value)}
              placeholder="Mã BIN (VD: 970422 - MB)"
              className="h-10 px-3 rounded-lg border border-slate-200 text-xs"
            />
            <input
              type="text"
              value={accountNo}
              onChange={(e) => setAccountNo(e.target.value)}
              placeholder="Số tài khoản"
              className="h-10 px-3 rounded-lg border border-slate-200 text-xs"
            />
          </div>
          <input
            type="text"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="Tên chủ tài khoản (không dấu)"
            className="w-full h-10 px-3 rounded-lg border border-slate-200 text-xs"
          />
          <button
            type="submit"
            className="px-4 h-9 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" /> Lưu Cài Đặt
          </button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
            <Shield className="w-4 h-4 text-emerald-600" />
            <span>Mã hóa Riêng tư (Zero-Knowledge) &amp; Tự chủ dữ liệu</span>
          </div>
          <p className="text-xs text-slate-600">
            Nhập mã PIN bí mật dưới đây nếu bạn muốn mã hóa tên sản phẩm ngay trên trình duyệt trước khi gửi lên Cloud (ngay cả Admin cũng không đọc được).
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Nhập PIN mã hóa (tùy chọn)"
              className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                setPrivacyPin(pinInput);
                setMsg(pinInput ? 'Đã kích hoạt khóa giải mã trên phiên làm việc này.' : 'Đã tắt PIN phiên.');
              }}
              className="px-3 h-9 rounded-lg bg-emerald-600 text-white text-xs font-bold"
            >
              Áp dụng PIN
            </button>
          </div>
          <div className="pt-2 border-t border-slate-100 flex justify-between items-center">
            <span className="text-xs text-slate-500">Nghỉ sử dụng?</span>
            <button
              type="button"
              onClick={handleDeleteAll}
              className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold flex items-center gap-1"
            >
              <AlertTriangle className="w-3.5 h-3.5" /> Xóa vĩnh viễn dữ liệu shop
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
