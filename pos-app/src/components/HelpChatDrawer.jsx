import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  PhoneCall,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import SideDrawer from './SideDrawer';
import {
  HELP_SUGGESTION_CHIPS,
  ZALO_SUPPORT_INFO,
  answerHelpQuestion,
} from '../services/helpAssistant';

function createInitialMessages() {
  return [
    {
      id: 'welcome-msg',
      role: 'assistant',
      text: 'Xin chào! Hãy chọn nhanh gợi ý hoặc gõ câu hỏi (VD: "hôm nay bán mấy đơn", "cài VietQR", "sụt tồn") để tra cứu tức thì.',
      response: null,
    },
  ];
}

export default function HelpChatDrawer({
  open = false,
  onClose,
  context = {},
  onNavigate,
  onOpenTour,
}) {
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState(() => createInitialMessages());
  const inputRef = useRef(null);
  const feedEndRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, open]);

  const submitQuery = (rawQuery) => {
    const clean = String(rawQuery || '').trim();
    if (!clean) return;
    const reply = answerHelpQuestion(clean, context);
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setMessages((prev) => [
      ...prev,
      { id: `u-${stamp}`, role: 'user', text: clean, response: null },
      { id: `a-${stamp}`, role: 'assistant', text: reply.answer, response: reply },
    ]);
    setInputText('');
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    submitQuery(inputText);
  };

  const handleNavigateTarget = (targetTab, settingsSubTab = null) => {
    if (!targetTab) return;
    onNavigate?.(targetTab, settingsSubTab);
    onClose?.();
  };

  const handleTriggerTour = (tourCtx) => {
    if (!tourCtx) return;
    onClose?.();
    onOpenTour?.(tourCtx);
  };

  const handleResetChat = () => {
    setMessages(createInitialMessages());
    setInputText('');
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  return (
    <SideDrawer
      open={open}
      onClose={onClose}
      title="Trợ lý hướng dẫn nhanh"
      subtitle="Tra cứu nghiệp vụ & hỏi đáp số liệu trực tiếp trên trình duyệt"
      widthClass="max-w-md"
      onSubmit={handleFormSubmit}
      footer={
        <div className="w-full flex items-center gap-2">
          <button
            type="button"
            onClick={handleResetChat}
            title="Làm mới hội thoại"
            aria-label="Làm mới hội thoại"
            className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center shrink-0 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <input
            ref={inputRef}
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Nhập câu hỏi của bạn..."
            aria-label="Nhập câu hỏi trợ lý"
            className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
          />
          <button
            type="submit"
            disabled={!inputText.trim()}
            aria-label="Gửi câu hỏi"
            className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Hỏi</span>
          </button>
        </div>
      }
    >
      {/* Quick Suggestion Chips */}
      <div className="space-y-2 pb-3 border-b border-slate-100">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
            <Sparkles className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
            <span>Câu hỏi thường gặp</span>
          </span>
          <span className="text-[11px] font-mono font-light text-slate-900">Ctrl+/</span>
        </div>
        <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1">
          {HELP_SUGGESTION_CHIPS.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => submitQuery(chip.query)}
              className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:border-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-soft)] hover:text-[var(--fdl-primary-text)] text-[11px] font-medium text-slate-700 transition text-left"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Message Feed */}
      <div className="space-y-3 pt-1">
        {messages.map((msg) => {
          if (msg.role === 'user') {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-lg bg-[var(--fdl-primary)] text-white px-3 py-2 text-xs font-medium leading-relaxed">
                  {msg.text}
                </div>
              </div>
            );
          }

          const ans = msg.response;
          if (!ans) {
            return (
              <div key={msg.id} className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs text-slate-900 leading-relaxed">
                {msg.text}
              </div>
            );
          }

          const isDenied = ans.type === 'permission_denied';

          return (
            <div
              key={msg.id}
              className={
                isDenied
                  ? 'border-l-2 border-rose-500 pl-3 py-1.5 space-y-1.5'
                  : 'rounded-lg border border-slate-200 bg-white p-3 space-y-2.5'
              }
            >
              <div className="space-y-1">
                {ans.title && (
                  <div
                    className={`text-xs font-semibold ${
                      isDenied ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    {ans.title}
                  </div>
                )}
                <p className="text-xs text-slate-800 leading-relaxed">{ans.answer}</p>
              </div>

              {Array.isArray(ans.bullets) && ans.bullets.length > 0 && (
                <ul className="space-y-1 pt-1 border-t border-slate-100 text-[11px] font-normal text-slate-700">
                  {ans.bullets.map((line, i) => (
                    <li key={i} className="flex items-start gap-1.5 leading-relaxed">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] mt-1.5 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Related Suggestion Chips on Fallback */}
              {Array.isArray(ans.suggestions) && ans.suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {ans.suggestions.map((sug) => (
                    <button
                      key={sug.id}
                      type="button"
                      onClick={() => submitQuery(sug.query)}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:border-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-soft)] text-[11px] font-medium text-slate-700 hover:text-[var(--fdl-primary-text)] transition"
                    >
                      {sug.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Action CTAs */}
              {(ans.targetTab ||
                (Array.isArray(ans.secondaryActions) && ans.secondaryActions.length > 0) ||
                ans.tourContext ||
                ans.zaloSupport) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                  {ans.targetTab && (
                    <button
                      type="button"
                      onClick={() => handleNavigateTarget(ans.targetTab, ans.settingsSubTab)}
                      className="h-8 px-2.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <span>Đi tới màn hình</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {Array.isArray(ans.secondaryActions) &&
                    ans.secondaryActions.map((act) => (
                      <button
                        key={`${act.targetTab}-${act.label}`}
                        type="button"
                        onClick={() => handleNavigateTarget(act.targetTab, act.settingsSubTab)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1 transition"
                      >
                        <span>{act.label}</span>
                      </button>
                    ))}

                  {ans.tourContext && typeof onOpenTour === 'function' && (
                    <button
                      type="button"
                      onClick={() => handleTriggerTour(ans.tourContext)}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1.5 transition"
                    >
                      <Compass className="w-3.5 h-3.5 text-slate-500" />
                      <span>Xem hướng dẫn tại chỗ</span>
                    </button>
                  )}

                  {ans.zaloSupport && (
                    <a
                      href={ans.zaloSupport.url || ZALO_SUPPORT_INFO.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-8 px-2.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      <span>Zalo {ans.zaloSupport.displayPhone || ZALO_SUPPORT_INFO.displayPhone}</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          );
        })}
        <div ref={feedEndRef} />
      </div>
    </SideDrawer>
  );
}
