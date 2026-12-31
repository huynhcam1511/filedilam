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
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Boxes,
  CheckCircle2,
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
  Ticket,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import {
  HELP_SUGGESTION_CHIPS,
  ZALO_SUPPORT_INFO,
  answerHelpQuestion,
} from '../services/helpAssistant';
import { formatUserIdentity } from '../services/quota';
import { translateAppError } from '../services/errorMessages';
import {
  captureCompressedScreenshot,
  consumePendingSupportScreenshot,
  getLatestSessionError,
  sanitizeScreenshotDataUrl,
  subscribeSessionError,
} from '../services/errorTelemetry';
import { createSupportErrorTicket, replySupportTicket } from '../services/posStore';
import SupportTicketFields from '../components/SupportTicketFields';

const CHANNELS = [
  {
    id: 'assistant',
    name: 'Hỗ trợ nhanh',
    subtitle: 'Trợ lý AI • Zalo 0938.134.576',
    badge: 'Trợ lý AI',
    icon: MessageSquareText,
  },
  {
    id: 'support',
    name: 'Báo lỗi & Góp ý',
    subtitle: 'Gửi Ticket phân loại & theo dõi phản hồi 2 chiều',
    badge: 'Ticket',
    icon: Ticket,
  },
  {
    id: 'internal',
    name: 'Ghi chú & Bàn giao nội bộ',
    subtitle: 'Nhắn ca làm, việc cần xử lý trong shop',
    badge: 'Nội bộ',
    icon: Bell,
  },
];

const TICKET_CATEGORIES = [
  {
    id: 'bug_save_load',
    label: 'Lỗi không lưu / treo tải',
    hint: 'Bấm lưu không phản hồi, tải trang chậm hoặc mất dữ liệu',
  },
  {
    id: 'bug_data_sync',
    label: 'Lệch số / lệch kho',
    hint: 'Tồn kho, công nợ, báo cáo hoặc điểm thưởng chưa khớp',
  },
  {
    id: 'bug_shipping',
    label: 'Lỗi kết nối ĐVVC',
    hint: 'Đẩy đơn GHN / GHTK, đồng bộ trạng thái hoặc xuất Excel ĐVVC',
  },
  {
    id: 'feature_feedback',
    label: 'Đánh giá tuần & Góp ý cải tiến',
    hint: 'Đề xuất tính năng mới hoặc góp ý trải nghiệm sử dụng',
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
      { id: 'shipping', label: 'Kết nối Vận chuyển (GHN / GHTK)', targetTab: 'settings', settingsTab: 'shipping', icon: Truck },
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
      text: 'Xin chào! Bạn có thể chọn nhanh gợi ý bên dưới hoặc gõ câu hỏi (VD: "hôm nay bán mấy đơn", "cài VietQR", "sụt tồn", "PRD-100001") để tra cứu ngay.',
      response: null,
      createdAtLabel: 'Hệ thống',
    },
  ];
}

function formatTimeMs(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) +
    ' • ' +
    d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

function getTicketStatusMeta(status) {
  if (status === 'Đã hoàn tất') {
    return { dotClass: 'bg-emerald-500', textClass: 'text-emerald-700', label: 'Đã hoàn tất' }; // semantic-status
  }
  if (status === 'Đang xử lý') {
    return { dotClass: 'bg-sky-500', textClass: 'text-sky-700', label: 'Đang xử lý' };
  }
  return { dotClass: 'bg-amber-500', textClass: 'text-amber-700', label: 'Mới tiếp nhận' };
}

function resolveRequestedChannel(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'support' || s === 'ticket' || s === 'tickets' || s === 'feedback') return 'support';
  if (s === 'internal' || s === 'notes') return 'internal';
  if (s === 'assistant' || s === 'help') return 'assistant';
  return '';
}

function consumeRequestedChannel(initialChannel = '', initialTab = '') {
  const propCh = resolveRequestedChannel(initialChannel) || resolveRequestedChannel(initialTab);
  let storageCh = '';
  try {
    const keys = [
      'fdl_chat_center_tab',
      'fdl_chat_initial_channel',
      'fdl_chat_channel',
      'fdl_open_ticket_tab',
    ];
    for (const k of keys) {
      const sVal = sessionStorage.getItem(k);
      if (sVal) {
        sessionStorage.removeItem(k);
        if (!storageCh) {
          if (k === 'fdl_open_ticket_tab' && sVal === '1') storageCh = 'support';
          else storageCh = resolveRequestedChannel(sVal);
        }
      }
      const lVal = localStorage.getItem(k);
      if (lVal) {
        localStorage.removeItem(k);
        if (!storageCh) {
          if (k === 'fdl_open_ticket_tab' && lVal === '1') storageCh = 'support';
          else storageCh = resolveRequestedChannel(lVal);
        }
      }
    }
  } catch {}
  if (propCh) return propCh;
  if (storageCh) return storageCh;
  try {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const qCh = resolveRequestedChannel(sp.get('chatTab') || sp.get('channel'));
      if (qCh) return qCh;
    }
  } catch {}
  return '';
}

