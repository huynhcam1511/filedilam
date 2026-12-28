import React, { useEffect, useMemo } from 'react';
import { ArrowRight, Sparkles, X } from 'lucide-react';

export const CORE_RELEASE_HIGHLIGHTS = {
  'v2.1.0': [
    {
      id: 'sticky-header',
      title: 'Sticky Header 1 hàng gọn đẹp trên mọi màn laptop',
      description:
        'Thanh tìm kiếm, bộ lọc và nút thao tác gom gọn 1 hàng trên màn 1280–1366px, mở rộng thêm không gian xem bảng dữ liệu.',
      targetTab: 'inventory',
      settingsSubTab: '',
      badge: 'Giao diện',
    },
    {
      id: 'vtp-shipping',
      title: 'Trọng lượng hàng hóa, Xuất Excel ĐVVC & API Viettel Post 2 chiều',
      description:
        'Tự cộng tổng gram khi bán giao hàng, xuất Excel Viettel Post chuẩn 22 cột, đẩy đơn 1 chạm và tự động đối soát COD.',
      targetTab: 'orders',
      settingsSubTab: '',
      badge: 'Vận chuyển',
    },
    {
      id: 'help-assistant',
      title: 'Trợ lý Hỏi nhanh 0đ chỉ đường & tra số liệu tức thì',
      description:
        'Hỏi bằng tiếng Việt tự nhiên để xem nhanh doanh thu hôm nay, hàng sắp hết, công nợ hoặc nhảy thẳng tới màn hình cần tìm.',
      targetTab: 'stock_history',
      settingsSubTab: '',
      openAssistant: true,
      badge: 'Trợ lý 0đ',
    },
    {
      id: 'account-sidebar',
      title: 'Xác thực Gmail ngay cạnh ô nhập & Nhãn Biến thể & Tùy chọn chuẩn theo ngành',
      description:
        'Chủ tiệm gửi xác thực Gmail trực tiếp cạnh ô nhập, phân biệt rõ tài khoản nhân viên và đồng bộ nhãn theo từng ngành nghề.',
      targetTab: 'account',
      settingsSubTab: '',
      badge: 'Tài khoản',
    },
  ],
};

function parseNotesToHighlights(notesText) {
  const lines = String(notesText || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^[•\-*]\s*/, '').trim())
    .filter(Boolean);
  return lines.slice(0, 4).map((line, idx) => ({
    id: `release-note-${idx + 1}`,
    title: line,
    description: '',
    targetTab: 'dashboard',
    settingsSubTab: '',
    badge: 'Mới',
  }));
}

export default function WhatsNewModal({
  open,
  version = 'v2.1.0',
  releaseInfo = null,
  onTryFeature,
  onAcknowledge,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onAcknowledge?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onAcknowledge]);

  const effectiveVersion = String(releaseInfo?.version || version || 'v2.1.0').trim() || 'v2.1.0';

  const { items, releaseNoteSummary, releasedAtLabel } = useMemo(() => {
    const builtIn = CORE_RELEASE_HIGHLIGHTS[effectiveVersion] || CORE_RELEASE_HIGHLIGHTS['v2.1.0'] || [];
    const builtInById = new Map(builtIn.map((item) => [item.id, item]));

    let resolvedItems = builtIn;
    if (Array.isArray(releaseInfo?.highlights) && releaseInfo.highlights.length > 0) {
      resolvedItems = releaseInfo.highlights
        .map((entry, idx) => {
          if (typeof entry === 'string') {
            return {
              id: `custom-${idx + 1}`,
              title: entry.trim(),
              description: '',
              targetTab: 'dashboard',
              settingsSubTab: '',
              badge: 'Mới',
            };
          }
          if (!entry || typeof entry !== 'object') return null;
          const base = entry.id ? builtInById.get(entry.id) : null;
          return {
            id: entry.id || `custom-${idx + 1}`,
            title: String(entry.title || base?.title || '').trim(),
            description: String(entry.description ?? base?.description ?? '').trim(),
            targetTab: entry.targetTab || base?.targetTab || 'dashboard',
            settingsSubTab: entry.settingsSubTab ?? base?.settingsSubTab ?? '',
            openAssistant: Boolean(entry.openAssistant ?? base?.openAssistant),
            badge: String(entry.badge || base?.badge || 'Mới').trim(),
          };
        })
        .filter((x) => x && x.title);
    } else if (!CORE_RELEASE_HIGHLIGHTS[effectiveVersion] && releaseInfo?.notes) {
      const parsed = parseNotesToHighlights(releaseInfo.notes);
      if (parsed.length > 0) resolvedItems = parsed;
    }

    const noteSummary =
      CORE_RELEASE_HIGHLIGHTS[effectiveVersion] && releaseInfo?.notes && String(releaseInfo.notes).trim()
        ? String(releaseInfo.notes).trim()
        : '';

    return {
      items: resolvedItems,
      releaseNoteSummary: noteSummary,
      releasedAtLabel: String(releaseInfo?.releasedAtLabel || '').trim(),
    };
  }, [effectiveVersion, releaseInfo]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 animate-fade-in"
      onClick={() => onAcknowledge?.()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-popover-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="whats-new-modal-title"
                  className="text-sm font-semibold font-heading text-slate-900"
                >
                  Có gì mới ở phiên bản {effectiveVersion}
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                  Đã cập nhật
                </span>
              </div>
              <p className="text-xs font-light text-slate-900 mt-0.5">
                {releasedAtLabel
                  ? `Phát hành ${releasedAtLabel} • Giữ nguyên 100% dữ liệu cửa hàng`
                  : 'Nâng cấp tự động • Giữ nguyên 100% dữ liệu cửa hàng'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onAcknowledge?.()}
            aria-label="Đóng thông báo phiên bản mới"
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 max-h-[65vh] overflow-y-auto divide-y divide-slate-100">
          {items.map((item) => (
            <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {item.badge ? (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold shrink-0">
                      {item.badge}
                    </span>
                  ) : null}
                  <h3 className="text-xs font-semibold text-slate-900 leading-snug">{item.title}</h3>
                </div>
                {item.description ? (
                  <p className="text-xs font-light text-slate-900 leading-relaxed">{item.description}</p>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => onTryFeature?.(item.targetTab, item.settingsSubTab || '', item)}
                className="text-xs font-semibold text-[var(--fdl-primary-text)] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 mt-0.5 transition"
              >
                <span>Xem thử</span>
                <ArrowRight className="w-3 h-3 shrink-0" />
              </button>
            </div>
          ))}

          {releaseNoteSummary ? (
            <div className="pt-3 mt-1">
              <div className="border-l-2 border-slate-300 pl-3 py-0.5 text-xs font-light text-slate-900 whitespace-pre-line leading-relaxed">
                {releaseNoteSummary}
              </div>
            </div>
          ) : null}
        </div>

        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
          <span className="text-[11px] font-light text-slate-900">
            Xem lại bất kỳ lúc nào tại Thiết lập • Lịch sử cập nhật
          </span>
          <button
            type="button"
            onClick={() => onAcknowledge?.()}
            className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition shrink-0"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
