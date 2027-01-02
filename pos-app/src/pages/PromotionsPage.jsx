import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { HelpCircle, MoreVertical, Pencil, Plus, Power, Search, Trash2, X } from 'lucide-react';
import { db } from '../firebase';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import { loadPromotions, savePromotions } from '../services/quota';
import { translateAppError } from '../services/errorMessages';

const TARGET_OPTIONS = ['Toàn đơn hàng', 'Khách VIP / Sỉ', 'Theo Nhóm SP', 'Theo Kênh bán'];

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

const parseDigits = (raw) => String(raw || '').replace(/[^\d]/g, '');

const formatDigits = (raw) => {
  const num = Number(parseDigits(raw)) || 0;
  return num > 0 ? new Intl.NumberFormat('vi-VN').format(num) : '';
};

function getCleanPromoName(promo) {
  return (
    String(promo?.label || '')
      .replace(/\s*\(-[\d.,]+[%đd]\)\s*$/i, '')
      .trim() ||
    promo?.label ||
    'Khuyến mãi'
  );
}

function buildPromoDisplayLabel(name, type, valNum) {
  const clean = String(name || '').trim();
  if (!clean) return '';
  const suffix =
    type === 'percent'
      ? `(-${valNum}%)`
      : `(-${new Intl.NumberFormat('vi-VN').format(valNum)}đ)`;
  return clean.includes('(-') ? clean : `${clean} ${suffix}`;
}

