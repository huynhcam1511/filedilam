import React, { useEffect, useMemo, useState } from 'react';
import { ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { resolveWeekIsoInfo } from '../services/quota';

export const SATISFIED_REASONS = [
  'Dễ sử dụng',
  'Tốc độ nhanh',
  'Số liệu chính xác',
  'Hỗ trợ nhiệt tình',
];

export const UNSATISFIED_REASONS = [
  'Chậm / Lỗi',
  'Khó tìm tính năng',
  'Thiếu báo cáo',
  'Kết nối vận chuyển / In bill chưa tiện',
];

export default function WeeklyFeedbackModal({
  open = false,
  weekInfo = null,
  roleMode = 'owner',
  submitting = false,
  onSubmit,
  onClose,
}) {
  const effectiveWeek = useMemo(
    () => (weekInfo && weekInfo.weekLabel ? weekInfo : resolveWeekIsoInfo()),
    [weekInfo]
  );

  const [sentiment, setSentiment] = useState('satisfied');
  const [reasons, setReasons] = useState([]);
  const [note, setNote] = useState('');
  const [dismissWeek, setDismissWeek] = useState(false);

  useEffect(() => {
    if (open) {
      setSentiment('satisfied');
      setReasons([]);
      setNote('');
      setDismissWeek(false);
    }
  }, [open, effectiveWeek.weekKey]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const currentReasonList = sentiment === 'unsatisfied' ? UNSATISFIED_REASONS : SATISFIED_REASONS;

  const handleSelectSentiment = (next) => {
    if (dismissWeek) return;
    setSentiment(next);
    setReasons([]);
  };

  const toggleReason = (label) => {
    if (dismissWeek) return;
    setReasons((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submitting) return;
    if (dismissWeek) {
      onSubmit?.({
        sentiment: 'skipped',
        reasons: [],
        note: '',
        dismissed: true,
      });
      return;
    }
    onSubmit?.({
      sentiment,
      reasons,
      note: note.trim(),
      dismissed: false,
    });
  };

  const roleHint =
    roleMode === 'manager'
      ? 'Góc nhìn Quản lý giúp đội ngũ cải thiện vận hành & báo cáo.'
      : roleMode === 'staff'
      ? 'Góp ý từ Thu ngân giúp thao tác bán hàng nhanh & tiện hơn.'
      : 'Ý kiến của bạn giúp hoàn thiện phần mềm sát nhu cầu cửa hàng mỗi tuần.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="weekly-feedback-title"
      onClick={() => {
        if (!submitting) onClose?.();
      }}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-popover-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="weekly-feedback-title"
              className="text-sm font-semibold font-heading text-slate-900"
            >
              Đánh giá tuần {effectiveWeek.weekLabel}
            </h2>
            <p className="text-xs font-light text-slate-900 mt-0.5 leading-relaxed">
              {roleHint}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onClose?.()}
            aria-label="Đóng đánh giá tuần"
            className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 py-4 space-y-4">
          {!dismissWeek && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSelectSentiment('satisfied')}
                  aria-pressed={sentiment === 'satisfied'}
                  className={`h-11 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition ${
                    sentiment === 'satisfied'
                      ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <ThumbsUp className="w-4 h-4 shrink-0" />
                  <span>Hài lòng</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectSentiment('unsatisfied')}
                  aria-pressed={sentiment === 'unsatisfied'}
                  className={`h-11 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition ${
                    sentiment === 'unsatisfied'
                      ? 'border-rose-500 bg-rose-50 text-rose-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <ThumbsDown className="w-4 h-4 shrink-0" />
                  <span>Không hài lòng</span>
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-900">
                  {sentiment === 'unsatisfied'
                    ? 'Điểm bạn chưa hài lòng'
                    : 'Điểm bạn thấy hữu ích nhất'}
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {currentReasonList.map((label) => {
                    const checked = reasons.includes(label);
                    return (
                      <label
                        key={label}
                        className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2.5 cursor-pointer transition ${
                          checked
                            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 font-medium'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleReason(label)}
                          className="w-3.5 h-3.5 rounded accent-[var(--fdl-primary)] shrink-0"
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="weekly-feedback-note"
                  className="block text-xs font-semibold text-slate-900"
                >
                  Ghi chú thêm
                </label>
                <textarea
                  id="weekly-feedback-note"
                  rows={3}
                  maxLength={1800}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Chia sẻ thêm góp ý hoặc tính năng bạn mong muốn..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)] resize-none"
                />
              </div>
            </>
          )}

          <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dismissWeek}
              onChange={(e) => setDismissWeek(e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-[var(--fdl-primary)] shrink-0"
            />
            <span className="text-xs font-medium text-slate-700">
              Không đánh giá tuần này
            </span>
          </label>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => onClose?.()}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition disabled:opacity-50"
            >
              Để sau
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold transition disabled:opacity-50"
            >
              {submitting
                ? 'Đang gửi...'
                : dismissWeek
                ? 'Lưu lựa chọn'
                : 'Gửi đánh giá'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
