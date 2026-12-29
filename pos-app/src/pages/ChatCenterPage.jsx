import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  ArrowRight,
  Bell,
  Boxes,
  ChevronDown,
  ChevronRight,
  Compass,
  Headphones,
  MessageSquareText,
  PhoneCall,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Send,
  Settings,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { db } from '../firebase';
import {
  HELP_SUGGESTION_CHIPS,
  ZALO_SUPPORT_INFO,
  answerHelpQuestion,
} from '../services/helpAssistant';

const CHANNELS = [
  {
    id: 'assistant',
    name: 'Trợ lý File Đi Làm',
    subtitle: 'Tra cứu số liệu & hướng dẫn thao tác',
    badge: 'Tức thì',
    icon: MessageSquareText,
  },
  {
    id: 'internal',
    name: 'Ghi chú & Bàn giao nội bộ',
    subtitle: 'Nhắn ca làm, việc cần xử lý trong shop',
    badge: 'Nội bộ',
    icon: Bell,
  },
  {
    id: 'support',
    name: 'Hỗ trợ triển khai 1-1',
    subtitle: 'Chuyên viên Huỳnh Kiến Cẩm • Zalo 0938.134.576',
    badge: 'Trực tiếp',
    icon: Headphones,
  },
];

const QUICK_ACTION_GROUPS = [
  {
    id: 'ops',
    title: 'Bán hàng & Kho',
    items: [
      { id: 'pos', label: 'Mở quầy Bán hàng (POS)', targetTab: 'pos', icon: Receipt },
      { id: 'orders', label: 'Quản lý Hóa đơn & Vận đơn', targetTab: 'orders', icon: Truck },
      { id: 'stock_in', label: 'Tạo phiếu Nhập kho', targetTab: 'stock_in', icon: Boxes },
      { id: 'cashbook', label: 'Ghi phiếu Thu – Chi', targetTab: 'cashbook', icon: Wallet },
    ],
  },
  {
    id: 'setup',
    title: 'Thiết lập & Đội ngũ',
    items: [
      { id: 'shipping', label: 'Kết nối Vận chuyển (GHTK / VTP)', targetTab: 'settings', settingsTab: 'shipping', icon: Truck },
      { id: 'print', label: 'Thiết lập Máy in & Mẫu phiếu', targetTab: 'settings', settingsTab: 'print', icon: Printer },
      { id: 'roles', label: 'Phân quyền & Link cửa hàng', targetTab: 'settings', settingsTab: 'roles', icon: Users },
      { id: 'settings', label: 'Tất cả Thiết lập cửa hàng', targetTab: 'settings', settingsTab: 'hub', icon: Settings },
    ],
  },
];

function createWelcomeMessages() {
  return [
    {
      id: 'welcome-msg',
      role: 'assistant',
      text: 'Xin chào! Bạn có thể chọn nhanh gợi ý bên dưới hoặc gõ câu hỏi (VD: "hôm nay bán mấy đơn", "cài VietQR", "sụt tồn") để tra cứu ngay.',
      response: null,
      createdAtLabel: 'Hệ thống',
    },
  ];
}