export default function PromotionsPage({
  user = null,
  wsId = '',
  workspace = null,
  isDemoMode = false,
  roleMode = 'owner',
  onWorkspaceUpdate,
  onOpenTour,
  onLogAudit,
  onToast,
}) {
  const canEdit = roleMode === 'owner' || isDemoMode;

  const [promotions, setPromotions] = useState(() =>
    loadPromotions(wsId, workspace, { includeCancelled: true })
  );
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('not_cancelled'); // 'not_cancelled' | 'active' | 'inactive' | 'cancelled' | 'all'
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'percent' | 'amount'
  const [openMenuId, setOpenMenuId] = useState(null);
  const [saving, setSaving] = useState(false);

  // SideDrawer state (Add / Edit)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingPromo, setEditingPromo] = useState(null);
  const [formName, setFormName] = useState('');
  const [formTarget, setFormTarget] = useState('Toàn đơn hàng');
  const [formType, setFormType] = useState('percent');
  const [formVal, setFormVal] = useState('');
  const [formMinOrder, setFormMinOrder] = useState('');
  const [formReason, setFormReason] = useState('');
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState('');

  // ConfirmDialog state (Delete)
  const [confirmDeletePromo, setConfirmDeletePromo] = useState(null);

  useEffect(() => {
    setPromotions(loadPromotions(wsId, workspace, { includeCancelled: true }));
  }, [wsId, workspace]);

  useEffect(() => {
    if (!openMenuId) return undefined;
    const onDocDown = (e) => {
      if (!e.target?.closest?.('[data-row-menu]')) {
        setOpenMenuId(null);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (promotions || []).filter((pr) => {
      const isCancelled = pr.status === 'cancelled' || Boolean(pr.deletedAt || pr.deletedAtMs);
      const isActive = !isCancelled && pr.active !== false;
      if (statusFilter === 'not_cancelled' && isCancelled) return false;
      if (statusFilter === 'active' && !isActive) return false;
      if (statusFilter === 'inactive' && (isCancelled || pr.active !== false)) return false;
      if (statusFilter === 'cancelled' && !isCancelled) return false;
      if (typeFilter === 'percent' && pr.type !== 'percent') return false;
      if (typeFilter === 'amount' && pr.type !== 'amount') return false;
      if (!q) return true;
      return (
        String(pr.id || '').toLowerCase().includes(q) ||
        String(pr.label || '').toLowerCase().includes(q) ||
        String(pr.target || '').toLowerCase().includes(q) ||
        String(pr.reason || '').toLowerCase().includes(q)
      );
    });
  }, [promotions, query, statusFilter, typeFilter]);

  const persistPromotions = async (next, auditAction, auditSummary, successToast) => {
    if (!canEdit) return false;
    setSaving(true);
    try {
      if (!isDemoMode && wsId && user?.uid && roleMode === 'owner') {
        await setDoc(
          doc(db, 'webapp_workspaces', wsId),
          {
            ownerUid: user.uid,
            appId: 'pos',
            promotions: next,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      setPromotions(next);
      savePromotions(wsId, next);
      onWorkspaceUpdate?.({ promotions: next });
      if (auditSummary) {
        onLogAudit?.(auditAction, 'Khuyến mãi', auditSummary);
      }
      if (successToast) {
        onToast?.(successToast, 'success');
      }
      return true;
    } catch (err) {
      onToast?.(
        `Không thể lưu khuyến mãi lên máy chủ: ${translateAppError(err)}`,
        'error'
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openCreateDrawer = () => {
    if (!canEdit) return;
    setEditingPromo(null);
    setFormName('');
    setFormTarget('Toàn đơn hàng');
    setFormType('percent');
    setFormVal('');
    setFormMinOrder('');
    setFormReason('');
    setFormStartDate('');
    setFormEndDate('');
    setFormActive(true);
    setFormError('');
    setDrawerOpen(true);
  };

  const openEditDrawer = (promo) => {
    if (!canEdit || !promo) return;
    setOpenMenuId(null);
    setEditingPromo(promo);
    setFormName(getCleanPromoName(promo));
    setFormTarget(promo.target || 'Toàn đơn hàng');
    setFormType(promo.type === 'amount' ? 'amount' : 'percent');
    setFormVal(promo.val ? String(promo.val) : '');
    setFormMinOrder(Number(promo.minOrder) > 0 ? String(promo.minOrder) : '');
    setFormReason(promo.reason || '');
    setFormStartDate(promo.startDate || '');
    setFormEndDate(promo.endDate || '');
    setFormActive(promo.active !== false);
    setFormError('');
    setDrawerOpen(true);
  };

  const handleSavePromo = async (e) => {
    e.preventDefault();
    if (!canEdit || saving) return;
    setFormError('');

    const cleanName = formName.trim();
    const valNum = Number(parseDigits(formVal)) || 0;
    const minOrderNum = Number(parseDigits(formMinOrder)) || 0;

    if (!cleanName) {
      setFormError('Vui lòng nhập tên chương trình khuyến mãi.');
      return;
    }
    if (valNum <= 0) {
      setFormError('Vui lòng nhập mức giảm lớn hơn 0.');
      return;
    }
    if (formType === 'percent' && valNum > 100) {
      setFormError('Mức giảm theo phần trăm không được vượt quá 100%.');
      return;
    }

    const existingIds = new Set((promotions || []).map((p) => p.id));
    let nextId = editingPromo?.id;
    if (!nextId) {
      let seq = Number(Date.now().toString().slice(-6));
      nextId = `PRM-${String(seq).padStart(6, '0')}`;
      while (existingIds.has(nextId)) {
        seq = (seq + 1) % 1000000;
        nextId = `PRM-${String(seq).padStart(6, '0')}`;
      }
    }

    const record = {
      ...(editingPromo || {}),
      id: nextId,
      isDemo: editingPromo?.isDemo !== undefined ? editingPromo.isDemo : false,
      label: buildPromoDisplayLabel(cleanName, formType, valNum),
      type: formType,
      val: valNum,
      target: formTarget || 'Toàn đơn hàng',
      minOrder: minOrderNum,
      startDate: formStartDate.trim(),
      endDate: formEndDate.trim(),
      reason: formReason.trim() || cleanName,
      active: Boolean(formActive),
      status: formActive ? 'active' : 'paused',
    };

    const next = editingPromo
      ? promotions.map((p) => (p.id === editingPromo.id ? record : p))
      : [...promotions, record];

    const ok = await persistPromotions(
      next,
      editingPromo ? 'UPDATE' : 'CREATE',
      editingPromo
        ? `Cập nhật khuyến mãi "${cleanName}" (${nextId})`
        : `Thêm khuyến mãi "${cleanName}" (${nextId})`,
      editingPromo ? `Đã cập nhật "${cleanName}".` : `Đã thêm "${cleanName}".`
    );
    if (ok) {
      setDrawerOpen(false);
    }
  };

  const handleToggleActive = async (promo) => {
    if (!canEdit || !promo || promo.status === 'cancelled' || promo.deletedAt || promo.deletedAtMs || saving) return;
    setOpenMenuId(null);
    const nextActive = promo.active === false;
    const next = promotions.map((p) =>
      p.id === promo.id ? { ...p, active: nextActive, status: nextActive ? 'active' : 'paused' } : p
    );
    const cleanName = getCleanPromoName(promo);
    await persistPromotions(
      next,
      'UPDATE',
      `${nextActive ? 'Bật' : 'Tạm tắt'} khuyến mãi "${cleanName}" (${promo.id})`,
      `${nextActive ? 'Đã bật' : 'Đã tạm tắt'} "${cleanName}".`
    );
  };

  const handleDeletePromo = async (promo) => {
    if (!canEdit || !promo || saving) return;
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    const next = promotions.map((p) =>
      p.id === promo.id
        ? { ...p, active: false, status: 'cancelled', deletedAt: nowIso, deletedAtMs: nowMs }
        : p
    );
    const cleanName = getCleanPromoName(promo);
    await persistPromotions(
      next,
      'CANCEL',
      `Hủy khuyến mãi "${cleanName}" (${promo.id})`,
      `Đã hủy chương trình "${cleanName}".`
    );
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng chuẩn Archetype 1 */}
      <header data-tour="promo-toolbar" className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <div className="relative w-40 sm:w-44 xl:w-56 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã, tên chương trình..."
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
            label="Trạng thái"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'not_cancelled', label: 'Đang hoạt động' },
              { value: 'active', label: 'Đang bật' },
              { value: 'inactive', label: 'Tạm tắt' },
              { value: 'cancelled', label: 'Đã hủy' },
              { value: 'all', label: 'Tất cả' },
            ]}
          />

          <FilterDropdown
            label="Loại giảm"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: 'all', label: 'Tất cả' },
              { value: 'percent', label: 'Theo phần trăm (%)' },
              { value: 'amount', label: 'Theo số tiền (đ)' },
            ]}
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenTour && (
            <button
              type="button"
              onClick={() => onOpenTour('promotions')}
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className="h-9 w-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-[var(--fdl-primary-text)] inline-flex items-center justify-center transition shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              data-tour="promo-add-btn"
              disabled={saving}
              onClick={openCreateDrawer}
              title="Thêm khuyến mãi"
              aria-label="Thêm khuyến mãi"
              className="h-9 w-9 rounded-lg bg-white border border-[var(--fdl-primary)] text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)] inline-flex items-center justify-center transition shrink-0 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {!canEdit && (
        <div className="mx-5 mt-3 border-l-2 border-amber-500 pl-3 py-1 text-xs text-slate-900 shrink-0">
          Chế độ chỉ xem: Chỉ Chủ cửa hàng mới được thêm/sửa/xóa chương trình khuyến mãi.
        </div>
      )}

      {/* Full-Bleed Table (Desktop) + Flat Mobile List View (< md) */}
      <div data-tour="promo-list" className="flex-1 min-h-0 overflow-auto">
        <MobileListView
          isEmpty={filtered.length === 0}
          emptyText={
            promotions.length === 0
              ? 'Chưa có chương trình khuyến mãi nào.'
              : 'Không tìm thấy chương trình khuyến mãi phù hợp với bộ lọc hiện tại.'
          }
        >
          {filtered.map((p) => {
            const isCancelled = p.status === 'cancelled' || Boolean(p.deletedAt || p.deletedAtMs);
            const isActive = !isCancelled && p.active !== false;
            const discountText =
              p.type === 'percent' ? `-${Number(p.val ?? p.value) || 0}%` : `-${formatVnd(p.val ?? p.value ?? 0)}`;
            return (
              <MobileListRow
                key={`mob-${p.id}`}
                dimmed={!isActive}
                onClick={canEdit ? () => openEditDrawer(p) : undefined}
                title={getCleanPromoName(p)}
                rightTop={discountText}
                subtitle={`${p.id} • ${p.target || 'Toàn đơn hàng'}`}
                rightBottom={isCancelled ? 'Đã hủy' : isActive ? 'Đang bật' : 'Tạm tắt'}
              />
            );
          })}
        </MobileListView>
        <table className="hidden md:table w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-32 whitespace-nowrap">
                Mã
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">
                Tên chương trình
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">
                Áp dụng cho
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">
                Mức giảm
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right whitespace-nowrap">
                Đơn tối thiểu
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">
                Hiệu lực / Ghi chú bill
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-36 whitespace-nowrap">
                Trạng thái
              </th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-12" />
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-12 text-center text-xs font-light text-slate-900">
                  {promotions.length === 0
                    ? 'Chưa có chương trình khuyến mãi nào.'
                    : 'Không tìm thấy chương trình khuyến mãi phù hợp với bộ lọc hiện tại.'}
                </td>
              </tr>
            ) : (
              filtered.map((pr) => {
                const isCancelled = pr.status === 'cancelled' || Boolean(pr.deletedAt || pr.deletedAtMs);
                const isActive = !isCancelled && pr.active !== false;
                const cleanName = getCleanPromoName(pr);
                const hasDateRange = Boolean(pr.startDate || pr.endDate);
                return (
                  <tr
                    key={pr.id}
                    onClick={canEdit ? () => openEditDrawer(pr) : undefined}
                    className={`group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors ${
                      canEdit ? 'cursor-pointer' : ''
                    } ${!isActive ? 'opacity-65' : ''}`}
                  >
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                      <div>{pr.id}</div>
                      {isCancelled && (
                        <div className="font-sans text-[11px] font-semibold text-rose-600">Đã hủy</div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-[13px] font-medium text-slate-900">
                      {cleanName}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-900 font-light whitespace-nowrap">
                      {pr.target || 'Toàn đơn hàng'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-xs font-semibold text-[var(--fdl-primary-text)] tabular-nums whitespace-nowrap">
                      {pr.type === 'percent' ? `-${pr.val}%` : `-${formatVnd(pr.val)}`}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-xs font-light text-slate-900 tabular-nums whitespace-nowrap">
                      {Number(pr.minOrder) > 0 ? formatVnd(pr.minOrder) : 'Không giới hạn'}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-900 font-light">
                      <div>{pr.reason || '—'}</div>
                      {hasDateRange && (
                        <div className="text-[11px] font-mono font-light text-slate-900 tabular-nums">
                          {pr.startDate || '...'} – {pr.endDate || '...'}
                        </div>
                      )}
                    </td>
                    <td
                      className="px-3.5 py-2.5 whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {isCancelled ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                          <span>Đã hủy</span>
                        </span>
                      ) : canEdit ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleToggleActive(pr)}
                          title={isActive ? 'Bấm để tạm tắt' : 'Bấm để kích hoạt'}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900 hover:text-[var(--fdl-primary-text)] transition"
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isActive ? 'bg-[var(--fdl-primary)]' : 'bg-slate-400'
                            }`}
                          />
                          <span>{isActive ? 'Đang bật' : 'Tạm tắt'}</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isActive ? 'bg-[var(--fdl-primary)]' : 'bg-slate-400'
                            }`}
                          />
                          <span>{isActive ? 'Đang bật' : 'Tạm tắt'}</span>
                        </span>
                      )}
                    </td>
                    <td
                      data-row-menu
                      className="px-3.5 py-2.5 text-right whitespace-nowrap relative"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canEdit && (
                        <div className="relative inline-block text-left">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId((cur) => (cur === pr.id ? null : pr.id))
                            }
                            aria-label={`Thao tác ${cleanName}`}
                            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 opacity-80 group-hover:opacity-100 transition"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {openMenuId === pr.id && (
                            <div className="absolute right-0 top-8 z-40 w-48 rounded-lg border border-slate-200 bg-white shadow-lg py-1 text-xs animate-popover-in">
                              <button
                                type="button"
                                onClick={() => openEditDrawer(pr)}
                                className="w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                              >
                                <Pencil className="w-3.5 h-3.5 text-slate-500" />
                                <span>Xem / Chỉnh sửa</span>
                              </button>
                              {!isCancelled && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleActive(pr)}
                                    className="w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                  >
                                    <Power className="w-3.5 h-3.5 text-slate-500" />
                                    <span>{isActive ? 'Tạm tắt' : 'Bật lại'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setConfirmDeletePromo(pr);
                                    }}
                                    className="w-full px-3 py-1.5 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Hủy chương trình</span>
                                  </button>
                                </>
                              )}
                            </div>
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

      {/* SideDrawer Thêm / Sửa Khuyến mãi */}
      <SideDrawer
        open={drawerOpen}
        onClose={() => !saving && setDrawerOpen(false)}
        title={
          editingPromo
            ? `Sửa khuyến mãi (${editingPromo.id})`
            : 'Thêm chương trình khuyến mãi'
        }
        subtitle="Đồng bộ trực tiếp ra quầy bán hàng POS"
        onSubmit={handleSavePromo}
        footer={
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => setDrawerOpen(false)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold transition"
            >
              {saving ? 'Đang lưu...' : editingPromo ? 'Lưu thay đổi' : 'Lưu khuyến mãi'}
            </button>
          </>
        }
      >
        {formError && (
          <div
            role="alert"
            className="border-l-2 border-red-600 pl-3 py-1 text-xs font-medium text-red-600"
          >
            {formError}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Tên chương trình *
          </label>
          <input
            type="text"
            required
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            placeholder="Ví dụ: Giờ vàng buổi chiều"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Áp dụng cho
            </label>
            <SaasSelect
              size="md"
              accentColor="var(--fdl-primary, #334155)"
              value={formTarget}
              onChange={setFormTarget}
              options={TARGET_OPTIONS}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Kiểu &amp; Giá trị giảm *
            </label>
            <div className="flex gap-1.5">
              <SaasSelect
                size="md"
                accentColor="var(--fdl-primary, #334155)"
                value={formType}
                onChange={setFormType}
                options={[
                  { value: 'percent', label: '%' },
                  { value: 'amount', label: 'đ' },
                ]}
                className="w-16 shrink-0"
              />
              <input
                type="text"
                inputMode="numeric"
                required
                value={formType === 'amount' ? formatDigits(formVal) : formVal}
                onChange={(e) => setFormVal(parseDigits(e.target.value))}
                placeholder={formType === 'percent' ? '10' : '15.000'}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-right text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Đơn tối thiểu (đ)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={formatDigits(formMinOrder)}
              onChange={(e) => setFormMinOrder(parseDigits(e.target.value))}
              placeholder="0"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-right text-slate-900 placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Ghi chú in bill
            </label>
            <input
              type="text"
              value={formReason}
              onChange={(e) => setFormReason(e.target.value)}
              placeholder="Hiển thị trên hóa đơn"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Từ ngày
            </label>
            <input
              type="text"
              value={formStartDate}
              onChange={(e) => setFormStartDate(e.target.value)}
              placeholder="dd/mm/yyyy"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Đến ngày
            </label>
            <input
              type="text"
              value={formEndDate}
              onChange={(e) => setFormEndDate(e.target.value)}
              placeholder="dd/mm/yyyy"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
          </div>
        </div>

        <label className="pt-2 border-t border-slate-100 flex items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={formActive}
            onChange={(e) => setFormActive(e.target.checked)}
            className="w-4 h-4 accent-[var(--fdl-primary)]"
          />
          <span className="text-xs font-medium text-slate-900">
            Đang kích hoạt (hiển thị tại quầy POS)
          </span>
        </label>
      </SideDrawer>

      {/* ConfirmDialog Hủy */}
      <ConfirmDialog
        open={Boolean(confirmDeletePromo)}
        tone="danger"
        title="Hủy chương trình khuyến mãi?"
        description={
          confirmDeletePromo
            ? `Chương trình "${getCleanPromoName(confirmDeletePromo)}" (${confirmDeletePromo.id}) sẽ chuyển sang trạng thái Đã hủy và ẩn khỏi danh sách áp dụng tại quầy POS.`
            : ''
        }
        confirmLabel="Hủy chương trình"
        cancelLabel="Đóng"
        onConfirm={() => {
          if (confirmDeletePromo) {
            handleDeletePromo(confirmDeletePromo);
          }
        }}
        onClose={() => setConfirmDeletePromo(null)}
      />
    </div>
  );
}
