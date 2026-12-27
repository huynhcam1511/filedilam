import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

/**
 * Danh sách ngân hàng & ví điện tử hỗ trợ chuẩn VietQR (NAPAS BIN).
 * Logo sử dụng CDN chính thức của VietQR và có badge màu dự phòng nếu offline.
 */
export const VIETQR_BANKS = [
  { bin: '970422', code: 'MB', shortName: 'MB Bank', name: 'Ngân hàng TMCP Quân Đội', color: '#141ED2' },
  { bin: '970436', code: 'VCB', shortName: 'Vietcombank', name: 'Ngân hàng TMCP Ngoại Thương Việt Nam', color: '#006B3F' },
  { bin: '970415', code: 'ICB', shortName: 'VietinBank', name: 'Ngân hàng TMCP Công Thương Việt Nam', color: '#0056A3' },
  { bin: '970418', code: 'BIDV', shortName: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển VN', color: '#005596' },
  { bin: '970407', code: 'TCB', shortName: 'Techcombank', name: 'Ngân hàng TMCP Kỹ Thương Việt Nam', color: '#E11B22' },
  { bin: '970416', code: 'ACB', shortName: 'ACB', name: 'Ngân hàng TMCP Á Châu', color: '#0066B3' },
  { bin: '970405', code: 'VBA', shortName: 'Agribank', name: 'Ngân hàng Nông nghiệp & PTNT Việt Nam', color: '#A61C31' },
  { bin: '970423', code: 'TPB', shortName: 'TPBank', name: 'Ngân hàng TMCP Tiên Phong', color: '#5F259F' },
  { bin: '970432', code: 'VPB', shortName: 'VPBank', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng', color: '#00A651' },
  { bin: '970403', code: 'STB', shortName: 'Sacombank', name: 'Ngân hàng TMCP Sài Gòn Thương Tín', color: '#0054A6' },
  { bin: '970437', code: 'HDB', shortName: 'HDBank', name: 'Ngân hàng TMCP Phát triển TP.HCM', color: '#D71920' },
  { bin: '970441', code: 'VIB', shortName: 'VIB', name: 'Ngân hàng TMCP Quốc Tế Việt Nam', color: '#00529C' },
  { bin: '970426', code: 'MSB', shortName: 'MSB', name: 'Ngân hàng TMCP Hàng Hải Việt Nam', color: '#F37021' },
  { bin: '970443', code: 'SHB', shortName: 'SHB', name: 'Ngân hàng TMCP Sài Gòn - Hà Nội', color: '#F26522' },
  { bin: '970448', code: 'OCB', shortName: 'OCB', name: 'Ngân hàng TMCP Phương Đông', color: '#008B45' },
  { bin: '970449', code: 'LPB', shortName: 'LPBank', name: 'Ngân hàng TMCP Lộc Phát Việt Nam', color: '#C89B3C' },
  { bin: '970431', code: 'EIB', shortName: 'Eximbank', name: 'Ngân hàng TMCP Xuất Nhập Khẩu VN', color: '#005B9A' },
  { bin: '970440', code: 'SEAB', shortName: 'SeABank', name: 'Ngân hàng TMCP Đông Nam Á', color: '#C8102E' },
  { bin: '970428', code: 'NAB', shortName: 'Nam A Bank', name: 'Ngân hàng TMCP Nam Á', color: '#0056A3' },
  { bin: '970425', code: 'ABB', shortName: 'ABBank', name: 'Ngân hàng TMCP An Bình', color: '#008489' },
  { bin: '970409', code: 'BAB', shortName: 'Bac A Bank', name: 'Ngân hàng TMCP Bắc Á', color: '#F58220' },
  { bin: '970454', code: 'BVB', shortName: 'BVBank', name: 'Ngân hàng TMCP Bản Việt', color: '#004B8D' },
  { bin: '546034', code: 'CAKE', shortName: 'Cake by VPBank', name: 'Ngân hàng số Cake by VPBank', color: '#FF2D87' },
  { bin: '546035', code: 'UBANK', shortName: 'Ubank by VPBank', name: 'Ngân hàng số Ubank by VPBank', color: '#6C3CE9' },
  { bin: '963388', code: 'TIMO', shortName: 'Timo by BVBank', name: 'Ngân hàng số Timo', color: '#5A32A3' },
  { bin: '971005', code: 'VIETTELMONEY', shortName: 'Viettel Money', name: 'Hệ sinh thái tài chính số Viettel', color: '#EE0033' },
  { bin: '971011', code: 'VNPTMONEY', shortName: 'VNPT Money', name: 'Ví điện tử VNPT Money', color: '#0066B3' },
  { bin: '970452', code: 'KLB', shortName: 'KienlongBank', name: 'Ngân hàng TMCP Kiên Long', color: '#008C7E' },
  { bin: '970419', code: 'NCB', shortName: 'NCB', name: 'Ngân hàng TMCP Quốc Dân', color: '#0054A6' },
  { bin: '970412', code: 'PVCB', shortName: 'PVcomBank', name: 'Ngân hàng TMCP Đại Chúng Việt Nam', color: '#0063AF' },
  { bin: '970400', code: 'SGICB', shortName: 'Saigonbank', name: 'Ngân hàng TMCP Sài Gòn Công Thương', color: '#0072BC' },
  { bin: '970427', code: 'VAB', shortName: 'VietABank', name: 'Ngân hàng TMCP Việt Á', color: '#005BAA' },
  { bin: '970433', code: 'VIETBANK', shortName: 'VietBank', name: 'Ngân hàng TMCP Việt Nam Thương Tín', color: '#005596' },
  { bin: '970424', code: 'SHBVN', shortName: 'Shinhan Bank', name: 'Ngân hàng TNHH MTV Shinhan Việt Nam', color: '#0046FF' },
  { bin: '970457', code: 'WOO', shortName: 'Woori Bank', name: 'Ngân hàng TNHH MTV Woori Việt Nam', color: '#0074C1' },
  { bin: '458761', code: 'HSBC', shortName: 'HSBC', name: 'Ngân hàng TNHH MTV HSBC Việt Nam', color: '#DB0011' },
  { bin: '970410', code: 'SCVN', shortName: 'Standard Chartered', name: 'Ngân hàng Standard Chartered Việt Nam', color: '#0072AA' },
  { bin: '970458', code: 'UOB', shortName: 'UOB', name: 'Ngân hàng TNHH MTV United Overseas Bank', color: '#003876' },
  { bin: '422589', code: 'CIMB', shortName: 'CIMB', name: 'Ngân hàng TNHH MTV CIMB Việt Nam', color: '#790008' },
  { bin: '970446', code: 'COOPBANK', shortName: 'Co-opBank', name: 'Ngân hàng Hợp tác xã Việt Nam', color: '#007A3D' },
  { bin: '970438', code: 'BVB', shortName: 'BaoViet Bank', name: 'Ngân hàng TMCP Bảo Việt', color: '#0056A3' },
  { bin: '970429', code: 'SCB', shortName: 'SCB', name: 'Ngân hàng TMCP Sài Gòn', color: '#0054A6' },
  { bin: '970430', code: 'PGB', shortName: 'PGBank', name: 'Ngân hàng TMCP Thịnh vượng và Phát triển', color: '#E30613' },
  { bin: '970406', code: 'DOB', shortName: 'DongA Bank', name: 'Ngân hàng TMCP Đông Á', color: '#005596' },
  { bin: '970408', code: 'GPB', shortName: 'GPBank', name: 'Ngân hàng TMCP Dầu Khí Toàn Cầu', color: '#005B9A' },
  { bin: '970444', code: 'CBB', shortName: 'CBBank', name: 'Ngân hàng TM TNHH MTV Xây Dựng VN', color: '#006B3F' },
  { bin: '970414', code: 'OCEANBANK', shortName: 'OceanBank', name: 'Ngân hàng TM TNHH MTV Đại Dương', color: '#0072BC' },
  { bin: '970439', code: 'PBVN', shortName: 'Public Bank', name: 'Ngân hàng TNHH MTV Public Việt Nam', color: '#D71920' },
  { bin: '970442', code: 'HLBVN', shortName: 'Hong Leong', name: 'Ngân hàng TNHH MTV Hong Leong VN', color: '#002D62' },
  { bin: '970456', code: 'IBK', shortName: 'IBK - HCM', name: 'Industrial Bank of Korea - Chi nhánh HCM', color: '#0056A3' },
  { bin: '970455', code: 'IBKHN', shortName: 'IBK - HN', name: 'Industrial Bank of Korea - Chi nhánh HN', color: '#0056A3' },
  { bin: '668888', code: 'KBANK', shortName: 'KBank', name: 'Ngân hàng Đại chúng TNHH Kasikornbank', color: '#138F2D' },
  { bin: '801011', code: 'NHB', shortName: 'NongHyup', name: 'Ngân hàng NongHyup - Chi nhánh HN', color: '#008B45' },
  { bin: '533948', code: 'CITIBANK', shortName: 'Citibank', name: 'Ngân hàng Citibank Việt Nam', color: '#003B70' },
  { bin: '796500', code: 'DBS', shortName: 'DBS Bank', name: 'DBS Bank Ltd - Chi nhánh HCM', color: '#E31837' },
];

export function findBankByBin(bin) {
  const clean = String(bin || '').trim();
  return VIETQR_BANKS.find((b) => b.bin === clean) || null;
}

export function BankLogo({ bank, size = 'md' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === 'sm' ? 'w-6 h-6' : 'w-8 h-8';
  const code = bank?.code || 'QR';
  const logoUrl = bank?.code ? `https://api.vietqr.io/img/${bank.code}.png` : '';

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  if (!logoUrl || imgFailed) {
    return (
      <span
        style={{ backgroundColor: bank?.color || '#334155' }}
        className={`${dim} rounded-md text-white text-[11px] font-extrabold tracking-tight flex items-center justify-center shrink-0 select-none`}
      >
        {code.slice(0, 4)}
      </span>
    );
  }

  return (
    <span className={`${dim} flex items-center justify-center overflow-hidden shrink-0`}>
      <img
        src={logoUrl}
        alt={bank?.shortName || code}
        onError={() => setImgFailed(true)}
        className="w-full h-full object-contain"
        loading="lazy"
      />
    </span>
  );
}

/**
 * Dropdown chọn ngân hàng VietQR có logo và ô tìm kiếm nhanh.
 */
export default function BankPicker({ value, onChange, className = '' }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef(null);
  const searchRef = useRef(null);

  const selected = useMemo(() => findBankByBin(value) || VIETQR_BANKS[0], [value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return VIETQR_BANKS;
    return VIETQR_BANKS.filter(
      (b) =>
        b.shortName.toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.bin.includes(q)
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => searchRef.current?.focus(), 30);
    const onDocClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full h-11 px-2.5 rounded-lg border border-slate-200 bg-white hover:border-slate-300 flex items-center justify-between gap-2 text-left transition focus:outline-none focus:border-[var(--fdl-primary)]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <BankLogo bank={selected} size="md" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">{selected.shortName}</div>
            <div className="text-[11px] font-light text-slate-900 truncate">{selected.name}</div>
          </div>
        </div>
        <ChevronDown className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden animate-popover-in">
          <div className="p-2 border-b border-slate-100 bg-slate-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Tìm trong ${VIETQR_BANKS.length} ngân hàng (VD: MB, VCB, Cake, Timo...)`}
                className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
            {filtered.map((bank) => {
              const isSelected = bank.bin === (value || selected.bin);
              return (
                <button
                  key={bank.bin}
                  type="button"
                  onClick={() => {
                    onChange(bank.bin);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`w-full px-3 py-2 flex items-center justify-between gap-2.5 text-left transition ${
                    isSelected ? 'bg-[var(--fdl-primary-soft)]' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BankLogo bank={bank} size="md" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900">{bank.shortName}</span>
                        <span className="text-[11px] font-mono font-light text-slate-900">{bank.code}</span>
                      </div>
                      <div className="text-[11px] font-light text-slate-900 truncate">{bank.name}</div>
                    </div>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="py-6 text-center text-xs font-light text-slate-900">
                Không tìm thấy ngân hàng phù hợp
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
