import React, { useState } from 'react';
import { Check } from 'lucide-react';

export default function PricingSection({ currentTier = '', industryId = '', onSelectFree }) {
  const [billingCycle, setBillingCycle] = useState('monthly');
  const isYear = billingCycle === 'yearly';
  const normCur = String(currentTier || '').toLowerCase();

  const tiers = [
    {
      id: 'free',
      tierKey: 'free',
      name: 'Free',
      badge: 'Dùng thử',
      price: '0đ',
      unit: '/ tháng',
      subPrice: '',
      desc: 'Trải nghiệm đầy đủ công cụ bán hàng, kho và thu chi cho 1 chủ cửa hàng.',
      bullets: [
        'Đầy đủ bán hàng, kho hàng & sổ thu chi',
        '50 sản phẩm • 150 đơn/tháng',
        '1 Chủ cửa hàng • 1 Chi nhánh • 1 thiết bị',
        '5 lượt/tháng tiện ích mở rộng',
      ],
      cta: 'Tiếp tục dùng 0đ',
      highlight: false,
    },
    {
      id: isYear ? 'go_yearly' : 'go',
      tierKey: 'go',
      name: 'Go',
      badge: isYear ? 'Tiết kiệm 2 tháng' : 'Khởi đầu',
      price: isYear ? '190k' : '19k',
      unit: isYear ? '/ năm' : '/ tháng',
      subPrice: isYear ? 'Chỉ ~15.800đ / tháng' : '',
      desc: 'Gọn nhẹ cho cửa hàng nhỏ cần lên đơn nhanh và quản lý thu chi hằng ngày.',
      bullets: [
        'Đầy đủ bán hàng, kho hàng & sổ thu chi',
        '200 sản phẩm • 1.500 đơn/tháng',
        '1 Chủ + 2 Nhân viên Gmail • 3 thiết bị',
        '10 lượt/tháng tiện ích mở rộng',
      ],
      cta: isYear ? 'Chọn Go 190k/năm' : 'Chọn gói Go',
      highlight: false,
    },
    {
      id: isYear ? 'plus_yearly' : 'plus',
      tierKey: 'plus',
      name: 'Plus',
      badge: isYear ? 'Tiết kiệm 2 tháng' : '1 Cửa hàng',
      price: isYear ? '690k' : '69k',
      unit: isYear ? '/ năm' : '/ tháng',
      subPrice: isYear ? 'Chỉ ~57.500đ / tháng' : '',
      desc: 'Phù hợp 1 cửa hàng vận hành ổn định, nhiều mã hàng và đối soát COD.',
      bullets: [
        'Đầy đủ định lượng nguyên liệu & đối soát COD',
        '1.000 sản phẩm • 2.000 đơn/tháng',
        '1 Quản lý + 4 Nhân viên Gmail • 6 thiết bị',
        '20 lượt/tháng tiện ích mở rộng',
      ],
      cta: isYear ? 'Chọn Plus 690k/năm' : 'Chọn gói Plus',
      highlight: false,
    },
    {
      id: isYear ? 'pro_yearly' : 'pro',
      tierKey: 'pro',
      name: 'Pro',
      badge: isYear ? 'Tiết kiệm 198k' : 'Phổ biến nhất',
      price: isYear ? '990k' : '99k',
      unit: isYear ? '/ năm' : '/ tháng',
      subPrice: isYear ? 'Chỉ ~82.500đ / tháng' : '',
      desc: 'Mở rộng phân quyền nhân viên, khóa vị trí làm việc và quản lý đa chi nhánh.',
      bullets: [
        '5.000 sản phẩm • 10.000 đơn/tháng',
        'Tới 5 Chi nhánh • 5 Quản lý & 15 Nhân viên Gmail',
        'Không giới hạn thiết bị • Khóa vị trí & Nhật ký',
        'Không giới hạn tiện ích mở rộng',
      ],
      cta: isYear ? 'Nâng cấp Pro 990k/năm' : 'Nâng cấp Pro 99k',
      highlight: true,
    },
  ];

  const compareRows = [
    { label: 'Bộ công cụ bán hàng, kho & thu chi', vals: ['Đầy đủ', 'Đầy đủ', 'Đầy đủ', 'Đầy đủ'] },
    { label: 'Số lượng sản phẩm', vals: ['50 SP', '200 SP', '1.000 SP', '5.000 SP'] },
    { label: 'Đơn hàng / tháng', vals: ['150 đơn', '1.500 đơn', '2.000 đơn', '10.000 đơn'] },
    { label: 'Số chi nhánh', vals: ['1 Chi nhánh', '1 Chi nhánh', '1 Chi nhánh', 'Tới 5 Chi nhánh'] },
    { label: 'Tài khoản Gmail nhân sự', vals: ['1 Chủ cửa hàng', '+2 Nhân viên', '+1 QL & 4 NV', '+5 QL & 15 NV'] },
    { label: 'Thiết bị đồng thời & Bảo mật', vals: ['1 thiết bị', '3 thiết bị', '6 thiết bị', 'Không giới hạn • Khóa GPS'] },
  ];

  const handleAction = (tierId) => {
    if (tierId === 'free' && typeof onSelectFree === 'function') {
      onSelectFree();
      return;
    }
    const indParam = industryId ? `&industry=${encodeURIComponent(industryId)}` : '';
    window.location.href = `/ecom?plan=${encodeURIComponent(tierId)}${indParam}`;
  };

  return (
    <div className="w-full space-y-5">
      <div className="flex items-center justify-center">
        <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200">
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`h-8 px-3.5 rounded-lg text-xs font-semibold transition ${
              !isYear ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Trả theo tháng
          </button>
          <button
            type="button"
            onClick={() => setBillingCycle('yearly')}
            className={`h-8 px-3.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 ${
              isYear ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Trả theo năm</span>
            <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${isYear ? 'bg-white/20 text-white' : 'bg-emerald-50 text-emerald-700'}`}>
              -17%
            </span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {tiers.map((t) => {
          const isCurrent =
            normCur === t.tierKey ||
            (normCur === 'starter' && t.tierKey === 'plus') ||
            (normCur.startsWith('lifetime') && t.tierKey === 'pro');
          return (
            <div
              key={t.tierKey}
              className={`rounded-xl p-4 flex flex-col justify-between gap-4 bg-white ${
                t.highlight ? 'border-2 border-emerald-600' : 'border border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-bold ${t.highlight ? 'text-emerald-700' : 'text-slate-700'}`}>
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
                  <span className={`text-2xl font-extrabold tracking-tight tabular-nums ${t.highlight ? 'text-emerald-600' : 'text-slate-900'}`}>
                    {t.price}
                  </span>
                  <span className="text-[11px] text-slate-500">{t.unit}</span>
                </div>
                {t.subPrice && (
                  <div className="mt-0.5 text-[11px] font-medium text-emerald-700 tabular-nums">{t.subPrice}</div>
                )}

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
              <th className="py-2.5 px-3 text-center">Go {isYear ? '190k/năm' : '19k'}</th>
              <th className="py-2.5 px-3 text-center">Plus {isYear ? '690k/năm' : '69k'}</th>
              <th className="py-2.5 pl-3 text-center text-emerald-700">Pro {isYear ? '990k/năm' : '99k'}</th>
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
