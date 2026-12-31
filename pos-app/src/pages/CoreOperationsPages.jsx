import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Clock,
  CheckCircle2,
  Plus,
  Search,
  Truck,
  X,
  ArrowDownToLine,
  Trash2,
  CalendarClock,
  Eye,
  HelpCircle,
  Pencil,
  Printer,
  ListChecks,
  MoreVertical,
  ChevronDown,
  ArrowRight,
} from 'lucide-react';
import { db } from '../firebase';
import { getTodayKey, computeRecipeCost, validateProductionOrder, computeAttendanceHours, computeStockInTotals } from '../services/quota';
import {
  cancelStockInTransaction,
  computeBranchStockTotal,
  computeStockCancelReversal,
  createBranchTransferTransaction,
  createStockInTransaction,
  normalizeShiftTemplates,
  resolveProductBranchStocks,
} from '../services/posStore';
import {
  addOrMergeLot,
  addSerialsToProduct,
  formatExpiryDmy,
  normalizeExpiryIso,
  parseSerialBatchInput,
  removeInStockSerials,
} from '../services/inventoryLots';
import { DEFAULT_SHIFT_CHECKLISTS } from '../services/masterCatalogs';
import { isDateLocked, loadSecurityConfig, normalizeDateToYmd } from '../services/auditLog';
import { translateAppError } from '../services/errorMessages';
import { getDraftStorageKey, useFormDraft } from '../services/draftStorage';
import FilterDropdown from '../components/FilterDropdown';
import SaaSSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import ReceiptModal from '../components/ReceiptModal';
import MobileListView, { MobileListRow } from '../components/MobileListCard';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

function formatLockYmdToDmy(ymd) {
  const norm = normalizeDateToYmd(ymd);
  if (!norm) return '';
  return `${norm.slice(8, 10)}/${norm.slice(5, 7)}/${norm.slice(0, 4)}`;
}

/**
 * CORE 5: MỞ / CHỐT CA & BÀN GIAO KÉT TIỀN
 */
