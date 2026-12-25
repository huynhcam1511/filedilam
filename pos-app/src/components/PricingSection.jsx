import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Check } from 'lucide-react';
import { db } from '../firebase';

function fmtKRange(arr, fallback) {
  if (!arr || !arr.length) return fallback;
  const fmt = (n) =>
    n >= 1000000 ? `${(n / 1000000).toFixed(2).replace(/\.?0+$/, '')}tr` : `${Math.round(n / 1000)}k`;
  const mn = Math.min(...arr);
  const mx = Math.max(...arr);
  return mn === mx ? fmt(mn) : `${fmt(mn)}–${fmt(mx)}`;
}

export default function PricingSection({ currentTier = '', onSelectFree }) {
  const [ranges, setRanges] = useState({
    lifetime: '99k–149k',
    proMonth: '49k–69k',
  });

  useEffect(() => {
    let active = true;
    getDoc(doc(db, 'webapp_catalog', 'industries'))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const items = snap.data()?.items || [];
        if (!items.length) return;
        const lifeArr = items
          .map((i) => Number(i.fullPrice))
          .filter((v) => v >= 99000 && v <= 149000);
        const proArr = items
          .map((i) => Number(i.proPrice))
          .filter((v) => v >= 39000 && v <= 99000);
        setRanges({
          lifetime: fmtKRange(lifeArr, '99k–149k'),
          proMonth: fmtKRange(proArr, '49k–69k'),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const normCur = String(currentTier || '').toLowerCase();

  const tiers = [
    {
      id: 'free',
      tierKey: 'free',
      name: 'Free',
      badge: 'Dùng thử',
      price: '0đ',
      unit: '/ tháng',
      desc: 'Trải nghiệm đầy đủ 8 Core vận hành cho 1 chủ tiệm làm quen.',
      bullets: [
        'Mở Full 8 Core vận hành',
        '50 sản phẩm • 150 đơn/tháng',
        '1 Chủ tiệm • 1 Chi nhánh',
        '5 lượt/tháng tính năng nâng cao',
      ],
      cta: 'Tiếp tục dùng 0đ',
      highlight: false,
    },
    {
      id: 'go',
      tierKey: 'go',
      name: 'Go',
      badge: 'Khởi đầu',
      price: '19k',
      unit: '/ tháng',
      desc: 'Dành cho 1 chủ tiệm bán nhỏ, cần lên đơn nhanh và gọn.',
      bullets: [
        'Full 8 Core vận hành',
        '200 sản phẩm • Fair-use 1.500 đơn/tháng',
        '1 Chủ tiệm • 1 Chi nhánh',
        '10 lượt/tháng tính năng nâng cao',
      ],
      cta: 'Chọn gói Go',
      highlight: false,
    },
    {
      id: 'plus',
      tierKey: 'plus',
      name: 'Plus',
      badge: '1 Tiệm',
      price: '69k',
      unit: '/ tháng',
      desc: 'Phù hợp 1 cửa hàng hoạt động ổn định, nhiều mã hàng.',
      bullets: [
        'Full 8 Core • Đầy đủ BOM & COD',
        '1.000 sản phẩm • Fair-use 2.000 đơn/tháng',
        '1 Chủ tiệm • 1 Chi nhánh',
        '20 lượt/tháng tính năng nâng cao',
      ],
      cta: 'Chọn gói Plus',
      highlight: false,
    },
    {
      id: 'pro',
      tierKey: 'pro',
      name: 'Pro',
      badge: 'Phổ biến nhất',
      price: '99k',
      unit: '/ tháng',
      desc: 'Chỉ thêm 30k mở toàn bộ phân quyền nhân viên & đa chi nhánh.',
      bullets: [
        'Không giới hạn SP • Fair-use 10.000 đơn/tháng',
        'Tới 5 Chi nhánh • 10 Nhân viên Gmail',
        'Khóa định vị GPS & Nhật ký hệ thống',
        'Không giới hạn tính năng nâng cao',
      ],
      cta: 'Nâng cấp Pro 99k',
      highlight: true,
    },
  ];

  const compareRows = [
    { label: 'Bộ 8 Core vận hành đầy đủ', vals: ['Full 8 Core', 'Full 8 Core', 'Full 8 Core', 'Full 8 Core'] },
    { label: 'Sản phẩm (SKU)', vals: ['50 SP', '200 SP', '1.000 SP', '5.000 SP'] },
    { label: 'Đơn hàng / tháng', vals: ['150 đơn', 'Fair-use 1.500', 'Fair-use 2.000', 'Fair-use 10.000'] },
    { label: 'Số Chi nhánh', vals: ['1 Chi nhánh', '1 Chi nhánh', '1 Chi nhánh', 'Tới 5 Chi nhánh'] },
    { label: 'Phân quyền NV (Gmail) & GPS', vals: ['1 Chủ tiệm', '1 Chủ tiệm', '1 Chủ tiệm', '10 NV • GPS • Audit Log'] },
    { label: 'Tính năng nâng cao mới', vals: ['5 lượt/tháng', '10 lượt/tháng', '20 lượt/tháng', 'Không giới hạn'] },
  ];

  const handleAction = (tierId) => {
    if (tierId === 'free' && typeof onSelectFree === 'function') {
      onSelectFree();
      return;
    }
    window.location.href = `/ecom?plan=${tierId}`;
  };

  return (
    <div className="w-full space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {tiers.map((t) => {
          const isCurrent =
            normCur === t.tierKey ||
            (normCur === 'starter' && t.tierKey === 'plus') ||
            (normCur.startsWith('lifetime') && t.tierKey === 'pro');
          return (
            <div
              key={t.id}
              className={`rounded-xl p-4 flex flex-col justify-between gap-4 bg-white ${
                t.highlight ? 'border-2 border-emerald-600' : 'border border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-bold font-heading ${t.highlight ? 'text-emerald-700' : 'text-slate-700'}`}>
                    {t.name}
                  </span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                      isCurrent
                        ? 'bg-emerald-600 text-white'
                        : t.highlight
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isCurrent ? 'Đang dùng' : t.badge}
                  </span>
                </div>

                <div className="mt-2.5 flex items-baseline gap-1">
                  <span className={`text-2xl font-extrabold font-heading tracking-tight tabular-nums ${t.highlight ? 'text-emerald-600' : 'text-slate-900'}`}>
                    {t.price}
                  </span>
                  <span className="text-[11px] text-slate-500">{t.unit}</span>
                </div>

                <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">{t.desc}</p>

                <ul className="mt-3.5 pt-3.5 border-t border-slate-100 space-y-2 text-xs text-slate-700">
                  {t.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={isCurrent}
                onClick={() => handleAction(t.id)}
                className={`w-full h-9 rounded-lg text-xs font-semibold transition ${
                  isCurrent
                    ? 'bg-slate-100 text-slate-400 cursor-default'
                    : t.highlight
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                {isCurrent ? 'Gói hiện tại' : t.cta}
              </button>
            </div>
          );
        })}
      </div>

      <div className="border-t border-slate-200 pt-4 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
              <th className="py-2.5 pr-3">So sánh quyền lợi</th>
              <th className="py-2.5 px-3 text-center">Free</th>
              <th className="py-2.5 px-3 text-center">Go 19k</th>
              <th className="py-2.5 px-3 text-center">Plus 69k</th>
              <th className="py-2.5 pl-3 text-center text-emerald-700">Pro 99k</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {compareRows.map((row) => (
              <tr key={row.label}>
                <td className="py-2.5 pr-3 font-medium text-slate-800">{row.label}</td>
                {row.vals.map((v, idx) => (
                  <td
                    key={idx}
                    className={`py-2.5 px-3 text-center tabular-nums ${
                      idx === 3 ? 'font-semibold text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
