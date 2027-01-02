import React, { useEffect, useMemo, useState } from 'react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { ChevronDown, HelpCircle, MoreVertical, Pencil, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import { db } from '../firebase';
import { EXPENSE_GROUPS } from './CoreOperationsPages';
import { isDateLocked, loadSecurityConfig, normalizeDateToYmd } from '../services/auditLog';
import { DEFAULT_CASHBOOK_CATEGORIES } from '../services/masterCatalogs';
import { deleteWorkspaceSubdoc, generateRecordId, saveWorkspaceSubdoc } from '../services/posStore';
import { translateAppError } from '../services/errorMessages';
import { getDraftStorageKey, useFormDraft } from '../services/draftStorage';
import SaasSelect from '../components/SaaSSelect';
import FilterDropdown from '../components/FilterDropdown';
import SideDrawer from '../components/SideDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import ReceiptModal from '../components/ReceiptModal';
import MobileListView, { MobileListRow } from '../components/MobileListCard';

const PARTNER_TYPE_OPTIONS = [
  { value: 'customer', label: 'Khách hàng' },
  { value: 'supplier', label: 'Nhà cung cấp (NCC)' },
  { value: 'staff', label: 'Nhân viên' },
  { value: 'other', label: 'Khác' },
];

const PARTNER_TYPE_LABELS = {
  customer: 'Khách hàng',
  supplier: 'NCC',
  staff: 'Nhân viên',
  other: 'Khác',
};

const PARTNER_DEFAULT_NAMES = {
  customer: 'Khách lẻ',
  supplier: 'Nhà cung cấp',
  staff: 'Nhân viên',
  other: 'Đối tác khác',
};

function getTodayDmy() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function getCurrentTimeHm() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function parseDmyStrict(val) {
  const s = String(val || '').trim();
  if (!s) return null;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return null;
  }
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day) {
      return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    }
    return null;
  }
  return null;
}

function formatLockYmdToDmy(ymd) {
  const norm = normalizeDateToYmd(ymd);
  if (!norm) return '';
  return `${norm.slice(8, 10)}/${norm.slice(5, 7)}/${norm.slice(0, 4)}`;
}

const PNL_GROUP_OPTIONS = {
  in: [
    { value: 'G1', label: 'G1. Đặt cọc' },
    { value: 'G2', label: 'G2. Thu nhập khác' },
    { value: 'cashflow', label: 'Thu công nợ (Ngoài P&L)' },
    { value: 'non_pnl', label: 'Không tính P&L' },
  ],
  out: [
    { value: 'F', label: 'F. Chi phí vận hành' },
    { value: 'cashflow', label: 'Nhập kho / Trả NCC (Ngoài P&L)' },
    { value: 'non_pnl', label: 'Không tính P&L' },
  ],
};

function getPnlLabelByGroup(type, pnlGroup, includeInPnl) {
  if (!includeInPnl) return 'Ngoài P&L';
  const list = PNL_GROUP_OPTIONS[type] || PNL_GROUP_OPTIONS.out;
  return list.find((it) => it.value === pnlGroup)?.label || (type === 'in' ? 'G2. Thu nhập khác' : 'F. Chi phí vận hành');
}

const CASHBOOK_SOURCE_LABELS = {
  contract_milestone: 'Hợp đồng CONT-',
  trip_manifest: 'Chuyến xe TRP-',
  order_exchange: 'Đổi hàng EXG-',
  production_labor: 'Nhân công/Gia công MFG-',
  production_order: 'Nhân công/Gia công MFG-',
  utility_bill: 'Điện nước UTL-',
  utility_billing: 'Điện nước UTL-',
  utility_deposit_settlement: 'Điện nước UTL-',
  laundry_compensation: 'Bồi thường sự cố LND-',
  laundry_incident: 'Bồi thường sự cố LND-',
  commission_payout: 'Hoa hồng/Tip',
  ekip_advance: 'Tạm ứng Ekip',
  contract_ekip_advance: 'Tạm ứng Ekip',
  waybill_cod_payout: 'Ký gửi WB-',
  booking_deposit: 'Đặt lịch BOK-',
  pos_order: 'Đơn hàng',
};

function resolveCashbookSourceMeta(c) {
  if (!c || typeof c !== 'object') return { label: '', refId: '' };
  const rawSource = String(c.source || '').trim();
  const sourceKey = rawSource || (c.tripManifestId ? 'trip_manifest' : '');
  const label = CASHBOOK_SOURCE_LABELS[sourceKey] || '';
  const refId =
    c.tripManifestId ||
    c.refExchangeId ||
    c.refContractId ||
    c.refProductionId ||
    c.refUtilityId ||
    c.refWaybillId ||
    c.refTicketId ||
    c.refOrderId ||
    c.orderId ||
    c.refStockInId ||
    '';
  return { sourceKey, label, refId };
}

