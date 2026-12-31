import React, { useEffect, useState } from 'react';
import { Camera, RefreshCw, Trash2 } from 'lucide-react';
import {
  captureCompressedScreenshot,
  getLatestSessionError,
  sanitizeScreenshotDataUrl,
  subscribeSessionError,
} from '../services/errorTelemetry';

export default function SupportTicketFields({
  attachLatestError = true,
  onToggleAttachLatestError,
  attachScreenshot = true,
  onToggleAttachScreenshot,
  screenshotDataUrl = '',
  onScreenshotChange,
  capturingScreenshot = false,
  onRecaptureScreenshot,
  idPrefix = 'support-ticket',
  sessionErrorOverride = null,
}) {
  const [sessionError, setSessionError] = useState(
    () => sessionErrorOverride || getLatestSessionError()
  );
  const [internalCapturing, setInternalCapturing] = useState(false);

  useEffect(() => {
    if (sessionErrorOverride) {
      setSessionError(sessionErrorOverride);
    }
  }, [sessionErrorOverride]);

  useEffect(() => {
    if (sessionErrorOverride) return undefined;
    setSessionError(getLatestSessionError());
    return subscribeSessionError((rec) => {
      setSessionError(rec || null);
    });
  }, [sessionErrorOverride]);

  const activeError = sessionErrorOverride || sessionError;
  const safeScreenshot = sanitizeScreenshotDataUrl(screenshotDataUrl, 250000);
  const isCapturing = Boolean(capturingScreenshot || internalCapturing);

  const handleRecapture = async () => {
    if (isCapturing) return;
    if (typeof onRecaptureScreenshot === 'function') {
      await onRecaptureScreenshot();
      return;
    }
    setInternalCapturing(true);
    try {
      const shot = await captureCompressedScreenshot();
      if (shot) {
        onScreenshotChange?.(shot);
        onToggleAttachScreenshot?.(true);
      }
    } finally {
      setInternalCapturing(false);
    }
  };

  const errCheckboxId = `${idPrefix}-attach-error`;
  const shotCheckboxId = `${idPrefix}-attach-shot`;

  return (
    <div className="space-y-3">
      {activeError && (
        <div className="border-l-2 border-amber-500 pl-3 py-1.5 space-y-1 text-xs text-slate-900">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label
              htmlFor={errCheckboxId}
              className="inline-flex items-center gap-2 font-semibold text-slate-900 cursor-pointer"
            >
              <input
                id={errCheckboxId}
                type="checkbox"
                checked={Boolean(attachLatestError)}
                onChange={(e) => onToggleAttachLatestError?.(e.target.checked)}
                className="w-4 h-4 accent-[var(--fdl-primary)] rounded shrink-0"
              />
              <span>Đính kèm lỗi gần nhất trong phiên</span>
            </label>
            <span className="text-[11px] font-mono text-slate-700">
              {activeError.tab || 'app'}
              {activeError.action ? ` • ${activeError.action}` : ''}
              {activeError.httpStatus ? ` • HTTP ${activeError.httpStatus}` : ''}
            </span>
          </div>
          {activeError.rawError && (
            <div className="text-[11px] font-mono text-slate-700 break-words line-clamp-2">
              {activeError.rawError}
            </div>
          )}
        </div>
      )}

      <div className="pt-2.5 border-t border-slate-100 space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label
            htmlFor={shotCheckboxId}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer"
          >
            <input
              id={shotCheckboxId}
              type="checkbox"
              checked={Boolean(attachScreenshot)}
              onChange={(e) => onToggleAttachScreenshot?.(e.target.checked)}
              className="w-4 h-4 accent-[var(--fdl-primary)] rounded shrink-0"
            />
            <Camera className="w-3.5 h-3.5 text-slate-500 shrink-0" strokeWidth={1.6} />
            <span>Đính kèm ảnh chụp màn hình</span>
          </label>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isCapturing}
              onClick={handleRecapture}
              className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1 transition"
            >
              <RefreshCw
                className={`w-3 h-3 text-slate-500 ${isCapturing ? 'animate-spin' : ''}`}
                strokeWidth={1.6}
              />
              <span>{isCapturing ? 'Đang chụp...' : 'Chụp lại'}</span>
            </button>
            {safeScreenshot && (
              <button
                type="button"
                onClick={() => {
                  onScreenshotChange?.('');
                  onToggleAttachScreenshot?.(false);
                }}
                className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 text-[11px] font-medium text-rose-600 inline-flex items-center gap-1 transition"
              >
                <Trash2 className="w-3 h-3" strokeWidth={1.6} />
                <span>Xóa ảnh</span>
              </button>
            )}
          </div>
        </div>

        {safeScreenshot ? (
          <div className="flex items-start gap-2.5">
            <img
              src={safeScreenshot}
              alt="Ảnh chụp màn hình đính kèm"
              className="w-28 h-16 object-cover rounded-lg border border-slate-200 shrink-0"
            />
            <div className="text-[11px] font-light text-slate-700 leading-relaxed">
              {attachScreenshot
                ? 'Ảnh màn hình hiện tại sẽ được gửi kèm để kỹ thuật kiểm tra nhanh hơn.'
                : 'Đã tạm bỏ chọn đính kèm ảnh chụp màn hình.'}
            </div>
          </div>
        ) : (
          <div className="text-[11px] font-light text-slate-700">
            Chưa có ảnh chụp màn hình. Bấm Chụp lại nếu cần gửi kèm ảnh giao diện.
          </div>
        )}
      </div>
    </div>
  );
}