export default function ChatCenterPage({
  user,
  wsId,
  context = {},
  onNavigate,
  onOpenTour,
}) {
  const [activeChannelId, setActiveChannelId] = useState('assistant');
  const [channelQuery, setChannelQuery] = useState('');
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState(() => createWelcomeMessages());
  const [internalNotes, setInternalNotes] = useState([]);
  const [sendingNote, setSendingNote] = useState(false);
  const [openGroups, setOpenGroups] = useState({ ops: true, setup: true });
  const [showRightPanelMobile, setShowRightPanelMobile] = useState(false);
  const feedEndRef = useRef(null);
  const inputRef = useRef(null);

  // Real-time internal notes from Firestore when signed in
  useEffect(() => {
    if (!user?.uid || !wsId) {
      try {
        const raw = localStorage.getItem('fdl_chat_internal_notes');
        if (raw) setInternalNotes(JSON.parse(raw));
      } catch {}
      return undefined;
    }
    const qRef = query(
      collection(db, 'webapp_workspaces', wsId, 'chat_notes'),
      orderBy('createdAtMs', 'asc'),
      limit(60)
    );
    const unsub = onSnapshot(
      qRef,
      (snap) => {
        const rows = [];
        snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
        setInternalNotes(rows);
      },
      () => {}
    );
    return () => unsub();
  }, [user?.uid, wsId]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, internalNotes, activeChannelId]);

  const filteredChannels = useMemo(() => {
    const q = channelQuery.trim().toLowerCase();
    if (!q) return CHANNELS;
    return CHANNELS.filter(
      (c) => c.name.toLowerCase().includes(q) || c.subtitle.toLowerCase().includes(q)
    );
  }, [channelQuery]);

  const activeChannel = CHANNELS.find((c) => c.id === activeChannelId) || CHANNELS[0];

  const submitAssistantQuery = (rawQuery) => {
    const clean = String(rawQuery || '').trim();
    if (!clean) return;
    const reply = answerHelpQuestion(clean, context);
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowLabel = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    setMessages((prev) => [
      ...prev,
      { id: `u-${stamp}`, role: 'user', text: clean, response: null, createdAtLabel: nowLabel },
      { id: `a-${stamp}`, role: 'assistant', text: reply.answer, response: reply, createdAtLabel: nowLabel },
    ]);
    setInputText('');
  };

  const submitInternalNote = async (rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean || sendingNote) return;
    const nowMs = Date.now();
    const id = `MSG-${String(nowMs).slice(-6)}`;
    const senderName = user?.displayName || user?.email || 'Chủ cửa hàng';
    const noteObj = {
      id,
      text: clean,
      senderName,
      senderUid: user?.uid || 'guest',
      createdAtMs: nowMs,
      createdAtLabel: new Date(nowMs).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    };
    setInputText('');
    if (user?.uid && wsId) {
      setSendingNote(true);
      try {
        await setDoc(doc(db, 'webapp_workspaces', wsId, 'chat_notes', id), {
          ...noteObj,
          createdAt: serverTimestamp(),
        });
      } catch {
        setInternalNotes((prev) => [...prev, noteObj]);
      } finally {
        setSendingNote(false);
      }
    } else {
      setInternalNotes((prev) => {
        const next = [...prev, noteObj];
        try {
          localStorage.setItem('fdl_chat_internal_notes', JSON.stringify(next.slice(-50)));
        } catch {}
        return next;
      });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (activeChannelId === 'assistant') {
      submitAssistantQuery(inputText);
    } else if (activeChannelId === 'internal') {
      submitInternalNote(inputText);
    }
  };

  return (
    <div className="h-full min-h-0 flex flex-col bg-white">
      {/* Header bar */}
      <div className="shrink-0 border-b border-slate-200 px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold font-heading text-slate-900 truncate">
            Chat &amp; Trợ lý
          </h1>
          <p className="text-[11px] font-light text-slate-900 truncate">
            Hỏi đáp số liệu tức thì, bàn giao nội bộ và thao tác nhanh nghiệp vụ
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowRightPanelMobile((v) => !v)}
            className="xl:hidden h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Gửi yêu cầu</span>
          </button>
          {activeChannelId === 'assistant' && (
            <button
              type="button"
              onClick={() => {
                setMessages(createWelcomeMessages());
                setInputText('');
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span className="hidden sm:inline">Làm mới chat</span>
            </button>
          )}
        </div>
      </div>

      {/* 3-Column Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Left: Channel list */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-0 bg-slate-50/40">
          <div className="p-3 border-b border-slate-200/80">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.6} />
              <input
                type="text"
                value={channelQuery}
                onChange={(e) => setChannelQuery(e.target.value)}
                placeholder="Tìm kênh trao đổi..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </div>
          <div className="flex lg:flex-col overflow-x-auto lg:overflow-y-auto p-1.5 gap-1">
            {filteredChannels.map((ch) => {
              const Icon = ch.icon;
              const isActive = ch.id === activeChannelId;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChannelId(ch.id)}
                  className={`min-w-[200px] lg:min-w-0 w-full text-left px-3 py-2.5 rounded-lg flex items-start gap-2.5 transition shrink-0 ${
                    isActive
                      ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                      : 'hover:bg-slate-100/80 text-slate-800'
                  }`}
                >
                  <Icon
                    strokeWidth={1.6}
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isActive ? 'text-[var(--fdl-primary-text)]' : 'text-slate-500'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold truncate">{ch.name}</span>
                      <span className="text-[11px] font-light text-slate-600 shrink-0">{ch.badge}</span>
                    </div>
                    <div className="text-[11px] font-light text-slate-700 truncate mt-0.5">
                      {ch.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center: Message Feed + Composer */}
        <section className="lg:col-span-6 xl:col-span-6 flex flex-col min-h-0 bg-white">
          <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <activeChannel.icon className="w-4 h-4 text-[var(--fdl-primary-text)] shrink-0" strokeWidth={1.6} />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">{activeChannel.name}</div>
                <div className="text-[11px] font-light text-slate-700 truncate">{activeChannel.subtitle}</div>
              </div>
            </div>
          </div>

          {/* Message Feed */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
            {activeChannelId === 'assistant' && (
              <>
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {HELP_SUGGESTION_CHIPS.slice(0, 8).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => submitAssistantQuery(chip.query)}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-[var(--fdl-primary-soft)] hover:border-[var(--fdl-primary-border)] text-[11px] font-medium text-slate-700 hover:text-[var(--fdl-primary-text)] transition"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                        m.role === 'user'
                          ? 'bg-[var(--fdl-primary)] text-white'
                          : 'bg-slate-50 border border-slate-200/80 text-slate-900'
                      }`}
                    >
                      {m.text}
                      {m.response?.steps?.length > 0 && (
                        <ol className="mt-2 pl-4 list-decimal space-y-1 text-[11px] text-slate-700">
                          {m.response.steps.map((s, idx) => (
                            <li key={idx}>{s}</li>
                          ))}
                        </ol>
                      )}
                      {m.response?.actions?.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {m.response.actions.map((act, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                if (act.type === 'tour' && act.tourCtx) {
                                  onOpenTour?.(act.tourCtx);
                                } else if (act.targetTab) {
                                  onNavigate?.(act.targetTab, act.settingsSubTab || null);
                                }
                              }}
                              className="h-7 px-2.5 rounded-lg bg-white border border-slate-200 hover:border-[var(--fdl-primary)] text-[11px] font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1 transition"
                            >
                              {act.type === 'tour' ? (
                                <Compass className="w-3 h-3" strokeWidth={1.6} />
                              ) : (
                                <ArrowRight className="w-3 h-3" strokeWidth={1.6} />
                              )}
                              <span>{act.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-[11px] font-light text-slate-500 mt-1 px-1">
                      {m.createdAtLabel}
                    </span>
                  </div>
                ))}
              </>
            )}

            {activeChannelId === 'internal' && (
              <>
                {internalNotes.length === 0 ? (
                  <div className="py-12 text-center text-xs font-light text-slate-700">
                    Chưa có tin nhắn bàn giao nội bộ nào. Gõ ghi chú bên dưới để cả cửa hàng cùng theo dõi.
                  </div>
                ) : (
                  internalNotes.map((n) => (
                    <div key={n.id} className="flex flex-col items-start">
                      <div className="max-w-[85%] rounded-xl px-3.5 py-2.5 bg-slate-50 border border-slate-200/80 text-xs text-slate-900">
                        <div className="text-[11px] font-semibold text-[var(--fdl-primary-text)] mb-0.5">
                          {n.senderName}
                        </div>
                        <div className="whitespace-pre-line leading-relaxed">{n.text}</div>
                      </div>
                      <span className="text-[11px] font-light text-slate-500 mt-1 px-1">
                        {n.createdAtLabel}
                      </span>
                    </div>
                  ))
                )}
              </>
            )}

            {activeChannelId === 'support' && (
              <div className="max-w-md mx-auto my-6 rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <div className="text-xs font-semibold text-slate-900">
                  Hỗ trợ triển khai 1-1 cùng {ZALO_SUPPORT_INFO?.contactName || 'Huỳnh Kiến Cẩm'}
                </div>
                <p className="text-xs font-light text-slate-800 leading-relaxed">
                  Hỗ trợ nhập menu/hàng hóa ban đầu, kết nối máy in K58/K80/A5 và đối tác giao hàng GHTK / Viettel Post trực tiếp qua Zalo hoặc điện thoại.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={ZALO_SUPPORT_INFO?.url || 'https://zalo.me/0938134576'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                  >
                    <MessageSquareText className="w-3.5 h-3.5" strokeWidth={1.6} />
                    <span>Nhắn Zalo ngay</span>
                  </a>
                  <a
                    href="tel:0938134576"
                    className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-[var(--fdl-primary)]" strokeWidth={1.6} />
                    <span>0938.134.576</span>
                  </a>
                </div>
              </div>
            )}

            <div ref={feedEndRef} />
          </div>

          {/* Composer */}
          {activeChannelId !== 'support' && (
            <form onSubmit={handleSubmit} className="p-3 border-t border-slate-200 flex items-center gap-2 shrink-0 bg-white">
              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  activeChannelId === 'assistant'
                    ? 'Hỏi nhanh số liệu hoặc cách thao tác...'
                    : 'Nhập tin nhắn bàn giao ca / ghi chú nội bộ...'
                }
                className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || sendingNote}
                className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Gửi</span>
              </button>
            </form>
          )}
        </section>

        {/* Right: Gửi yêu cầu / Thao tác nhanh */}
        <aside
          className={`${
            showRightPanelMobile ? 'block' : 'hidden xl:block'
          } lg:col-span-3 border-t lg:border-t-0 lg:border-l border-slate-200 overflow-y-auto p-3 space-y-3 bg-slate-50/30`}
        >
          <div>
            <div className="text-xs font-semibold text-slate-900">Gửi yêu cầu &amp; Thao tác nhanh</div>
            <div className="text-[11px] font-light text-slate-700 mt-0.5">
              Chọn nghiệp vụ để mở nhanh đúng màn hình xử lý
            </div>
          </div>

          <div className="space-y-2">
            {QUICK_ACTION_GROUPS.map((grp) => {
              const isOpen = openGroups[grp.id] !== false;
              return (
                <div key={grp.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenGroups((prev) => ({ ...prev, [grp.id]: !isOpen }))}
                    className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-900 hover:bg-slate-50 transition"
                  >
                    <span>{grp.title}</span>
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.6} />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.6} />
                    )}
                  </button>
                  {isOpen && (
                    <div className="divide-y divide-slate-100 border-t border-slate-100">
                      {grp.items.map((item) => {
                        const ItemIcon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onNavigate?.(item.targetTab, item.settingsTab || null)}
                            className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <ItemIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" strokeWidth={1.6} />
                              <span className="text-xs font-medium text-slate-800 truncate">
                                {item.label}
                              </span>
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" strokeWidth={1.6} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