export default function CashbookPage({
  user = null,
  wsId,
  workspace = null,
  shopBrand = null,
  preset = null,
  securityConfig = null,
  cashbook,
  cashbookCategories = [],
  catalogs,
  partners = [],
  orders = [],
  stockIns = [],
  branchId = '',
  isDemoMode,
  roleMode = 'owner',
  initialSubTab = 'list',
  onLocalAdd,
  onLocalDelete,
  onSaveSubdoc,
  onDeleteSubdoc,
  onOpenTour,
  onLogAudit,
  onToast,
  defaultCollectorName = '',
}) {
  const resolvedDefaultCollector = (defaultCollectorName || '').trim() || 'Chủ cửa hàng';
  const resolvedSecurityConfig = useMemo(
    () => securityConfig || loadSecurityConfig(wsId, user?.email || ''),
    [securityConfig, wsId, user?.email]
  );

  const [subTab, setSubTab] = useState(initialSubTab === 'categories' ? 'categories' : 'list');
  useEffect(() => {
    if (initialSubTab === 'list' || initialSubTab === 'categories') {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('active'); // 'active' | 'cancelled' | 'all'
  const [catQuery, setCatQuery] = useState('');
  const [catTypeFilter, setCatTypeFilter] = useState('ALL');
  const [catPnlFilter, setCatPnlFilter] = useState('ALL');
  const [catStatusFilter, setCatStatusFilter] = useState('active'); // 'active' | 'cancelled' | 'all'
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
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
  const [confirmDeleteRow, setConfirmDeleteRow] = useState(null);
  const [printCashTx, setPrintCashTx] = useState(null);
  const [pageError, setPageError] = useState('');

  // Cashbook Categories CRUD state
  const [catDrawerOpen, setCatDrawerOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState('out');
  const [catPnlGroup, setCatPnlGroup] = useState('F');
  const [catIncludeInPnl, setCatIncludeInPnl] = useState(true);
  const [catNote, setCatNote] = useState('');
  const [catFormError, setCatFormError] = useState('');
  const [catSaving, setCatSaving] = useState(false);
  const [confirmDeleteCat, setConfirmDeleteCat] = useState(null);
  const [localCatsFallback, setLocalCatsFallback] = useState(() =>
    DEFAULT_CASHBOOK_CATEGORIES.map((c) => ({ ...c }))
  );
  const paymentAccounts = useMemo(() => {
    const raw =
      Array.isArray(catalogs?.paymentAccounts) && catalogs.paymentAccounts.length
        ? catalogs.paymentAccounts
        : [
            { id: 'cash', label: 'Tiền mặt tại két' },
            { id: 'bank', label: 'Tài khoản VietQR chính' },
          ];
    const active = raw.filter(
      (a) => a && a.active !== false && a.status !== 'cancelled' && !a.deletedAt && !a.deletedAtMs
    );
    return active.length > 0 ? active : [{ id: 'cash', label: 'Tiền mặt tại két' }];
  }, [catalogs]);

  const defaultAccountLabel = useMemo(() => {
    const defAcc = paymentAccounts.find((a) => a.isDefault) || paymentAccounts[0];
    return defAcc?.label || 'Tiền mặt tại két';
  }, [paymentAccounts]);

  const initialCashbookDraft = useMemo(
    () => ({
      selectedCashbookCatId: '',
      type: 'in',
      expenseGroup: 'Nhập hàng',
      accountLabel: defaultAccountLabel,
      title: '',
      amount: '',
      partnerType: 'customer',
      partnerId: '',
      partner: '',
      includeInPnl: true,
      docDate: getTodayDmy(),
      collectorName: resolvedDefaultCollector,
      refCode: '',
      txnNote: '',
    }),
    [defaultAccountLabel, resolvedDefaultCollector]
  );

  const {
    value: cbDraft,
    setValue: setCbDraft,
    hasDraft: hasCbDraft,
    clearDraft: clearCbDraft,
  } = useFormDraft(
    getDraftStorageKey('cashbook_create', wsId || 'demo'),
    initialCashbookDraft,
    { enabled: drawerOpen, debounceMs: 0 }
  );

  const selectedCashbookCatId = cbDraft.selectedCashbookCatId || '';
  const type = cbDraft.type === 'out' ? 'out' : 'in';
  const expenseGroup = cbDraft.expenseGroup || 'Nhập hàng';
  const accountLabel = cbDraft.accountLabel || defaultAccountLabel;
  const title = cbDraft.title || '';
  const amount = cbDraft.amount || '';
  const partnerType = cbDraft.partnerType || 'customer';
  const partnerId = cbDraft.partnerId || '';
  const partner = cbDraft.partner || '';
  const includeInPnl = cbDraft.includeInPnl !== false;
  const docDate = cbDraft.docDate ?? getTodayDmy();
  const collectorName = cbDraft.collectorName ?? resolvedDefaultCollector;
  const refCode = cbDraft.refCode || '';
  const txnNote = cbDraft.txnNote || '';

  const updateCbDraft = (patchOrFn) => {
    setCbDraft((prev) =>
      typeof patchOrFn === 'function' ? patchOrFn(prev) : { ...prev, ...patchOrFn }
    );
  };

  const [showExtended, setShowExtended] = useState(false);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const dynamicExpenses = useMemo(() => {
    if (Array.isArray(catalogs?.expenseCategories) && catalogs.expenseCategories.length) {
      return catalogs.expenseCategories.filter(
        (e) => e && e.active !== false && e.status !== 'cancelled' && !e.deletedAt && !e.deletedAtMs
      );
    }
    return EXPENSE_GROUPS.map((g, i) => ({
      id: `EXP-${i}`,
      name: g,
      kind: ['Mặt bằng', 'Nhân viên', 'Điện nước', 'Internet & POS'].includes(g) ? 'fixed' : 'variable',
    }));
  }, [catalogs]);

  const fixedExpenses = useMemo(() => dynamicExpenses.filter((e) => e.kind === 'fixed'), [dynamicExpenses]);
  const variableExpenses = useMemo(() => dynamicExpenses.filter((e) => e.kind !== 'fixed'), [dynamicExpenses]);
  const incomeSources = useMemo(
    () =>
      Array.isArray(catalogs?.incomeSources) && catalogs.incomeSources.length
        ? catalogs.incomeSources
        : ['Thu nợ khách', 'Thu đặt tiệc / ship', 'Hoàn tiền NCC', 'Thu khác'],
    [catalogs]
  );

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  const formatDateVN = (val) => {
    const parsed = parseDmyStrict(val);
    if (parsed) return parsed;
    const s = String(val || '').trim();
    return s;
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (cashbook || []).filter((c) => {
      if (c.type !== 'in' && c.type !== 'out') return false;
      const isCancelled = c.active === false || c.status === 'cancelled' || Boolean(c.deletedAt || c.deletedAtMs);
      if (statusFilter === 'active' && isCancelled) return false;
      if (statusFilter === 'cancelled' && !isCancelled) return false;
      const matchType = typeFilter === 'ALL' || c.type === typeFilter;
      const sourceMeta = resolveCashbookSourceMeta(c);
      const matchQ =
        !q ||
        (c.id || '').toLowerCase().includes(q) ||
        (c.title || '').toLowerCase().includes(q) ||
        (c.partner || '').toLowerCase().includes(q) ||
        (c.collectorName || '').toLowerCase().includes(q) ||
        (c.tripManifestId || '').toLowerCase().includes(q) ||
        (c.refContractId || '').toLowerCase().includes(q) ||
        (c.refExchangeId || '').toLowerCase().includes(q) ||
        (c.refProductionId || '').toLowerCase().includes(q) ||
        (c.refUtilityId || '').toLowerCase().includes(q) ||
        (c.refWaybillId || '').toLowerCase().includes(q) ||
        (c.refTicketId || '').toLowerCase().includes(q) ||
        (sourceMeta.label || '').toLowerCase().includes(q) ||
        (c.vehiclePlate || '').toLowerCase().includes(q) ||
        (c.routeName || '').toLowerCase().includes(q) ||
        (c.refCode || '').toLowerCase().includes(q);
      return matchType && matchQ;
    });
  }, [cashbook, query, typeFilter, statusFilter]);

  const cashTotals = useMemo(() => {
    const nonCancelled = filtered.filter(
      (c) => c.active !== false && c.status !== 'cancelled' && !c.deletedAt && !c.deletedAtMs
    );
    const totalIn = nonCancelled.filter((c) => c.type === 'in').reduce((s, c) => s + (Number(c.amount) || 0), 0);
    const totalOut = nonCancelled.filter((c) => c.type === 'out').reduce((s, c) => s + (Number(c.amount) || 0), 0);
    return { totalIn, totalOut, net: totalIn - totalOut };
  }, [filtered]);

  const printCashVoucher = (entry) => {
    if (!entry) return;
    setPrintCashTx(entry);
  };

  const effectiveCategories = useMemo(() => {
    const remote = Array.isArray(cashbookCategories) && cashbookCategories.length > 0
      ? cashbookCategories.filter(Boolean)
      : localCatsFallback;
    return remote;
  }, [cashbookCategories, localCatsFallback]);

  const activeCategories = useMemo(
    () =>
      effectiveCategories.filter(
        (c) => c && c.active !== false && c.status !== 'cancelled' && !c.deletedAt && !c.deletedAtMs
      ),
    [effectiveCategories]
  );

  const filteredCategories = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    return effectiveCategories.filter((c) => {
      const isCancelled = c.active === false || c.status === 'cancelled' || Boolean(c.deletedAt || c.deletedAtMs);
      if (catStatusFilter === 'active' && isCancelled) return false;
      if (catStatusFilter === 'cancelled' && !isCancelled) return false;
      if (catTypeFilter !== 'ALL' && c.type !== catTypeFilter) return false;
      const inPnl = c.includeInPnl !== false;
      if (catPnlFilter === 'pnl' && !inPnl) return false;
      if (catPnlFilter === 'non_pnl' && inPnl) return false;
      if (!q) return true;
      return (
        String(c.id || '').toLowerCase().includes(q) ||
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.pnlLabel || '').toLowerCase().includes(q)
      );
    });
  }, [effectiveCategories, catQuery, catTypeFilter, catPnlFilter, catStatusFilter]);

  const saveCategoryDoc = async (payload) => {
    if (typeof onSaveSubdoc === 'function') {
      return onSaveSubdoc('cashbookCategories', payload);
    }
    const saved = await saveWorkspaceSubdoc(wsId, 'cashbookCategories', payload, { isDemoMode });
    setLocalCatsFallback((prev) => {
      const exists = prev.some((x) => x.id === saved.id);
      return exists ? prev.map((x) => (x.id === saved.id ? { ...x, ...saved } : x)) : [saved, ...prev];
    });
    return saved;
  };

  const deleteCategoryDoc = async (catId) => {
    const softArchive = true;
    if (typeof onDeleteSubdoc === 'function') {
      return onDeleteSubdoc('cashbookCategories', catId, { softArchive });
    }
    await deleteWorkspaceSubdoc(wsId, 'cashbookCategories', catId, { isDemoMode, softArchive });
    setLocalCatsFallback((prev) =>
      prev.map((x) => (x.id === catId ? { ...x, active: false, status: 'cancelled', deletedAtMs: Date.now() } : x))
    );
  };

  const openCreateCatDrawer = () => {
    setEditingCat(null);
    setCatName('');
    setCatType('out');
    setCatPnlGroup('F');
    setCatIncludeInPnl(true);
    setCatNote('');
    setCatFormError('');
    setCatDrawerOpen(true);
  };

  const openEditCatDrawer = (cat) => {
    if (!cat) return;
    setEditingCat(cat);
    setCatName(cat.name || '');
    const t = cat.type === 'in' ? 'in' : 'out';
    setCatType(t);
    setCatPnlGroup(cat.pnlGroup || (t === 'in' ? 'G2' : 'F'));
    setCatIncludeInPnl(cat.includeInPnl !== false);
    setCatNote(cat.note || '');
    setCatFormError('');
    setCatDrawerOpen(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (catSaving) return;
    const cleanName = catName.trim();
    if (!cleanName) {
      setCatFormError('Vui lòng nhập tên loại phiếu Thu – Chi.');
      return;
    }
    setCatFormError('');
    setCatSaving(true);
    try {
      const nextId = editingCat?.id || generateRecordId('CBC');
      const payload = {
        ...(editingCat || {}),
        id: nextId,
        isDemo: editingCat?.isDemo !== undefined ? editingCat.isDemo : false,
        key: editingCat?.key || nextId.toLowerCase(),
        name: cleanName,
        type: catType,
        pnlGroup: catIncludeInPnl ? catPnlGroup : 'non_pnl',
        pnlLabel: getPnlLabelByGroup(catType, catPnlGroup, catIncludeInPnl),
        includeInPnl: Boolean(catIncludeInPnl),
        note: catNote.trim(),
        active: true,
        status: 'active',
      };
      await saveCategoryDoc(payload);
      onLogAudit?.(
        editingCat ? 'UPDATE' : 'CREATE',
        'Loại phiếu Thu – Chi',
        `${editingCat ? 'Cập nhật' : 'Thêm'} loại phiếu "${cleanName}" (${nextId}) • ${
          payload.includeInPnl ? 'Tính vào P&L' : 'Ngoài P&L'
        }`
      );
      onToast?.(
        editingCat ? `Đã cập nhật loại phiếu "${cleanName}".` : `Đã thêm loại phiếu "${cleanName}".`,
        'success'
      );
      setCatDrawerOpen(false);
    } catch (err) {
      setCatFormError(`Không thể lưu loại phiếu: ${translateAppError(err)}`);
    } finally {
      setCatSaving(false);
    }
  };

  const handleToggleCatPnl = async (cat) => {
    if (!cat || catSaving) return;
    setCatSaving(true);
    try {
      const nextInclude = cat.includeInPnl === false;
      const nextGroup = nextInclude
        ? cat.pnlGroup && cat.pnlGroup !== 'non_pnl'
          ? cat.pnlGroup
          : cat.type === 'in'
          ? 'G2'
          : 'F'
        : 'non_pnl';
      const payload = {
        ...cat,
        includeInPnl: nextInclude,
        pnlGroup: nextGroup,
        pnlLabel: getPnlLabelByGroup(cat.type, nextGroup, nextInclude),
      };
      await saveCategoryDoc(payload);
      onLogAudit?.(
        'UPDATE',
        'Loại phiếu Thu – Chi',
        `${nextInclude ? 'Bật' : 'Tắt'} hạch toán P&L cho "${cat.name}" (${cat.id})`
      );
      onToast?.(
        `Đã ${nextInclude ? 'bật' : 'tắt'} hạch toán P&L cho "${cat.name}".`,
        'success'
      );
    } catch (err) {
      onToast?.(`Lỗi cập nhật loại phiếu: ${translateAppError(err)}`, 'error');
    } finally {
      setCatSaving(false);
    }
  };

  const resetForm = () => {
    clearCbDraft();
    setShowExtended(false);
    setFormError('');
  };

  const openNewDrawer = () => {
    setFormError('');
    setShowExtended(false);
    setDrawerOpen(true);
  };

  const saveEntry = async ({ shouldPrint = false } = {}) => {
    if (saving) return;
    const cleanTitle = title.trim();
    const numericAmount = Number(amount);
    if (!cleanTitle) {
      setFormError('Vui lòng nhập nội dung giao dịch.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Vui lòng nhập số tiền hợp lệ lớn hơn 0.');
      return;
    }
    const rawDate = docDate.trim();
    const parsedDate = rawDate ? parseDmyStrict(rawDate) : getTodayDmy();
    if (!parsedDate) {
      setFormError('Ngày chứng từ phải đúng định dạng dd/mm/yyyy (ví dụ: 25/12/2026).');
      setShowExtended(true);
      return;
    }
    if (isDateLocked(parsedDate, resolvedSecurityConfig)) {
      setFormError(
        `Kỳ dữ liệu trước ngày ${formatLockYmdToDmy(resolvedSecurityConfig.lockBeforeDate)} đã được khóa sổ kế toán.`
      );
      return;
    }

    setFormError('');
    setSaving(true);
    try {
      const id = `TXN-${Date.now().toString().slice(-6)}`;
      const cleanRef = refCode.trim();
      const matchedOrder = (orders || []).find((o) => o.id === cleanRef);
      const matchedStockIn = (stockIns || []).find((s) => s.id === cleanRef);
      const refOrderId = matchedOrder?.id || (/^(POS|DH)-/i.test(cleanRef) ? cleanRef : '');
      const refStockInId = matchedStockIn?.id || (/^(STK|MFG|EXP|CHK)-/i.test(cleanRef) ? cleanRef : '');
      const matchedAccount = paymentAccounts.find((a) => a.label === accountLabel);
      const matchedExpCat =
        type === 'out' ? dynamicExpenses.find((e) => e.name === expenseGroup) : null;
      const matchedPartner =
        (partnerId && (partners || []).find((p) => p.id === partnerId)) ||
        (partners || []).find(
          (p) => partner.trim() && String(p.name || '').toLowerCase() === partner.trim().toLowerCase()
        );

      const matchedCatObj = effectiveCategories.find((c) => c.id === selectedCashbookCatId);
      const entry = {
        id,
        isDemo: false,
        type,
        ...(matchedCatObj ? { pnlGroup: matchedCatObj.pnlGroup || '', category: matchedCatObj.name } : {}),
        ...(type === 'out'
          ? { expenseGroup, categoryId: matchedCatObj?.id || matchedExpCat?.id || expenseGroup }
          : { categoryId: matchedCatObj?.id || title.trim() || 'CAT-THU-KHAC' }),
        accountId: matchedAccount?.id || (accountLabel.toLowerCase().includes('vietqr') ? 'bank' : 'cash'),
        accountLabel,
        title: cleanTitle,
        amount: numericAmount,
        partnerType,
        partnerId: matchedPartner?.id || partnerId || '',
        partner: partner.trim() || PARTNER_DEFAULT_NAMES[partnerType] || 'Khách lẻ',
        staffId: user?.uid || '',
        collectorName: collectorName.trim() || resolvedDefaultCollector,
        branchId: branchId || '',
        includeInPnl: Boolean(includeInPnl),
        refCode: cleanRef,
        refOrderId,
        refStockInId,
        note: txnNote.trim(),
        date: parsedDate,
        dateStr: parsedDate,
        time: getCurrentTimeHm(),
      };

      if (!isDemoMode && wsId && user?.uid) {
        await setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', id), {
          ...entry,
          createdAt: serverTimestamp(),
        });
      }
      onLocalAdd?.(entry);

      if (shouldPrint) {
        printCashVoucher(entry);
      }

      resetForm();
      setDrawerOpen(false);
    } catch (err) {
      setFormError(`Không thể lưu giao dịch: ${translateAppError(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await saveEntry({ shouldPrint: false });
  };

  const handleDelete = async (rowOrId) => {
    setOpenMenuId(null);
    const targetRow =
      rowOrId && typeof rowOrId === 'object'
        ? rowOrId
        : (cashbook || []).find((c) => c.id === rowOrId);
    const id = targetRow?.id || rowOrId;
    if (!id) return;
    if (
      targetRow &&
      isDateLocked(
        targetRow.dateStr || targetRow.date || targetRow.createdAt,
        resolvedSecurityConfig
      )
    ) {
      setPageError(
        `Kỳ dữ liệu trước ngày ${formatLockYmdToDmy(resolvedSecurityConfig.lockBeforeDate)} đã được khóa sổ kế toán.`
      );
      setTimeout(() => setPageError(''), 4000);
      return;
    }
    setPageError('');
    if (!isDemoMode && wsId && user?.uid) {
      await setDoc(
        doc(db, 'webapp_workspaces', wsId, 'cashbook', id),
        {
          active: false,
          status: 'cancelled',
          includeInPnl: false,
          cancelledAt: serverTimestamp(),
          deletedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    onLocalDelete?.(id);
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Unified Sticky Toolbar */}
      <header data-tour="cashbook-toolbar" className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          {subTab === 'list' ? (
            <>
              <div className="relative w-40 sm:w-44 xl:w-56 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm mã phiếu, nội dung..."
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
                label="Phân loại"
                value={typeFilter}
                onChange={setTypeFilter}
                options={[
                  { value: 'ALL', label: 'Tất cả' },
                  { value: 'in', label: 'Sổ Thu' },
                  { value: 'out', label: 'Sổ Chi' },
                ]}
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
            </>
          ) : (
            <>
              <div className="relative w-44 xl:w-56 min-w-0 shrink">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={catQuery}
                  onChange={(e) => setCatQuery(e.target.value)}
                  placeholder="Tìm tên loại phiếu, mã..."
                  className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                />
                {catQuery && (
                  <button
                    type="button"
                    onClick={() => setCatQuery('')}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <FilterDropdown
                label="Loại"
                value={catTypeFilter}
                onChange={setCatTypeFilter}
                options={[
                  { value: 'ALL', label: 'Tất cả' },
                  { value: 'in', label: 'Phiếu Thu' },
                  { value: 'out', label: 'Phiếu Chi' },
                ]}
              />
              <FilterDropdown
                label="Hạch toán P&L"
                value={catPnlFilter}
                onChange={setCatPnlFilter}
                options={[
                  { value: 'ALL', label: 'Tất cả' },
                  { value: 'pnl', label: 'Tính vào P&L' },
                  { value: 'non_pnl', label: 'Ngoài P&L' },
                ]}
              />
              <FilterDropdown
                label="Trạng thái"
                value={catStatusFilter}
                onChange={setCatStatusFilter}
                options={[
                  { value: 'active', label: 'Đang áp dụng' },
                  { value: 'cancelled', label: 'Đã hủy' },
                  { value: 'all', label: 'Tất cả' },
                ]}
              />
            </>
          )}

          {pageError && (
            <span className="text-xs font-medium text-rose-600 truncate">{pageError}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenTour && (
            <button
              type="button"
              onClick={() => onOpenTour(subTab === 'categories' ? 'cashbook_categories' : 'cashbook')}
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={subTab === 'categories' ? openCreateCatDrawer : openNewDrawer}
            title={subTab === 'categories' ? 'Thêm loại phiếu' : 'Ghi Thu / Chi'}
            aria-label={subTab === 'categories' ? 'Thêm loại phiếu' : 'Ghi Thu / Chi'}
            className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </header>

      {subTab === 'categories' ? (
        <div data-tour="cashbook-list" className="flex-1 min-h-0 overflow-auto">
          <MobileListView
            isEmpty={filteredCategories.length === 0}
            emptyText="Không tìm thấy loại phiếu Thu – Chi phù hợp."
          >
            {filteredCategories.map((cat) => {
              const isIn = cat.type === 'in';
              const isCancelled = cat.active === false || cat.status === 'cancelled' || Boolean(cat.deletedAt || cat.deletedAtMs);
              return (
                <MobileListRow
                  key={`mob-cat-${cat.id}`}
                  dimmed={isCancelled}
                  onClick={() => openEditCatDrawer(cat)}
                  title={cat.name}
                  rightTop={
                    <span className={isIn ? 'text-[var(--fdl-primary-text)]' : 'text-rose-600'}>
                      {isIn ? 'Phiếu Thu' : 'Phiếu Chi'}
                    </span>
                  }
                  subtitle={`${cat.id} • ${cat.pnlLabel || getPnlLabelByGroup(cat.type, cat.pnlGroup, cat.includeInPnl !== false)}`}
                  rightBottom={isCancelled ? 'Đã hủy' : cat.includeInPnl !== false ? 'Tính P&L' : 'Ngoài P&L'}
                />
              );
            })}
          </MobileListView>
          <table className="hidden md:table w-full text-left border-collapse">
            <thead>
              <tr className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-32 whitespace-nowrap">Mã</th>
                <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Tên loại phiếu Thu – Chi</th>
                <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-28 whitespace-nowrap">Phân loại</th>
                <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Nhóm báo cáo P&amp;L</th>
                <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-44 whitespace-nowrap">Tính vào Lãi / Lỗ (P&amp;L)</th>
                <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-10"></th>
              </tr>
            </thead>
            <tbody>
              {filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-xs font-light text-slate-900">
                    Không tìm thấy loại phiếu Thu – Chi phù hợp.
                  </td>
                </tr>
              ) : (
                filteredCategories.map((cat) => {
                  const inPnl = cat.includeInPnl !== false;
                  const isIn = cat.type === 'in';
                  const isCancelled = cat.active === false || cat.status === 'cancelled' || Boolean(cat.deletedAt || cat.deletedAtMs);
                  const menuOpen = openMenuId === `cat_${cat.id}`;
                  return (
                    <tr
                      key={cat.id}
                      onClick={() => openEditCatDrawer(cat)}
                      className={`group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${isCancelled ? 'opacity-60' : ''}`}
                    >
                      <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        <div>{cat.id}</div>
                        {isCancelled && <div className="font-sans text-[11px] font-semibold text-rose-600">Đã hủy</div>}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="text-[13px] font-medium text-slate-900">{cat.name}</div>
                        {cat.note && <div className="text-[11px] font-light text-slate-900">{cat.note}</div>}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                          <span className={`w-1.5 h-1.5 rounded-full ${isIn ? 'bg-[var(--fdl-primary)]' : 'bg-rose-500'}`} />
                          <span className={isIn ? 'text-[var(--fdl-primary-text)]' : 'text-rose-600'}>
                            {isIn ? 'Phiếu Thu' : 'Phiếu Chi'}
                          </span>
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-xs font-light text-slate-900 whitespace-nowrap">
                        {cat.pnlLabel || getPnlLabelByGroup(cat.type, cat.pnlGroup, inPnl)}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            disabled={catSaving || isCancelled}
                            checked={inPnl}
                            onChange={() => handleToggleCatPnl(cat)}
                            className="w-4 h-4 accent-[var(--fdl-primary)] cursor-pointer disabled:opacity-40"
                          />
                          <span className={`text-xs font-medium ${inPnl ? 'text-slate-900' : 'text-slate-500'}`}>
                            {inPnl ? 'Có tính P&L' : 'Ngoài P&L'}
                          </span>
                        </label>
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap relative" data-row-menu onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label={`Thao tác ${cat.id}`}
                          onClick={() => setOpenMenuId(menuOpen ? null : `cat_${cat.id}`)}
                          className="p-1.5 rounded-lg text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-700 hover:bg-slate-100 transition"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                        {menuOpen && (
                          <div className="absolute right-4 top-10 z-40 w-max min-w-[176px] rounded-xl border border-slate-200/90 bg-white shadow-xl p-1 text-left whitespace-nowrap animate-popover-in">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                openEditCatDrawer(cat);
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Pencil className="w-3.5 h-3.5 text-slate-500" />
                              <span>Xem / Sửa (Đổi tên)</span>
                            </button>
                            {!cat.system && !isCancelled && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setConfirmDeleteCat(cat);
                                }}
                                className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hủy / Ngừng áp dụng</span>
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Tổng Thu</p>
          <p
            className={
              'text-base font-bold font-heading text-emerald-700 tabular-nums mt-0.5' // semantic-status
            }
          >
            {formatVnd(cashTotals.totalIn)}
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Tổng Chi</p>
          <p className="text-base font-bold font-heading text-rose-600 tabular-nums mt-0.5">
            {formatVnd(cashTotals.totalOut)}
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Chênh lệch Thu – Chi</p>
          <p className={`text-base font-bold font-heading tabular-nums mt-0.5 ${cashTotals.net >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
            {formatVnd(cashTotals.net)}
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Số phiếu Thu / Chi</p>
          <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">{filtered.length} phiếu</p>
        </div>
      </div>

      {/* Full-Bleed Table (Desktop) + Flat Mobile List View (< md) */}
      <div data-tour="cashbook-list" className="flex-1 min-h-0 overflow-auto">
        <MobileListView
          isEmpty={filtered.length === 0}
          emptyText="Không có phiếu thu – chi nào phù hợp bộ lọc."
        >
          {filtered.map((c) => {
            const isCancelled = c.active === false || c.status === 'cancelled' || Boolean(c.deletedAt || c.deletedAtMs);
            const sourceMeta = resolveCashbookSourceMeta(c);
            const typeLabel = c.type === 'in' ? 'Thu tiền' : c.type === 'out' ? 'Chi tiền' : 'Công nợ';
            const typeDot = isCancelled ? 'bg-rose-500' : c.type === 'in' ? 'bg-emerald-600' : c.type === 'out' ? 'bg-rose-500' : 'bg-amber-500'; // semantic-status
            const amountColor = isCancelled ? 'text-slate-400 line-through' : c.type === 'in' ? 'text-emerald-700' : c.type === 'out' ? 'text-rose-600' : 'text-amber-600'; // semantic-status
            return (
                <MobileListRow
                key={c.id}
                dimmed={isCancelled}
                onClick={() => printCashVoucher(c)}
                title={c.title || c.id}
                rightTop={<span className={amountColor}>{formatVnd(c.amount)}</span>}
                subtitle={`${c.id || '-'} • ${c.dateStr || formatDateVN(c.date) || '-'}${c.partner ? ` • ${c.partner}` : ''}${sourceMeta.label ? ` • ${sourceMeta.label}${sourceMeta.refId && !sourceMeta.label.endsWith(sourceMeta.refId) ? ` ${sourceMeta.refId}` : ''}` : ''}${c.milestoneName ? ` (${c.milestoneName})` : ''}${c.vehiclePlate ? ` (${c.vehiclePlate})` : ''}`}
                rightBottom={
                  isCancelled ? (
                    <span className="text-[11px] font-semibold text-rose-600">Đã hủy</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700">
                      <span className={`w-1.5 h-1.5 rounded-full ${typeDot}`} />
                      {typeLabel}
                    </span>
                  )
                }
              />
            );
          })}
        </MobileListView>
        <table className="hidden md:table w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Mã phiếu</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Ngày</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Phân loại</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Nội dung</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">Đối tượng</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">Số tiền</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => {
              const isCancelled = c.active === false || c.status === 'cancelled' || Boolean(c.deletedAt || c.deletedAtMs);
              return (
              <tr
                key={c.id}
                onClick={() => printCashVoucher(c)}
                className={`group align-middle cursor-pointer hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${isCancelled ? 'opacity-65' : ''}`}
              >
                <td className="px-3.5 py-2.5 text-xs font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap">
                  <div>{c.id || '-'}</div>
                  {isCancelled && (
                    <div className="font-sans text-[11px] font-semibold text-rose-600">Đã hủy</div>
                  )}
                </td>
                <td className="px-3.5 py-2.5 text-xs font-light text-slate-900 tabular-nums whitespace-nowrap">
                  {c.dateStr || formatDateVN(c.date) || '-'}
                </td>
                <td className="px-3.5 py-2.5 text-xs font-medium whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        c.type === 'in'
                          ? 'bg-emerald-600' // semantic-status
                          : c.type === 'out'
                          ? 'bg-rose-500'
                          : 'bg-amber-500'
                      }`}
                    />
                    <span
                      className={
                        c.type === 'in'
                          ? 'text-emerald-700' // semantic-status
                          : c.type === 'out'
                          ? 'text-rose-600'
                          : 'text-amber-600'
                      }
                    >
                      {c.type === 'in' ? 'Thu tiền' : c.type === 'out' ? 'Chi tiền' : 'Công nợ'}
                    </span>
                  </span>
                </td>
                <td className="px-3.5 py-2.5 text-xs font-normal text-slate-900">
                  <div>{c.title}</div>
                  {(() => {
                    const sourceMeta = resolveCashbookSourceMeta(c);
                    if (c.source === 'trip_manifest' || c.tripManifestId) {
                      return (
                        <div className="text-[11px] font-mono font-light text-[var(--fdl-primary-text)] mt-0.5 tabular-nums">
                          <span className="font-sans font-semibold">{sourceMeta.label || 'Chuyến xe TRP-'}</span>
                          {c.tripManifestId ? `: ${c.tripManifestId}` : ''}
                          {c.vehiclePlate ? ` • ${c.vehiclePlate}` : ''}
                          {c.tripExpenses
                            ? ` (Dầu ${formatVnd(c.tripExpenses.fuel)} • Cầu đường ${formatVnd(c.tripExpenses.toll)}${Number(c.tripExpenses.other) > 0 ? ` • Khác ${formatVnd(c.tripExpenses.other)}` : ''})`
                            : ''}
                        </div>
                      );
                    }
                    if (sourceMeta.label && sourceMeta.sourceKey !== 'pos_order') {
                      return (
                        <div className="text-[11px] font-medium text-[var(--fdl-primary-text)] mt-0.5 inline-flex items-center gap-1.5 flex-wrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)] shrink-0" />
                          <span>{sourceMeta.label}</span>
                          {sourceMeta.refId && (
                            <span className="font-mono font-semibold text-slate-700">{sourceMeta.refId}</span>
                          )}
                          {c.milestoneName && <span className="text-slate-600">• {c.milestoneName}</span>}
                        </div>
                      );
                    }
                    if (c.source === 'pos_order' && (c.refOrderId || c.orderId)) {
                      return (
                        <div className="text-[11px] font-mono font-light text-slate-900 mt-0.5">
                          Đơn hàng: {c.refOrderId || c.orderId}
                        </div>
                      );
                    }
                    if (c.includeInPnl === false) {
                      return <div className="text-[11px] font-light text-slate-900 mt-0.5">Không tính Lãi/Lỗ</div>;
                    }
                    if (c.refOrderId || c.refStockInId) {
                      return (
                        <div className="text-[11px] font-mono font-light text-slate-900 mt-0.5">
                          Tham chiếu: {c.refOrderId || c.refStockInId}
                        </div>
                      );
                    }
                    return null;
                  })()}
                </td>
                <td className="px-3.5 py-2.5 text-xs font-normal text-slate-900">
                  <div>{c.partner || 'Khách lẻ'}</div>
                  {c.collectorName && (
                    <div className="text-[11px] font-light text-slate-900 mt-0.5">Người lập: {c.collectorName}</div>
                  )}
                </td>
                <td
                  className={`px-3.5 py-2.5 text-right text-xs font-medium tabular-nums whitespace-nowrap ${
                    c.type === 'in'
                      ? 'text-emerald-700' // semantic-status
                      : c.type === 'out'
                      ? 'text-rose-600'
                      : 'text-amber-600'
                  }`}
                >
                  {formatVnd(c.amount)}
                </td>
                <td className="px-3.5 py-2.5 text-right relative" data-row-menu onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setOpenMenuId(openMenuId === c.id ? null : c.id)}
                    className="p-1.5 rounded-lg text-slate-400 opacity-80 group-hover:opacity-100 hover:text-slate-700 hover:bg-slate-100 transition"
                    aria-label="Tùy chọn phiếu"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {openMenuId === c.id && (
                    <div className="absolute right-4 top-10 z-40 w-max min-w-[168px] rounded-xl border border-slate-200/90 bg-white shadow-xl p-1.5 text-left whitespace-nowrap animate-popover-in">
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          printCashVoucher(c);
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="w-3.5 h-3.5 text-slate-500" />
                        <span>Xem / In phiếu</span>
                      </button>
                      {!isCancelled && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            setConfirmDeleteRow(c);
                          }}
                          className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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
                <td colSpan={7} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                  Chưa có giao dịch thu chi nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
        </>
      )}

      <SideDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Ghi Phiếu Thu / Chi"
        subtitle="Ghi nhận dòng tiền và hạch toán sổ quỹ"
        onSubmit={handleSubmit}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => saveEntry({ shouldPrint: true })}
              className="h-9 px-3.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] hover:opacity-90 text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Lưu &amp; In phiếu</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold disabled:opacity-60"
            >
              Lưu Giao Dịch
            </button>
          </>
        }
      >
        {hasCbDraft && (
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-900">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
              <span>Đã lưu nháp</span>
            </span>
            <button
              type="button"
              onClick={() => {
                clearCbDraft();
                setFormError('');
              }}
              className="text-[11px] font-semibold text-rose-600 hover:underline"
            >
              Xóa nháp
            </button>
          </div>
        )}

        {formError && (
          <div className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-700">
            {formError}
          </div>
        )}

        {/* Tier 1: Always visible */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Loại giao dịch</label>
          <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-slate-100 p-0.5">
            {[
              { id: 'in', label: 'Thu tiền' },
              { id: 'out', label: 'Chi tiền' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updateCbDraft({ type: opt.id })}
                className={`h-8 rounded-md text-xs font-semibold transition ${
                  type === opt.id
                    ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {activeCategories.filter((c) => c.type === type).length > 0 && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Loại phiếu Thu – Chi</label>
            <SaasSelect
              value={selectedCashbookCatId}
              size="md"
              placeholder="Chọn loại phiếu Thu – Chi..."
              onChange={(cid) => {
                const found = activeCategories.find((c) => c.id === cid);
                updateCbDraft((prev) => ({
                  ...prev,
                  selectedCashbookCatId: cid,
                  ...(found
                    ? {
                        includeInPnl: found.includeInPnl !== false,
                        title: !String(prev.title || '').trim() ? found.name : prev.title,
                      }
                    : {}),
                }));
              }}
              options={[
                { value: '', label: '-- Chọn loại phiếu --' },
                ...activeCategories
                  .filter((c) => c.type === type)
                  .map((c) => ({
                    value: c.id,
                    label: `${c.name}${c.includeInPnl === false ? ' (Ngoài P&L)' : ''}`,
                  })),
              ]}
            />
          </div>
        )}

        {type === 'out' && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nhóm chi phí</label>
            <SaasSelect
              value={expenseGroup}
              size="md"
              onChange={(v) => updateCbDraft({ expenseGroup: v })}
              options={[
                ...variableExpenses.map((grp) => ({ value: grp.name, label: `Biến phí • ${grp.name}` })),
                ...fixedExpenses.map((grp) => ({ value: grp.name, label: `Định phí • ${grp.name}` })),
              ]}
            />
          </div>
        )}

        {type === 'in' && incomeSources.length > 0 && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Chọn nhanh nguồn thu</label>
            <SaasSelect
              value={incomeSources.includes(title) ? title : ''}
              size="md"
              placeholder="Chọn nguồn thu..."
              onChange={(v) => updateCbDraft({ title: v })}
              options={incomeSources.map((src) => ({ value: src, label: src }))}
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => updateCbDraft({ title: e.target.value })}
              placeholder={type === 'in' ? 'VD: Thu tiền đặt cọc, hoàn tiền...' : 'VD: Trả tiền điện, mua nguyên liệu...'}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Số tiền *</label>
            <input
              type="number"
              required
              min="1"
              value={amount}
              onChange={(e) => updateCbDraft({ amount: e.target.value })}
              placeholder="0"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Đối tượng nộp / nhận</label>
            <SaasSelect
              value={partnerType}
              size="md"
              onChange={(val) => updateCbDraft({ partnerType: val, partnerId: '' })}
              options={PARTNER_TYPE_OPTIONS}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tên đối tượng</label>
            <input
              type="text"
              value={partner}
              onChange={(e) => updateCbDraft({ partner: e.target.value, partnerId: '' })}
              placeholder={PARTNER_DEFAULT_NAMES[partnerType] || 'Nhập tên đối tượng'}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {(partnerType === 'customer' || partnerType === 'supplier') &&
              (partners || []).some(
                (p) =>
                  p &&
                  p.active !== false &&
                  p.status !== 'cancelled' &&
                  !p.deletedAt &&
                  !p.deletedAtMs &&
                  (partnerType === 'supplier' ? p.kind === 'supplier' : p.kind !== 'supplier')
              ) && (
                <div className="mt-1">
                  <SaasSelect
                    value={partnerId}
                    size="sm"
                    placeholder="Chọn từ danh bạ..."
                    onChange={(pid) => {
                      const found = (partners || []).find((p) => p.id === pid);
                      updateCbDraft((prev) => ({
                        ...prev,
                        partnerId: pid,
                        ...(found ? { partner: found.name || '' } : {}),
                      }));
                    }}
                    options={(partners || [])
                      .filter(
                        (p) =>
                          p &&
                          p.active !== false &&
                          p.status !== 'cancelled' &&
                          !p.deletedAt &&
                          !p.deletedAtMs &&
                          (partnerType === 'supplier' ? p.kind === 'supplier' : p.kind !== 'supplier')
                      )
                      .map((p) => ({ value: p.id, label: `${p.name}${p.phone ? ` (${p.phone})` : ''}` }))}
                  />
                </div>
              )}
          </div>
        </div>

        <label className="flex items-center gap-2.5 pt-3 border-t border-slate-100 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeInPnl}
            onChange={(e) => updateCbDraft({ includeInPnl: e.target.checked })}
            className="w-4 h-4 rounded border-slate-300 accent-[var(--fdl-primary)]"
          />
          <span className="text-xs font-medium text-slate-900">Hạch toán vào Báo cáo Lãi / Lỗ</span>
        </label>

        {/* Tier 2: Collapsible Extended Info (closed by default) */}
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
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tài khoản / Quỹ thanh toán</label>
                <SaasSelect
                  value={accountLabel}
                  size="md"
                  onChange={(v) => updateCbDraft({ accountLabel: v })}
                  options={paymentAccounts.map((acc) => ({ value: acc.label, label: acc.label }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày chứng từ (dd/mm/yyyy)</label>
                  <input
                    type="text"
                    value={docDate}
                    maxLength={10}
                    onChange={(e) => updateCbDraft({ docDate: e.target.value })}
                    onBlur={() => {
                      const parsed = parseDmyStrict(docDate);
                      if (parsed) updateCbDraft({ docDate: parsed });
                    }}
                    placeholder="dd/mm/yyyy"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Người lập phiếu</label>
                  <input
                    type="text"
                    value={collectorName}
                    onChange={(e) => updateCbDraft({ collectorName: e.target.value })}
                    placeholder="Chủ cửa hàng"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã tham chiếu / Số HĐ</label>
                  <input
                    type="text"
                    value={refCode}
                    onChange={(e) => updateCbDraft({ refCode: e.target.value })}
                    placeholder="VD: HD-0012"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú chi tiết</label>
                  <input
                    type="text"
                    value={txnNote}
                    onChange={(e) => updateCbDraft({ txnNote: e.target.value })}
                    placeholder="Ghi chú thêm..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </SideDrawer>

      {/* SideDrawer Thêm / Sửa Loại phiếu Thu – Chi */}
      <SideDrawer
        open={catDrawerOpen}
        onClose={() => !catSaving && setCatDrawerOpen(false)}
        title={editingCat ? `Sửa loại phiếu (${editingCat.id})` : 'Thêm loại phiếu Thu – Chi'}
        subtitle="Cấu hình nhóm sổ quỹ & tự động hạch toán vào Báo cáo Lãi / Lỗ"
        onSubmit={handleSaveCategory}
        footer={
          <>
            <button
              type="button"
              disabled={catSaving}
              onClick={() => setCatDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={catSaving}
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold"
            >
              {catSaving ? 'Đang lưu...' : editingCat ? 'Lưu thay đổi' : 'Lưu loại phiếu'}
            </button>
          </>
        }
      >
        {catFormError && (
          <div role="alert" className="border-l-2 border-rose-600 pl-3 py-1 text-xs font-medium text-rose-600">
            {catFormError}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tên loại phiếu Thu – Chi *</label>
          <input
            type="text"
            required
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="VD: Thu tiền đặt cọc, Chi sửa chữa thiết bị..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phân loại</label>
          <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-slate-100 p-0.5">
            {[
              { id: 'in', label: 'Phiếu Thu' },
              { id: 'out', label: 'Phiếu Chi' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={Boolean(editingCat?.system)}
                onClick={() => {
                  setCatType(opt.id);
                  setCatPnlGroup(opt.id === 'in' ? 'G2' : 'F');
                }}
                className={`h-8 rounded-md text-xs font-semibold transition ${
                  catType === opt.id
                    ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2.5 pt-3 border-t border-slate-100 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={catIncludeInPnl}
            onChange={(e) => setCatIncludeInPnl(e.target.checked)}
            className="w-4 h-4 accent-[var(--fdl-primary)]"
          />
          <span className="text-xs font-medium text-slate-900">
            Hạch toán vào Báo cáo Lãi / Lỗ (P&amp;L)
          </span>
        </label>

        {catIncludeInPnl && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nhóm trên Báo cáo P&amp;L</label>
            <SaasSelect
              size="md"
              value={catPnlGroup}
              onChange={setCatPnlGroup}
              options={PNL_GROUP_OPTIONS[catType] || PNL_GROUP_OPTIONS.out}
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Ghi chú</label>
          <input
            type="text"
            value={catNote}
            onChange={(e) => setCatNote(e.target.value)}
            placeholder="Mô tả ngắn quy tắc sử dụng..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(confirmDeleteCat)}
        tone="danger"
        title="Hủy / Ngừng áp dụng loại phiếu Thu – Chi?"
        description={
          confirmDeleteCat
            ? `Loại phiếu "${confirmDeleteCat.name}" (${confirmDeleteCat.id}) sẽ chuyển sang trạng thái Đã hủy và ẩn khỏi danh sách chọn. Các phiếu Thu – Chi đã lập trước đó vẫn được giữ nguyên.`
            : ''
        }
        confirmLabel="Xác nhận hủy"
        onClose={() => setConfirmDeleteCat(null)}
        onConfirm={async () => {
          if (confirmDeleteCat) {
            try {
              await deleteCategoryDoc(confirmDeleteCat.id);
              onLogAudit?.('CANCEL', 'Loại phiếu Thu – Chi', `Hủy / Ngừng áp dụng loại phiếu "${confirmDeleteCat.name}" (${confirmDeleteCat.id})`);
              onToast?.(`Đã hủy loại phiếu "${confirmDeleteCat.name}".`, 'success');
            } catch (err) {
              onToast?.(`Không thể hủy loại phiếu: ${translateAppError(err)}`, 'error');
            }
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteRow)}
        tone="danger"
        title="Xác nhận hủy phiếu Thu – Chi"
        description={
          confirmDeleteRow
            ? `Phiếu ${confirmDeleteRow.id} ("${confirmDeleteRow.title}" — ${formatVnd(confirmDeleteRow.amount)}) sẽ chuyển sang trạng thái Đã hủy và không tính vào dòng tiền / P&L.`
            : ''
        }
        confirmLabel="Xác nhận hủy phiếu"
        onClose={() => setConfirmDeleteRow(null)}
        onConfirm={() => {
          if (confirmDeleteRow) handleDelete(confirmDeleteRow);
        }}
      />

      {printCashTx && (
        <ReceiptModal
          docType={printCashTx.type === 'in' ? 'cash_in' : 'cash_out'}
          docData={{
            ...printCashTx,
            partnerName: printCashTx.partner || printCashTx.partnerName || '',
            reason: printCashTx.title || printCashTx.reason || printCashTx.note || '',
            paymentMethod: printCashTx.paymentMethod || printCashTx.accountId || 'cash',
            accountLabel:
              printCashTx.accountLabel ||
              paymentAccounts.find((a) => a.id === printCashTx.accountId)?.label ||
              '',
          }}
          workspace={workspace}
          shopBrand={shopBrand}
          preset={preset}
          onClose={() => setPrintCashTx(null)}
        />
      )}
    </div>
  );
}
