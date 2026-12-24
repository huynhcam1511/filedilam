import React, { useMemo, useState } from 'react';
import { Bluetooth, Copy, ExternalLink, Printer, X } from 'lucide-react';
import { buildVietQrUrl } from '../services/quota';
import { loadShopBrand } from '../services/shopTheme';

const PAPER_WIDTHS = {
  K58: 'max-w-[230px]',
  K80: 'max-w-[310px]',
  A5: 'max-w-[520px]',
  A4: 'max-w-[700px]',
};

function formatOrderTimestamp(createdAt) {
  let d = null;
  if (createdAt && typeof createdAt.toDate === 'function') {
    d = createdAt.toDate();
  } else if (createdAt && typeof createdAt.seconds === 'number') {
    d = new Date(createdAt.seconds * 1000);
  } else if (createdAt) {
    const parsed = new Date(createdAt);
    if (!Number.isNaN(parsed.getTime())) d = parsed;
  }
  if (!d) d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function formatPayLabel(order) {
  if (order.paymentMethod === 'vietqr' || order.paymentMethod === 'qr') return 'Chuyển khoản VietQR';
  if (order.paymentMethod === 'split') return 'Kết hợp (Tiền mặt + VietQR)';
  if (order.paymentMethod === 'debt') return 'Khách ghi nợ';
  return 'Tiền mặt';
}

function buildEscPosText(order, workspace, shopName, widthChars = 32) {
  const line = '-'.repeat(widthChars);
  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + 'd';
  const timeStr = formatOrderTimestamp(order.createdAt);
  const rows = [
    (shopName || 'FILE DI LAM POS').toUpperCase(),
    ...(workspace?.phone ? [`DT: ${workspace.phone}`] : []),
    order.isProvisional ? 'PHIEU TAM TINH (CHUA THU TIEN)' : 'PHIEU TINH TIEN',
    `Ma: ${order.id} | ${timeStr}`,
    ...(order.customerName ? [`Khach: ${order.customerName}${order.customerPhone ? ` (${order.customerPhone})` : ''}`] : []),
    ...(order.note ? [`Ghi chu: ${order.note}`] : []),
    line,
    ...order.items.map((it) => {
      const lineTotal = Math.max(0, it.qty * it.price - (Number(it.itemDiscount) || 0));
      const noteLine = it.note ? `\n  * ${it.note}` : '';
      return `${it.name}\n  ${it.qty} x ${formatVnd(it.price)} = ${formatVnd(lineTotal)}${noteLine}`;
    }),
    line,
    ...(order.discount > 0 ? [`Giam gia: -${formatVnd(order.discount)}`] : []),
    ...(order.surcharge > 0 ? [`Phu thu/Ship: +${formatVnd(order.surcharge)}`] : []),
    `TONG CONG: ${formatVnd(order.total)}`,
    `Thanh toan: ${formatPayLabel(order)}`,
    ...(Number(order.cashGiven) > 0
      ? [
          `Khach dua: ${formatVnd(order.cashGiven)}`,
          `Tien thua: ${formatVnd(order.cashChange || Math.max(0, Number(order.cashGiven) - Number(order.total || 0)))}`,
        ]
      : []),
    line,
    'Phieu tinh tien noi bo.',
  ];
  return rows.join('\n');
}

export default function ReceiptModal({ order, workspace, shopBrand, onClose }) {
  const [paperSize] = useState(() => {
    try {
      const saved = localStorage.getItem('fdl_pos_paper_size');
      return saved && PAPER_WIDTHS[saved] ? saved : 'K80';
    } catch {
      return 'K80';
    }
  });
  const [thermalBold] = useState(() => {
    try {
      const v = localStorage.getItem('fdl_pos_thermal_bw');
      return v === null ? true : v === '1';
    } catch {
      return true;
    }
  });
  const [copied, setCopied] = useState(false);
  const hasShippingInfo = Boolean(order && (order.channel || order.carrier || order.trackingCode || order.shippingAddress));
  const [printMode, setPrintMode] = useState(() => (hasShippingInfo ? 'shipping' : 'receipt'));

  const brand = useMemo(() => shopBrand || loadShopBrand(), [shopBrand]);
  const shopName = brand?.shopName || workspace?.shopName || 'CỬA HÀNG';
  const shopLogo = brand?.logoUrl || workspace?.logoUrl || '';
  const shopPhone = brand?.phone || workspace?.phone || '';
  const shopAddress = brand?.address || workspace?.address || '';
  const receiptFooter = brand?.receiptFooter || workspace?.receiptFooter || 'Cảm ơn quý khách & Hẹn gặp lại!';
  const isLargePaper = paperSize === 'A4' || paperSize === 'A5';

  if (!order) return null;

  const qrAmount =
    order.paymentMethod === 'split'
      ? Math.max(0, Number(order.splitQrAmount) || 0)
      : order.total;
  const shouldShowQr =
    (order.paymentMethod === 'vietqr' || order.paymentMethod === 'qr' || order.paymentMethod === 'split' || order.isProvisional) &&
    qrAmount > 0 &&
    workspace?.bankBin &&
    workspace?.accountNo;

  const qrUrl = shouldShowQr
    ? buildVietQrUrl({
        bankBin: workspace.bankBin,
        accountNo: workspace.accountNo,
        accountName: workspace.accountName,
        amount: qrAmount,
        addInfo: order.id,
      }).replace('-compact2.png', '-qr_only.png')
    : '';

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + 'đ';
  const formattedTime = formatOrderTimestamp(order.createdAt);
  const cashGiven = Number(order.cashGiven) || 0;
  const cashChange =
    order.cashChange !== undefined
      ? Number(order.cashChange) || 0
      : cashGiven > 0
      ? Math.max(0, cashGiven - (Number(order.total) || 0))
      : 0;

  const handleCopyEscPos = () => {
    const chars = paperSize === 'K58' ? 32 : 42;
    const txt = buildEscPosText(order, workspace, shopName, chars);
    navigator.clipboard.writeText(txt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const handleRawBt = () => {
    const chars = paperSize === 'K58' ? 32 : 42;
    const txt = buildEscPosText(order, workspace, shopName, chars) + '\n\n\n';
    const b64 = btoa(unescape(encodeURIComponent(txt)));
    window.location.href = `rawbt:base64,${b64}`;
  };

  const handlePrintNewWindow = () => {
    const area = document.getElementById('receipt-print-area');
    if (!area) return window.print();
    const popupWidth = isLargePaper ? 820 : 420;
    const w = window.open('', '_blank', `width=${popupWidth},height=680`);
    if (!w) return window.print();
    const stylesHtml = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((el) => el.outerHTML)
      .join('\n');
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8" /><title>${order.id}</title>${stylesHtml}<style>@page{margin:8mm;}body{background:#fff !important;margin:0;padding:12px;display:flex;justify-content:center;-webkit-print-color-adjust:exact;print-color-adjust:exact;}#receipt-print-area{box-shadow:none !important;border-radius:0 !important;}</style></head><body>${area.outerHTML}</body></html>`
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 350);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-white h-full border-l border-slate-200 flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 truncate">
              {order.isProvisional ? 'Phiếu tạm tính' : 'Hóa đơn bán hàng'}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {printMode === 'shipping' ? 'Phiếu gửi hàng A6' : `Khổ ${paperSize}${thermalBold ? ' • Nét đậm' : ''}`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {hasShippingInfo && (
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => setPrintMode('shipping')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    printMode === 'shipping' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Phiếu gửi hàng
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('receipt')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    printMode === 'receipt' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Hóa đơn
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-50/80 p-5 flex justify-center">
          <div
            id="receipt-print-area"
            className={`w-full ${printMode === 'shipping' ? 'max-w-[420px]' : PAPER_WIDTHS[paperSize]} bg-white border border-slate-200/90 ${
              isLargePaper || printMode === 'shipping' ? 'p-5 sm:p-6' : 'p-5'
            } rounded-xl shadow-md text-slate-900 ${
              thermalBold ? 'font-semibold contrast-125' : ''
            }`}
          >
            {printMode === 'shipping' ? (
              <div className="space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b-2 border-slate-900">
                  <div>
                    <div className="text-sm font-extrabold uppercase tracking-tight">{order.carrier || 'PHIẾU GỬI HÀNG'}</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {order.channel || 'Bán Online'} • {formattedTime}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-xs font-extrabold">{order.trackingCode || order.id}</div>
                    {order.platformOrderId && (
                      <div className="font-mono text-[10px] text-slate-500">Sàn: {order.platformOrderId}</div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 pb-2.5 border-b border-dashed border-slate-300">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">Từ (Người gửi):</div>
                    <div className="font-bold text-slate-900">{shopName} {shopPhone ? `• ${shopPhone}` : ''}</div>
                    {shopAddress && <div className="text-[11px] text-slate-600">{shopAddress}</div>}
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">Đến (Người nhận):</div>
                    <div className="font-bold text-slate-900 text-sm">
                      {order.customerName || 'Khách nhận hàng'} {order.customerPhone ? `• ${order.customerPhone}` : ''}
                    </div>
                    <div className="text-[11px] text-slate-700 mt-0.5">
                      {order.shippingAddress || 'Chưa cập nhật địa chỉ'}
                    </div>
                  </div>
                </div>

                <div className="pb-2.5 border-b border-dashed border-slate-300">
                  <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Sản phẩm cần nhặt ({(order.items || []).reduce((s, it) => s + (Number(it.qty) || 0), 0)} món):
                  </div>
                  <div className="space-y-1">
                    {(order.items || []).map((it, idx) => (
                      <div key={idx} className="flex items-start justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-900">
                          {idx + 1}. {it.name}
                          {it.note ? ` (${it.note})` : ''}
                        </span>
                        <span className="font-bold shrink-0">x{it.qty}</span>
                      </div>
                    ))}
                  </div>
                  {order.note && (
                    <div className="mt-1.5 text-[11px] italic text-slate-700 bg-slate-50 px-2 py-1 rounded">
                      Lưu ý đóng gói: {order.note}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">Tiền thu hộ (COD)</div>
                    <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                      {order.paymentMethod === 'cod' ? formatVnd(order.total) : '0đ (Không thu hộ)'}
                    </div>
                  </div>
                  <div className="text-right text-[10px] text-slate-500">
                    <div>Mã nội bộ: <span className="font-mono font-bold text-slate-800">{order.id}</span></div>
                    <div>Chữ ký người nhận</div>
                  </div>
                </div>
              </div>
            ) : (
            <>
            {isLargePaper ? (
              <div className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-4 mb-4">
                <div className="flex items-center gap-3">
                  {shopLogo && (
                    <img
                      src={shopLogo}
                      alt={shopName}
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <div>
                    <div className="text-base font-extrabold uppercase tracking-tight">{shopName}</div>
                    {shopPhone && (
                      <div className="text-xs text-slate-600 mt-0.5">ĐT: {shopPhone}</div>
                    )}
                    {shopAddress && (
                      <div className="text-xs text-slate-600">{shopAddress}</div>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-lg font-black tracking-wide uppercase">
                    {order.isProvisional ? 'PHIẾU TẠM TÍNH' : 'PHIẾU TÍNH TIỀN'}
                  </div>
                  {order.isProvisional && (
                    <div className="text-[11px] font-bold text-amber-700 uppercase">Chưa thu tiền</div>
                  )}
                  <div className="text-xs text-slate-600 font-mono mt-0.5">Mã: {order.id}</div>
                  <div className="text-xs text-slate-600">{formattedTime}</div>
                </div>
              </div>
            ) : (
              <div className="text-center border-b border-dashed border-slate-400 pb-2.5 mb-2.5">
                {shopLogo && (
                  <img
                    src={shopLogo}
                    alt={shopName}
                    className="w-10 h-10 rounded-lg object-cover border border-slate-200 mx-auto mb-1.5"
                  />
                )}
                <div className="text-sm font-extrabold uppercase tracking-tight">{shopName}</div>
                {(shopPhone || shopAddress) && (
                  <div className="text-[10px] text-slate-600 mt-0.5 space-y-0.5">
                    {shopAddress && <div>{shopAddress}</div>}
                    {shopPhone && <div>Hotline: {shopPhone}</div>}
                  </div>
                )}
                <div className="text-base font-black tracking-wide mt-2">
                  {order.isProvisional ? 'PHIẾU TẠM TÍNH' : 'PHIẾU TÍNH TIỀN'}
                </div>
                {order.isProvisional && (
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-0.5">
                    Chưa thu tiền &bull; Đưa khách kiểm tra
                  </div>
                )}
                <div className="mt-2 pt-1.5 border-t border-dotted border-slate-300 text-[11px] text-slate-700 space-y-0.5 text-left">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Mã phiếu:</span>
                    <span className="font-mono font-bold">{order.id}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Thời gian:</span>
                    <span className="tabular-nums">{formattedTime}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Thu ngân:</span>
                    <span className="font-semibold">{order.cashierName || 'Chủ tiệm'}</span>
                  </div>
                </div>
              </div>
            )}

            {(order.customerName || order.customerPhone || order.note) && (
              <div className={`${isLargePaper ? 'text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 mb-4' : 'text-[11px] text-slate-700 pb-2 mb-2 border-b border-dashed border-slate-300'}`}>
                {(order.customerName || order.customerPhone) && (
                  <div>
                    <span className="font-bold">Khách hàng:</span>{' '}
                    {order.customerName || 'Khách lẻ'}
                    {order.customerPhone ? ` (${order.customerPhone})` : ''}
                  </div>
                )}
                {order.note && (
                  <div>
                    <span className="font-bold">Ghi chú:</span> {order.note}
                  </div>
                )}
              </div>
            )}

            {isLargePaper ? (
              <table className="w-full text-xs border-collapse mb-4">
                <thead>
                  <tr className="border-y border-slate-300 bg-slate-50 text-slate-700">
                    <th className="py-2 px-2 text-left font-bold w-10">STT</th>
                    <th className="py-2 px-2 text-left font-bold">Tên hàng / Dịch vụ</th>
                    <th className="py-2 px-2 text-right font-bold w-14">SL</th>
                    <th className="py-2 px-2 text-right font-bold w-24">Đơn giá</th>
                    <th className="py-2 px-2 text-right font-bold w-28">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {order.items.map((it, idx) => {
                    const lineTotal = Math.max(0, it.qty * it.price - (Number(it.itemDiscount) || 0));
                    return (
                      <tr key={it.id || idx}>
                        <td className="py-2 px-2 text-slate-500 tabular-nums">{idx + 1}</td>
                        <td className="py-2 px-2">
                          <div className="font-semibold text-slate-900">{it.name}</div>
                          {it.note && <div className="text-[11px] text-slate-500 italic">* {it.note}</div>}
                          {Number(it.itemDiscount) > 0 && (
                            <div className="text-[11px] text-rose-600">Giảm món: -{formatVnd(it.itemDiscount)}</div>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums">{it.qty}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{formatVnd(it.price)}</td>
                        <td className="py-2 px-2 text-right font-bold tabular-nums">{lineTotal === 0 ? 'Tặng / 0đ' : formatVnd(lineTotal)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="border-b border-dashed border-slate-400 pb-2 mb-2 text-xs">
                <div className="flex justify-between text-[10px] font-bold text-slate-500 uppercase border-b border-dotted border-slate-300 pb-1 mb-1.5">
                  <span>Mặt hàng (SL × Đ.giá)</span>
                  <span>Thành tiền</span>
                </div>
                <div className="space-y-1.5">
                  {order.items.map((it, idx) => {
                    const lineTotal = Math.max(0, it.qty * it.price - (Number(it.itemDiscount) || 0));
                    return (
                      <div key={it.id || idx} className="flex justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold text-slate-900">
                            {idx + 1}. {it.name}
                          </div>
                          {it.note && <div className="text-[10px] text-slate-500 italic">* {it.note}</div>}
                          <div className="text-[11px] text-slate-500 tabular-nums pl-3">
                            {it.qty} × {formatVnd(it.price)}
                            {Number(it.itemDiscount) > 0 ? ` (-${formatVnd(it.itemDiscount)})` : ''}
                          </div>
                        </div>
                        <div className="font-bold whitespace-nowrap tabular-nums">{formatVnd(lineTotal)}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className={`space-y-1 text-xs mb-3 ${isLargePaper ? 'ml-auto max-w-xs border-t border-slate-300 pt-2' : ''}`}>
              <div className="flex justify-between text-[11px] text-slate-600 tabular-nums">
                <span>Tổng số lượng:</span>
                <span className="font-semibold">
                  {order.items.reduce((s, it) => s + (Number(it.qty) || 0), 0)} món
                </span>
              </div>
              {(order.discount > 0 || order.surcharge > 0) && order.subtotal !== undefined && (
                <div className="flex justify-between text-slate-600 tabular-nums">
                  <span>Tạm tính:</span>
                  <span>{formatVnd(order.subtotal)}</span>
                </div>
              )}
              {order.discount > 0 && (
                <div className="flex justify-between text-slate-600 tabular-nums">
                  <span>Giảm giá:</span>
                  <span>-{formatVnd(order.discount)}</span>
                </div>
              )}
              {order.surcharge > 0 && (
                <div className="flex justify-between text-slate-600 tabular-nums">
                  <span>Phụ thu / Ship:</span>
                  <span>+{formatVnd(order.surcharge)}</span>
                </div>
              )}
              <div className="flex justify-between items-center text-sm font-black py-2 my-1.5 border-y-2 border-slate-900 tabular-nums">
                <span>TỔNG CỘNG</span>
                <span className="text-base">{formatVnd(order.total)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-700 pt-0.5">
                <span>Thanh toán:</span>
                <span className="font-semibold text-right">{formatPayLabel(order)}</span>
              </div>
              {order.paymentMethod === 'split' && (
                <div className="text-[10px] text-slate-500 text-right tabular-nums">
                  TM: {formatVnd(order.splitCashAmount)} • QR: {formatVnd(order.splitQrAmount)}
                </div>
              )}
              {cashGiven > 0 && (
                <>
                  <div className="flex justify-between text-[11px] text-slate-600 tabular-nums">
                    <span>Khách đưa:</span>
                    <span>{formatVnd(cashGiven)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] font-bold text-slate-800 tabular-nums">
                    <span>Tiền thừa trả khách:</span>
                    <span>{formatVnd(cashChange)}</span>
                  </div>
                </>
              )}
            </div>

            {qrUrl && (
              <div className="flex flex-col items-center my-2 pt-3 border-t border-dashed border-slate-300">
                <div className="p-1.5 rounded-xl border border-slate-200 bg-white">
                  <img
                    src={qrUrl}
                    alt="VietQR"
                    className={paperSize === 'K80' ? 'w-48 h-48 object-contain' : 'w-36 h-36 object-contain'}
                  />
                </div>
                <div className="text-[10px] text-slate-600 text-center mt-2 space-y-0.5">
                  <div>
                    STK: <span className="font-mono font-bold text-slate-900">{workspace.accountNo}</span>
                    {workspace.accountName ? ` • ${workspace.accountName}` : ''}
                  </div>
                  <div>
                    Nội dung CK: <span className="font-mono font-bold text-slate-900">{order.id}</span> &bull;{' '}
                    <span className="font-bold text-slate-900 tabular-nums">{formatVnd(qrAmount)}</span>
                  </div>
                </div>
              </div>
            )}

            <div className="text-center text-[10px] text-slate-500 border-t border-dashed border-slate-300 pt-2.5 mt-2.5 space-y-0.5">
              <div className="font-bold text-slate-800 text-[11px]">{receiptFooter}</div>
              <div>Phiếu tính tiền nội bộ — Không thay thế hóa đơn điện tử</div>
            </div>
            </>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyEscPos}
              className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5 text-slate-400" />
              <span>{copied ? 'Đã chép' : 'ESC/POS'}</span>
            </button>
            <button
              type="button"
              onClick={handleRawBt}
              className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Bluetooth className="w-3.5 h-3.5 text-blue-600" />
              <span>RawBT</span>
            </button>
            <button
              type="button"
              onClick={handlePrintNewWindow}
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center"
              title="Mở cửa sổ in riêng"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In Phiếu</span>
          </button>
        </div>
      </div>
    </div>
  );
}