export function ShiftsPage({
  user,
  wsId,
  workspace = null,
  shopBrand = null,
  preset = null,
  securityConfig = null,
  initialSubTab = 'shifts',
  orders = [],
  cashbook = [],
  products = [],
  shifts = [],
  staffList = [],
  attendance = [],
  onLocalShiftAdd,
  onLocalShiftUpdate,
  onLocalCashbookAdd,
  onLocalProductPatch,
  onLocalAttendanceAdd,
  onLocalAttendanceUpdate,
  onOpenTour,
}) {
  const normalizeShiftsSubTab = (val) => {
    if (val === 'checklist' || val === 'eod') return val;
    return 'shifts';
  };
  const [subTab, setSubTab] = useState(() => normalizeShiftsSubTab(initialSubTab)); // 'shifts' | 'checklist' | 'eod'
  useEffect(() => {
    if (initialSubTab) {
      setSubTab(normalizeShiftsSubTab(initialSubTab));
    }
  }, [initialSubTab]);
  const [eodCashCounted, setEodCashCounted] = useState('');
  const [eodAutoBalanceCash, setEodAutoBalanceCash] = useState(true);
  const [eodStockCounts, setEodStockCounts] = useState({});
  const [eodNote, setEodNote] = useState('');
  const [eodHistory, setEodHistory] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(`fdl_eod_history_${wsId || 'demo'}`) || 'null');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [query, setQuery] = useState('');
  const [shiftStatusFilter, setShiftStatusFilter] = useState('ALL'); // 'ALL' | 'open' | 'closed' | 'diff'
  const [chkStatusFilter, setChkStatusFilter] = useState('active'); // 'active' | 'cancelled' | 'all'
  const [openMenuId, setOpenMenuId] = useState(null);
  const [detailShift, setDetailShift] = useState(null);
  const [confirmCloseShiftOpen, setConfirmCloseShiftOpen] = useState(false);
  const [confirmCloseEodOpen, setConfirmCloseEodOpen] = useState(false);
  const [confirmDeleteChk, setConfirmDeleteChk] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const shiftTemplateList = useMemo(
    () => normalizeShiftTemplates(workspace?.shiftTemplates),
    [workspace?.shiftTemplates]
  );
  const [openingCash, setOpeningCash] = useState('500000');
  const [staffName, setStaffName] = useState(() => staffList[0]?.name || user?.displayName || 'Thu ngân ca');
  const [shiftSlot, setShiftSlot] = useState(
    () => normalizeShiftTemplates(workspace?.shiftTemplates)[0]?.label || 'Ca Sáng (08:00–14:00)'
  );
  useEffect(() => {
    if (!drawerOpen && shiftTemplateList.length > 0 && !shiftTemplateList.some((t) => t.label === shiftSlot)) {
      setShiftSlot(shiftTemplateList[0].label);
    }
  }, [shiftTemplateList, drawerOpen, shiftSlot]);
  const shiftSlotOptions = useMemo(() => {
    const labels = shiftTemplateList.map((t) => t.label);
    if (shiftSlot && !labels.includes(shiftSlot)) {
      return [shiftSlot, ...labels];
    }
    return labels;
  }, [shiftTemplateList, shiftSlot]);
  const [shiftArea, setShiftArea] = useState('Quầy chính');
  const [openNote, setOpenNote] = useState('');
  const [openChecklistDoneIds, setOpenChecklistDoneIds] = useState([]);
  const [autoCheckIn, setAutoCheckIn] = useState(true);
  const [closingCash, setClosingCash] = useState('');
  const [closeNote, setCloseNote] = useState('');
  const [msg, setMsg] = useState('');
  const [checklists, setChecklists] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(`fdl_shift_checklists_${wsId || 'demo'}`) || 'null');
      return Array.isArray(saved) && saved.length ? saved : DEFAULT_SHIFT_CHECKLISTS;
    } catch {
      return DEFAULT_SHIFT_CHECKLISTS;
    }
  });
  const [chkDrawerOpen, setChkDrawerOpen] = useState(false);
  const [newChkTitle, setNewChkTitle] = useState('');
  const [newChkStage, setNewChkStage] = useState('Đầu ca');
  const [newChkRole, setNewChkRole] = useState('Thu ngân');

  const persistChecklists = (next) => {
    setChecklists(next);
    try {
      localStorage.setItem(`fdl_shift_checklists_${wsId || 'demo'}`, JSON.stringify(next));
    } catch {}
  };

  const activeShift = useMemo(
    () => (shifts || []).find((s) => s && s.status === 'open' && s.active !== false && !s.deletedAt && !s.deletedAtMs) || null,
    [shifts]
  );

  useEffect(() => {
    if (!openMenuId) return undefined;
    const onDocDown = (e) => {
      if (!e.target?.closest?.('[data-row-menu]')) {
        setOpenMenuId(null);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuId]);

  const filteredShifts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (shifts || []).filter((s) => {
      if (shiftStatusFilter === 'open' && s.status !== 'open') return false;
      if (shiftStatusFilter === 'closed' && s.status === 'open') return false;
      if (shiftStatusFilter === 'diff' && (s.status === 'open' || Number(s.diff || 0) === 0)) return false;
      if (!q) return true;
      return (
        String(s.id || '').toLowerCase().includes(q) ||
        String(s.staffName || '').toLowerCase().includes(q) ||
        String(s.shiftSlot || '').toLowerCase().includes(q) ||
        String(s.note || '').toLowerCase().includes(q)
      );
    });
  }, [shifts, query, shiftStatusFilter]);

  const shiftStats = useMemo(() => {
    const shiftDate = activeShift?.date || getTodayKey();
    const isInShiftDay = (item) => {
      if (item?.date) return item.date === shiftDate;
      const str = String(item?.dateStr || item?.createdAtStr || '');
      if (!str) return true;
      return str.includes(shiftDate.split('-').reverse().join('/')) || str.includes(shiftDate);
    };

    const dayOrders = (orders || []).filter(
      (o) => o && o.status !== 'cancelled' && o.active !== false && !o.deletedAt && !o.deletedAtMs && isInShiftDay(o)
    );
    const dayCashbook = (cashbook || []).filter(
      (c) => c && c.status !== 'cancelled' && c.active !== false && !c.deletedAt && !c.deletedAtMs && isInShiftDay(c)
    );

    let cashSales = 0;
    let qrSales = 0;
    dayOrders.forEach((o) => {
      const amt = Number(o.total) || 0;
      const pm = o.paymentMethod || 'cash';
      if (pm === 'vietqr' || pm === 'qr') {
        qrSales += amt;
      } else if (pm === 'split') {
        cashSales += Number(o.splitCashAmount) || 0;
        qrSales += Number(o.splitQrAmount) || 0;
      } else if (pm !== 'debt') {
        cashSales += amt;
      }
    });

    const extraCashIn = dayCashbook
      .filter((c) => c.type === 'in')
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const cashOut = dayCashbook
      .filter((c) => c.type === 'out')
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const openAmt = Number(activeShift?.openingCash) || 0;
    const expectedCash = openAmt + cashSales + extraCashIn - cashOut;
    return { cashSales, extraCashIn, qrSales, cashOut, openAmt, expectedCash };
  }, [orders, cashbook, activeShift]);

  const handleOpenShift = async (e) => {
    e.preventDefault();
    const id = `SHF-${Date.now().toString().slice(-6)}`;
    const now = new Date();
    const todayIso = getTodayKey(now);
    const todayVn = todayIso.split('-').reverse().join('/');
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const matchedEmp = (staffList || []).find((s) => s.name === staffName) || staffList[0] || null;
    const record = {
      id,
      isDemo: false,
      active: true,
      status: 'open',
      staffId: matchedEmp?.id || '',
      staffName: staffName.trim() || matchedEmp?.name || 'Thu ngân',
      shiftSlot,
      area: shiftArea,
      openingCash: Number(openingCash) || 0,
      openCash: Number(openingCash) || 0,
      checklistDoneIds: openChecklistDoneIds,
      note: openNote.trim(),
      openedAtStr: `${todayVn} ${hhmm}`,
      date: todayIso,
      dateStr: todayVn,
    };
    if (typeof onLocalShiftAdd === 'function') onLocalShiftAdd(record);
    if (user?.uid && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId, 'shifts', id), {
        ...record,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    if (autoCheckIn && typeof onLocalAttendanceAdd === 'function') {
      const attId = `ATD-${Date.now().toString().slice(-6)}`;
      const attRec = {
        id: attId,
        isDemo: false,
        active: true,
        staffId: matchedEmp?.id || '',
        staffName: record.staffName,
        shiftId: id,
        date: todayIso,
        dateStr: todayVn,
        shiftName: shiftSlot,
        checkIn: hhmm,
        checkOut: '',
        hours: 0,
        otHours: 0,
        note: `Tự động chấm công khi mở ca ${id}`,
        status: 'working',
      };
      onLocalAttendanceAdd(attRec);
      if (user?.uid && wsId) {
        setDoc(doc(db, 'webapp_workspaces', wsId, 'attendance', attId), {
          ...attRec,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
    setOpenNote('');
    setOpenChecklistDoneIds([]);
    setDrawerOpen(false);
    setMsg(`Đã mở ca ${id}${autoCheckIn ? ' & chấm công Vào Ca' : ''}.`);
    setTimeout(() => setMsg(''), 2800);
  };

  const executeCloseShift = async () => {
    if (!activeShift) return;
    const now = new Date();
    const todayVn = getTodayKey(now).split('-').reverse().join('/');
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const actual = Number(closingCash || shiftStats.expectedCash) || 0;
    const diff = actual - shiftStats.expectedCash;
    const patch = {
      status: 'closed',
      cashSales: shiftStats.cashSales,
      qrSales: shiftStats.qrSales,
      cashOut: shiftStats.cashOut,
      expectedCash: shiftStats.expectedCash,
      closingCash: actual,
      diff,
      checklistDoneIds: activeShift.checklistDoneIds || [],
      note: closeNote.trim(),
      closedAtStr: `${todayVn} ${hhmm}`,
    };
    if (typeof onLocalShiftUpdate === 'function') {
      onLocalShiftUpdate(activeShift.id, patch);
    }
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'shifts', activeShift.id),
        { ...patch, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    // Tự động ghi nhận Ra Ca cho bản ghi chấm công đang mở của ca này
    const openAtt = (attendance || []).find(
      (a) => !a.checkOut && (a.shiftId === activeShift.id || a.staffName === activeShift.staffName)
    );
    if (openAtt && typeof onLocalAttendanceUpdate === 'function') {
      const hours = Math.max(0.5, computeAttendanceHours(openAtt.checkIn, hhmm));
      const autoOt = hours > 8 ? Math.round((hours - 8) * 10) / 10 : Number(openAtt.otHours) || 0;
      const attPatch = { checkOut: hhmm, hours, otHours: autoOt, status: 'checked_out' };
      onLocalAttendanceUpdate(openAtt.id, attPatch);
      if (user?.uid && wsId) {
        setDoc(
          doc(db, 'webapp_workspaces', wsId, 'attendance', openAtt.id),
          { ...attPatch, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      }
    }
    setClosingCash('');
    setCloseNote('');
    setDrawerOpen(false);
    setConfirmCloseShiftOpen(false);
    setMsg(`Đã chốt ca ${activeShift.id}${openAtt ? ' & ghi nhận Ra Ca chấm công' : ''}.`);
    setTimeout(() => setMsg(''), 3000);
  };

  const handleCloseShift = (e) => {
    e.preventDefault();
    if (!activeShift) return;
    setConfirmCloseShiftOpen(true);
  };

  const eodCashNum = eodCashCounted === '' ? shiftStats.expectedCash : Number(eodCashCounted) || 0;
  const eodCashDiff = eodCashNum - shiftStats.expectedCash;
  const eodProducts = useMemo(() => {
    const activeProds = (products || []).filter(
      (p) => p && p.active !== false && p.status !== 'cancelled' && !p.deletedAt && !p.deletedAtMs
    );
    const sorted = [...activeProds].sort((a, b) => (b.isMaterial ? 1 : 0) - (a.isMaterial ? 1 : 0));
    return sorted.slice(0, 12);
  }, [products]);

  const eodStockDiffCount = useMemo(() => {
    return eodProducts.filter((p) => {
      const raw = eodStockCounts[p.id];
      if (raw === undefined || raw === '') return false;
      return Number(raw) !== Number(p.stock ?? 0);
    }).length;
  }, [eodProducts, eodStockCounts]);

  const executeCloseEndOfDay = async () => {
    const todayIso = activeShift?.date || getTodayKey();
    const todayVn = todayIso.split('-').reverse().join('/');
    const eodId = `EOD-${todayIso.replace(/-/g, '').slice(2)}`;

    // 1. Tự động lập phiếu cân bằng két nếu lệch tiền mặt
    if (eodAutoBalanceCash && eodCashDiff !== 0) {
      const adjId = `TXN-${Date.now().toString().slice(-6)}`;
      const adjEntry = {
        id: adjId,
        isDemo: false,
        active: true,
        type: eodCashDiff > 0 ? 'in' : 'out',
        ...(eodCashDiff < 0 ? { expenseGroup: 'Chi khác' } : {}),
        title: `Cân bằng lệch két cuối ngày ${todayVn} (${eodCashDiff > 0 ? 'Thừa két' : 'Thiếu két'})`,
        amount: Math.abs(eodCashDiff),
        partner: activeShift?.staffName || 'Kiểm két cuối ngày',
        date: todayVn,
      };
      onLocalCashbookAdd?.(adjEntry);
      if (user?.uid && wsId) {
        setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', adjId), {
          ...adjEntry,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    }

    // 2. Cập nhật tồn kho theo số đếm thực tế cuối ngày (không để lệch kho qua ngày hôm sau)
    const stockAdjustments = [];
    for (const p of eodProducts) {
      const raw = eodStockCounts[p.id];
      if (raw === undefined || raw === '') continue;
      const actualStock = Math.max(0, Number(raw) || 0);
      const bookStock = Number(p.stock ?? 0);
      if (actualStock !== bookStock) {
        stockAdjustments.push({ id: p.id, name: p.displayName || p.name, book: bookStock, actual: actualStock, diff: actualStock - bookStock });
        onLocalProductPatch?.(p.id, { stock: actualStock });
        if (user?.uid && wsId) {
          setDoc(doc(db, 'webapp_workspaces', wsId, 'products', p.id), { stock: actualStock, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
        }
      }
    }

    // 3. Tự động chốt ca đang mở nếu có (không delay qua ngày sau)
    if (activeShift) {
      const shiftPatch = {
        status: 'closed',
        cashSales: shiftStats.cashSales,
        qrSales: shiftStats.qrSales,
        cashOut: shiftStats.cashOut,
        expectedCash: shiftStats.expectedCash,
        closingCash: eodCashNum,
        diff: eodCashDiff,
        note: eodNote.trim() || `Chốt kết thúc ngày ${todayVn}`,
        closedAtStr: new Date().toLocaleString('vi-VN'),
      };
      onLocalShiftUpdate?.(activeShift.id, shiftPatch);
      if (user?.uid && wsId) {
        setDoc(doc(db, 'webapp_workspaces', wsId, 'shifts', activeShift.id), { ...shiftPatch, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
      }
    }

    const record = {
      id: eodId,
      date: todayVn,
      expectedCash: shiftStats.expectedCash,
      countedCash: eodCashNum,
      cashDiff: eodCashDiff,
      cashBalanced: eodAutoBalanceCash || eodCashDiff === 0,
      stockAdjustedCount: stockAdjustments.length,
      note: eodNote.trim() || 'Đã khóa sổ két & kho cuối ngày',
      closedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    };
    const nextHist = [record, ...eodHistory.filter((h) => h.id !== eodId)].slice(0, 30);
    setEodHistory(nextHist);
    try { localStorage.setItem(`fdl_eod_history_${wsId || 'demo'}`, JSON.stringify(nextHist)); } catch {}
    setEodCashCounted('');
    setEodStockCounts({});
    setEodNote('');
    setConfirmCloseEodOpen(false);
    setMsg(`Đã chốt kết thúc ngày ${todayVn} (${eodId}): Két ${eodCashDiff === 0 ? 'khớp 100%' : 'đã cân bằng'}, cập nhật ${stockAdjustments.length} mã kho.`);
    setTimeout(() => setMsg(''), 4000);
  };

  const handleCloseEndOfDay = (e) => {
    e.preventDefault();
    setConfirmCloseEodOpen(true);
  };

  const handleToggleChecklistItem = (itemId) => {
    if (!activeShift) return;
    const prev = Array.isArray(activeShift.checklistDoneIds) ? activeShift.checklistDoneIds : [];
    const nextDone = prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId];
    onLocalShiftUpdate?.(activeShift.id, { checklistDoneIds: nextDone });
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'shifts', activeShift.id),
        { checklistDoneIds: nextDone, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
  };

  const handleAddChecklistItem = (e) => {
    e.preventDefault();
    if (!newChkTitle.trim()) return;
    const item = {
      id: `CHKL-${Date.now().toString().slice(-6)}`,
      isDemo: false,
      active: true,
      status: 'active',
      stage: newChkStage,
      role: newChkRole,
      title: newChkTitle.trim(),
      order: checklists.length + 1,
    };
    persistChecklists([...checklists, item]);
    setNewChkTitle('');
    setChkDrawerOpen(false);
    setMsg('Đã thêm đầu việc Checklist.');
    setTimeout(() => setMsg(''), 2500);
  };

  const activeChecklists = useMemo(
    () => checklists.filter((c) => c && c.status !== 'cancelled' && c.active !== false && !c.deletedAt && !c.deletedAtMs),
    [checklists]
  );

  const filteredChecklists = useMemo(() => {
    return checklists.filter((c) => {
      const isCancelled = c.status === 'cancelled' || c.active === false || Boolean(c.deletedAt || c.deletedAtMs);
      if (chkStatusFilter === 'active' && isCancelled) return false;
      if (chkStatusFilter === 'cancelled' && !isCancelled) return false;
      return true;
    });
  }, [checklists, chkStatusFilter]);

  const activeChecklistDoneCount = (activeShift?.checklistDoneIds || []).filter((id) =>
    activeChecklists.some((c) => c.id === id)
  ).length;

  const handlePrintShiftSlip = (sh) => {
    const win = window.open('', '_blank', 'width=420,height=640');
    if (!win) return;
    const doneCount = (sh?.checklistDoneIds || []).filter((id) =>
      activeChecklists.some((c) => c.id === id)
    ).length;
    win.document.write(`
      <html><head><title>Phiếu Kết Ca ${sh.id}</title>
      <style>body{font-family:system-ui,sans-serif;padding:20px;font-size:12px;color:#0f172a;max-width:360px;margin:auto}h2{margin:0 0 4px;font-size:15px}hr{border:none;border-top:1px dashed #cbd5e1;margin:10px 0}.row{display:flex;justify-content:space-between;padding:3px 0}.bold{font-weight:700}</style>
      </head><body>
        <h2>PHIẾU BÀN GIAO &amp; KẾT CA</h2>
        <div>Mã ca: <strong>${sh.id}</strong> • NV: ${sh.staffName || ''}</div>
        <div>Mở ca: ${sh.openedAtStr || sh.date || ''}</div>
        <div>Chốt ca: ${sh.closedAtStr || new Date().toLocaleString('vi-VN')}</div>
        <hr/>
        <div class="row"><span>Tiền lẻ đầu ca:</span><span>${formatVnd(sh.openingCash)}</span></div>
        <div class="row"><span>Bán tiền mặt:</span><span>+${formatVnd(sh.status === 'open' ? shiftStats.cashSales : sh.cashSales)}</span></div>
        <div class="row"><span>Bán VietQR:</span><span>${formatVnd(sh.status === 'open' ? shiftStats.qrSales : sh.qrSales)}</span></div>
        <div class="row"><span>Chi tiền mặt:</span><span>-${formatVnd(sh.status === 'open' ? shiftStats.cashOut : sh.cashOut)}</span></div>
        <hr/>
        <div class="row bold"><span>Tiền mặt phải có:</span><span>${formatVnd(sh.status === 'open' ? shiftStats.expectedCash : sh.expectedCash)}</span></div>
        <div class="row bold"><span>Thực đếm bàn giao:</span><span>${formatVnd(sh.status === 'open' ? Number(closingCash || shiftStats.expectedCash) : sh.closingCash)}</span></div>
        <div class="row"><span>Checklist hoàn thành:</span><span>${doneCount}/${activeChecklists.length} việc</span></div>
        ${sh.note ? `<div style="margin-top:8px">Ghi chú: ${sh.note}</div>` : ''}
        <script>window.print();</script>
      </body></html>
    `);
    win.document.close();
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      <header className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap lg:flex-nowrap">
        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap lg:flex-nowrap">
          {subTab === 'shifts' ? (
            <>
              <div className="relative w-44 xl:w-56 min-w-0 shrink">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Mã ca, tên nhân viên..."
                  className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Xóa tìm kiếm ca"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <FilterDropdown
                label="Trạng thái ca"
                value={shiftStatusFilter}
                onChange={setShiftStatusFilter}
                options={[
                  { value: 'ALL', label: 'Tất cả' },
                  { value: 'open', label: 'Đang mở' },
                  { value: 'closed', label: 'Đã chốt' },
                  { value: 'diff', label: 'Chênh lệch két' },
                ]}
              />
            </>
          ) : (
            <span className="text-xs font-semibold text-slate-900 truncate">
              {subTab === 'checklist'
                ? `Checklist ca làm • ${activeShift ? `${activeChecklistDoneCount}/${activeChecklists.length} hoàn thành` : `${activeChecklists.length} đầu việc`}`
                : 'Chốt ngày & Kiểm đếm'}
            </span>
          )}
          {subTab === 'checklist' && (
            <FilterDropdown
              label="Trạng thái"
              value={chkStatusFilter}
              onChange={setChkStatusFilter}
              options={[
                { value: 'active', label: 'Đang hoạt động' },
                { value: 'cancelled', label: 'Đã hủy' },
                { value: 'all', label: 'Tất cả' },
              ]}
            />
          )}
          {msg && <span className="text-xs font-semibold text-[var(--fdl-primary-text)] truncate">{msg}</span>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenTour && (
            <button
              type="button"
              onClick={() => onOpenTour(subTab === 'checklist' ? 'shifts_checklist' : subTab === 'eod' ? 'shifts_eod' : 'shifts')}
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          {subTab === 'checklist' ? (
            <button
              type="button"
              onClick={() => setChkDrawerOpen(true)}
              title="Thêm đầu việc Checklist"
              aria-label="Thêm đầu việc Checklist"
              className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
            </button>
          ) : subTab === 'eod' ? (
            <button
              type="button"
              onClick={() => setConfirmCloseEodOpen(true)}
              className="h-9 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Chốt ngày
            </button>
          ) : activeShift ? (
            <button
              type="button"
              onClick={() => {
                setClosingCash(String(shiftStats.expectedCash));
                setDrawerOpen(true);
              }}
              className="h-9 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Chốt ca
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="h-9 px-3 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] text-xs font-semibold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <Clock className="w-3.5 h-3.5" /> Mở ca
            </button>
          )}
        </div>
      </header>

      {subTab === 'shifts' && (
      <div className="flex-1 min-h-0 overflow-auto">
        <MobileListView
          isEmpty={filteredShifts.length === 0}
          emptyText={
            shifts.length === 0
              ? 'Chưa có ca làm việc nào được ghi nhận. Bấm "Mở ca" để bắt đầu kiểm soát tiền két.'
              : 'Không có ca làm việc nào phù hợp với bộ lọc.'
          }
        >
          {filteredShifts.map((s) => {
            const cashVal = s.status === 'open' ? shiftStats.cashSales : s.cashSales;
            const qrVal = s.status === 'open' ? shiftStats.qrSales : s.qrSales;
            const diffNum = Number(s.diff) || 0;
            return (
              <MobileListRow
                key={s.id}
                onClick={() => setDetailShift(s)}
                code={s.id}
                title={s.staffName || 'Nhân viên ca'}
                subtitle={`${s.shiftSlot ? `${s.shiftSlot} • ` : ''}Mở: ${s.openedAtStr || s.date || '—'}${s.status === 'open' ? '' : ` • Đóng: ${s.closedAtStr || '—'}`}`}
                status={{
                  label: s.status === 'open' ? 'Đang mở' : diffNum === 0 ? 'Khớp két' : `Lệch ${formatVnd(diffNum)}`,
                  dotClass:
                    s.status === 'open'
                      ? 'bg-[var(--fdl-primary)]'
                      : diffNum === 0
                      ? 'bg-emerald-600' // semantic-status
                      : 'bg-rose-500',
                }}
                amount={formatVnd((Number(cashVal) || 0) + (Number(qrVal) || 0))}
                metaLeft={`Đầu ca: ${formatVnd(s.openingCash ?? s.openCash ?? 0)} • TM: ${formatVnd(cashVal)} • QR: ${formatVnd(qrVal)}`}
                actions={
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => handlePrintShiftSlip(s)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1"
                    >
                      <Printer className="w-3.5 h-3.5" /> In
                    </button>
                    {s.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => {
                          setClosingCash(String(shiftStats.expectedCash));
                          setDrawerOpen(true);
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg border border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-xs font-semibold text-[var(--fdl-primary-text)] inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Chốt ca
                      </button>
                    )}
                  </div>
                }
              />
            );
          })}
        </MobileListView>

        <table className="hidden md:table w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700">
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Mã ca</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Nhân viên</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Giờ mở / đóng</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Trạng thái</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Đầu ca</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Bán tiền mặt</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">VietQR</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Thực đếm</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Chênh lệch</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {filteredShifts.map((s) => {
              const menuOpen = openMenuId === s.id;
              return (
              <tr
                key={s.id}
                onClick={() => setDetailShift(s)}
                className="group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
              >
                <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">{s.id}</td>
                <td className="px-3.5 py-2.5 text-xs font-medium text-slate-900">
                  <div>{s.staffName}</div>
                  {s.shiftSlot && <div className="text-[11px] font-light text-slate-900">{s.shiftSlot}</div>}
                </td>
                <td className="px-3.5 py-2.5 text-xs whitespace-nowrap leading-tight">
                  <div className="font-mono text-[11px] font-light text-slate-900">
                    Mở: {s.openedAtStr || s.date || '—'}
                  </div>
                  <div className="font-mono text-[11px] font-light text-slate-900 mt-0.5">
                    Đóng: {s.status === 'open' ? 'Đang hoạt động' : s.closedAtStr || '—'}
                  </div>
                </td>
                <td className="px-3.5 py-2.5 text-xs font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${s.status === 'open' ? 'bg-[var(--fdl-primary)]' : 'bg-slate-400'}`} />
                    <span>{s.status === 'open' ? 'Đang mở' : 'Đã chốt'}</span>
                  </span>
                </td>
                <td className="px-3.5 py-2.5 text-xs text-right tabular-nums">{formatVnd(s.openingCash ?? s.openCash ?? 0)}</td>
                <td className="px-3.5 py-2.5 text-xs text-right tabular-nums">
                  {s.status === 'open' ? formatVnd(shiftStats.cashSales) : formatVnd(s.cashSales)}
                </td>
                <td className="px-3.5 py-2.5 text-xs text-right tabular-nums text-blue-600">
                  {s.status === 'open' ? formatVnd(shiftStats.qrSales) : formatVnd(s.qrSales)}
                </td>
                <td className="px-3.5 py-2.5 text-xs font-bold text-right tabular-nums">
                  {s.status === 'open' ? '—' : formatVnd(s.closingCash)}
                </td>
                <td
                  className={`px-3.5 py-2.5 text-xs font-bold text-right tabular-nums ${
                    s.status === 'open'
                      ? 'text-slate-400'
                      : Number(s.diff) === 0
                      ? 'text-emerald-700' // semantic-status
                      : Number(s.diff) > 0
                      ? 'text-blue-600'
                      : 'text-rose-600'
                  }`}
                >
                  {s.status === 'open' ? '—' : Number(s.diff) === 0 ? 'Khớp' : formatVnd(s.diff)}
                </td>
                <td className="px-3.5 py-2.5 text-right whitespace-nowrap relative" data-row-menu onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label="Thao tác ca làm việc"
                    onClick={() => setOpenMenuId(menuOpen ? null : s.id)}
                    className="p-1.5 rounded-lg text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-800 hover:bg-slate-100 transition"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {menuOpen && (
                    <div
                      className="absolute right-4 top-10 z-40 w-48 rounded-xl border border-slate-200 bg-white shadow-xl p-1 space-y-0.5 text-left animate-popover-in"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          setDetailShift(s);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Xem chi tiết</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          handlePrintShiftSlip(s);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>In phiếu kết ca</span>
                      </button>
                      {s.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setClosingCash(String(shiftStats.expectedCash));
                            setDrawerOpen(true);
                          }}
                          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Chốt ca</span>
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
              );
            })}
            {filteredShifts.length === 0 && (
              <tr>
                <td colSpan={10} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                  {shifts.length === 0
                    ? 'Chưa có ca làm việc nào được ghi nhận. Bấm "Mở Ca Mới" để bắt đầu kiểm soát tiền két.'
                    : 'Không có ca làm việc nào phù hợp với bộ lọc.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}

      {subTab === 'checklist' && (
      <div className="flex-1 min-h-0 overflow-auto">
        <MobileListView
          isEmpty={filteredChecklists.length === 0}
          emptyText="Không có đầu việc Checklist nào phù hợp với bộ lọc."
        >
          {filteredChecklists.map((chk) => {
            const isDone = (activeShift?.checklistDoneIds || []).includes(chk.id);
            const isCancelled = chk.status === 'cancelled' || chk.active === false || Boolean(chk.deletedAt || chk.deletedAtMs);
            return (
              <MobileListRow
                key={chk.id}
                code={chk.id}
                title={chk.title}
                subtitle={`${chk.stage} • Phụ trách: ${chk.role || 'Thu ngân'}`}
                status={{
                  label: isCancelled ? 'Đã hủy' : isDone ? 'Đã xong' : 'Chưa xong',
                  dotClass: isCancelled ? 'bg-rose-500' : isDone ? 'bg-emerald-600' : 'bg-amber-500', // semantic-status
                }}
                actions={
                  <div className="flex items-center gap-2">
                    <label className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white inline-flex items-center gap-1.5 text-xs font-medium text-slate-800">
                      <input
                        type="checkbox"
                        disabled={!activeShift || isCancelled}
                        checked={isDone}
                        onChange={() => handleToggleChecklistItem(chk.id)}
                        className="w-4 h-4 accent-[var(--fdl-primary)]"
                      />
                      <span>{isDone ? 'Xong' : 'Đánh dấu'}</span>
                    </label>
                    {!isCancelled && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteChk(chk)}
                        aria-label={`Hủy ${chk.id}`}
                        className="min-h-[36px] px-2.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Hủy
                      </button>
                    )}
                  </div>
                }
              />
            );
          })}
        </MobileListView>

        <table className="hidden md:table w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700">
              <th className="sticky top-0 z-20 bg-white h-10 px-4 py-2.5 border-b border-slate-200 w-14 whitespace-nowrap">Xong</th>
              <th className="sticky top-0 z-20 bg-white h-10 px-4 py-2.5 border-b border-slate-200 w-28 whitespace-nowrap">Mã</th>
              <th className="sticky top-0 z-20 bg-white h-10 px-4 py-2.5 border-b border-slate-200 w-28 whitespace-nowrap">Giai đoạn</th>
              <th className="sticky top-0 z-20 bg-white h-10 px-4 py-2.5 border-b border-slate-200 w-28 whitespace-nowrap">Phụ trách</th>
              <th className="sticky top-0 z-20 bg-white h-10 px-4 py-2.5 border-b border-slate-200 whitespace-nowrap">Nội dung công việc</th>
              <th className="sticky top-0 z-20 bg-white h-10 px-4 py-2.5 border-b border-slate-200 w-12"></th>
            </tr>
          </thead>
          <tbody className="text-xs">
            {filteredChecklists.map((chk) => {
              const isDone = (activeShift?.checklistDoneIds || []).includes(chk.id);
              const isCancelled = chk.status === 'cancelled' || chk.active === false || Boolean(chk.deletedAt || chk.deletedAtMs);
              const chkMenuOpen = openMenuId === chk.id;
              return (
                <tr key={chk.id} className={`group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${isCancelled ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-3.5">
                    <input
                      type="checkbox"
                      disabled={!activeShift || isCancelled}
                      checked={isDone}
                      onChange={() => handleToggleChecklistItem(chk.id)}
                      className="w-4 h-4 accent-[var(--fdl-primary)] cursor-pointer disabled:opacity-40"
                    />
                  </td>
                  <td className="px-4 py-3.5 font-mono text-[11px] font-light text-slate-900 whitespace-nowrap">
                    <div>{chk.id}</div>
                    {isCancelled && <div className="font-sans text-[11px] font-semibold text-rose-600">Đã hủy</div>}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900">
                      <span className={`w-1.5 h-1.5 rounded-full ${chk.stage === 'Đầu ca' ? 'bg-[var(--fdl-primary)]' : chk.stage === 'Đóng ca' ? 'bg-indigo-500' : 'bg-amber-500'}`} />
                      {chk.stage}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-slate-900 font-normal whitespace-nowrap">{chk.role}</td>
                  <td className={`px-4 py-3.5 font-medium ${isDone || isCancelled ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                    {chk.title}
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap relative" data-row-menu onClick={(e) => e.stopPropagation()}>
                    {!isCancelled && (
                      <>
                        <button
                          type="button"
                          aria-label={`Thao tác ${chk.id}`}
                          onClick={() => setOpenMenuId(chkMenuOpen ? null : chk.id)}
                          className="p-1.5 rounded-lg text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-800 hover:bg-slate-100 transition"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                        {chkMenuOpen && (
                          <div className="absolute right-4 top-10 z-40 w-44 rounded-xl border border-slate-200 bg-white shadow-xl p-1 space-y-0.5 text-left animate-popover-in">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setConfirmDeleteChk(chk);
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Hủy đầu việc</span>
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {filteredChecklists.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                  Không có đầu việc Checklist nào phù hợp với bộ lọc.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}

      {subTab === 'eod' && (
        <form onSubmit={handleCloseEndOfDay} className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
            {/* Cột 1: Kiểm đếm Két tiền mặt thực tế */}
            <div className="lg:col-span-5 lg:border-r lg:border-slate-200 p-5 space-y-4 bg-white">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900">1. Kiểm đếm Két tiền thực tế</div>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
                  Chốt Kết Thúc Ngày
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                <div className="py-2 flex justify-between">
                  <span className="font-light text-slate-900">Tiền lẻ đầu ca</span>
                  <span className="font-semibold tabular-nums">{formatVnd(shiftStats.openAmt)}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="font-light text-slate-900">+ Bán tiền mặt trong ngày</span>
                  <span className="font-semibold text-[var(--fdl-primary-text)] tabular-nums">+{formatVnd(shiftStats.cashSales)}</span>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="font-light text-slate-900">+ Thu ngoài / - Chi tiền mặt</span>
                  <span className="font-semibold tabular-nums">{formatVnd(shiftStats.extraCashIn - shiftStats.cashOut)}</span>
                </div>
                <div className="py-2.5 flex justify-between font-bold text-slate-900">
                  <span>Tiền mặt phải có trong két</span>
                  <span className="text-sm text-[var(--fdl-primary-text)] tabular-nums">{formatVnd(shiftStats.expectedCash)}</span>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="block text-xs font-bold text-slate-800">Tiền mặt thực đếm được (VNĐ)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={eodCashCounted ? new Intl.NumberFormat('vi-VN').format(Number(String(eodCashCounted).replace(/[^\d]/g, '')) || 0) : ''}
                  onChange={(e) => setEodCashCounted(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder={new Intl.NumberFormat('vi-VN').format(shiftStats.expectedCash)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-bold text-right tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                />
                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="font-light text-slate-900">Chênh lệch két:</span>
                  <span className={`font-extrabold tabular-nums ${eodCashDiff === 0 ? 'text-[var(--fdl-primary-text)]' : eodCashDiff > 0 ? 'text-blue-600' : 'text-rose-600'}`}>
                    {eodCashDiff === 0 ? 'Khớp két 100%' : eodCashDiff > 0 ? `+Dư ${formatVnd(eodCashDiff)}` : `-Thiếu ${formatVnd(Math.abs(eodCashDiff))}`}
                  </span>
                </div>
                {workspace?.notificationSettings?.shiftDiffAlert !== false && eodCashDiff !== 0 && (
                  <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900">
                    <span className="font-semibold text-amber-700">Cảnh báo chênh lệch két:</span>{' '}
                    {eodCashDiff > 0
                      ? `Thực đếm đang dư ${formatVnd(eodCashDiff)} so với tiền mặt phải có.`
                      : `Thực đếm đang thiếu ${formatVnd(Math.abs(eodCashDiff))} so với tiền mặt phải có.`}{' '}
                    Vui lòng kiểm tra lại trước khi chốt ngày.
                  </div>
                )}
                {eodCashDiff !== 0 && (
                  <label className="flex items-center gap-2 pt-2 border-t border-slate-100 text-[11px] font-medium text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={eodAutoBalanceCash}
                      onChange={(e) => setEodAutoBalanceCash(e.target.checked)}
                      className="accent-[var(--fdl-primary)]"
                    />
                    <span>Tự động lập phiếu cân bằng két vào Sổ Thu–Chi để khóa sổ</span>
                  </label>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú chốt ngày</label>
                <input
                  type="text"
                  value={eodNote}
                  onChange={(e) => setEodNote(e.target.value)}
                  placeholder="VD: Đã đếm tiền két và kiểm tra tồn kho cuối ca..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
                />
              </div>
            </div>

            {/* Cột 2: Kiểm đếm Kho & Nguyên liệu cuối ngày (Full-Bleed) */}
            <div className="lg:col-span-7 bg-white flex flex-col min-h-0">
              <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900">
                  2. Kiểm đếm Kho cuối ngày ({eodProducts.length} mã)
                </div>
                <span className="text-[11px] font-light text-slate-900">
                  {eodStockDiffCount > 0 ? `${eodStockDiffCount} mã có chênh lệch sẽ tự khớp` : 'Nhập số thực đếm nếu lệch'}
                </span>
              </div>
              <div className="overflow-auto flex-1">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-white border-b border-slate-200 text-xs font-semibold text-slate-700">
                      <th className="py-2 px-3">Mặt hàng / Nguyên liệu</th>
                      <th className="py-2 px-3 text-right">Tồn sổ sách</th>
                      <th className="py-2 px-3 text-right w-32">Thực đếm</th>
                      <th className="py-2 px-3 text-right">Lệch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {eodProducts.map((p) => {
                      const book = Number(p.stock ?? 0);
                      const raw = eodStockCounts[p.id];
                      const hasVal = raw !== undefined && raw !== '';
                      const diff = hasVal ? (Number(raw) || 0) - book : 0;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3">
                            <div className="font-semibold text-slate-900">{p.displayName || p.name}</div>
                            <div className="text-[11px] font-light text-slate-900">{p.isMaterial ? 'Nguyên liệu định lượng' : p.category || 'Thành phẩm'}</div>
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-slate-600 tabular-nums">{book}</td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={hasVal ? raw : ''}
                              onChange={(e) => setEodStockCounts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                              placeholder={String(book)}
                              className="w-24 h-7 px-2 text-right rounded border border-slate-200 font-bold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                            />
                          </td>
                          <td className={`py-2 px-3 text-right font-bold tabular-nums ${!hasVal || diff === 0 ? 'text-slate-400' : diff > 0 ? 'text-blue-600' : 'text-rose-600'}`}>
                            {!hasVal || diff === 0 ? 'Khớp' : diff > 0 ? `+${diff}` : `${diff}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

          {eodHistory.length > 0 && (
            <div className="lg:col-span-12 border-t border-slate-200 bg-white">
              <div className="px-5 py-2.5 border-b border-slate-100 text-xs font-bold text-slate-900">
                Lịch sử Khóa sổ Kết thúc ngày ({eodHistory.length})
              </div>
              <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-700 whitespace-nowrap">
                    <th className="h-10 py-2.5 px-4 whitespace-nowrap">Mã chốt ngày</th>
                    <th className="h-10 py-2.5 px-4 whitespace-nowrap">Ngày</th>
                    <th className="h-10 py-2.5 px-4 text-right whitespace-nowrap">Két sổ sách</th>
                    <th className="h-10 py-2.5 px-4 text-right whitespace-nowrap">Thực đếm</th>
                    <th className="h-10 py-2.5 px-4 text-right whitespace-nowrap">Lệch két</th>
                    <th className="h-10 py-2.5 px-4 text-right whitespace-nowrap">Điều chỉnh kho</th>
                    <th className="h-10 py-2.5 px-4 whitespace-nowrap">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {eodHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="py-3 px-4 font-mono text-[11px] font-bold text-slate-900">{h.id}</td>
                      <td className="py-3 px-4 font-light text-slate-900">{h.date} ({h.closedAt})</td>
                      <td className="py-3 px-4 text-right tabular-nums">{formatVnd(h.expectedCash)}</td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums">{formatVnd(h.countedCash)}</td>
                      <td className={`py-3 px-4 text-right font-bold tabular-nums ${h.cashDiff === 0 ? 'text-[var(--fdl-primary-text)]' : 'text-amber-700'}`}>
                        {h.cashDiff === 0 ? 'Khớp' : formatVnd(h.cashDiff)}
                      </td>
                      <td className="py-3 px-4 text-right">{h.stockAdjustedCount} mã</td>
                      <td className="py-3 px-4 font-light text-slate-900">{h.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )}
        </form>
      )}

      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={activeShift ? `Chốt ca ${activeShift.id}` : 'Mở ca làm việc mới'}
        onSubmit={activeShift ? handleCloseShift : handleOpenShift}
        footer={
          <div className="w-full flex items-center justify-between gap-2">
            {activeShift ? (
              <button
                type="button"
                onClick={() => handlePrintShiftSlip(activeShift)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-50"
              >
                <Printer className="w-3.5 h-3.5" /> In Kết Ca
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setDrawerOpen(false)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold">
                Hủy
              </button>
              <button type="submit" className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold">
                {activeShift ? 'Xác nhận Chốt Ca' : 'Xác nhận Mở Ca'}
              </button>
            </div>
          </div>
        }
      >
              {!activeShift ? (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Nhân viên nhận ca *</label>
                      {staffList.length > 0 ? (
                        <SaaSSelect
                          size="md"
                          value={staffName}
                          onChange={setStaffName}
                          options={[
                            ...(!staffList.some((s) => s.name === staffName) && staffName ? [{ value: staffName, label: staffName }] : []),
                            ...staffList.map((s) => ({ value: s.name, label: `${s.name} (${s.role || 'NV'})` })),
                          ]}
                        />
                      ) : (
                        <input
                          type="text"
                          required
                          value={staffName}
                          onChange={(e) => setStaffName(e.target.value)}
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                      )}
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Khung giờ ca</label>
                      <SaaSSelect
                        size="md"
                        value={shiftSlot}
                        onChange={setShiftSlot}
                        options={shiftSlotOptions}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Quầy / Khu vực phụ trách</label>
                      <SaaSSelect
                        size="md"
                        value={shiftArea}
                        onChange={setShiftArea}
                        options={['Quầy chính', 'Kho đóng hàng', 'Live / Online', 'Thu ngân tầng 2']}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Tiền lẻ đầu két (VNĐ)</label>
                      <input
                        type="number"
                        min="0"
                        value={openingCash}
                        onChange={(e) => setOpeningCash(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-bold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-900 cursor-pointer select-none pt-1">
                    <input
                      type="checkbox"
                      checked={autoCheckIn}
                      onChange={(e) => setAutoCheckIn(e.target.checked)}
                      className="w-4 h-4 accent-[var(--fdl-primary)] cursor-pointer"
                    />
                    <span>Tự động chấm công Vào Ca cho nhân viên nhận ca</span>
                  </label>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Bàn giao thiết bị &amp; Ghi chú đầu ca</label>
                    <input
                      type="text"
                      value={openNote}
                      onChange={(e) => setOpenNote(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  {activeChecklists.filter((c) => c.stage === 'Đầu ca').length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900">Checklist nhận ca</span>
                        <span className="text-[11px] font-mono font-light text-slate-900">
                          {openChecklistDoneIds.length}/{activeChecklists.filter((c) => c.stage === 'Đầu ca').length}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {activeChecklists
                          .filter((c) => c.stage === 'Đầu ca')
                          .map((chk) => {
                            const checked = openChecklistDoneIds.includes(chk.id);
                            return (
                              <label
                                key={chk.id}
                                className="flex items-center gap-2 py-1.5 hover:bg-slate-50 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setOpenChecklistDoneIds((prev) =>
                                      checked ? prev.filter((x) => x !== chk.id) : [...prev, chk.id]
                                    )
                                  }
                                  className="accent-[var(--fdl-primary)] w-3.5 h-3.5 shrink-0"
                                />
                                <span className={`text-xs ${checked ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                                  {chk.title}
                                </span>
                              </label>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                    <div className="py-2 flex justify-between">
                      <span className="font-light text-slate-900">Tiền đầu ca</span>
                      <span className="font-bold tabular-nums">{formatVnd(shiftStats.openAmt)}</span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="font-light text-slate-900">Bán hàng tiền mặt</span>
                      <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">+{formatVnd(shiftStats.cashSales)}</span>
                    </div>
                    <div className="py-2 flex justify-between">
                      <span className="font-light text-slate-900">Chi tiền mặt trong ca</span>
                      <span className="font-bold text-rose-600 tabular-nums">-{formatVnd(shiftStats.cashOut)}</span>
                    </div>
                    <div className="py-2 flex justify-between font-bold text-slate-900">
                      <span>Tiền mặt phải có trong két</span>
                      <span className="tabular-nums">{formatVnd(shiftStats.expectedCash)}</span>
                    </div>
                    <div className="py-2 flex justify-between text-xs">
                      <span className="font-light text-slate-900">Tiến độ Checklist Ca</span>
                      <span className={`font-bold ${activeChecklistDoneCount >= activeChecklists.length ? 'text-[var(--fdl-primary-text)]' : 'text-amber-600'}`}>
                        {activeChecklistDoneCount}/{activeChecklists.length} đầu việc
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Tiền mặt thực đếm được (VNĐ)</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={closingCash}
                      onChange={(e) => setClosingCash(e.target.value)}
                      placeholder={String(shiftStats.expectedCash)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-bold tabular-nums"
                    />
                    {closingCash !== '' && (() => {
                      const diff = (Number(closingCash) || 0) - shiftStats.expectedCash;
                      return (
                        <>
                          <div className={`mt-1.5 text-xs font-bold ${diff === 0 ? 'text-[var(--fdl-primary-text)]' : diff > 0 ? 'text-blue-600' : 'text-rose-600'}`}>
                            {diff === 0 ? '✓ Khớp hoàn toàn với tiền trong két' : diff > 0 ? `+ Dư két ${formatVnd(diff)}` : `- Thiếu két ${formatVnd(Math.abs(diff))}`}
                          </div>
                          {workspace?.notificationSettings?.shiftDiffAlert !== false && diff !== 0 && (
                            <div className="mt-2 border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900">
                              <span className="font-semibold text-amber-700">Cảnh báo chênh lệch két:</span>{' '}
                              {diff > 0
                                ? `Thực đếm đang dư ${formatVnd(diff)} so với tiền mặt phải có.`
                                : `Thực đếm đang thiếu ${formatVnd(Math.abs(diff))} so với tiền mặt phải có.`}{' '}
                              Vui lòng kiểm tra lại tiền két và ghi chú rõ nguyên nhân trước khi chốt ca.
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Ghi chú bàn giao</label>
                    <input
                      type="text"
                      value={closeNote}
                      onChange={(e) => setCloseNote(e.target.value)}
                      placeholder="VD: Đủ tiền lẻ, đã gửi ngân hàng..."
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                </>
              )}
      </SideDrawer>

      <SideDrawer
        open={chkDrawerOpen}
        onClose={() => setChkDrawerOpen(false)}
        title="Thêm đầu việc ca"
        onSubmit={handleAddChecklistItem}
        footer={
          <>
            <button type="button" onClick={() => setChkDrawerOpen(false)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold">Hủy</button>
            <button type="submit" className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold">Lưu đầu việc</button>
          </>
        }
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Nội dung công việc *</label>
          <input
            type="text"
            required
            value={newChkTitle}
            onChange={(e) => setNewChkTitle(e.target.value)}
            placeholder="VD: Kiểm tra hàng hóa trưng bày và vệ sinh khu vực quầy..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Giai đoạn</label>
            <SaaSSelect
              size="md"
              value={newChkStage}
              onChange={setNewChkStage}
              options={[
                { value: 'Đầu ca', label: 'Đầu ca' },
                { value: 'Trong ca', label: 'Trong ca' },
                { value: 'Đóng ca', label: 'Đóng ca' },
              ]}
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Người phụ trách</label>
            <SaaSSelect
              size="md"
              value={newChkRole}
              onChange={setNewChkRole}
              options={[
                { value: 'Thu ngân', label: 'Thu ngân' },
                { value: 'Quản lý', label: 'Quản lý' },
                { value: 'Tất cả', label: 'Tất cả' },
              ]}
            />
          </div>
        </div>
      </SideDrawer>
      <SideDrawer
        open={Boolean(detailShift)}
        onClose={() => setDetailShift(null)}
        title={detailShift ? `Chi tiết ca ${detailShift.id}` : ''}
        subtitle={detailShift ? `${detailShift.staffName || ''} • ${detailShift.shiftSlot || ''}` : ''}
        footer={
          detailShift && (
            <div className="w-full flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handlePrintShiftSlip(detailShift)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> In phiếu kết ca
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDetailShift(null)}
                  className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Đóng
                </button>
                {detailShift.status === 'open' && (
                  <button
                    type="button"
                    onClick={() => {
                      setDetailShift(null);
                      setClosingCash(String(shiftStats.expectedCash));
                      setDrawerOpen(true);
                    }}
                    className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
                  >
                    Chốt ca này
                  </button>
                )}
              </div>
            </div>
          )
        }
      >
        {detailShift && (
          <div className="divide-y divide-slate-100 text-xs">
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-light text-slate-900">Trạng thái</span>
              <span className="font-semibold text-slate-900">{detailShift.status === 'open' ? 'Đang mở' : 'Đã chốt'}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-light text-slate-900">Giờ mở ca</span>
              <span className="font-mono font-light text-slate-900">{detailShift.openedAtStr || detailShift.date || '—'}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-light text-slate-900">Giờ đóng ca</span>
              <span className="font-mono font-light text-slate-900">
                {detailShift.status === 'open' ? 'Đang hoạt động' : detailShift.closedAtStr || '—'}
              </span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-light text-slate-900">Tiền đầu ca</span>
              <span className="font-semibold tabular-nums">{formatVnd(detailShift.openingCash ?? detailShift.openCash ?? 0)}</span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-light text-slate-900">Bán tiền mặt</span>
              <span className="font-semibold text-[var(--fdl-primary-text)] tabular-nums">
                +{formatVnd(detailShift.status === 'open' ? shiftStats.cashSales : detailShift.cashSales)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-light text-slate-900">Doanh thu VietQR</span>
              <span className="font-semibold text-blue-600 tabular-nums">
                {formatVnd(detailShift.status === 'open' ? shiftStats.qrSales : detailShift.qrSales)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-light text-slate-900">Thực đếm cuối ca</span>
              <span className="font-bold tabular-nums">
                {detailShift.status === 'open' ? '—' : formatVnd(detailShift.closingCash)}
              </span>
            </div>
            <div className="py-2.5 flex justify-between gap-2">
              <span className="font-light text-slate-900">Chênh lệch két</span>
              <span className="font-bold tabular-nums">
                {detailShift.status === 'open'
                  ? '—'
                  : Number(detailShift.diff) === 0
                  ? 'Khớp'
                  : formatVnd(detailShift.diff)}
              </span>
            </div>
            {detailShift.note && (
              <div className="py-2.5 flex justify-between gap-4">
                <span className="font-light text-slate-900 shrink-0">Ghi chú</span>
                <span className="text-slate-900 text-right">{detailShift.note}</span>
              </div>
            )}
          </div>
        )}
      </SideDrawer>

      <ConfirmDialog
        open={confirmCloseShiftOpen}
        tone="primary"
        title="Xác nhận Chốt ca & Bàn giao két"
        description={
          activeShift
            ? `Chốt ca ${activeShift.id} (${activeShift.staffName}) với tiền mặt thực đếm ${formatVnd(
                Number(closingCash || shiftStats.expectedCash) || 0
              )} (Sổ sách: ${formatVnd(shiftStats.expectedCash)})?`
            : ''
        }
        confirmLabel="Xác nhận Chốt Ca"
        onClose={() => setConfirmCloseShiftOpen(false)}
        onConfirm={executeCloseShift}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteChk)}
        tone="danger"
        title="Hủy đầu việc Checklist?"
        description={confirmDeleteChk ? `Đầu việc "${confirmDeleteChk.title}" sẽ chuyển sang trạng thái Đã hủy và ẩn khỏi danh sách mặc định.` : ''}
        confirmLabel="Hủy đầu việc"
        onClose={() => setConfirmDeleteChk(null)}
        onConfirm={() => {
          if (confirmDeleteChk) {
            persistChecklists(
              checklists.map((x) =>
                x.id === confirmDeleteChk.id ? { ...x, active: false, status: 'cancelled', deletedAtMs: Date.now() } : x
              )
            );
          }
        }}
      />

      <ConfirmDialog
        open={confirmCloseEodOpen}
        tone="primary"
        title="Xác nhận Chốt Kết Thúc Ngày"
        description={`Khóa sổ két tiền thực đếm ${formatVnd(eodCashNum)} (Lệch: ${
          eodCashDiff === 0 ? 'Khớp 100%' : formatVnd(eodCashDiff)
        }) và cập nhật ${eodStockDiffCount} mã chênh lệch tồn kho?`}
        confirmLabel="Chốt Kết Thúc Ngày"
        onClose={() => setConfirmCloseEodOpen(false)}
        onConfirm={executeCloseEndOfDay}
      />
    </div>
  );
}

/**
 * CORE 7: NHẬP HÀNG, CẬP NHẬT TỒN KHO & NHÀ CUNG CẤP
 */
export function StockInPage({
  mode = 'commerce', // 'commerce' | 'production'
  initialSlipType = '', // '' | 'NHAP' | 'XUAT' | 'KIEM_KE' | 'SAN_XUAT' | 'HISTORY'
  user,
  wsId,
  workspace = null,
  shopBrand = null,
  securityConfig = null,
  isDemoMode = false,
  products = [],
  orders = [],
  stockIns = [],
  cashbook = [],
  partners = [],
  catalogs,
  onGoMaterials,
  onGoInventory,
  onNavigateTab,
  onLocalStockIn,
  onLocalCancelStockIn,
  onLocalStockTransfer,
  onLocalProductPatch,
  onLocalCashbookAdd,
  onOpenTour,
  preset,
}) {
  const isProductionMode = mode === 'production';
  const supplierPartners = useMemo(
    () => (partners || []).filter((p) => p && p.kind === 'supplier'),
    [partners]
  );
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('active'); // 'active' | 'cancelled' | 'all'
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancellingSlip, setCancellingSlip] = useState(false);
  const [kindFilter, setKindFilter] = useState(() => {
    if (isProductionMode || initialSlipType === 'SAN_XUAT') return 'san_xuat';
    if (initialSlipType === 'NHAP') return 'nhap';
    if (initialSlipType === 'XUAT') return 'xuat';
    if (initialSlipType === 'KIEM_KE') return 'kiem_ke';
    return 'all';
  }); // 'all' | 'nhap' | 'xuat' | 'san_xuat' | 'kiem_ke' | 'mat' | 'debt'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openDefaultSlipType, setOpenDefaultSlipType] = useState(() => {
    if (isProductionMode || initialSlipType === 'SAN_XUAT') return 'SAN_XUAT';
    if (initialSlipType === 'XUAT') return 'XUAT';
    if (initialSlipType === 'KIEM_KE') return 'KIEM_KE';
    return 'NHAP';
  });

  useEffect(() => {
    if (isProductionMode || initialSlipType === 'SAN_XUAT') {
      setKindFilter('san_xuat');
      setOpenDefaultSlipType('SAN_XUAT');
    } else if (initialSlipType === 'NHAP') {
      setKindFilter('nhap');
      setOpenDefaultSlipType('NHAP');
    } else if (initialSlipType === 'XUAT') {
      setKindFilter('xuat');
      setOpenDefaultSlipType('XUAT');
    } else if (initialSlipType === 'KIEM_KE') {
      setKindFilter('kiem_ke');
      setOpenDefaultSlipType('KIEM_KE');
    } else if (initialSlipType === 'HISTORY') {
      setKindFilter('all');
      setOpenDefaultSlipType('NHAP');
    }
  }, [initialSlipType, isProductionMode]);

  const defaultWarehouseId = catalogs?.warehouses?.[0]?.id || 'KHO-100001';
  const defaultFirstProd = products[0] || null;
  const initialStockInDraft = useMemo(
    () => ({
      slipType: openDefaultSlipType,
      warehouseId: defaultWarehouseId,
      fromBranchId: defaultWarehouseId,
      toBranchId: '',
      exportReason: 'Xuất bán sỉ / đại lý',
      actualStockCount: defaultFirstProd ? String(defaultFirstProd.stock ?? 0) : '',
      drawerKindFilter: 'all',
      prodId: defaultFirstProd?.id || '',
      qty: '10',
      unitName: defaultFirstProd?.unit || 'Cái',
      unitCost: defaultFirstProd?.cost !== undefined ? String(defaultFirstProd.cost || '') : '',
      supplierId: '',
      supplier: '',
      invoiceCode: '',
      lotCode: '',
      stockDate: new Date().toISOString().slice(0, 10).split('-').reverse().join('/'),
      expiryDate: '',
      lotNote: '',
      serialBatchText: '',
      warrantyMonths: defaultFirstProd?.warrantyMonths ? String(defaultFirstProd.warrantyMonths) : '',
      payMode: 'cash',
      discount: '',
      importFee: '',
      paidAmount: '',
    }),
    [openDefaultSlipType, defaultWarehouseId, defaultFirstProd]
  );

  const stockInDraftScope = isProductionMode ? 'stock_production_create' : 'stock_in_create';
  const {
    value: stockInDraft,
    setValue: setStockInDraft,
    hasDraft: hasStockInDraft,
    clearDraft: clearStockInDraft,
  } = useFormDraft(
    getDraftStorageKey(stockInDraftScope, wsId || 'demo'),
    initialStockInDraft,
    { enabled: drawerOpen, debounceMs: 0 }
  );

  const slipType = stockInDraft.slipType || openDefaultSlipType;
  const warehouseId = stockInDraft.warehouseId || defaultWarehouseId;
  const fromBranchId = stockInDraft.fromBranchId || defaultWarehouseId;
  const toBranchId = stockInDraft.toBranchId || '';
  const exportReason = stockInDraft.exportReason || 'Xuất bán sỉ / đại lý';
  const actualStockCount = stockInDraft.actualStockCount ?? '';
  const drawerKindFilter = stockInDraft.drawerKindFilter || 'all';
  const prodId = stockInDraft.prodId || '';
  const qty = stockInDraft.qty ?? '10';
  const unitName = stockInDraft.unitName || 'Cái';
  const unitCost = stockInDraft.unitCost ?? '';
  const supplierId = stockInDraft.supplierId || '';
  const supplier = stockInDraft.supplier || '';
  const invoiceCode = stockInDraft.invoiceCode || '';
  const lotCode = stockInDraft.lotCode || '';
  const stockDate = stockInDraft.stockDate ?? '';
  const expiryDate = stockInDraft.expiryDate || '';
  const lotNote = stockInDraft.lotNote || '';
  const serialBatchText = stockInDraft.serialBatchText || '';
  const warrantyMonths = stockInDraft.warrantyMonths ?? '';
  const payMode = stockInDraft.payMode || 'cash';
  const discount = stockInDraft.discount ?? '';
  const importFee = stockInDraft.importFee ?? '';
  const paidAmount = stockInDraft.paidAmount ?? '';

  const updateStockInDraft = (patchOrFn) => {
    setStockInDraft((prev) =>
      typeof patchOrFn === 'function' ? patchOrFn(prev) : { ...prev, ...patchOrFn }
    );
  };

  const [showExtended, setShowExtended] = useState(false);
  const [drawerError, setDrawerError] = useState('');
  const [toolbarMenuOpen, setToolbarMenuOpen] = useState(false);
  const toolbarMenuRef = useRef(null);

  useEffect(() => {
    if (!toolbarMenuOpen) return undefined;
    const handleMouseDown = (e) => {
      if (toolbarMenuRef.current && !toolbarMenuRef.current.contains(e.target)) {
        setToolbarMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setToolbarMenuOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [toolbarMenuOpen]);
  const [printStockRecord, setPrintStockRecord] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [msg, setMsg] = useState('');
  const [msgTone, setMsgTone] = useState('ok');
  const msgTimerRef = useRef(null);

  const showBanner = (text, tone = 'ok', ms = 4000) => {
    setMsg(text);
    setMsgTone(tone);
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    msgTimerRef.current = setTimeout(() => setMsg(''), ms);
  };

  useEffect(() => {
    return () => {
      if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!openMenuId) return undefined;
    const handleMouseDown = (e) => {
      if (!e.target?.closest?.('[data-row-menu]')) {
        setOpenMenuId(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

  const resolvedSecurityConfig = useMemo(
    () => securityConfig || loadSecurityConfig(wsId, user?.email || ''),
    [securityConfig, wsId, user?.email]
  );

  const warehouseOptions = useMemo(() => {
    const activeWh = (Array.isArray(catalogs?.warehouses) ? catalogs.warehouses : []).filter(
      (w) => w && w.active !== false && w.status !== 'cancelled' && !w.deletedAt && !w.deletedAtMs
    );
    return activeWh.length ? activeWh : [{ id: 'KHO-100001', name: 'Kho chính cửa hàng' }];
  }, [catalogs]);

  const unitOptions = useMemo(() => {
    const base = Array.isArray(catalogs?.units) && catalogs.units.length
      ? catalogs.units
      : ['Cái', 'Hộp', 'Bó', 'kg', 'g', 'ml', 'Chai', 'Lon', 'Thùng'];
    return base;
  }, [catalogs]);

  const normalizedStockIns = useMemo(() => {
    return (stockIns || []).map((s) => {
      const uCost = Number(s.unitCost ?? s.cost ?? s.price ?? 0);
      const q = Number(s.qty) || 0;
      const tot = Number(s.totalAmount ?? s.total ?? uCost * Math.abs(q)) || 0;
      const d = s.date || s.dateStr || (s.timeStr ? String(s.timeStr).split(' ')[0] : '') || '-';
      const sType = s.slipType || (String(s.id || '').startsWith('TRF-') ? 'CHUYEN_KHO' : String(s.id || '').startsWith('MFG-') ? 'SAN_XUAT' : String(s.id || '').startsWith('EXP-') ? 'XUAT' : String(s.id || '').startsWith('CHK-') ? 'KIEM_KE' : 'NHAP');
      return {
        ...s,
        slipType: sType,
        unitCost: uCost,
        totalAmount: tot,
        date: d,
      };
    });
  }, [stockIns]);

  const drawerProducts = useMemo(() => {
    const activeProds = (products || []).filter(
      (p) => p && p.active !== false && p.status !== 'cancelled' && !p.deletedAt && !p.deletedAtMs
    );
    if (slipType === 'SAN_XUAT') {
      const withRecipe = activeProds.filter((p) => !p.isMaterial && !String(p.id || '').startsWith('MAT-') && Array.isArray(p.recipe) && p.recipe.length > 0);
      return withRecipe.length ? withRecipe : activeProds.filter((p) => !p.isMaterial && !String(p.id || '').startsWith('MAT-'));
    }
    if (drawerKindFilter === 'all') return activeProds;
    return activeProds.filter((p) => {
      const id = String(p.id || '').toUpperCase();
      const cat = String(p.category || '').toLowerCase();
      if (drawerKindFilter === 'mat') return id.startsWith('MAT-') || cat.includes('nguyên liệu');
      if (drawerKindFilter === 'sem') return id.startsWith('SEM-') || cat.includes('bán thành phẩm');
      return !id.startsWith('MAT-') && !id.startsWith('SEM-');
    });
  }, [products, drawerKindFilter, slipType]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return normalizedStockIns.filter((s) => {
      const pid = String(s.productId || '').toUpperCase();
      if (isProductionMode && s.slipType !== 'SAN_XUAT' && s.slipType !== 'CHUYEN_KHO') return false;
      if (!isProductionMode && s.slipType === 'SAN_XUAT' && kindFilter === 'all') return false;
      const isCancelled = s.status === 'cancelled' || s.active === false || Boolean(s.deletedAt || s.deletedAtMs);
      if (statusFilter === 'active' && isCancelled) return false;
      if (statusFilter === 'cancelled' && !isCancelled) return false;
      const matchKind =
        kindFilter === 'all'
          ? true
          : kindFilter === 'nhap'
          ? s.slipType === 'NHAP'
          : kindFilter === 'xuat'
          ? s.slipType === 'XUAT'
          : kindFilter === 'san_xuat'
          ? s.slipType === 'SAN_XUAT'
          : kindFilter === 'chuyen_kho'
          ? s.slipType === 'CHUYEN_KHO'
          : kindFilter === 'kiem_ke'
          ? s.slipType === 'KIEM_KE'
          : kindFilter === 'mat'
          ? pid.startsWith('MAT-')
          : (Number(s.debtAmount) > 0 || (s.debtAmount === undefined && s.payMode === 'debt'));
      const matchQ =
        !q ||
        (s.productName || '').toLowerCase().includes(q) ||
        (s.supplier || '').toLowerCase().includes(q) ||
        (s.invoiceCode || '').toLowerCase().includes(q) ||
        (s.id || '').toLowerCase().includes(q);
      return matchKind && matchQ;
    });
  }, [normalizedStockIns, query, kindFilter, statusFilter, isProductionMode]);

  const selectedDrawerProduct = useMemo(
    () => products.find((p) => p.id === prodId) || drawerProducts[0] || products[0],
    [products, drawerProducts, prodId]
  );

  const productionValidation = useMemo(() => {
    if (slipType !== 'SAN_XUAT') return { ok: true, maxQty: 0, shortages: [], reason: '' };
    return validateProductionOrder(selectedDrawerProduct, Number(qty) || 0, products);
  }, [slipType, selectedDrawerProduct, qty, products]);

  const resolvedToBranchId = useMemo(() => {
    if (toBranchId && warehouseOptions.some((w) => w.id === toBranchId)) return toBranchId;
    const alt = warehouseOptions.find((w) => w.id !== fromBranchId);
    return alt?.id || '';
  }, [toBranchId, fromBranchId, warehouseOptions]);

  const transferValidation = useMemo(() => {
    if (slipType !== 'CHUYEN_KHO') return { ok: true, srcAvail: 0, reason: '' };
    if (warehouseOptions.length < 2) {
      return {
        ok: false,
        srcAvail: 0,
        reason: 'Cần tối thiểu 2 chi nhánh / kho hàng (tạo thêm trong Cài đặt > Kho hàng) để điều chuyển.',
      };
    }
    if (!fromBranchId || !resolvedToBranchId || fromBranchId === resolvedToBranchId) {
      return { ok: false, srcAvail: 0, reason: 'Kho xuất và kho nhận phải khác nhau.' };
    }
    if (!selectedDrawerProduct) {
      return { ok: false, srcAvail: 0, reason: 'Vui lòng chọn sản phẩm cần điều chuyển.' };
    }
    const branchMap = resolveProductBranchStocks(selectedDrawerProduct, defaultWarehouseId);
    const srcAvail = Math.max(0, Number(branchMap[fromBranchId]) || 0);
    const reqQty = Math.max(0, Number(qty) || 0);
    if (reqQty <= 0) {
      return { ok: false, srcAvail, reason: 'Số lượng điều chuyển phải lớn hơn 0.' };
    }
    if (reqQty > srcAvail) {
      return {
        ok: false,
        srcAvail,
        reason: `Tồn kho tại nguồn (${srcAvail}) không đủ để chuyển ${reqQty}.`,
      };
    }
    return { ok: true, srcAvail, reason: '' };
  }, [slipType, warehouseOptions, fromBranchId, resolvedToBranchId, selectedDrawerProduct, defaultWarehouseId, qty]);

  const previewTotal = useMemo(() => {
    const q = Math.max(1, Number(qty) || 1);
    const c = Math.max(0, Number(unitCost !== '' ? unitCost : selectedDrawerProduct?.cost || 0));
    return q * c;
  }, [qty, unitCost, selectedDrawerProduct]);

  const stockInTotals = useMemo(() => {
    const q = Math.max(1, Number(qty) || 1);
    const c = Math.max(0, Number(unitCost !== '' ? unitCost : selectedDrawerProduct?.cost || 0));
    return computeStockInTotals({
      qty: q,
      unitCost: c,
      discount,
      importFee,
      paidAmount,
      payMode,
    });
  }, [qty, unitCost, selectedDrawerProduct, discount, importFee, paidAmount, payMode]);

  const stocktakePreview = useMemo(() => {
    const bookQty = Number(selectedDrawerProduct?.stock || 0);
    const actualQty = Math.max(0, Number(actualStockCount !== '' ? actualStockCount : bookQty));
    const diffQty = Number((actualQty - bookQty).toFixed(3));
    const unitCostVal = Number(selectedDrawerProduct?.cost) || 0;
    const diffValue = Math.round(diffQty * unitCostVal);
    return { bookQty, actualQty, diffQty, diffValue };
  }, [selectedDrawerProduct, actualStockCount]);

  const handleOpenDrawer = (defaultType = 'NHAP') => {
    setOpenDefaultSlipType(defaultType);
    setShowExtended(false);
    setDrawerError('');
    setDrawerOpen(true);
  };

  const handlePrintStockSlip = (s) => {
    setPrintStockRecord(s);
  };

  const handleConfirmCancelStockSlip = async () => {
    if (!cancelTarget || cancellingSlip) return;
    if (isDateLocked(cancelTarget.date, resolvedSecurityConfig)) {
      showBanner(
        `Kỳ dữ liệu trước ngày ${formatLockYmdToDmy(resolvedSecurityConfig.lockBeforeDate)} đã được khóa sổ kế toán.`,
        'err'
      );
      setCancelTarget(null);
      return;
    }
    const linkedCbIds = (cashbook || [])
      .filter((c) => c && c.refStockInId === cancelTarget.id)
      .map((c) => c.id);
    if (cancelTarget.debtEntryId) linkedCbIds.push(cancelTarget.debtEntryId);
    if (cancelTarget.paidTxnEntryId) linkedCbIds.push(cancelTarget.paidTxnEntryId);
    const uniqueCbIds = Array.from(new Set(linkedCbIds.filter(Boolean)));
    const curProd = products.find((p) => p.id === cancelTarget.productId);
    const reversedStock = curProd ? computeStockCancelReversal(cancelTarget, curProd.stock || 0) : undefined;
    const isInboundSlip = cancelTarget.slipType === 'NHAP' || cancelTarget.slipType === 'SAN_XUAT';
    const curLotCode = String(cancelTarget.lotCode || '').trim().toLowerCase();
    const curExpiryIso = normalizeExpiryIso(cancelTarget.expiryDate || '');
    let reversedLots = null;
    if (
      isInboundSlip &&
      curProd &&
      Array.isArray(curProd.lots) &&
      curProd.lots.length > 0 &&
      (curLotCode || curExpiryIso || cancelTarget.id)
    ) {
      let remainingReverse = Math.max(0, Math.abs(Number(cancelTarget.qty || 0) || 0));
      if (remainingReverse > 0) {
        reversedLots = curProd.lots.map((lot) => {
          if (!lot || remainingReverse <= 0) return lot;
          const matchesStockIn = Boolean(cancelTarget.id && lot.stockInId === cancelTarget.id);
          const matchesLotMeta =
            (curLotCode && String(lot.lotCode || '').trim().toLowerCase() === curLotCode && (!curExpiryIso || normalizeExpiryIso(lot.expiryDate) === curExpiryIso)) ||
            (!curLotCode && curExpiryIso && normalizeExpiryIso(lot.expiryDate) === curExpiryIso);
          if (!matchesStockIn && !matchesLotMeta) return lot;
          const curQty = Math.max(0, Number(lot.qty) || 0);
          const deductAmt = Math.min(curQty, remainingReverse);
          remainingReverse = Math.round((remainingReverse - deductAmt) * 10000) / 10000;
          const updatedQty = Math.max(0, Math.round((curQty - deductAmt) * 10000) / 10000);
          return {
            ...lot,
            qty: updatedQty,
            ...(updatedQty <= 0 && matchesStockIn ? { active: false } : {}),
            updatedAtMs: Date.now(),
          };
        });
      }
    }
    const curSerialCodes = Array.isArray(cancelTarget.serialCodes) ? cancelTarget.serialCodes : [];
    const reversedSerials =
      isInboundSlip && curProd && Array.isArray(curProd.serials) && curProd.serials.length > 0 && (curSerialCodes.length > 0 || cancelTarget.id)
        ? removeInStockSerials(curProd.serials, {
            stockInId: cancelTarget.id,
            codes: curSerialCodes,
          })
        : null;
    const cancelledSlipPayload = {
      ...cancelTarget,
      ...(reversedLots ? { reversedLots } : {}),
    };
    const applyLocalCancelPatch = () => {
      if (cancelTarget.slipType === 'CHUYEN_KHO' && curProd && cancelTarget.fromBranchId && cancelTarget.toBranchId) {
        const revQty = Math.max(0, Math.abs(Number(cancelTarget.qty || 0) || 0));
        const curMap = resolveProductBranchStocks(curProd, defaultWarehouseId);
        const nextMap = {
          ...curMap,
          [cancelTarget.fromBranchId]: Math.round(((Number(curMap[cancelTarget.fromBranchId]) || 0) + revQty) * 10000) / 10000,
          [cancelTarget.toBranchId]: Math.max(0, Math.round(((Number(curMap[cancelTarget.toBranchId]) || 0) - revQty) * 10000) / 10000),
        };
        onLocalCancelStockIn?.(cancelledSlipPayload, computeBranchStockTotal(nextMap), uniqueCbIds);
        onLocalProductPatch?.(curProd.id, {
          branchStocks: nextMap,
          stock: computeBranchStockTotal(nextMap),
        });
        return;
      }
      onLocalCancelStockIn?.(cancelledSlipPayload, reversedStock, uniqueCbIds);
      if (cancelTarget.slipType === 'SAN_XUAT' && Array.isArray(cancelTarget.recipeDeductions)) {
        cancelTarget.recipeDeductions.forEach((d) => {
          const mat = products.find((p) => p.id === d.materialId);
          if (!mat) return;
          const restored = Math.max(0, Math.round(((Number(mat.stock) || 0) + (Number(d.deductQty) || 0)) * 10000) / 10000);
          onLocalProductPatch?.(mat.id, { stock: restored });
        });
      }
      if (curProd && (reversedLots || reversedSerials || (curProd.branchStocks && (cancelTarget.warehouseId || cancelTarget.branchId)))) {
        const targetWhId = cancelTarget.warehouseId || cancelTarget.branchId || defaultWarehouseId;
        const patchObj = {
          ...(reversedStock !== undefined ? { stock: reversedStock } : {}),
          ...(reversedLots ? { lots: reversedLots } : {}),
          ...(reversedSerials ? { serials: reversedSerials } : {}),
        };
        if (curProd.branchStocks && targetWhId) {
          const curMap = resolveProductBranchStocks(curProd, defaultWarehouseId);
          const slipDelta = Number(cancelTarget.deltaQty ?? cancelTarget.qty ?? 0);
          const nextWhVal = Math.max(
            0,
            Math.round(((Number(curMap[targetWhId]) || 0) - (cancelTarget.slipType === 'XUAT' ? -Math.abs(slipDelta) : slipDelta)) * 10000) / 10000
          );
          const nextMap = { ...curMap, [targetWhId]: nextWhVal };
          patchObj.branchStocks = nextMap;
          patchObj.stock = computeBranchStockTotal(nextMap);
        }
        onLocalProductPatch?.(curProd.id, patchObj);
      }
    };

    setCancellingSlip(true);
    try {
      if (user?.uid && wsId && !isDemoMode) {
        const res = await cancelStockInTransaction({
          user,
          wsId,
          record: cancelTarget,
          linkedCashbookIds: uniqueCbIds,
        });
        if (res?.mode === 'not_found_fallback') {
          applyLocalCancelPatch();
        }
      } else {
        applyLocalCancelPatch();
      }
      showBanner(`Đã hủy phiếu ${cancelTarget.id} và hoàn ngược tồn kho.`, 'ok', 4000);
    } catch (err) {
      if (err?.message === 'STOCK_SLIP_NOT_FOUND') {
        applyLocalCancelPatch();
        showBanner(`Đã hủy phiếu ${cancelTarget.id} và hoàn ngược tồn kho.`, 'ok', 4000);
      } else if (err?.message === 'ALREADY_CANCELLED') {
        showBanner(`Phiếu ${cancelTarget.id} đã được hủy trước đó.`, 'err', 4000);
      } else {
        showBanner(`Lỗi hủy phiếu kho: ${translateAppError(err)}`, 'err', 4000);
      }
    } finally {
      setCancellingSlip(false);
      setCancelTarget(null);
    }
  };

  const handleSubmitStockIn = async (e) => {
    e.preventDefault();
    setDrawerError('');
    const target = selectedDrawerProduct;
    if (!target) return;
    const dateFormattedCheck = (stockDate || '').trim() || getTodayKey().split('-').reverse().join('/');
    if (isDateLocked(dateFormattedCheck, resolvedSecurityConfig)) {
      const lockMsg = `Kỳ dữ liệu trước ngày ${formatLockYmdToDmy(resolvedSecurityConfig.lockBeforeDate)} đã được khóa sổ kế toán.`;
      setDrawerError(lockMsg);
      setMsg(lockMsg);
      return;
    }
    const curStock = Number(target.stock || 0);
    if (slipType === 'CHUYEN_KHO') {
      if (!transferValidation.ok) {
        setDrawerError(transferValidation.reason || 'Thông tin điều chuyển kho chưa hợp lệ.');
        return;
      }
      const trfQty = Math.max(1, Number(qty) || 1);
      const fromWh = warehouseOptions.find((w) => w.id === fromBranchId);
      const toWh = warehouseOptions.find((w) => w.id === resolvedToBranchId);
      const costValTrf = Math.max(0, Number(unitCost !== '' ? unitCost : target.cost || 0));
      try {
        const res = await createBranchTransferTransaction({
          user,
          wsId,
          transferRecord: {
            note: lotNote.trim(),
            date: dateFormattedCheck,
            _productsById: { [target.id]: target },
          },
          items: [
            {
              productId: target.id,
              productName: target.displayName || target.name,
              unit: unitName,
              qty: trfQty,
              unitCost: costValTrf,
              _product: target,
            },
          ],
          fromBranchId,
          toBranchId: resolvedToBranchId,
          fromBranchName: fromWh?.name || fromBranchId,
          toBranchName: toWh?.name || resolvedToBranchId,
          defaultBranchId: defaultWarehouseId,
          isDemoMode: !(user?.uid && wsId && !isDemoMode),
        });
        if (!(user?.uid && wsId && !isDemoMode) || res?.mode === 'demo') {
          onLocalStockTransfer?.(res.record, res.updatedProducts);
        }
        clearStockInDraft();
        setShowExtended(false);
        setDrawerOpen(false);
        showBanner(
          `Đã điều chuyển ${trfQty} ${unitName} "${target.displayName || target.name}" từ ${fromWh?.name || fromBranchId} sang ${toWh?.name || resolvedToBranchId}.`,
          'ok',
          3500
        );
      } catch (err) {
        const errText = translateAppError(err, 'Lỗi điều chuyển kho chi nhánh.');
        setDrawerError(errText);
        showBanner(errText, 'err', 4000);
      }
      return;
    }
    const bomCost = Array.isArray(target.recipe) && target.recipe.length > 0 ? computeRecipeCost(target.recipe, products) : 0;
    const costVal = Math.max(0, slipType === 'SAN_XUAT' && bomCost > 0 ? bomCost : Number(unitCost !== '' ? unitCost : target.cost || 0));
    let deltaQty = 0;
    let displayQty = 0;
    let bookQty = curStock;
    let actualQty = curStock;
    let diffQty = 0;
    let diffValue = 0;
    if (slipType === 'NHAP' || slipType === 'SAN_XUAT') {
      displayQty = Math.max(1, Number(qty) || 1);
      deltaQty = displayQty;
    } else if (slipType === 'XUAT') {
      displayQty = Math.max(1, Number(qty) || 1);
      deltaQty = -displayQty;
    } else {
      bookQty = curStock;
      actualQty = Math.max(0, Number(actualStockCount !== '' ? actualStockCount : curStock));
      diffQty = Number((actualQty - bookQty).toFixed(3));
      diffValue = Math.round(diffQty * costVal);
      deltaQty = diffQty;
      displayQty = Math.abs(diffQty);
    }
    if (slipType === 'SAN_XUAT') {
      const check = validateProductionOrder(target, displayQty, products);
      if (!check.ok) {
        showBanner(check.reason || 'Nguyên vật liệu trong kho không đủ để sản xuất.', 'err');
        return;
      }
    }
    const nextStock = Math.max(0, curStock + deltaQty);
    const nhapTotals = slipType === 'NHAP'
      ? computeStockInTotals({
          qty: displayQty,
          unitCost: costVal,
          discount,
          importFee,
          paidAmount,
          payMode,
        })
      : null;
    const totalAmount = slipType === 'NHAP'
      ? nhapTotals.netPayable
      : slipType === 'KIEM_KE'
      ? Math.abs(diffValue)
      : displayQty * costVal;
    const prefix = slipType === 'SAN_XUAT' ? 'MFG' : slipType === 'XUAT' ? 'EXP' : slipType === 'KIEM_KE' ? 'CHK' : 'STK';
    const id = `${prefix}-${Date.now().toString().slice(-6)}`;
    const whObj = warehouseOptions.find((w) => w.id === warehouseId) || warehouseOptions[0];
    const dateFormatted = (stockDate || '').trim() || getTodayKey().split('-').reverse().join('/');
    const matchedSup =
      (supplierId && supplierPartners.find((p) => p.id === supplierId)) ||
      supplierPartners.find((p) => supplier.trim() && String(p.name || '').toLowerCase() === supplier.trim().toLowerCase());
    const resolvedSupplierId = slipType === 'NHAP' ? (matchedSup?.id || supplierId || '') : '';
    const isLotSlip = slipType === 'NHAP' || slipType === 'SAN_XUAT';
    const normExpiry = isLotSlip ? normalizeExpiryIso(expiryDate) : '';
    const resolvedLotCode = isLotSlip
      ? ((lotCode || '').trim() || (normExpiry ? `LOT-${normExpiry.replace(/-/g, '')}` : ''))
      : '';
    const parsedSerialCodes = isLotSlip ? parseSerialBatchInput(serialBatchText) : [];
    const parsedWarrantyMonths = isLotSlip
      ? Math.max(0, Math.floor(Number(warrantyMonths || target.warrantyMonths) || 0))
      : 0;
    const record = {
      id,
      isDemo: false,
      active: true,
      slipType,
      warehouseId: whObj?.id || 'KHO-100001',
      branchId: whObj?.id || 'KHO-100001',
      warehouseName: whObj?.name || 'Kho chính cửa hàng',
      productId: target.id,
      productName: target.displayName || target.name,
      unit: unitName,
      qty: slipType === 'KIEM_KE' ? deltaQty : displayQty,
      deltaQty,
      unitCost: costVal,
      totalAmount,
      ...(slipType === 'NHAP'
        ? {
            grossAmount: nhapTotals.grossAmount,
            discount: nhapTotals.discount,
            importFee: nhapTotals.importFee,
            netPayable: nhapTotals.netPayable,
            paidAmount: nhapTotals.paidAmount,
            debtAmount: nhapTotals.debtAmount,
          }
        : {}),
      ...(slipType === 'KIEM_KE'
        ? {
            bookQty,
            actualQty,
            diffQty,
            diffValue,
          }
        : {}),
      supplierId: resolvedSupplierId,
      supplier: slipType === 'NHAP' ? (supplier.trim() || 'Nhà cung cấp lẻ') : slipType === 'SAN_XUAT' ? `Sản xuất từ ${(target.recipe || []).length} NL` : slipType === 'XUAT' ? exportReason : 'Kiểm kê thực tế',
      invoiceCode: invoiceCode.trim(),
      lotCode: resolvedLotCode,
      expiryDate: normExpiry,
      ...(parsedSerialCodes.length > 0 ? { serialCodes: parsedSerialCodes, warrantyMonths: parsedWarrantyMonths } : {}),
      note: lotNote.trim(),
      payMode: slipType === 'NHAP' ? payMode : 'internal',
      staffId: user?.uid || '',
      date: dateFormatted,
      timeStr: new Date().toLocaleString('vi-VN'),
    };

    const recipeDeductions =
      slipType === 'SAN_XUAT' && Array.isArray(target.recipe) && target.recipe.length > 0
        ? target.recipe.map((r) => ({ materialId: r.materialId, deductQty: (Number(r.qty) || 0) * displayQty }))
        : [];
    record.targetBranchId = whObj?.id || defaultWarehouseId;
    record.defaultBranchId = defaultWarehouseId;
    if (recipeDeductions.length > 0) {
      record.recipeDeductions = recipeDeductions;
    }

    let supEntry = null;
    let txnEntry = null;
    if (slipType === 'NHAP' && nhapTotals) {
      const actualPaid = nhapTotals.paidAmount;
      const debtAmount = nhapTotals.debtAmount;
      const suffix = Date.now().toString().slice(-6);
      if (debtAmount > 0) {
        supEntry = {
          id: `SUP-${suffix}`,
          isDemo: false,
          type: 'debt',
          debtType: 'supplier',
          paymentMethod: payMode,
          partnerId: resolvedSupplierId,
          refStockInId: id,
          branchId: whObj?.id || 'KHO-100001',
          title: `Nhập ${displayQty} ${unitName} ${target.displayName || target.name} (Còn nợ NCC)`,
          partner: record.supplier,
          amount: debtAmount,
          date: dateFormatted,
        };
      }
      if (actualPaid > 0) {
        txnEntry = {
          id: `TXN-${suffix}`,
          isDemo: false,
          type: 'out',
          expenseGroup: 'Nhập hàng',
          categoryId: 'CAT-NHAP-HANG',
          paymentMethod: payMode,
          partnerId: resolvedSupplierId,
          refStockInId: id,
          branchId: whObj?.id || 'KHO-100001',
          title: `Thanh toán nhập ${displayQty} ${unitName} ${target.displayName || target.name}`,
          partner: record.supplier,
          amount: actualPaid,
          date: dateFormatted,
        };
      }
    }

    if (user?.uid && wsId && !isDemoMode) {
      try {
        await createStockInTransaction({
          user,
          wsId,
          record,
          target,
          deltaQty,
          costVal,
          recipeDeductions,
          debtEntry: supEntry,
          paidTxnEntry: txnEntry,
        });
      } catch (err) {
        showBanner(`Lỗi lưu phiếu kho: ${translateAppError(err)}`, 'err');
        return;
      }
    } else {
      if (typeof onLocalStockIn === 'function') {
        onLocalStockIn(record, target, deltaQty, (slipType === 'NHAP' || slipType === 'SAN_XUAT') ? costVal : undefined);
      }
      const targetWhId = whObj?.id || defaultWarehouseId;
      if (target.branchStocks || slipType === 'SAN_XUAT') {
        const curBranchMap = resolveProductBranchStocks(target, defaultWarehouseId);
        const nextWhQty = Math.max(0, Math.round(((Number(curBranchMap[targetWhId]) || 0) + deltaQty) * 10000) / 10000);
        const nextBranchMap = { ...curBranchMap, [targetWhId]: nextWhQty };
        onLocalProductPatch?.(target.id, {
          branchStocks: nextBranchMap,
          stock: computeBranchStockTotal(nextBranchMap),
        });
      }
      if (isLotSlip && (resolvedLotCode || normExpiry)) {
        const nextLots = addOrMergeLot(target.lots, {
          lotCode: resolvedLotCode,
          expiryDate: normExpiry,
          qty: displayQty,
          cost: costVal,
          stockInId: id,
        });
        onLocalProductPatch?.(target.id, { trackExpiry: true, lots: nextLots });
      }
      if (isLotSlip && parsedSerialCodes.length > 0) {
        const nextSerials = addSerialsToProduct(target.serials, parsedSerialCodes, {
          warrantyMonths: parsedWarrantyMonths,
          stockInId: id,
        });
        onLocalProductPatch?.(target.id, {
          trackSerial: true,
          ...(parsedWarrantyMonths > 0 ? { warrantyMonths: parsedWarrantyMonths } : {}),
          serials: nextSerials,
        });
      }
      if (recipeDeductions.length > 0) {
        recipeDeductions.forEach((r) => {
          const mat = products.find((p) => p.id === r.materialId);
          if (!mat) return;
          const nextMatStock = Math.max(0, Number(mat.stock || 0) - r.deductQty);
          const matBranchPatch = {};
          if (mat.branchStocks && targetWhId) {
            const matMap = resolveProductBranchStocks(mat, defaultWarehouseId);
            const nextMatWh = Math.max(0, Math.round(((Number(matMap[targetWhId]) || 0) - r.deductQty) * 10000) / 10000);
            matBranchPatch.branchStocks = { ...matMap, [targetWhId]: nextMatWh };
          }
          onLocalProductPatch?.(mat.id, { stock: nextMatStock, ...matBranchPatch });
        });
      }
      if (supEntry) onLocalCashbookAdd?.(supEntry);
      if (txnEntry) onLocalCashbookAdd?.(txnEntry);
    }

    clearStockInDraft();
    setShowExtended(false);
    setDrawerOpen(false);
    showBanner(
      slipType === 'SAN_XUAT'
        ? `Đã hoàn thành lệnh sản xuất +${displayQty} ${unitName} "${record.productName}" (đã trừ ${recipeDeductions.length} NVL).`
        : slipType === 'NHAP'
        ? `Đã nhập +${displayQty} ${unitName} "${record.productName}" vào kho.`
        : slipType === 'XUAT'
        ? `Đã xuất -${displayQty} ${unitName} "${record.productName}" khỏi kho.`
        : `Đã kiểm kê "${record.productName}": tồn mới ${nextStock} ${unitName}.`,
      'ok',
      3000
    );
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {msg && (
        <div
          className={`text-white text-xs font-medium px-4 py-2 text-center shrink-0 ${
            msgTone === 'err' ? 'bg-rose-600' : 'bg-[var(--fdl-primary)]'
          }`}
        >
          {msg}
        </div>
      )}

      {/* Unified Sticky Toolbar */}
      <header data-tour="stock-toolbar" className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap lg:flex-nowrap">
        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap lg:flex-nowrap">
          <div className="relative w-44 xl:w-56 min-w-0 shrink">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã phiếu, sản phẩm, NCC..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <FilterDropdown
            label={isProductionMode ? 'Loại lệnh' : 'Loại phiếu'}
            value={kindFilter}
            onChange={setKindFilter}
            options={
              isProductionMode
                ? [
                    { value: 'all', label: 'Tất cả (SX & Chia CN)' },
                    { value: 'san_xuat', label: 'Lệnh Sản xuất (MFG-)' },
                    { value: 'chuyen_kho', label: 'Điều chuyển CN (TRF-)' },
                  ]
                : [
                    { value: 'all', label: 'Tất cả' },
                    { value: 'nhap', label: 'Phiếu Nhập' },
                    { value: 'xuat', label: 'Phiếu Xuất' },
                    { value: 'chuyen_kho', label: 'Điều chuyển CN' },
                    { value: 'kiem_ke', label: 'Kiểm kê' },
                    { value: 'mat', label: 'Nguyên liệu' },
                    { value: 'debt', label: 'Ghi nợ NCC' },
                  ]
            }
          />
          <FilterDropdown
            label="Trạng thái"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'active', label: 'Đang hoạt động' },
              { value: 'cancelled', label: 'Đã hủy' },
              { value: 'all', label: 'Tất cả' },
            ]}
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenTour && (
            <button
              type="button"
              onClick={() =>
                onOpenTour(
                  isProductionMode
                    ? 'production'
                    : kindFilter === 'xuat'
                    ? 'stock_out'
                    : kindFilter === 'kiem_ke'
                    ? 'stock_audit'
                    : 'stock_in'
                )
              }
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          {isProductionMode ? (
            <>
              <button
                type="button"
                onClick={() => handleOpenDrawer('CHUYEN_KHO')}
                className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                Điều chuyển CN
              </button>
              {onGoMaterials && (
                <>
                  <button
                    type="button"
                    onClick={onGoMaterials}
                    className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap shrink-0"
                  >
                    Kho Nguyên liệu
                  </button>
                  <div ref={toolbarMenuRef} className="relative 2xl:hidden">
                    <button
                      type="button"
                      onClick={() => setToolbarMenuOpen((v) => !v)}
                      aria-expanded={toolbarMenuOpen}
                      className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Thao tác</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                    </button>
                    {toolbarMenuOpen && (
                      <div className="absolute right-0 mt-1.5 w-48 rounded-lg border border-slate-200 bg-white shadow-lg py-1 z-40 animate-popover-in">
                        <button
                          type="button"
                          onClick={() => {
                            setToolbarMenuOpen(false);
                            handleOpenDrawer('CHUYEN_KHO');
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                        >
                          Điều chuyển CN (TRF-)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setToolbarMenuOpen(false);
                            onGoMaterials();
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                        >
                          Kho Nguyên liệu
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
              {!onGoMaterials && (
                <button
                  type="button"
                  onClick={() => handleOpenDrawer('CHUYEN_KHO')}
                  className="2xl:hidden h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  Chuyển CN
                </button>
              )}
              <button
                type="button"
                onClick={() => handleOpenDrawer('SAN_XUAT')}
                title="Lập Lệnh Sản xuất"
                aria-label="Lập Lệnh Sản xuất"
                className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleOpenDrawer('CHUYEN_KHO')}
                className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                Điều chuyển CN
              </button>
              <button
                type="button"
                onClick={() => handleOpenDrawer(kindFilter === 'xuat' ? 'NHAP' : 'XUAT')}
                className="hidden 2xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                {kindFilter === 'xuat' ? 'Nhập / Kiểm kho' : 'Xuất / Kiểm kho'}
              </button>
              <div ref={toolbarMenuRef} className="relative 2xl:hidden">
                <button
                  type="button"
                  onClick={() => setToolbarMenuOpen((v) => !v)}
                  aria-expanded={toolbarMenuOpen}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Thao tác</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                </button>
                {toolbarMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-48 rounded-lg border border-slate-200 bg-white shadow-lg py-1 z-40 animate-popover-in">
                    <button
                      type="button"
                      onClick={() => {
                        setToolbarMenuOpen(false);
                        handleOpenDrawer('CHUYEN_KHO');
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      Điều chuyển CN (TRF-)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setToolbarMenuOpen(false);
                        handleOpenDrawer(kindFilter === 'xuat' ? 'NHAP' : 'XUAT');
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      {kindFilter === 'xuat' ? 'Nhập / Kiểm kho' : 'Xuất / Kiểm kho'}
                    </button>
                    {kindFilter !== 'kiem_ke' && (
                      <button
                        type="button"
                        onClick={() => {
                          setToolbarMenuOpen(false);
                          handleOpenDrawer('KIEM_KE');
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        Lập Phiếu Kiểm kê
                      </button>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  handleOpenDrawer(
                    kindFilter === 'xuat'
                      ? 'XUAT'
                      : kindFilter === 'kiem_ke'
                      ? 'KIEM_KE'
                      : 'NHAP'
                  )
                }
                title={
                  kindFilter === 'xuat'
                    ? 'Tạo Phiếu Xuất'
                    : kindFilter === 'kiem_ke'
                    ? 'Lập Phiếu Kiểm kê'
                    : 'Tạo Phiếu Nhập'
                }
                aria-label={
                  kindFilter === 'xuat'
                    ? 'Tạo Phiếu Xuất'
                    : kindFilter === 'kiem_ke'
                    ? 'Lập Phiếu Kiểm kê'
                    : 'Tạo Phiếu Nhập'
                }
                className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* KPI Strip */}
      {(() => {
        const kpiSlips = statusFilter === 'cancelled'
          ? filtered
          : filtered.filter((r) => r.status !== 'cancelled' && r.active !== false && !r.deletedAt && !r.deletedAtMs);
        return (
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Tổng phiếu nhập</p>
          <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">{kpiSlips.length} phiếu</p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Tổng giá trị nhập</p>
          <p className="text-base font-bold font-heading text-[var(--fdl-primary-text)] tabular-nums mt-0.5">
            {formatVnd(kpiSlips.reduce((s, r) => s + (Number(r.totalAmount) || 0), 0))}
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Đã thanh toán NCC</p>
          <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">
            {formatVnd(
              kpiSlips.reduce((sum, s) => {
                const paid =
                  s.paidAmount !== undefined && s.paidAmount !== null
                    ? Number(s.paidAmount) || 0
                    : s.payMode === 'debt'
                    ? 0
                    : Number(s.totalAmount) || 0;
                return sum + paid;
              }, 0)
            )}
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Công nợ NCC</p>
          <p className="text-base font-bold font-heading text-amber-600 tabular-nums mt-0.5">
            {formatVnd(
              kpiSlips.reduce((sum, s) => {
                const debt =
                  s.debtAmount !== undefined && s.debtAmount !== null
                    ? Number(s.debtAmount) || 0
                    : s.payMode === 'debt'
                    ? Number(s.totalAmount) || 0
                    : 0;
                return sum + debt;
              }, 0)
            )}
          </p>
        </div>
      </div>
        );
      })()}

      {/* Full-Bleed Table (Desktop) + Flat Mobile List View (< md) */}
      <div data-tour="stock-list" className="flex-1 min-h-0 overflow-auto">
        <MobileListView
          isEmpty={filtered.length === 0}
          emptyText="Chưa có phiếu kho nào phù hợp bộ lọc."
        >
          {filtered.map((s) => {
            const slipLabel =
              s.slipType === 'CHUYEN_KHO'
                ? 'Điều chuyển CN'
                : s.slipType === 'SAN_XUAT'
                ? 'Sản xuất mẻ'
                : s.slipType === 'XUAT'
                ? 'Xuất kho'
                : s.slipType === 'KIEM_KE'
                ? 'Kiểm kê'
                : 'Nhập kho';
            const cancelled = s.status === 'cancelled';
            return (
              <MobileListRow
                key={s.id}
                dimmed={cancelled}
                onClick={() => handlePrintStockSlip(s)}
                title={`${s.id} • ${s.productName || s.title || slipLabel}`}
                rightTop={formatVnd(s.totalAmount || s.totalCost || s.total || 0)}
                subtitle={`${s.date || ''} • ${s.slipType === 'CHUYEN_KHO' ? `${s.fromBranchName || s.fromBranchId} sang ${s.toBranchName || s.toBranchId}` : (s.supplier || s.reason || slipLabel)}`}
                rightBottom={
                  cancelled
                    ? 'Đã hủy'
                    : s.slipType === 'CHUYEN_KHO'
                    ? `${Math.abs(Number(s.qty) || 0)} ${s.unit || ''}`
                    : `${s.slipType === 'XUAT' ? `-${Math.abs(s.qty)}` : `+${s.qty ?? 0}`} ${s.unit || ''}`
                }
              />
            );
          })}
        </MobileListView>
        <table className="hidden md:table w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 whitespace-nowrap">Loại / Mã phiếu</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 whitespace-nowrap">Ngày</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 whitespace-nowrap">Mặt hàng / Kho</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 whitespace-nowrap">NCC / Lý do</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right whitespace-nowrap">Biến động SL</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right whitespace-nowrap">Đơn giá</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right whitespace-nowrap">Thành tiền</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((s) => {
              const isCancelled = s.status === 'cancelled' || s.active === false || Boolean(s.deletedAt || s.deletedAtMs);
              const expiryDmy = formatExpiryDmy(s.expiryDate) || s.expiryDate || '';
              const menuOpen = openMenuId === s.id;
              return (
              <tr
                key={s.id}
                onClick={() => handlePrintStockSlip(s)}
                className={`group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${isCancelled ? 'opacity-65' : ''}`}
              >
                <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${isCancelled ? 'bg-rose-500' : s.slipType === 'CHUYEN_KHO' ? 'bg-sky-500' : s.slipType === 'XUAT' ? 'bg-amber-500' : s.slipType === 'KIEM_KE' ? 'bg-indigo-500' : 'bg-[var(--fdl-primary)]'}`} />
                    <span>{s.id}</span>
                    {isCancelled && (
                      <span className="font-sans text-[11px] font-semibold text-rose-600 ml-1">Đã hủy</span>
                    )}
                  </div>
                  <div className="text-[11px] font-sans font-light text-slate-900">
                    {s.slipType === 'CHUYEN_KHO'
                      ? 'Điều chuyển chi nhánh'
                      : s.slipType === 'SAN_XUAT'
                      ? 'Lệnh sản xuất mẻ'
                      : s.slipType === 'XUAT'
                      ? 'Phiếu xuất kho'
                      : s.slipType === 'KIEM_KE'
                      ? 'Kiểm kê kho'
                      : 'Phiếu nhập kho'}
                    {s.invoiceCode ? ` • HĐ: ${s.invoiceCode}` : ''}
                  </div>
                </td>
                <td className="px-4 py-3.5 font-mono text-xs font-light text-slate-900 whitespace-nowrap">
                  <div>{s.date}</div>
                  {s.lotCode && <div className="text-[11px] text-slate-700">Lô: {s.lotCode}</div>}
                  {expiryDmy && <div className="text-[11px] text-amber-600">HSD: {expiryDmy}</div>}
                </td>
                <td className="px-4 py-3.5 text-xs">
                  <div className="font-semibold text-slate-900">{s.productName}</div>
                  <div className="text-[11px] font-light text-slate-900 mt-0.5 inline-flex items-center gap-1 flex-wrap">
                    {s.slipType === 'CHUYEN_KHO' ? (
                      <>
                        <span>{s.fromBranchName || s.fromBranchId}</span>
                        <ArrowRight className="w-3 h-3 text-slate-400 inline shrink-0" />
                        <span>{s.toBranchName || s.toBranchId}</span>
                      </>
                    ) : (
                      <span>{s.warehouseName || 'Kho chính'}</span>
                    )}
                    {s.note ? <span>• {s.note}</span> : null}
                  </div>
                </td>
                <td className="px-4 py-3.5 text-xs text-slate-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{s.supplier}</span>
                  </span>
                </td>
                <td className={`px-4 py-3.5 text-xs font-bold text-right tabular-nums whitespace-nowrap ${s.slipType === 'CHUYEN_KHO' ? 'text-sky-700' : s.slipType === 'XUAT' ? 'text-amber-700' : s.slipType === 'KIEM_KE' ? 'text-indigo-700' : 'text-[var(--fdl-primary-text)]'}`}>
                  {s.slipType === 'KIEM_KE' ? (
                    <div>
                      <div>
                        SL lệch: {(s.diffQty ?? s.qty) > 0 ? '+' : ''}
                        {s.diffQty ?? s.qty}
                        {s.unit ? ` ${s.unit}` : ''}
                      </div>
                      {s.bookQty !== undefined && s.actualQty !== undefined && (
                        <div className="text-[11px] font-normal text-slate-500">
                          Tồn máy: {s.bookQty} • Thực tế: {s.actualQty}
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      {s.slipType === 'CHUYEN_KHO'
                        ? `${Math.abs(s.qty)}`
                        : s.slipType === 'XUAT'
                        ? `-${Math.abs(s.qty)}`
                        : `+${s.qty}`}
                      {s.unit ? ` ${s.unit}` : ''}
                    </>
                  )}
                </td>
                <td className="px-4 py-3.5 text-xs text-right tabular-nums whitespace-nowrap">{formatVnd(s.unitCost)}</td>
                <td className="px-4 py-3.5 text-xs font-bold text-slate-900 text-right tabular-nums whitespace-nowrap">
                  {s.slipType === 'KIEM_KE' && s.diffValue !== undefined ? (
                    <div>
                      <div className={s.diffValue < 0 ? 'text-rose-600' : s.diffValue > 0 ? 'text-[var(--fdl-primary-text)]' : 'text-slate-700'}>
                        {s.diffValue > 0 ? `+${formatVnd(s.diffValue)}` : formatVnd(s.diffValue)}
                      </div>
                      <div className="text-[11px] font-normal text-slate-500">Giá trị lệch</div>
                    </div>
                  ) : (
                    <>
                      <div>{formatVnd(s.totalAmount)}</div>
                      {(Number(s.debtAmount) > 0 || (s.debtAmount === undefined && s.payMode === 'debt')) && (
                        <div className="text-[11px] font-semibold text-amber-600">
                          Còn nợ: {formatVnd(s.debtAmount ?? s.totalAmount)}
                        </div>
                      )}
                    </>
                  )}
                </td>
                <td data-row-menu className="px-4 py-3.5 text-right whitespace-nowrap relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    aria-label={`Thao tác ${s.id}`}
                    onClick={() => setOpenMenuId(menuOpen ? null : s.id)}
                    className="p-1.5 rounded-lg text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-800 hover:bg-slate-100 transition"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {menuOpen && (
                    <div className="absolute right-4 top-10 z-40 w-44 rounded-xl border border-slate-200 bg-white shadow-xl p-1 space-y-0.5 text-left animate-popover-in">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          handlePrintStockSlip(s);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Xem / In phiếu</span>
                      </button>
                      {!isCancelled && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setCancelTarget(s);
                          }}
                          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Hủy phiếu</span>
                        </button>
                      )}
                    </div>
                  )}
                </td>
              </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                  Chưa có phiếu kho nào. Bấm "+ Tạo Phiếu Nhập" hoặc "+ Phiếu Xuất / Kiểm kê" để ghi nhận biến động tồn kho.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={
          slipType === 'CHUYEN_KHO'
            ? 'Lập Phiếu Điều Chuyển Chi Nhánh'
            : slipType === 'SAN_XUAT'
            ? 'Lập Lệnh Sản Xuất Theo Mẻ'
            : slipType === 'XUAT'
            ? 'Lập Phiếu Xuất Kho'
            : slipType === 'KIEM_KE'
            ? 'Lập Phiếu Kiểm Kê Kho'
            : 'Lập Phiếu Nhập Kho'
        }
        onSubmit={handleSubmitStockIn}
        footer={
          <>
            <button type="button" onClick={() => setDrawerOpen(false)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold">
              Hủy
            </button>
            <button
              type="submit"
              disabled={(slipType === 'SAN_XUAT' && !productionValidation.ok) || (slipType === 'CHUYEN_KHO' && !transferValidation.ok)}
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold"
            >
              {slipType === 'CHUYEN_KHO'
                ? 'Xác nhận Điều chuyển'
                : slipType === 'SAN_XUAT'
                ? 'Xác nhận Sản xuất'
                : slipType === 'XUAT'
                ? 'Lưu & Trừ Tồn Kho'
                : slipType === 'KIEM_KE'
                ? 'Lưu & Khớp Tồn Kho'
                : 'Lưu & Cộng Tồn Kho'}
            </button>
          </>
        }
      >
              {hasStockInDraft && (
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-900">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                    <span>Đã lưu nháp</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clearStockInDraft();
                      setDrawerError('');
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:underline"
                  >
                    Xóa nháp
                  </button>
                </div>
              )}
              {drawerError && (
                <div className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-700">
                  {drawerError}
                </div>
              )}
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-0.5 rounded-lg bg-slate-100 p-0.5">
                {[
                  { id: 'NHAP', label: 'Nhập kho' },
                  { id: 'XUAT', label: 'Xuất kho' },
                  { id: 'SAN_XUAT', label: 'Sản xuất' },
                  { id: 'CHUYEN_KHO', label: 'Chuyển CN' },
                  { id: 'KIEM_KE', label: 'Kiểm kê' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setDrawerError('');
                      updateStockInDraft({ slipType: t.id });
                    }}
                    className={`h-8 rounded-md text-xs font-semibold transition ${
                      slipType === t.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {slipType === 'CHUYEN_KHO' ? (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Từ chi nhánh / kho *</label>
                      <SaaSSelect
                        value={fromBranchId}
                        size="md"
                        onChange={(v) => {
                          setDrawerError('');
                          const nextTo = v === resolvedToBranchId ? (warehouseOptions.find((w) => w.id !== v)?.id || '') : resolvedToBranchId;
                          updateStockInDraft({ fromBranchId: v, toBranchId: nextTo });
                        }}
                        options={warehouseOptions.map((w) => ({ value: w.id, label: `${w.name} (${w.id})` }))}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Đến chi nhánh / kho *</label>
                      <SaaSSelect
                        value={resolvedToBranchId}
                        size="md"
                        onChange={(v) => {
                          setDrawerError('');
                          updateStockInDraft({ toBranchId: v });
                        }}
                        options={warehouseOptions.map((w) => ({ value: w.id, label: `${w.name} (${w.id})` }))}
                      />
                    </div>
                  </div>
                  {selectedDrawerProduct && (
                    <div className="flex items-center justify-between text-[11px] text-slate-700 border-b border-slate-100 pb-2">
                      <span>Tồn khả dụng tại kho nguồn:</span>
                      <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">
                        {transferValidation.srcAvail} {unitName}
                      </span>
                    </div>
                  )}
                  {!transferValidation.ok && (
                    <div className="border-l-2 border-rose-600 pl-3 py-1 text-[11px] font-semibold text-rose-600">
                      {transferValidation.reason}
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kho hàng / Chi nhánh</label>
                  <SaaSSelect
                    value={warehouseId}
                    size="md"
                    onChange={(v) => updateStockInDraft({ warehouseId: v })}
                    options={warehouseOptions.map((w) => ({ value: w.id, label: `${w.name} (${w.id})` }))}
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Loại hàng</label>
                <div className="grid grid-cols-4 gap-0.5 rounded-lg bg-slate-100 p-0.5">
                  {[
                    { id: 'all', label: 'Tất cả' },
                    { id: 'mat', label: 'Nguyên liệu' },
                    { id: 'sem', label: 'Bán TP' },
                    { id: 'prd', label: 'Thành phẩm' },
                  ].map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => updateStockInDraft({ drawerKindFilter: k.id })}
                      className={`h-8 rounded-md text-[11px] font-semibold transition ${
                        drawerKindFilter === k.id
                          ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mặt hàng / Nguyên liệu *</label>
                <SaaSSelect
                  value={selectedDrawerProduct?.id || prodId}
                  size="md"
                  onChange={(id) => {
                    const found = products.find((p) => p.id === id);
                    updateStockInDraft((prev) => ({
                      ...prev,
                      prodId: id,
                      ...(found?.cost !== undefined ? { unitCost: String(found.cost || '') } : {}),
                      ...(found?.unit ? { unitName: found.unit } : {}),
                      ...(found ? { actualStockCount: String(found.stock ?? 0) } : {}),
                    }));
                  }}
                  options={drawerProducts.map((p) => ({
                    value: p.id,
                    label: `[${p.id}] ${p.displayName || p.name} • Tồn: ${p.stock ?? 0}`,
                  }))}
                />
              </div>

              {slipType === 'KIEM_KE' ? (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tồn thực tế đếm được *</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={actualStockCount}
                      onChange={(e) => updateStockInDraft({ actualStockCount: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-bold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100">
                    <div>
                      <div className="text-[11px] font-light text-slate-900">Tồn máy</div>
                      <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                        {stocktakePreview.bookQty} {unitName}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-light text-slate-900">Tồn thực tế</div>
                      <div className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                        {stocktakePreview.actualQty} {unitName}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-light text-slate-900">SL lệch</div>
                      <div
                        className={`text-sm font-bold tabular-nums mt-0.5 ${
                          stocktakePreview.diffQty < 0
                            ? 'text-rose-600'
                            : stocktakePreview.diffQty > 0
                            ? 'text-[var(--fdl-primary-text)]'
                            : 'text-slate-700'
                        }`}
                      >
                        {stocktakePreview.diffQty > 0 ? `+${stocktakePreview.diffQty}` : stocktakePreview.diffQty} {unitName}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-light text-slate-900">Giá trị lệch (VNĐ)</div>
                      <div
                        className={`text-sm font-bold tabular-nums mt-0.5 ${
                          stocktakePreview.diffValue < 0
                            ? 'text-rose-600'
                            : stocktakePreview.diffValue > 0
                            ? 'text-[var(--fdl-primary-text)]'
                            : 'text-slate-700'
                        }`}
                      >
                        {stocktakePreview.diffValue > 0
                          ? `+${formatVnd(stocktakePreview.diffValue)}`
                          : formatVnd(stocktakePreview.diffValue)}
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Số lượng *</label>
                    <input
                      type="number"
                      min="1"
                      required
                      value={qty}
                      onChange={(e) => updateStockInDraft({ qty: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Đơn vị tính</label>
                    <SaaSSelect
                      value={unitName}
                      size="md"
                      onChange={(v) => updateStockInDraft({ unitName: v })}
                      options={[
                        ...(!unitOptions.includes(unitName) && unitName ? [{ value: unitName, label: unitName }] : []),
                        ...unitOptions.map((u) => ({ value: u, label: u })),
                      ]}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Giá vốn / ĐV</label>
                    <input
                      type="number"
                      min="0"
                      value={unitCost}
                      onChange={(e) => updateStockInDraft({ unitCost: e.target.value })}
                      placeholder="0"
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </div>
              )}

              {(slipType === 'NHAP' || slipType === 'SAN_XUAT') && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Số lô</label>
                      <input
                        type="text"
                        value={lotCode}
                        onChange={(e) => updateStockInDraft({ lotCode: e.target.value })}
                        placeholder="Tự sinh nếu có HSD"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Hạn sử dụng (dd/mm/yyyy)</label>
                      <input
                        type="text"
                        value={expiryDate}
                        onChange={(e) => updateStockInDraft({ expiryDate: e.target.value })}
                        onBlur={() => {
                          const norm = normalizeExpiryIso(expiryDate);
                          if (norm) updateStockInDraft({ expiryDate: formatExpiryDmy(norm) });
                        }}
                        placeholder="dd/mm/yyyy"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-8">
                        <label className="block font-semibold text-slate-700 mb-1">
                          IMEI / Serial nhập lô (dấu phẩy hoặc xuống dòng)
                        </label>
                      </div>
                      <div className="col-span-4">
                        <label className="block font-semibold text-slate-700 mb-1">Bảo hành (tháng)</label>
                        <input
                          type="number"
                          min="0"
                          max="120"
                          value={warrantyMonths}
                          onChange={(e) => updateStockInDraft({ warrantyMonths: e.target.value })}
                          placeholder={selectedDrawerProduct?.warrantyMonths ? String(selectedDrawerProduct.warrantyMonths) : '12'}
                          className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-base md:text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                        />
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={serialBatchText}
                      onChange={(e) => updateStockInDraft({ serialBatchText: e.target.value })}
                      placeholder={'VD: IMEI-001, IMEI-002\nhoặc quét từng dòng'}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-base md:text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                    {parseSerialBatchInput(serialBatchText).length > 0 && (
                      <div className="text-[11px] font-medium text-[var(--fdl-primary-text)] tabular-nums">
                        Đã nhận diện {parseSerialBatchInput(serialBatchText).length} mã IMEI / Serial hợp lệ.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {slipType === 'SAN_XUAT' && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">Kiểm tra tồn Nguyên vật liệu</span>
                    <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">
                      Tối đa làm được: {productionValidation.maxQty} {unitName}
                    </span>
                  </div>
                  {Array.isArray(selectedDrawerProduct?.recipe) && selectedDrawerProduct.recipe.length > 0 ? (
                    <div className="space-y-1 text-[11px]">
                      {selectedDrawerProduct.recipe.map((r) => {
                        const mat = products.find((p) => p.id === r.materialId);
                        const avail = Math.max(0, Number(mat?.stock) || 0);
                        const need = (Number(r.qty) || 0) * Math.max(1, Number(qty) || 1);
                        const short = Math.max(0, need - avail);
                        return (
                          <div key={r.materialId} className="flex items-center justify-between gap-2 py-0.5 border-b border-slate-100 last:border-0">
                            <span className="text-slate-900 truncate">{mat?.displayName || mat?.name || r.materialId}</span>
                            <span className={`font-mono tabular-nums whitespace-nowrap ${short > 0 ? 'text-rose-600 font-semibold' : 'text-[var(--fdl-primary-text)]'}`}>
                              Cần {need} / Có {avail}{short > 0 ? ` (Thiếu ${short})` : ' (Đủ)'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-[11px] text-rose-600 font-medium">
                      Sản phẩm này chưa gắn công thức nguyên liệu. Hãy gắn công thức trước khi lập lệnh sản xuất.
                    </div>
                  )}
                  {!productionValidation.ok && (
                    <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-rose-600 font-semibold">
                      <span>{productionValidation.reason}</span>
                      {onGoMaterials && (
                        <button
                          type="button"
                          onClick={() => {
                            setDrawerOpen(false);
                            onGoMaterials();
                          }}
                          className="underline text-[var(--fdl-primary-text)] whitespace-nowrap inline-flex items-center gap-1"
                        >
                          <span>Đi tới Kho nguyên liệu</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {slipType === 'XUAT' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Lý do xuất kho</label>
                  <SaaSSelect
                    value={exportReason}
                    size="md"
                    onChange={(v) => updateStockInDraft({ exportReason: v })}
                    options={[
                      { value: 'Xuất bán sỉ / đại lý', label: 'Xuất bán sỉ / đại lý' },
                      { value: 'Xuất dùng nội bộ / pha chế', label: 'Xuất dùng nội bộ / pha chế' },
                      { value: 'Xuất trả Nhà cung cấp', label: 'Xuất trả Nhà cung cấp' },
                      { value: 'Xuất hủy hàng hỏng / hết hạn', label: 'Xuất hủy hàng hỏng / hết hạn' },
                    ]}
                  />
                </div>
              )}

              {slipType === 'NHAP' && (
                <>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Nhà cung cấp / Xưởng</label>
                    <input
                      type="text"
                      value={supplier}
                      onChange={(e) => updateStockInDraft({ supplier: e.target.value, supplierId: '' })}
                      placeholder="VD: Xưởng rang xay, Nhà cung cấp lẻ..."
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                    {supplierPartners.length > 0 && (
                      <div className="mt-1.5">
                        <SaaSSelect
                          value={supplierId}
                          size="sm"
                          placeholder="Chọn từ danh bạ NCC..."
                          onChange={(pid) => {
                            const found = supplierPartners.find((p) => p.id === pid);
                            updateStockInDraft((prev) => ({
                              ...prev,
                              supplierId: pid,
                              ...(found ? { supplier: found.name || '' } : {}),
                            }));
                          }}
                          options={supplierPartners.map((p) => ({
                            value: p.id,
                            label: `${p.name}${p.phone ? ` (${p.phone})` : ''}`,
                          }))}
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">Thanh toán với NCC</label>
                    <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-slate-100 p-0.5">
                      {[
                        { id: 'cash', label: 'Tiền mặt' },
                        { id: 'transfer', label: 'Chuyển khoản' },
                        { id: 'debt', label: 'Ghi nợ NCC' },
                      ].map((pm) => (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => updateStockInDraft({ payMode: pm.id, paidAmount: '' })}
                          className={`h-8 rounded-md text-xs font-semibold transition ${
                            payMode === pm.id
                              ? pm.id === 'debt'
                                ? 'bg-white text-amber-700 shadow-2xs'
                                : 'bg-white text-[var(--fdl-primary-text)] shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {pm.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Đã trả NCC (VNĐ)</label>
                    <input
                      type="number"
                      min="0"
                      value={paidAmount}
                      onChange={(e) => updateStockInDraft({ paidAmount: e.target.value })}
                      placeholder={String(payMode === 'debt' ? 0 : stockInTotals.netPayable)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-light text-slate-900">Phải trả NCC</span>
                      <span className="font-bold text-[var(--fdl-primary-text)] tabular-nums">{formatVnd(stockInTotals.netPayable)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-light text-slate-900">Còn nợ NCC</span>
                      <span className={`font-bold tabular-nums ${stockInTotals.debtAmount > 0 ? 'text-amber-600' : 'text-slate-700'}`}>
                        {formatVnd(stockInTotals.debtAmount)}
                      </span>
                    </div>
                  </div>
                </>
              )}

              {(slipType === 'XUAT' || slipType === 'SAN_XUAT') && (
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-light text-slate-900">Thành tiền phiếu:</span>
                  <span className="text-sm font-extrabold text-[var(--fdl-primary-text)] tabular-nums">{formatVnd(previewTotal)}</span>
                </div>
              )}

              {/* Tier 2: Thông tin mở rộng (closed by default) */}
              <div className="border-t border-slate-200 pt-3">
                <button
                  type="button"
                  aria-expanded={showExtended}
                  onClick={() => setShowExtended((prev) => !prev)}
                  className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-slate-700 hover:text-[var(--fdl-primary-text)] transition"
                >
                  <span>Thông tin mở rộng</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform duration-150 ${
                      showExtended ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showExtended && (
                  <div className="mt-3 space-y-3">
                    {slipType === 'NHAP' && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Giảm giá NCC (VNĐ)</label>
                          <input
                            type="number"
                            min="0"
                            value={discount}
                            onChange={(e) => updateStockInDraft({ discount: e.target.value })}
                            placeholder="0"
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Chi phí nhập (VNĐ)</label>
                          <input
                            type="number"
                            min="0"
                            value={importFee}
                            onChange={(e) => updateStockInDraft({ importFee: e.target.value })}
                            placeholder="0"
                            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Số hóa đơn / Phiếu giao</label>
                      <input
                        type="text"
                        value={invoiceCode}
                        onChange={(e) => updateStockInDraft({ invoiceCode: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Ngày nhập kho (dd/mm/yyyy)</label>
                      <input
                        type="text"
                        value={stockDate}
                        onChange={(e) => updateStockInDraft({ stockDate: e.target.value })}
                        placeholder="dd/mm/yyyy"
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base md:text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Ghi chú lô hàng / Quy cách</label>
                      <input
                        type="text"
                        value={lotNote}
                        onChange={(e) => updateStockInDraft({ lotNote: e.target.value })}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                      />
                    </div>
                  </div>
                )}
              </div>
      </SideDrawer>

      {printStockRecord && (
        <ReceiptModal
          docType="stock_in"
          docData={printStockRecord}
          workspace={workspace}
          shopBrand={shopBrand}
          preset={preset}
          onClose={() => setPrintStockRecord(null)}
        />
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        tone="danger"
        title={cancelTarget ? `Hủy phiếu kho ${cancelTarget.id}?` : 'Hủy phiếu kho?'}
        description={
          cancelTarget
            ? `Phiếu ${cancelTarget.id} (${cancelTarget.productName}) sẽ chuyển sang trạng thái Đã hủy và ẩn khỏi danh sách mặc định, đồng thời tự động hoàn ngược tồn kho${Number(cancelTarget.debtAmount) > 0 ? ' và công nợ NCC' : ''}.`
            : ''
        }
        confirmLabel={cancellingSlip ? 'Đang hủy...' : 'Xác nhận hủy phiếu'}
        onClose={() => !cancellingSlip && setCancelTarget(null)}
        onConfirm={handleConfirmCancelStockSlip}
      />
    </div>
  );
}

export const EXPENSE_GROUPS = ['Nhập hàng', 'Mặt bằng', 'Điện nước', 'Internet & POS', 'Nhân viên', 'Chi khác'];
export const RECURRING_EXPENSE_GROUPS = ['Mặt bằng', 'Nhân viên', 'Điện nước', 'Internet & POS', 'Chi khác'];

export function classifyExpenseGroup(entry) {
  if (entry?.expenseGroup && EXPENSE_GROUPS.includes(entry.expenseGroup)) {
    return entry.expenseGroup;
  }
  const txt = `${entry?.title || ''} ${entry?.note || ''} ${entry?.partner || ''}`.toLowerCase();
  if (/mặt bằng|thuê nhà|thuê quán|kiốt|bãi xe/.test(txt)) return 'Mặt bằng';
  if (/internet|wifi|cáp quang|phần mềm|pos/.test(txt)) return 'Internet & POS';
  if (/điện|nước|rác|vệ sinh/.test(txt)) return 'Điện nước';
  if (/lương|nhân viên|thưởng|phụ cấp|tăng ca|bảo hiểm/.test(txt)) return 'Nhân viên';
  if (/nhập|nguyên liệu|hàng hóa|sữa|cà phê|trà|đá viên|bao bì|ly/.test(txt)) return 'Nhập hàng';
  return 'Chi khác';
}

const getDefaultRecurringTemplates = (industryId = 'retail_fnb') => {
  if (industryId === 'ecom') {
    return [
      { id: 'REC-200001', title: 'Thuê kho đóng hàng & livestream', group: 'Mặt bằng', amount: 4500000, dueDay: 5, payMethod: 'transfer', active: true, isDemo: true },
      { id: 'REC-200002', title: 'Lương nhân viên đóng gói & trực live', group: 'Nhân viên', amount: 4800000, dueDay: 28, payMethod: 'transfer', active: true, isDemo: true },
      { id: 'REC-200003', title: 'Điện nước kho bãi', group: 'Điện nước', amount: 650000, dueDay: 15, payMethod: 'transfer', active: true, isDemo: true },
      { id: 'REC-200004', title: 'Internet cáp quang & phần mềm quản lý sàn', group: 'Internet & POS', amount: 450000, dueDay: 20, payMethod: 'transfer', active: true, isDemo: true },
      { id: 'REC-200005', title: 'Bảo trì đèn livestream & máy in đơn', group: 'Bảo trì & Vệ sinh', amount: 300000, dueDay: 25, payMethod: 'cash', active: true, isDemo: true },
    ];
  }
  return [
    { id: 'REC-100001', title: 'Tiền thuê mặt bằng tháng', group: 'Mặt bằng', amount: 8000000, dueDay: 5, payMethod: 'transfer', active: true, isDemo: true },
    { id: 'REC-100002', title: 'Tiền điện, nước sinh hoạt', group: 'Điện nước', amount: 1550000, dueDay: 15, payMethod: 'transfer', active: true, isDemo: true },
    { id: 'REC-100003', title: 'Internet cáp quang & phần mềm POS', group: 'Internet & POS', amount: 350000, dueDay: 20, payMethod: 'transfer', active: true, isDemo: true },
    { id: 'REC-100004', title: 'Lương cứng nhân viên & phụ cấp', group: 'Nhân viên', amount: 7500000, dueDay: 28, payMethod: 'transfer', active: true, isDemo: true },
    { id: 'REC-100005', title: 'Bảo trì máy pha, rác & vệ sinh', group: 'Chi khác', amount: 450000, dueDay: 25, payMethod: 'cash', active: true, isDemo: true },
    { id: 'REC-100006', title: 'Quỹ dự phòng sửa chữa thiết bị', group: 'Chi khác', amount: 500000, dueDay: 1, payMethod: 'cash', active: false, isDemo: true },
  ];
};

export const EXPENSE_GROUP_COLORS = {
  'Mặt bằng': 'bg-indigo-500',
  'Điện nước': 'bg-sky-500',
  'Internet & POS': 'bg-violet-500',
  'Nhân viên': 'bg-[var(--fdl-primary)]',
  'Bảo trì & Vệ sinh': 'bg-teal-500',
  'Nhập hàng': 'bg-amber-500',
  'Chi khác': 'bg-slate-400',
};

/**
 * CORE 7: CHI PHÍ ĐỊNH KỲ & LƯƠNG THÁNG
 */
export function RecurringExpensesPage({
  wsId,
  industryId = 'retail_fnb',
  cashbook = [],
  catalogs,
  isDemoMode,
  onLocalCashbookAdd,
  onGoCashbook,
  onOpenTour,
}) {
  const fixedExpenseGroupOptions = useMemo(() => {
    const fixedFromCat = (catalogs?.expenseCategories || [])
      .filter((e) => e && e.kind === 'fixed' && e.active !== false && e.status !== 'cancelled' && !e.deletedAt && !e.deletedAtMs)
      .map((e) => e.name);
    return fixedFromCat.length ? fixedFromCat : RECURRING_EXPENSE_GROUPS;
  }, [catalogs]);
  const paymentAccountOptions = useMemo(() => {
    const activeAccounts = (Array.isArray(catalogs?.paymentAccounts) ? catalogs.paymentAccounts : []).filter(
      (a) => a && a.active !== false && a.status !== 'cancelled' && !a.deletedAt && !a.deletedAtMs
    );
    return activeAccounts.length
      ? activeAccounts
      : [
          { id: 'transfer', label: 'Chi bằng Chuyển khoản', type: 'bank' },
          { id: 'cash', label: 'Chi bằng Tiền mặt', type: 'cash' },
        ];
  }, [catalogs]);
  const storageKey = `fdl_recurring_expenses_${wsId || 'demo'}_${industryId || 'core'}`;
  const [items, setItems] = useState(() => {
    try {
      const demoCleared = localStorage.getItem(`fdl_pos_demo_cleared_${wsId || 'demo'}`) === '1';
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (Array.isArray(saved)) {
        if (saved.length === 0 && demoCleared) return [];
        if (saved.length > 0) {
          return saved.map((it, idx) => ({
            ...it,
            id: /^REC-\d{6}$/.test(String(it.id || ''))
              ? it.id
              : `REC-${String(100001 + idx).padStart(6, '0')}`,
          }));
        }
      }
      if (demoCleared) return [];
    } catch {}
    return getDefaultRecurringTemplates(industryId);
  });

  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [paidFilter, setPaidFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('active'); // 'active' | 'paused' | 'cancelled' | 'all'
  const [openMenuId, setOpenMenuId] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newGroup, setNewGroup] = useState('Mặt bằng');
  const [newAmount, setNewAmount] = useState('');
  const [newDueDay, setNewDueDay] = useState(5);
  const [newCycle, setNewCycle] = useState('Hàng tháng');
  const [newRecPartner, setNewRecPartner] = useState('');
  const [newRecNote, setNewRecNote] = useState('');
  const [newPayMethod, setNewPayMethod] = useState('transfer');
  const [newActive, setNewActive] = useState(true);
  const [batchPayMethod, setBatchPayMethod] = useState('transfer');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [confirmDeleteExp, setConfirmDeleteExp] = useState(null);
  const [confirmPostTarget, setConfirmPostTarget] = useState(null); // null | { mode: 'single', item } | { mode: 'batch' }
  const [toolbarMenuOpen, setToolbarMenuOpen] = useState(false);
  const toolbarMenuRef = useRef(null);

  useEffect(() => {
    if (!toolbarMenuOpen) return undefined;
    const handleMouseDown = (e) => {
      if (toolbarMenuRef.current && !toolbarMenuRef.current.contains(e.target)) {
        setToolbarMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setToolbarMenuOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [toolbarMenuOpen]);

  useEffect(() => {
    if (!openMenuId) return undefined;
    const handleMouseDown = (e) => {
      if (!e.target?.closest?.('[data-row-menu]')) {
        setOpenMenuId(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

  const persist = (next) => {
    setItems(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  };

  const monthLabel = useMemo(() => {
    const d = new Date();
    const calMonth = `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    const hasCal = (cashbook || []).some((c) => {
      const ds = String(c.dateStr || c.date || '');
      return ds.endsWith(calMonth) || ds.startsWith(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    });
    if (hasCal || !(cashbook || []).length) return calMonth;
    const first = cashbook.find((c) => c.dateStr || c.date);
    const s = String(first?.dateStr || first?.date || '');
    const vn = s.match(/(\d{2})\/(\d{4})$/);
    if (vn) return `${vn[1]}/${vn[2]}`;
    const iso = s.match(/^(\d{4})-(\d{2})/);
    if (iso) return `${iso[2]}/${iso[1]}`;
    return calMonth;
  }, [cashbook]);

  const isRecurringCashbookEntry = (c) => {
    if (!c || c.type !== 'out' || c.status === 'cancelled' || c.active === false || c.deletedAt || c.deletedAtMs) return false;
    if (c.recurringId) return true;
    const grp = c.expenseGroup || classifyExpenseGroup(c);
    if (grp === 'Nhập hàng' || /^nhập\s/i.test(String(c.title || ''))) return false;
    return /\((?:Tháng\s)?\d{2}\/\d{4}\)/.test(String(c.title || ''));
  };

  const isItemPaidThisMonth = (it) => {
    const tag1 = `(Tháng ${monthLabel})`;
    const tag2 = `(${monthLabel})`;
    return (cashbook || []).some((c) => {
      if (!isRecurringCashbookEntry(c)) return false;
      const t = String(c.title || '');
      if (!t.includes(tag1) && !t.includes(tag2) && !String(c.dateStr || c.date || '').endsWith(monthLabel)) return false;
      if (c.recurringId && c.recurringId === it.id) return true;
      const titleLower = t.toLowerCase();
      const itLower = String(it.title || '').toLowerCase();
      if (titleLower.includes(itLower)) return true;
      return (c.expenseGroup || classifyExpenseGroup(c)) === it.group;
    });
  };

  const activeItems = useMemo(
    () => items.filter((i) => i.active && i.status !== 'cancelled' && !i.deletedAt && !i.deletedAtMs),
    [items]
  );

  const unpaidActiveItems = useMemo(
    () => activeItems.filter((i) => Number(i.amount) > 0 && !isItemPaidThisMonth(i)),
    [activeItems, cashbook, monthLabel]
  );

  const alreadyPostedThisMonth = useMemo(() => {
    const tag1 = `(Tháng ${monthLabel})`;
    const tag2 = `(${monthLabel})`;
    return (cashbook || []).some((c) => isRecurringCashbookEntry(c) && (String(c.title || '').includes(tag1) || String(c.title || '').includes(tag2)));
  }, [cashbook, monthLabel]);

  const totalMonthly = useMemo(
    () => activeItems.reduce((s, i) => s + (Number(i.amount) || 0), 0),
    [activeItems]
  );

  const postedThisMonthTotal = useMemo(() => {
    const tag1 = `(Tháng ${monthLabel})`;
    const tag2 = `(${monthLabel})`;
    return (cashbook || [])
      .filter((c) => isRecurringCashbookEntry(c) && (String(c.title || '').includes(tag1) || String(c.title || '').includes(tag2)))
      .reduce((s, c) => s + (Number(c.amount) || 0), 0);
  }, [cashbook, monthLabel]);

  const groupBreakdown = useMemo(() => {
    const map = {};
    activeItems.forEach((it) => {
      const g = it.group || 'Chi khác';
      map[g] = (map[g] || 0) + (Number(it.amount) || 0);
    });
    return Object.entries(map)
      .map(([group, amount]) => ({
        group,
        amount,
        pct: totalMonthly > 0 ? Math.round((amount / totalMonthly) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [activeItems, totalMonthly]);

  const postedHistory = useMemo(() => {
    return (cashbook || [])
      .filter((c) => isRecurringCashbookEntry(c))
      .slice(0, 8);
  }, [cashbook]);

  const handleUpdateAmount = (id, rawVal) => {
    const digits = String(rawVal || '').replace(/[^\d]/g, '');
    const num = Math.max(0, Number(digits) || 0);
    persist(items.map((it) => (it.id === id ? { ...it, amount: num } : it)));
  };

  const handleUpdateDueDay = (id, dayVal) => {
    const d = Math.min(31, Math.max(1, Number(dayVal) || 1));
    persist(items.map((it) => (it.id === id ? { ...it, dueDay: d } : it)));
  };

  const handleToggleActive = (id) => {
    persist(
      items.map((it) =>
        it.id === id && it.status !== 'cancelled' ? { ...it, active: !it.active } : it
      )
    );
  };

  const handleDelete = (id) => {
    persist(
      items.map((it) =>
        it.id === id ? { ...it, active: false, status: 'cancelled', deletedAtMs: Date.now() } : it
      )
    );
  };

  const hasPostedEntryForItem = (it) =>
    (cashbook || []).some(
      (c) => c.recurringId && c.recurringId === it.id && c.status !== 'cancelled'
    );

  const openAddDrawer = () => {
    setEditingId('');
    setNewTitle('');
    setNewGroup(fixedExpenseGroupOptions[0] || 'Mặt bằng');
    setNewAmount('');
    setNewDueDay(5);
    setNewCycle('Hàng tháng');
    setNewRecPartner('');
    setNewRecNote('');
    setNewPayMethod('transfer');
    setNewActive(true);
    setDrawerOpen(true);
  };

  const openEditDrawer = (it) => {
    setEditingId(it.id);
    setNewTitle(it.title || '');
    setNewGroup(it.group || fixedExpenseGroupOptions[0] || 'Mặt bằng');
    setNewAmount(String(Number(it.amount) || 0));
    setNewDueDay(Number(it.dueDay) || 5);
    setNewCycle(it.cycle || 'Hàng tháng');
    setNewRecPartner(it.partner || '');
    setNewRecNote(it.note || '');
    setNewPayMethod(it.paymentMethod || it.payMethod || 'transfer');
    setNewActive(it.active !== false);
    setDrawerOpen(true);
  };

  const handleSaveDrawer = (e) => {
    e.preventDefault();
    const cleanAmt = Number(String(newAmount || '').replace(/[^\d]/g, '')) || 0;
    if (!newTitle.trim() || cleanAmt <= 0) return;
    const due = Math.min(31, Math.max(1, Number(newDueDay) || 5));
    const commonPayload = {
      title: newTitle.trim(),
      group: newGroup,
      amount: cleanAmt,
      dueDay: due,
      cycle: newCycle || 'Hàng tháng',
      partner: newRecPartner.trim(),
      note: newRecNote.trim(),
      paymentMethod: newPayMethod,
      payMethod: newPayMethod,
      active: newActive,
      status: newActive ? 'active' : 'paused',
    };
    if (editingId) {
      persist(
        items.map((it) =>
          it.id === editingId
            ? { ...it, ...commonPayload }
            : it
        )
      );
    } else {
      persist([
        ...items,
        {
          id: `REC-${Date.now().toString().slice(-6)}`,
          isDemo: false,
          ...commonPayload,
        },
      ]);
    }
    setDrawerOpen(false);
  };

  const postRecurringItem = async (it, seqOffset = 0, methodOverride = '') => {
    const today = new Date().toISOString().slice(0, 10).split('-').reverse().join('/');
    const baseSeq = Number(Date.now().toString().slice(-6));
    const id = `TXN-${String((baseSeq + seqOffset) % 1000000).padStart(6, '0')}`;
    const resolvedMethod = methodOverride || it.paymentMethod || it.payMethod || batchPayMethod || 'transfer';
    const methodLabel = resolvedMethod === 'cash' ? 'Tiền mặt' : 'Chuyển khoản';
    const partnerLabel = it.partner ? `${it.partner} • ${methodLabel}` : `${it.group} • ${methodLabel}`;
    const entry = {
      id,
      isDemo: false,
      active: true,
      type: 'out',
      recurringId: it.id,
      expenseGroup: it.group,
      paymentMethod: resolvedMethod,
      title: `${it.title} (Tháng ${monthLabel})`,
      amount: Number(it.amount) || 0,
      partner: partnerLabel,
      note: it.note || '',
      date: today,
    };
    if (isDemoMode || !wsId) {
      onLocalCashbookAdd?.(entry);
    } else {
      await setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', id), {
        ...entry,
        createdAt: serverTimestamp(),
      });
    }
  };

  const handlePostSingle = async (it) => {
    if (!it || Number(it.amount) <= 0 || isItemPaidThisMonth(it)) return;
    setBusy(true);
    try {
      await postRecurringItem(it, 0, it.paymentMethod || it.payMethod || batchPayMethod);
      setMsg(`Đã ghi chi "${it.title}" (${formatVnd(it.amount)}) vào Sổ Thu–Chi.`);
    } finally {
      setBusy(false);
    }
  };

  const handlePostMonth = async () => {
    const list = unpaidActiveItems;
    if (!list.length) return;
    setBusy(true);
    try {
      for (let i = 0; i < list.length; i += 1) {
        await postRecurringItem(list[i], i, batchPayMethod);
      }
      setMsg(`Đã ghi nhận ${list.length} khoản chi chưa thanh toán tháng ${monthLabel} vào Sổ Thu–Chi & báo cáo Lời/Lỗ.`);
    } finally {
      setBusy(false);
    }
  };

  const dailyBreakEven = Math.round(totalMonthly / 30);
  const topGroup = groupBreakdown[0];
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (q) {
        const hay = `${it.id || ''} ${it.title || ''} ${it.group || ''} ${it.partner || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (groupFilter !== 'ALL' && (it.group || 'Chi khác') !== groupFilter) return false;
      const isCancelled = it.status === 'cancelled' || Boolean(it.deletedAt || it.deletedAtMs);
      if (statusFilter === 'active' && isCancelled) return false;
      if (statusFilter === 'paused' && (isCancelled || it.active !== false)) return false;
      if (statusFilter === 'cancelled' && !isCancelled) return false;
      if (paidFilter === 'paid') return isItemPaidThisMonth(it);
      if (paidFilter === 'unpaid') return !isCancelled && it.active !== false && !isItemPaidThisMonth(it);
      return true;
    });
  }, [items, query, groupFilter, paidFilter, statusFilter, cashbook, monthLabel]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      <header className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-wrap lg:flex-nowrap">
        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap lg:flex-nowrap">
          <div className="relative w-44 xl:w-56 min-w-0 shrink">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã, tên khoản chi..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <FilterDropdown
            label="Nhóm chi"
            value={groupFilter}
            onChange={setGroupFilter}
            options={[
              { value: 'ALL', label: 'Tất cả nhóm chi' },
              ...fixedExpenseGroupOptions.map((g) => ({ value: g, label: g })),
            ]}
          />
          <FilterDropdown
            label={`Kỳ ${monthLabel}`}
            value={paidFilter}
            onChange={setPaidFilter}
            options={[
              { value: 'ALL', label: 'Tất cả kỳ' },
              { value: 'unpaid', label: 'Chưa chi kỳ này' },
              { value: 'paid', label: 'Đã chi kỳ này' },
            ]}
          />
          <FilterDropdown
            label="Trạng thái"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'active', label: 'Đang hoạt động' },
              { value: 'paused', label: 'Tạm dừng' },
              { value: 'cancelled', label: 'Đã hủy' },
              { value: 'all', label: 'Tất cả' },
            ]}
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenTour && (
            <button
              type="button"
              onClick={() => onOpenTour('expenses')}
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          {onGoCashbook && (
            <button
              type="button"
              onClick={onGoCashbook}
              className="hidden xl:inline-flex h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 items-center"
            >
              Xem Sổ Thu–Chi
            </button>
          )}
          <button
            type="button"
            disabled={busy || unpaidActiveItems.length === 0}
            onClick={() => setConfirmPostTarget({ mode: 'batch' })}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-50 text-xs font-semibold transition whitespace-nowrap shrink-0"
          >
            {unpaidActiveItems.length === 0
              ? 'Đã chi đủ'
              : `Chốt chi T${Number(String(monthLabel || '').split('/')[0]) || (new Date().getMonth() + 1)} (${unpaidActiveItems.length})`}
          </button>
          <button
            type="button"
            onClick={openAddDrawer}
            title="Thêm khoản chi"
            aria-label="Thêm khoản chi"
            className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </header>

      {msg && (
        <div className="px-5 py-2 border-b border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-xs font-medium text-slate-900 flex items-center justify-between gap-2 shrink-0">
          <span>{msg}</span>
          <button type="button" onClick={() => setMsg('')} className="text-[var(--fdl-primary-text)] font-bold">Đóng</button>
        </div>
      )}

      {/* KPI Strip đồng bộ 3 tầng */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Tổng dự kiến / tháng</p>
          <p className="text-base font-bold font-heading text-rose-600 tabular-nums mt-0.5">{formatVnd(totalMonthly)}</p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Định phí bình quân / ngày</p>
          <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">{formatVnd(dailyBreakEven)}</p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Đã ghi vào Sổ Quỹ ({monthLabel})</p>
          <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">{formatVnd(postedThisMonthTotal)}</p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Nhóm chi lớn nhất</p>
          <p className="text-base font-bold font-heading text-slate-900 mt-0.5 truncate">{topGroup ? `${topGroup.group} (${topGroup.pct}%)` : '—'}</p>
        </div>
      </div>

      {/* Full-Bleed Table 100% chiều ngang (Desktop) + Mobile List View (< md) */}
      <div className="flex-1 min-h-0 overflow-auto">
        <MobileListView
          isEmpty={filteredItems.length === 0}
          emptyText="Không có khoản chi nào phù hợp bộ lọc."
        >
          {filteredItems.map((it) => {
            const paid = isItemPaidThisMonth(it);
            const isCancelled = it.status === 'cancelled';
            const isEnabled = !isCancelled && it.active !== false;
            return (
              <MobileListRow
                key={it.id}
                dimmed={!isEnabled}
                onClick={() => openEditDrawer(it)}
                title={it.title}
                rightTop={formatVnd(it.amount)}
                subtitle={`${it.id} • ${it.group} • ${it.cycle || 'Hàng tháng'} (Ngày ${String(it.dueDay || 5).padStart(2, '0')})`}
                rightBottom={
                  isCancelled
                    ? 'Đã hủy'
                    : paid
                    ? `Đã chi T${monthLabel}`
                    : isEnabled
                    ? `Chưa chi • Bấm sửa`
                    : 'Tạm dừng'
                }
              />
            );
          })}
        </MobileListView>
        <table className="hidden md:table w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 whitespace-nowrap">Mã / Khoản chi</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 whitespace-nowrap">Nhóm chi</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 whitespace-nowrap">Chu kỳ &amp; Ngày hẹn</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-right whitespace-nowrap">Số tiền / kỳ</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-center whitespace-nowrap">Kỳ {monthLabel}</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 text-center whitespace-nowrap">Trạng thái</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-3 border-b border-slate-200 w-14"></th>
            </tr>
          </thead>
          <tbody className="text-xs">
            {filteredItems.map((it) => {
              const paid = isItemPaidThisMonth(it);
              const isCancelled = it.status === 'cancelled';
              const isEnabled = !isCancelled && it.active !== false;
              return (
              <tr
                key={it.id}
                onClick={() => openEditDrawer(it)}
                className={`group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${
                  isEnabled ? 'bg-white' : 'bg-white opacity-60'
                }`}
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-900">{it.title}</span>
                    {isCancelled && (
                      <span className="text-[11px] font-semibold text-rose-600">Đã hủy</span>
                    )}
                  </div>
                  <div className="font-mono text-[11px] font-light text-slate-900">
                    {it.id}
                    {it.partner ? <span className="font-sans text-slate-500"> • {it.partner}</span> : null}
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <span className={`w-1.5 h-1.5 rounded-full ${EXPENSE_GROUP_COLORS[it.group] || 'bg-slate-400'}`} />
                    {it.group}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                  <span className="font-medium">{it.cycle || 'Hàng tháng'}</span>
                  <span className="text-slate-400"> • </span>
                  <span className="text-slate-600">Ngày {String(it.dueDay || 5).padStart(2, '0')}</span>
                </td>
                <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatVnd(it.amount)}
                </td>
                <td className="px-4 py-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  {paid ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--fdl-primary-text)]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                      Đã chi
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy || !isEnabled || Number(it.amount) <= 0}
                      onClick={() => setConfirmPostTarget({ mode: 'single', item: it })}
                      className="text-[11px] font-semibold text-[var(--fdl-primary-text)] hover:underline disabled:opacity-40 transition"
                    >
                      Ghi chi
                    </button>
                  )}
                </td>
                <td className="px-4 py-3 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                  {isCancelled ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      <span>Đã hủy</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isEnabled}
                      aria-label={isEnabled ? `Tạm dừng ${it.title}` : `Kích hoạt ${it.title}`}
                      onClick={() => handleToggleActive(it.id)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        isEnabled ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                          isEnabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  )}
                </td>
                <td
                  className="px-4 py-3 text-right relative whitespace-nowrap"
                  data-row-menu
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => setOpenMenuId(openMenuId === it.id ? null : it.id)}
                    className="p-1.5 rounded-lg text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-700 hover:bg-slate-100 transition"
                    title="Thao tác"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {openMenuId === it.id && (
                    <div className="absolute right-4 top-10 z-40 w-max min-w-[172px] rounded-2xl border border-slate-200/90 bg-white shadow-xl p-1.5 text-left space-y-0.5 animate-popover-in">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          openEditDrawer(it);
                        }}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100/80 whitespace-nowrap text-left"
                      >
                        <Pencil className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>Xem / Sửa (Đổi tên)</span>
                      </button>
                      {!paid && isEnabled && Number(it.amount) > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setConfirmPostTarget({ mode: 'single', item: it });
                          }}
                          className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] whitespace-nowrap text-left"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Ghi chi kỳ {monthLabel}</span>
                        </button>
                      )}
                      {!isCancelled && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              handleToggleActive(it.id);
                            }}
                            className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100/80 whitespace-nowrap text-left"
                          >
                            <span>{isEnabled ? 'Tạm dừng' : 'Kích hoạt lại'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setConfirmDeleteExp(it);
                            }}
                            className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 whitespace-nowrap text-left"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Hủy khoản chi</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </td>
              </tr>
              );
            })}
            {filteredItems.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-xs font-light text-slate-900">
                  Không có khoản chi nào phù hợp bộ lọc.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Side Drawer trượt phải chuẩn SaaS cho Thêm / Sửa khoản chi định kỳ */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingId ? 'Chỉnh sửa khoản chi định kỳ' : 'Thêm khoản chi định kỳ'}
        onSubmit={handleSaveDrawer}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-bold"
            >
              {editingId ? 'Cập nhật' : 'Lưu khoản chi'}
            </button>
          </>
        }
      >

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tên khoản chi *</label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nhóm chi phí</label>
                    <SaaSSelect
                      size="md"
                      value={newGroup}
                      onChange={setNewGroup}
                      options={fixedExpenseGroupOptions}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Chu kỳ chi</label>
                    <SaaSSelect
                      size="md"
                      value={newCycle}
                      onChange={setNewCycle}
                      options={['Hàng tháng', 'Hàng tuần', 'Theo quý', 'Theo năm']}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày hẹn chi (1–31)</label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={newDueDay}
                      onChange={(e) => setNewDueDay(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Số tiền / kỳ (VNĐ) *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={newAmount ? new Intl.NumberFormat('vi-VN').format(Number(newAmount) || 0) : ''}
                      onChange={(e) => setNewAmount(e.target.value.replace(/[^\d]/g, ''))}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-bold tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tài khoản chi mặc định</label>
                    <SaaSSelect
                      size="md"
                      value={newPayMethod}
                      onChange={setNewPayMethod}
                      options={paymentAccountOptions.map((acc) => ({
                        value: acc.type === 'cash' ? 'cash' : 'transfer',
                        label: acc.label,
                      }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Đối tác / Người nhận</label>
                    <input
                      type="text"
                      value={newRecPartner}
                      onChange={(e) => setNewRecPartner(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú / Số hợp đồng</label>
                  <input
                    type="text"
                    value={newRecNote}
                    onChange={(e) => setNewRecNote(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Áp dụng khoản chi này</div>
                    <div className="text-[11px] font-light text-slate-600">Tạm dừng nếu chưa cần tính vào định phí tháng</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={newActive}
                    onClick={() => setNewActive((v) => !v)}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      newActive ? 'bg-[var(--fdl-primary)]' : 'bg-slate-200'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                        newActive ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {editingId && (() => {
                  const editingItem = items.find((x) => x.id === editingId);
                  if (!editingItem || editingItem.active === false || isItemPaidThisMonth(editingItem) || Number(editingItem.amount) <= 0) {
                    return null;
                  }
                  return (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                      <span className="text-xs font-medium text-slate-700">Kỳ {monthLabel} chưa ghi chi</span>
                      <button
                        type="button"
                        onClick={() => {
                          setDrawerOpen(false);
                          setConfirmPostTarget({ mode: 'single', item: editingItem });
                        }}
                        className="h-8 px-3 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold transition"
                      >
                        Ghi chi kỳ này
                      </button>
                    </div>
                  );
                })()}
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(confirmDeleteExp)}
        tone="danger"
        title="Hủy khoản chi định kỳ?"
        description={
          confirmDeleteExp
            ? `Khoản chi "${confirmDeleteExp.title}" (${formatVnd(confirmDeleteExp.amount)}) sẽ chuyển sang trạng thái Đã hủy và ẩn khỏi danh sách mặc định.`
            : ''
        }
        confirmLabel="Hủy khoản chi"
        onClose={() => setConfirmDeleteExp(null)}
        onConfirm={() => {
          if (confirmDeleteExp) handleDelete(confirmDeleteExp.id);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmPostTarget)}
        tone="primary"
        title={
          confirmPostTarget?.mode === 'batch'
            ? `Ghi ${unpaidActiveItems.length} khoản chi tháng ${monthLabel}?`
            : 'Xác nhận ghi chi vào Sổ Thu – Chi?'
        }
        description={
          confirmPostTarget?.mode === 'batch'
            ? `Hệ thống sẽ lập ${unpaidActiveItems.length} phiếu chi vào Sổ Thu – Chi cho tháng ${monthLabel}.`
            : confirmPostTarget?.item
            ? `Ghi nhận khoản chi "${confirmPostTarget.item.title}" (${formatVnd(confirmPostTarget.item.amount)}) vào Sổ Thu – Chi?`
            : ''
        }
        confirmLabel="Xác nhận ghi chi"
        onClose={() => setConfirmPostTarget(null)}
        onConfirm={() => {
          if (confirmPostTarget?.mode === 'batch') handlePostMonth();
          else if (confirmPostTarget?.item) handlePostSingle(confirmPostTarget.item);
        }}
      />
    </div>
  );
}
