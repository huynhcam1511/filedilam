import React, { useState } from 'react';
import { Bluetooth, Copy, ExternalLink, Printer, X } from 'lucide-react';
import { buildVietQrUrl } from '../services/quota';

const PAPER_WIDTHS = {
  K58: 'max-w-[230px]',
  K80: 'max-w-[310px]',
  A5: 'max-w-[520px]',
  A4: 'max-w-[700px]',
};

function buildEscPosText(order, workspace, widthChars = 32) {
  const line = '-'.repeat(widthChars);
  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + 'd';
  const rows = [
    (workspace?.shopName || 'FILE DI LAM POS').toUpperCase(),
    'PHIEU TINH TIEN',
    `Ma: ${order.id}`,
    line,
    ...order.items.map((it) => `${it.name}\n  ${it.qty} x ${formatVnd(it.price)} = ${formatVnd(it.qty * it.price)}`),
    line,
    `TONG CONG: ${formatVnd(order.total)}`,
    `Thanh toan: ${order.paymentMethod === 'vietqr' ? 'VietQR' : 'Tien mat'}`,
    line,
    'Phieu tinh tien noi bo.',
  ];
  return rows.join('\n');
}

export default function ReceiptModal({ order, workspace, onClose }) {
  const [paperSize, setPaperSize] = useState('K80');
  const [thermalBold, setThermalBold] = useState(true);
  const [copied, setCopied] = useState(false);

  if (!order) return null;

  const qrUrl =
    order.paymentMethod === 'vietqr' && workspace?.bankBin && workspace?.accountNo
      ? buildVietQrUrl({
          bankBin: workspace.bankBin,
          accountNo: workspace.accountNo,
          accountName: workspace.accountName,
          amount: order.total,
          addInfo: order.id,
        }).replace('-compact2.png', '-qr_only.png')
      : '';

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + 'đ';

  const handleCopyEscPos = () => {
    const chars = paperSize === 'K58' ? 32 : 42;
    const txt = buildEscPosText(order, workspace, chars);
    navigator.clipboard.writeText(txt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const handleRawBt = () => {
    const chars = paperSize === 'K58' ? 32 : 42;
    const txt = buildEscPosText(order, workspace, chars) + '\n\n\n';
    const b64 = btoa(unescape(encodeURIComponent(txt)));
    window.location.href = `rawbt:base64,${b64}`;
  };

  const handlePrintNewWindow = () => {
    const area = document.getElementById('receipt-print-area');
    if (!area) return window.print();
    const w = window.open('', '_blank', 'width=420,height=640');
    if (!w) return window.print();
    w.document.write(
      `<!doctype html><html><head><title>${order.id}</title><style>body{font-family:Arial,sans-serif;padding:12px;margin:0;color:#0f172a;}img{max-width:160px;display:block;margin:8px auto;}</style></head><body>${area.innerHTML}</body></html>`
    );
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 250);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3">
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {Object.keys(PAPER_WIDTHS).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setPaperSize(sz)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                  paperSize === sz
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                {sz}
              </button>
            ))}
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 ml-1 cursor-pointer">
              <input
                type="checkbox"
                checked={thermalBold}
                onChange={(e) => setThermalBold(e.target.checked)}
                className="accent-emerald-600"
              />
              Nét Đậm
            </label>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={handleCopyEscPos}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> {copied ? 'Đã chép!' : 'ESC/POS'}
            </button>
            <button
              type="button"
              onClick={handleRawBt}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1"
            >
              <Bluetooth className="w-3.5 h-3.5 text-blue-600" /> RawBT
            </button>
            <button
              type="button"
              onClick={handlePrintNewWindow}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1"
              title="In cửa sổ riêng"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> In Phiếu
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 flex justify-center">
          <div
            id="receipt-print-area"
            className={`w-full ${PAPER_WIDTHS[paperSize]} bg-white p-4 rounded-lg shadow-sm text-slate-900 ${
              thermalBold ? 'font-semibold contrast-125' : ''
            }`}
          >
            <div className="text-center border-b border-dashed border-slate-400 pb-2 mb-2">
              <div className="text-sm font-extrabold uppercase">
                {workspace?.shopName || 'CỬA HÀNG'}
              </div>
              <div className="text-base font-black tracking-wide mt-1">PHIẾU TÍNH TIỀN</div>
              <div className="text-[11px] text-slate-600">
                Mã: {order.id} &bull; {new Date().toLocaleString('vi-VN')}
              </div>
            </div>

            <div className="space-y-1.5 border-b border-dashed border-slate-400 pb-2 mb-2 text-xs">
              {order.items.map((it) => (
                <div key={it.id} className="flex justify-between gap-2">
                  <div className="flex-1">
                    <div>{it.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {it.qty} x {formatVnd(it.price)}
                    </div>
                  </div>
                  <div className="font-bold whitespace-nowrap">{formatVnd(it.qty * it.price)}</div>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-xs mb-3">
              {order.discount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Giảm giá:</span>
                  <span>-{formatVnd(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-black">
                <span>TỔNG CỘNG:</span>
                <span>{formatVnd(order.total)}</span>
              </div>
              <div className="text-[11px] text-slate-600">
                Thanh toán: {order.paymentMethod === 'vietqr' ? 'Chuyển khoản VietQR' : 'Tiền mặt'}
              </div>
            </div>

            {qrUrl && (
              <div className="flex flex-col items-center my-2 pt-2 border-t border-dashed border-slate-300">
                <img
                  src={qrUrl}
                  alt="VietQR"
                  className={paperSize === 'K80' ? 'w-48 h-48 object-contain' : 'w-36 h-36 object-contain'}
                />
                <div className="text-[10px] text-slate-600 mt-1">Quét mã VietQR để thanh toán</div>
              </div>
            )}

            <div className="text-center text-[10px] text-slate-500 border-t border-dashed border-slate-300 pt-2 mt-2 space-y-0.5">
              <div>Phiếu tính tiền nội bộ — Không có giá trị thay thế Hóa đơn điện tử.</div>
              <div>Tạo miễn phí tại filedilam.web.app/pos</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