export default function ChatCenterPage({
  user,
  wsId,
  context = {},
  workspace,
  shopBrand,
  coreVersion,
  initialChannel = '',
  initialTab = '',
  navSeq = 0,
  onNavigate,
  onOpenTour,
}) {
  const [activeChannelId, setActiveChannelId] = useState(
    () => consumeRequestedChannel(initialChannel, initialTab) || 'assistant'
  );
  const [channelQuery, setChannelQuery] = useState('');
  const [inputText, setInputText] = useState('');

  useEffect(() => {
    const requested = consumeRequestedChannel(initialChannel, initialTab);
    if (requested) {
      setActiveChannelId(requested);
      if (requested === 'support') setSelectedTicketId(null);
    }
  }, [initialChannel, initialTab, navSeq]);

  useEffect(() => {
    const onOpenChannel = (ev) => {
      const ch = resolveRequestedChannel(ev?.detail?.channel || ev?.detail?.tab || ev?.detail);
      if (ch) {
        setActiveChannelId(ch);
        if (ch === 'support') setSelectedTicketId(null);
      }
    };
    const onOpenTicket = () => {
      try {
        sessionStorage.removeItem('fdl_chat_center_tab');
        localStorage.removeItem('fdl_chat_center_tab');
      } catch {}
      const pending = consumePendingSupportScreenshot();
      if (pending) {
        setScreenshotDataUrl(pending);
        setAttachScreenshot(true);
      }
      setActiveChannelId('support');
      setSelectedTicketId(null);
    };
    window.addEventListener('fdl:open-chat-channel', onOpenChannel);
    window.addEventListener('fdl:open-support-ticket', onOpenTicket);
    window.addEventListener('fdl:open-chat-ticket', onOpenTicket);
    return () => {
      window.removeEventListener('fdl:open-chat-channel', onOpenChannel);
      window.removeEventListener('fdl:open-support-ticket', onOpenTicket);
      window.removeEventListener('fdl:open-chat-ticket', onOpenTicket);
    };
  }, []);
  const assistantStorageKey = useMemo(
    () => `fdl_chat_assistant_msgs_${wsId || 'guest'}_${user?.uid || 'anon'}`,
    [wsId, user?.uid]
  );

  const [messages, setMessages] = useState(() => {
    try {
      const raw = localStorage.getItem(`fdl_chat_assistant_msgs_${wsId || 'guest'}_${user?.uid || 'anon'}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return createWelcomeMessages();
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(assistantStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
          return;
        }
      }
    } catch {}
    setMessages(createWelcomeMessages());
  }, [assistantStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(assistantStorageKey, JSON.stringify(messages.slice(-40)));
    } catch {}
  }, [assistantStorageKey, messages]);
  const [internalNotes, setInternalNotes] = useState([]);
  const [sendingNote, setSendingNote] = useState(false);
  const [openGroups, setOpenGroups] = useState({ ops: true, setup: true });
  const [showRightPanelMobile, setShowRightPanelMobile] = useState(false);

  // Support ticket (VI.1) states
  const [supportTickets, setSupportTickets] = useState([]);
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [ticketCategory, setTicketCategory] = useState(TICKET_CATEGORIES[0].id);
  const [ticketSubjectInput, setTicketSubjectInput] = useState('');
  const [ticketDetailInput, setTicketDetailInput] = useState('');
  const [ticketError, setTicketError] = useState('');
  const [ticketSuccessMsg, setTicketSuccessMsg] = useState('');
  const [creatingTicket, setCreatingTicket] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  const initialShotRef = useRef(null);
  if (initialShotRef.current === null) {
    initialShotRef.current =
      consumePendingSupportScreenshot() || getLatestSessionError()?.screenshotDataUrl || '';
  }
  const [latestSessionError, setLatestSessionError] = useState(() => getLatestSessionError());
  const [attachLatestError, setAttachLatestError] = useState(() => Boolean(getLatestSessionError()));
  const [screenshotDataUrl, setScreenshotDataUrl] = useState(initialShotRef.current);
  const [attachScreenshot, setAttachScreenshot] = useState(Boolean(initialShotRef.current));
  const [capturingScreenshot, setCapturingScreenshot] = useState(false);

  useEffect(() => {
    return subscribeSessionError((rec) => {
      setLatestSessionError(rec || null);
      if (rec) {
        setAttachLatestError(true);
        if (rec.screenshotDataUrl) {
          setScreenshotDataUrl((prev) => prev || rec.screenshotDataUrl);
          setAttachScreenshot(true);
        }
      }
    });
  }, []);

  useEffect(() => {
    if (activeChannelId !== 'support') return;
    const pending = consumePendingSupportScreenshot();
    if (pending) {
      setScreenshotDataUrl(pending);
      setAttachScreenshot(true);
    }
  }, [activeChannelId, navSeq]);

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

  // Real-time 2-way support tickets (ONLY where + limit, NO orderBy -> sort in JS)
  useEffect(() => {
    if (!user?.uid) {
      setSupportTickets([]);
      return undefined;
    }
    const ticketsCol = collection(db, 'webapp_support_tickets');
    const qRef = wsId
      ? query(ticketsCol, where('wsId', '==', wsId), limit(50))
      : query(ticketsCol, where('uid', '==', user.uid), limit(50));

    const unsub = onSnapshot(
      qRef,
      (snap) => {
        const rows = [];
        snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
        rows.sort((a, b) => (Number(b.lastMessageAtMs) || 0) - (Number(a.lastMessageAtMs) || 0));
        setSupportTickets(rows);
      },
      () => {}
    );
    return () => unsub();
  }, [user?.uid, wsId]);

  const selectedTicket = useMemo(
    () => supportTickets.find((t) => t.id === selectedTicketId) || null,
    [supportTickets, selectedTicketId]
  );

  // Mark customer-unread ticket as read when viewed in support channel
  useEffect(() => {
    if (
      activeChannelId !== 'support' ||
      !selectedTicket ||
      !selectedTicket.unreadByCustomer ||
      !user?.uid
    ) {
      return;
    }
    updateDoc(doc(db, 'webapp_support_tickets', selectedTicket.id), {
      unreadByCustomer: false,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  }, [activeChannelId, selectedTicket, user?.uid]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, internalNotes, supportTickets, selectedTicketId, activeChannelId]);

  const unreadSupportCount = useMemo(
    () => supportTickets.filter((t) => t.unreadByCustomer === true).length,
    [supportTickets]
  );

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
    const senderName = formatUserIdentity(user?.displayName || user?.email) || 'Chủ cửa hàng';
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

  // Create TCK-XXXXXX in webapp_support_tickets via unified backend/Firestore helper
  const handleCreateSupportTicket = async (rawSubject = '', rawDetail = '') => {
    if (creatingTicket) return;
    const catMeta = TICKET_CATEGORIES.find((c) => c.id === ticketCategory) || TICKET_CATEGORIES[0];
    const cleanSubject = String(rawSubject || ticketSubjectInput || '').trim();
    const cleanDetail = String(rawDetail || ticketDetailInput || '').trim();
    const primaryIssue = cleanSubject || cleanDetail;
    const attachedErr = attachLatestError ? latestSessionError : null;
    if (!primaryIssue && !attachedErr) {
      setTicketError('Vui lòng nhập mô tả ngắn hoặc chi tiết vấn đề cần báo lỗi / góp ý.');
      return;
    }
    if (!user?.uid) {
      setTicketError(
        'Bạn đang dùng chế độ Dùng thử chưa đăng nhập. Vui lòng đăng nhập để tạo Ticket theo dõi 2 chiều hoặc nhắn trực tiếp Zalo 0938.134.576.'
      );
      return;
    }

    setCreatingTicket(true);
    setTicketError('');
    setTicketSuccessMsg('');
    try {
      const safeRoleMode = ['owner', 'manager', 'staff', 'guest'].includes(context?.roleMode)
        ? context.roleMode
        : 'owner';
      const resolvedWorkspace = workspace || context?.workspace || {};
      const resolvedShopBrand = shopBrand || context?.shopBrand || {};
      const resolvedCoreVersion = coreVersion || context?.coreVersion || 'v2.1.0';
      const resolvedPreset = context?.preset || null;

      const combinedDesc =
        cleanSubject && cleanDetail && cleanSubject !== cleanDetail
          ? `${cleanSubject}\n\n${cleanDetail}`
          : cleanDetail || cleanSubject;

      const result = await createSupportErrorTicket({
        user,
        wsId: wsId || '',
        workspace: resolvedWorkspace,
        shopBrand: resolvedShopBrand,
        preset: resolvedPreset,
        roleMode: safeRoleMode,
        ticketCategory: catMeta.id,
        subject: primaryIssue,
        description: combinedDesc,
        errorRecord: attachedErr
          ? { ...attachedErr, appVersion: attachedErr.appVersion || resolvedCoreVersion }
          : null,
        screenshotDataUrl: attachScreenshot ? screenshotDataUrl : '',
        source: 'chat_center',
        attachLatestError: Boolean(attachedErr),
      });

      if (!result?.ok || !result?.ticketId) {
        throw new Error('TICKET_CREATE_FAILED');
      }

      setTicketSubjectInput('');
      setTicketDetailInput('');
      setInputText('');
      setScreenshotDataUrl('');
      setAttachScreenshot(false);
      setTicketSuccessMsg(`Đã gửi Ticket ${result.ticketId} (${catMeta.label}).`);
      setSelectedTicketId(result.ticketId);
    } catch (err) {
      setTicketError(
        `${translateAppError(err, 'Không thể tạo Ticket hỗ trợ.')} Bạn có thể nhắn trực tiếp Zalo 0938.134.576.`
      );
    } finally {
      setCreatingTicket(false);
    }
  };

  // Send follow-up customer reply on an open support ticket
  const handleSendTicketReply = async (rawText) => {
    const clean = String(rawText || '').trim().slice(0, 2000);
    if (!clean || !selectedTicket || sendingReply || !user?.uid) return;
    setSendingReply(true);
    setTicketError('');
    try {
      const senderName = formatUserIdentity(user?.displayName || user?.email) || 'Chủ cửa hàng';
      await replySupportTicket({
        ticketId: selectedTicket.id,
        user,
        wsId: wsId || selectedTicket.wsId || '',
        senderName,
        text: clean,
        existingMessages: Array.isArray(selectedTicket.messages) ? selectedTicket.messages : [],
        currentStatus: selectedTicket.status,
      });
      setInputText('');
    } catch (err) {
      setTicketError(`Không gửi được phản hồi: ${translateAppError(err, 'Vui lòng thử lại')}`);
    } finally {
      setSendingReply(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (activeChannelId === 'assistant') {
      submitAssistantQuery(inputText);
    } else if (activeChannelId === 'internal') {
      submitInternalNote(inputText);
    } else if (activeChannelId === 'support') {
      if (selectedTicket) {
        handleSendTicketReply(inputText);
      } else {
        handleCreateSupportTicket(inputText, ticketDetailInput);
      }
    }
  };

  const renderAssistantCard = (ans, fallbackText = '', opts = {}) => {
    if (!ans) {
      return (
        <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs text-slate-900 leading-relaxed">
          {fallbackText}
        </div>
      );
    }

    const isDenied = ans.type === 'permission_denied';

    return (
      <div
        className={
          isDenied
            ? 'border-l-2 border-rose-500 pl-3 py-1.5 space-y-1.5'
            : 'rounded-xl border border-slate-200 bg-white p-3 space-y-2.5'
        }
      >
        <div className="space-y-1">
          {ans.title && (
            <div className={`text-xs font-semibold ${isDenied ? 'text-rose-700' : 'text-slate-900'}`}>
              {ans.title}
            </div>
          )}
          <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
            {ans.answer || fallbackText}
          </p>
        </div>

        {Array.isArray(ans.bullets) && ans.bullets.length > 0 && (
          <ul className="space-y-1 pt-1 border-t border-slate-100 text-[11px] font-normal text-slate-700">
            {ans.bullets.map((line, idx) => (
              <li key={idx} className="flex items-start gap-1.5 leading-relaxed">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] mt-1.5 shrink-0" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        )}

        {Array.isArray(ans.steps) && ans.steps.length > 0 && (
          <ol className="pt-1 border-t border-slate-100 pl-4 list-decimal space-y-1 text-[11px] text-slate-700">
            {ans.steps.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ol>
        )}

        {!opts.hideSuggestions && Array.isArray(ans.suggestions) && ans.suggestions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {ans.suggestions.map((sug) => (
              <button
                key={sug.id}
                type="button"
                onClick={() => submitAssistantQuery(sug.query)}
                className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:border-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-soft)] text-[11px] font-medium text-slate-700 hover:text-[var(--fdl-primary-text)] transition"
              >
                {sug.label}
              </button>
            ))}
          </div>
        )}

        {(ans.targetTab ||
          (Array.isArray(ans.secondaryActions) && ans.secondaryActions.length > 0) ||
          (Array.isArray(ans.actions) && ans.actions.length > 0) ||
          ans.tourContext ||
          ans.zaloSupport) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            {ans.targetTab && (
              <button
                type="button"
                onClick={() => onNavigate?.(ans.targetTab, ans.settingsSubTab || null)}
                className="h-8 px-2.5 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-[11px] font-semibold inline-flex items-center gap-1.5 transition"
              >
                <span>Đi tới màn hình</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>
            )}

            {Array.isArray(ans.secondaryActions) &&
              ans.secondaryActions.map((act) => (
                <button
                  key={`${act.targetTab}-${act.label}`}
                  type="button"
                  onClick={() => onNavigate?.(act.targetTab, act.settingsSubTab || null)}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1 transition"
                >
                  <span>{act.label}</span>
                </button>
              ))}

            {Array.isArray(ans.actions) &&
              ans.actions.map((act, idx) => (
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
                  className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 hover:border-[var(--fdl-primary)] text-[11px] font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1 transition"
                >
                  {act.type === 'tour' ? (
                    <Compass className="w-3.5 h-3.5" strokeWidth={1.6} />
                  ) : (
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.6} />
                  )}
                  <span>{act.label}</span>
                </button>
              ))}

            {ans.tourContext && typeof onOpenTour === 'function' && (
              <button
                type="button"
                onClick={() => onOpenTour(ans.tourContext)}
                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1.5 transition"
              >
                <Compass className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.6} />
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
                <PhoneCall className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Zalo {ans.zaloSupport.displayPhone || ZALO_SUPPORT_INFO.displayPhone}</span>
              </a>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-full min-h-0 flex flex-col bg-white">
      {/* Header bar */}
      <div className="shrink-0 border-b border-slate-200 px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold font-heading text-slate-900 truncate">
            Trung tâm Hỗ trợ &amp; Báo lỗi
          </h1>
          <p className="text-[11px] font-light text-slate-900 truncate">
            Hỗ trợ nhanh (Trợ lý AI / Zalo 0938.134.576) và Gửi Ticket báo lỗi / góp ý
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowRightPanelMobile((v) => !v)}
            className="xl:hidden h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Thao tác nhanh</span>
          </button>
          {activeChannelId === 'assistant' && (
            <button
              type="button"
              onClick={() => {
                const fresh = createWelcomeMessages();
                setMessages(fresh);
                try {
                  localStorage.setItem(assistantStorageKey, JSON.stringify(fresh));
                } catch {}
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

      {/* 3-Column Workspace (2-col balanced at lg/1024px, 3-col at xl+) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden relative">
        {/* Left: Channel list */}
        <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col min-h-0 bg-slate-50/40 shrink-0">
          <div className="p-3 border-b border-slate-200/80 hidden lg:block">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.6} />
              <input
                type="text"
                value={channelQuery}
                onChange={(e) => setChannelQuery(e.target.value)}
                placeholder="Tìm kênh trao đổi..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </div>
          <div className="flex lg:flex-col overflow-x-auto lg:overflow-y-auto no-scrollbar p-1.5 gap-1">
            {filteredChannels.map((ch) => {
              const Icon = ch.icon;
              const isActive = ch.id === activeChannelId;
              const hasUnreadSupport = ch.id === 'support' && unreadSupportCount > 0;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChannelId(ch.id)}
                  className={`min-w-[168px] lg:min-w-0 lg:w-full text-left px-3 py-2 lg:py-2.5 rounded-lg flex items-start gap-2.5 transition shrink-0 ${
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
                      <span className="inline-flex items-center gap-1 text-[11px] font-light text-slate-700 shrink-0">
                        {hasUnreadSupport && (
                          <span className="w-2 h-2 rounded-full bg-rose-500" title="Có phản hồi mới" />
                        )}
                        <span>{hasUnreadSupport ? `${unreadSupportCount} mới` : ch.badge}</span>
                      </span>
                    </div>
                    <div className="text-[11px] font-light text-slate-700 truncate mt-0.5 hidden lg:block">
                      {ch.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center: Message Feed + Composer */}
        <section className="flex-1 min-w-0 lg:col-span-8 xl:col-span-6 flex flex-col min-h-0 bg-white">
          <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {activeChannelId === 'support' && selectedTicket ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTicketId(null);
                    setTicketError('');
                  }}
                  className="h-7 px-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1 shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Danh sách</span>
                </button>
              ) : (
                <activeChannel.icon className="w-4 h-4 text-[var(--fdl-primary-text)] shrink-0" strokeWidth={1.6} />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {activeChannelId === 'support' && selectedTicket
                    ? `${selectedTicket.id} • ${selectedTicket.subject}`
                    : activeChannel.name}
                </div>
                <div className="text-[11px] font-light text-slate-700 truncate">
                  {activeChannelId === 'support' && selectedTicket
                    ? `Trạng thái: ${selectedTicket.status}`
                    : activeChannel.subtitle}
                </div>
              </div>
            </div>

            {activeChannelId === 'support' && (
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={ZALO_SUPPORT_INFO?.url || 'https://zalo.me/0938134576'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-semibold inline-flex items-center gap-1 transition"
                >
                  <MessageSquareText className="w-3 h-3" strokeWidth={1.6} />
                  <span>Zalo</span>
                </a>
                <a
                  href="tel:0938134576"
                  className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                >
                  <PhoneCall className="w-3 h-3 text-[var(--fdl-primary-text)]" strokeWidth={1.6} />
                  <span className="hidden sm:inline">0938.134.576</span>
                </a>
              </div>
            )}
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
                    {m.role === 'user' ? (
                      <div className="max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line bg-[var(--fdl-primary)] text-white">
                        {m.text}
                      </div>
                    ) : (
                      <div className="max-w-[92%] w-full sm:w-auto">
                        {renderAssistantCard(m.response, m.text)}
                      </div>
                    )}
                    <span className="text-[11px] font-light text-slate-700 mt-1 px-1">
                      {m.createdAtLabel}
                    </span>
                  </div>
                ))}

                {/* Tier 2 Escalation Card: Zalo 1-1 & Hotline */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                        <Headphones className="w-3.5 h-3.5 text-[var(--fdl-primary-text)] shrink-0" strokeWidth={1.6} />
                        <span>Hỗ trợ 1-1 cùng Chuyên viên</span>
                      </div>
                      <p className="text-[11px] font-light text-slate-900">
                        Trợ lý AI chưa giải quyết được vấn đề? Nhắn Zalo hoặc gọi trực tiếp để được hỗ trợ ngay.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <a
                        href={ZALO_SUPPORT_INFO?.url || 'https://zalo.me/0938134576'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                      >
                        <MessageSquareText className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>Zalo 0938.134.576</span>
                      </a>
                      <a
                        href="tel:0938134576"
                        className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                      >
                        <PhoneCall className="w-3.5 h-3.5 text-[var(--fdl-primary-text)]" strokeWidth={1.6} />
                        <span>Gọi 0938.134.576</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveChannelId('support');
                          setSelectedTicketId(null);
                        }}
                        className="h-8 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1.5 transition"
                      >
                        <Ticket className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>Gửi Ticket báo lỗi</span>
                      </button>
                    </div>
                  </div>
                </div>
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
                      <span className="text-[11px] font-light text-slate-700 mt-1 px-1">
                        {n.createdAtLabel}
                      </span>
                    </div>
                  ))
                )}
              </>
            )}

            {activeChannelId === 'support' && !selectedTicket && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        Gửi Ticket Báo lỗi &amp; Góp ý cải tiến
                      </div>
                      <p className="text-[11px] font-light text-slate-900 mt-0.5">
                        Chọn đúng phân loại để đội kỹ thuật tiếp nhận và phản hồi 2 chiều ngay trong hộp thư này.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-700">Phân loại Ticket *</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Phân loại Ticket">
                      {TICKET_CATEGORIES.map((cat) => {
                        const active = ticketCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setTicketCategory(cat.id)}
                            className={`text-left px-3 py-2 rounded-lg border transition ${
                              active
                                ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                            }`}
                          >
                            <div className="text-xs font-semibold truncate">{cat.label}</div>
                            <div className="text-[11px] font-light text-slate-700 truncate mt-0.5">
                              {cat.hint}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label htmlFor="chat-ticket-subject" className="block text-[11px] font-medium text-slate-700 mb-1">
                        Tiêu đề vấn đề *
                      </label>
                      <input
                        id="chat-ticket-subject"
                        type="text"
                        value={ticketSubjectInput}
                        onChange={(e) => setTicketSubjectInput(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="chat-ticket-detail" className="block text-[11px] font-medium text-slate-700 mb-1">
                        Mô tả chi tiết
                      </label>
                      <textarea
                        id="chat-ticket-detail"
                        rows={3}
                        value={ticketDetailInput}
                        onChange={(e) => setTicketDetailInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-base md:text-xs text-slate-900 focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>

                    <SupportTicketFields
                      idPrefix="chat-center-ticket"
                      attachLatestError={attachLatestError}
                      onToggleAttachLatestError={setAttachLatestError}
                      attachScreenshot={attachScreenshot}
                      onToggleAttachScreenshot={setAttachScreenshot}
                      screenshotDataUrl={screenshotDataUrl}
                      onScreenshotChange={setScreenshotDataUrl}
                      capturingScreenshot={capturingScreenshot}
                      onRecaptureScreenshot={async () => {
                        setCapturingScreenshot(true);
                        try {
                          const shot = await captureCompressedScreenshot();
                          if (shot) {
                            setScreenshotDataUrl(shot);
                            setAttachScreenshot(true);
                          }
                        } finally {
                          setCapturingScreenshot(false);
                        }
                      }}
                    />

                    <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                      <span className="text-[11px] font-light text-slate-700">
                        Tự động đính kèm mã shop, phiên bản &amp; tên miền nguồn.
                      </span>
                      <button
                        type="button"
                        disabled={
                          creatingTicket ||
                          (!ticketSubjectInput.trim() &&
                            !ticketDetailInput.trim() &&
                            !(attachLatestError && latestSessionError))
                        }
                        onClick={() => handleCreateSupportTicket()}
                        className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                      >
                        <Ticket className="w-3.5 h-3.5" strokeWidth={1.6} />
                        <span>{creatingTicket ? 'Đang gửi Ticket...' : 'Gửi Ticket'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {ticketSuccessMsg && (
                  <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1.5 text-xs text-slate-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--fdl-primary-text)] shrink-0" strokeWidth={1.6} />
                    <span>{ticketSuccessMsg}</span>
                  </div>
                )}

                {ticketError && (
                  <div className="border-l-2 border-rose-500 pl-3 py-1.5 text-xs text-rose-700 space-y-2">
                    <div>{ticketError}</div>
                  </div>
                )}

                {/* Ticket List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Ticket hỗ trợ của cửa hàng ({supportTickets.length})
                    </span>
                    {!user?.uid && (
                      <span className="text-[11px] font-light text-slate-700">
                        Đăng nhập để lưu &amp; theo dõi Ticket
                      </span>
                    )}
                  </div>

                  {supportTickets.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 py-8 px-4 text-center text-xs font-light text-slate-700">
                      {user?.uid
                        ? 'Chưa có Ticket nào. Chọn phân loại và nhập tiêu đề ở khung trên để gửi Ticket cho đội kỹ thuật.'
                        : 'Bạn đang ở chế độ Dùng thử. Hãy nhắn Zalo 0938.134.576 hoặc đăng nhập tài khoản để gửi Ticket báo lỗi / góp ý.'}
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
                      {supportTickets.map((t) => {
                        const stMeta = getTicketStatusMeta(t.status);
                        const msgs = Array.isArray(t.messages) ? t.messages : [];
                        const lastMsg = msgs[msgs.length - 1];
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              setSelectedTicketId(t.id);
                              setTicketError('');
                            }}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-xs font-semibold text-slate-700">
                                  {t.id}
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                                  <span className={`w-1.5 h-1.5 rounded-full ${stMeta.dotClass}`} />
                                  <span>{stMeta.label}</span>
                                </span>
                                {t.unreadByCustomer && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                    <span>CSKH vừa trả lời</span>
                                  </span>
                                )}
                              </div>
                              <div className="text-xs font-semibold text-slate-900 truncate mt-0.5">
                                {t.subject}
                              </div>
                              {lastMsg?.text && (
                                <div className="text-[11px] font-light text-slate-700 truncate mt-0.5">
                                  {lastMsg.senderRole === 'admin' ? 'CSKH: ' : 'Bạn: '}
                                  {lastMsg.text}
                                </div>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-[11px] font-light text-slate-700">
                                {formatTimeMs(t.lastMessageAtMs)}
                              </div>
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400 ml-auto mt-1" strokeWidth={1.6} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeChannelId === 'support' && selectedTicket && (
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-semibold text-slate-700">{selectedTicket.id}</span>
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                      <span className={`w-1.5 h-1.5 rounded-full ${getTicketStatusMeta(selectedTicket.status).dotClass}`} />
                      <span>{selectedTicket.status}</span>
                    </span>
                  </div>
                  <div className="font-light text-slate-700 truncate">
                    {selectedTicket.shopName || 'Cửa hàng'}
                    {selectedTicket.shopCode ? ` (${selectedTicket.shopCode})` : ''}
                  </div>
                </div>

                {(selectedTicket.errorContext?.rawError || sanitizeScreenshotDataUrl(selectedTicket.screenshotDataUrl, 250000)) && (
                  <div className="border-l-2 border-amber-500 pl-3 py-1.5 space-y-1.5 text-[11px]">
                    {selectedTicket.errorContext?.rawError && (
                      <div className="font-mono text-slate-700 break-words">
                        <span className="font-semibold text-slate-900">
                          {selectedTicket.errorContext.tab || 'app'}
                          {selectedTicket.errorContext.action ? ` • ${selectedTicket.errorContext.action}` : ''}:
                        </span>{' '}
                        {selectedTicket.errorContext.rawError}
                      </div>
                    )}
                    {sanitizeScreenshotDataUrl(selectedTicket.screenshotDataUrl, 250000) && (
                      <img
                        src={sanitizeScreenshotDataUrl(selectedTicket.screenshotDataUrl, 250000)}
                        alt="Ảnh chụp màn hình đã đính kèm"
                        className="w-36 h-20 object-cover rounded-lg border border-slate-200"
                      />
                    )}
                  </div>
                )}

                {ticketError && (
                  <div className="border-l-2 border-rose-500 pl-3 py-1.5 text-xs text-rose-700">
                    {ticketError}
                  </div>
                )}

                {(Array.isArray(selectedTicket.messages) ? selectedTicket.messages : []).map((msg) => {
                  const isCust = msg.senderRole === 'customer';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isCust ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                          isCust
                            ? 'bg-[var(--fdl-primary)] text-white'
                            : 'bg-slate-50 border border-slate-200/80 text-slate-900'
                        }`}
                      >
                        {!isCust && (
                          <div className="text-[11px] font-semibold text-[var(--fdl-primary-text)] mb-0.5">
                            {msg.senderName || 'CSKH File Đi Làm'}
                          </div>
                        )}
                        <div>{msg.text}</div>
                      </div>
                      <span className="text-[11px] font-light text-slate-700 mt-1 px-1">
                        {formatTimeMs(msg.createdAtMs)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div ref={feedEndRef} />
          </div>

          {/* Composer */}
          {!(activeChannelId === 'support' && !selectedTicket) && (
            <form onSubmit={handleSubmit} className="p-3 border-t border-slate-200 flex items-center gap-2 shrink-0 bg-white">
              <input
                ref={inputRef}
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  activeChannelId === 'assistant'
                    ? 'Hỏi nhanh số liệu hoặc cách thao tác...'
                    : activeChannelId === 'internal'
                      ? 'Nhập tin nhắn bàn giao ca / ghi chú nội bộ...'
                      : `Nhắn phản hồi tiếp cho Ticket ${selectedTicket?.id || ''}...`
                }
                className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-base md:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
              />
              <button
                type="submit"
                disabled={!inputText.trim() || sendingNote || sendingReply}
                className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Gửi</span>
              </button>
            </form>
          )}
        </section>

        {/* Right: Gửi yêu cầu / Thao tác nhanh (overlay drawer on < xl, 3-col on xl+) */}
        {showRightPanelMobile && (
          <div
            className="fixed inset-0 z-30 bg-slate-900/20 xl:hidden"
            onClick={() => setShowRightPanelMobile(false)}
          />
        )}
        <aside
          className={`${
            showRightPanelMobile
              ? 'fixed inset-y-0 right-0 z-40 w-80 max-w-full bg-white shadow-xl border-l border-slate-200'
              : 'hidden xl:block'
          } xl:static xl:z-auto xl:w-auto xl:shadow-none xl:col-span-3 xl:border-l xl:border-slate-200 overflow-y-auto p-3 space-y-3 bg-slate-50/30`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-900">Gửi yêu cầu &amp; Thao tác nhanh</div>
              <div className="text-[11px] font-light text-slate-700 mt-0.5">
                Chọn nghiệp vụ để mở nhanh đúng màn hình xử lý
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowRightPanelMobile(false)}
              aria-label="Đóng thao tác nhanh"
              className="xl:hidden p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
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
