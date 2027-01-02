import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Baby,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Eye,
  GraduationCap,
  HeartPulse,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Stethoscope,
  UserCheck,
  X,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import FilterDropdown from '../components/FilterDropdown';
import MobileListView, { MobileListRow } from '../components/MobileListCard';
import SaasSelect from '../components/SaaSSelect';
import SideDrawer from '../components/SideDrawer';
import {
  checkInCustomerPackageTransaction,
  generateRecordId,
  sanitizeModuleImageUrl,
  saveServicePackageTransaction,
} from '../services/posStore';
import { buildVietQrUrl, getTodayKey } from '../services/quota';
import {
  computeSessionExpiryIso,
  isSessionPackageExpired,
} from '../services/sessionPackages';
import { isSoftDeletedRecord } from '../services/setupProgress';
import { resizeImageToDataUrl } from '../services/shopTheme';
import { translateAppError } from '../services/errorMessages';

const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0)) + ' đ';

function isoToDmy(iso) {
  const s = String(iso || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return s.split('-').reverse().join('/');
}

function suggestBabyDiaperAndMilk(ageMonths, weightKg) {
  const kg = Number(weightKg) || 0;
  const months = Number(ageMonths) || 0;
  let diaperSize = 'NB (Dưới 5kg)';
  if (kg >= 15) diaperSize = 'XXL / XXXL (>= 15kg)';
  else if (kg >= 12) diaperSize = 'XL (12 - 17kg)';
  else if (kg >= 9) diaperSize = 'L (9 - 14kg)';
  else if (kg >= 6) diaperSize = 'M (6 - 11kg)';
  else if (kg >= 4) diaperSize = 'S (4 - 8kg)';

  let milkStep = 'Số 1 (0 - 6 tháng)';
  if (months >= 24) milkStep = 'Số 4 / Sữa tươi (> 2 tuổi)';
  else if (months >= 12) milkStep = 'Số 3 (1 - 2 tuổi)';
  else if (months >= 6) milkStep = 'Số 2 (6 - 12 tháng)';

  return { diaperSize, milkStep };
}

const TOOTH_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8];

export default function ServicePackagesPage({
  user = null,
  wsId = '',
  workspace = null,
  isDemoMode = false,
  preset = null,
  industryId = '',
  servicePackages = [],
  moduleCollections = null,
  partners = [],
  products = [],
  staffList = [],
  shopBrand = null,
  onSaveSubdoc,
  onOpenTour,
  onLogAudit,
  onToast,
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [saving, setSaving] = useState(false);

  // Drawers
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [checkInPkg, setCheckInPkg] = useState(null);
  const [checkInTab, setCheckInTab] = useState('service'); // 'service' | 'emr' | 'baby' | 'class'
  const [vietQrPkg, setVietQrPkg] = useState(null);
  const [transferPkg, setTransferPkg] = useState(null);
  const [transferTargetClass, setTransferTargetClass] = useState('');
  const [confirmFreezePkg, setConfirmFreezePkg] = useState(null);

  // Create form
  const [createForm, setCreateForm] = useState({
    customerId: '',
    customerName: '',
    customerPhone: '',
    productId: '',
    packageName: '',
    totalSessions: 10,
    validityDays: 180,
    price: 1500000,
    className: '',
    allergyNote: '',
  });

  // Check-in form
  const [checkInForm, setCheckInForm] = useState({
    staffId: '',
    assistantStaffId: '',
    saleStaffId: '',
    primaryCommPct: 10,
    assistantCommPct: 5,
    saleCommPct: 5,
    tipAmount: 0,
    note: '',
    technicalFormula: '',
    inBodyWeight: '',
    inBodyFatPct: '',
    inBodyMuscleKg: '',
    beforePhotoUrl: '',
    afterPhotoUrl: '',
    // EMR / Dental / Refraction / Pet
    symptoms: '',
    diagnosis: '',
    allergyAlert: '',
    selectedTeeth: [],
    refractionOdSphere: '',
    refractionOdCyl: '',
    refractionOdAxis: '',
    refractionOsSphere: '',
    refractionOsCyl: '',
    refractionOsAxis: '',
    refractionPd: '',
    petVaccineName: '',
    petNextVaccineDate: '',
    // Mom & Baby
    babyAgeMonths: '',
    babyWeightKg: '',
    // Education / Preschool
    attendanceStatus: 'present',
    pickupPerson: '',
    lunchIncluded: true,
  });

  const activeCustomers = useMemo(
    () => (partners || []).filter((p) => p && p.kind !== 'supplier' && !isSoftDeletedRecord(p)),
    [partners]
  );

  const activeStaff = useMemo(
    () => (staffList || []).filter((s) => s && !isSoftDeletedRecord(s) && s.status !== 'inactive'),
    [staffList]
  );

  const packageProducts = useMemo(
    () =>
      (products || []).filter(
        (p) => p && !isSoftDeletedRecord(p) && !p.isMaterial && !p.isSemiFinished
      ),
    [products]
  );

  // Merge standalone service_packages + partner.sessionPackages seamlessly
  const mergedPackages = useMemo(() => {
    const rawSub =
      Array.isArray(servicePackages) && servicePackages.length > 0
        ? servicePackages
        : Array.isArray(moduleCollections?.service_packages)
        ? moduleCollections.service_packages
        : [];

    const byId = new Map();
    rawSub.forEach((pkg) => {
      if (!pkg || isSoftDeletedRecord(pkg) || pkg.status === 'cancelled') return;
      const partner = activeCustomers.find((c) => c.id === pkg.customerId);
      byId.set(pkg.id, {
        ...pkg,
        customerName: pkg.customerName || partner?.name || 'Khách hàng',
        customerPhone: pkg.customerPhone || partner?.phone || '',
        allergyAlert: pkg.allergyAlert || partner?.allergyNote || '',
        _partner: partner || null,
      });
    });

    activeCustomers.forEach((cust) => {
      (cust.sessionPackages || []).forEach((sp) => {
        if (!sp || sp.status === 'cancelled') return;
        const prev = byId.get(sp.id) || {};
        byId.set(sp.id, {
          ...prev,
          ...sp,
          customerId: cust.id,
          customerName: cust.name || prev.customerName || 'Khách hàng',
          customerPhone: cust.phone || prev.customerPhone || '',
          allergyAlert: sp.allergyAlert || cust.allergyNote || prev.allergyAlert || '',
          _partner: cust,
        });
      });
    });

    const todayIso = getTodayKey();
    return Array.from(byId.values()).map((pkg) => {
      const total = Math.max(1, Number(pkg.totalSessions) || 1);
      const used = Math.max(0, Math.min(total, Number(pkg.usedSessions) || 0));
      const remaining = Math.max(0, total - used);
      const expired = isSessionPackageExpired(pkg, todayIso);
      const isFrozen = pkg.status === 'frozen';
      const isDone = remaining <= 0 || pkg.status === 'completed';
      const isLow = !isFrozen && !expired && !isDone && remaining <= 2;

      let derivedStatus = 'active';
      if (isFrozen) derivedStatus = 'frozen';
      else if (expired) derivedStatus = 'expired';
      else if (isDone) derivedStatus = 'completed';
      else if (isLow) derivedStatus = 'low';

      return {
        ...pkg,
        totalSessions: total,
        usedSessions: used,
        remainingSessions: remaining,
        derivedStatus,
      };
    });
  }, [servicePackages, moduleCollections?.service_packages, activeCustomers]);

  const kpis = useMemo(() => {
    let total = mergedPackages.length;
    let activeCount = 0;
    let lowCount = 0;
    let frozenCount = 0;
    mergedPackages.forEach((p) => {
      if (p.derivedStatus === 'active' || p.derivedStatus === 'low') activeCount += 1;
      if (p.derivedStatus === 'low') lowCount += 1;
      if (p.derivedStatus === 'frozen') frozenCount += 1;
    });
    return { total, activeCount, lowCount, frozenCount };
  }, [mergedPackages]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mergedPackages.filter((p) => {
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'low' && p.derivedStatus !== 'low') return false;
        if (statusFilter === 'frozen' && p.derivedStatus !== 'frozen') return false;
        if (statusFilter === 'expired' && p.derivedStatus !== 'expired') return false;
        if (statusFilter === 'active' && !['active', 'low'].includes(p.derivedStatus)) return false;
      }
      if (!q) return true;
      return (
        String(p.id || '').toLowerCase().includes(q) ||
        String(p.customerName || '').toLowerCase().includes(q) ||
        String(p.customerPhone || '').toLowerCase().includes(q) ||
        String(p.packageName || '').toLowerCase().includes(q) ||
        String(p.className || '').toLowerCase().includes(q)
      );
    });
  }, [mergedPackages, statusFilter, query]);

  const openCheckInDrawer = (pkg) => {
    const ind = String(industryId || workspace?.industryId || '').toLowerCase();
    const defaultTab =
      ind === 'medical_clinic'
        ? 'emr'
        : ind === 'mom_baby'
        ? 'baby'
        : ind === 'education_tutoring'
        ? 'class'
        : 'service';
    setCheckInTab(defaultTab);
    setCheckInPkg(pkg);
    setCheckInForm((prev) => ({
      ...prev,
      staffId: activeStaff[0]?.id || '',
      assistantStaffId: '',
      saleStaffId: '',
      tipAmount: 0,
      note: '',
      allergyAlert: pkg.allergyAlert || '',
      beforePhotoUrl: '',
      afterPhotoUrl: '',
      selectedTeeth: Array.isArray(pkg.lastEmr?.selectedTeeth) ? pkg.lastEmr.selectedTeeth : [],
      babyAgeMonths: pkg.lastBabyProfile?.ageMonths || '',
      babyWeightKg: pkg.lastBabyProfile?.weightKg || '',
    }));
  };

  const handleUploadPhoto = async (field, file) => {
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 260);
      setCheckInForm((p) => ({ ...p, [field]: dataUrl }));
      onToast?.('Đã tải ảnh lên hồ sơ buổi.', 'success');
    } catch {
      onToast?.('Không thể đọc file ảnh.', 'error');
    }
  };

  const handleCreatePackage = async (e) => {
    e?.preventDefault?.();
    if (saving) return;
    const cust = activeCustomers.find((c) => c.id === createForm.customerId);
    const cleanName = (cust?.name || createForm.customerName || '').trim();
    if (!cleanName) {
      onToast?.('Vui lòng chọn hoặc nhập tên khách hàng / học viên.', 'error');
      return;
    }
    const cleanPkgName = createForm.packageName.trim();
    if (!cleanPkgName) {
      onToast?.('Vui lòng nhập tên gói liệu trình / khóa học.', 'error');
      return;
    }

    const todayIso = getTodayKey();
    const pkgId = generateRecordId('PKG');
    const newPkg = {
      id: pkgId,
      customerId: cust?.id || '',
      customerName: cleanName,
      customerPhone: (cust?.phone || createForm.customerPhone || '').trim(),
      productId: createForm.productId || '',
      packageName: cleanPkgName,
      totalSessions: Math.max(1, Number(createForm.totalSessions) || 1),
      usedSessions: 0,
      price: Math.max(0, Number(createForm.price) || 0),
      purchasedAt: todayIso,
      purchasedDateStr: isoToDmy(todayIso),
      expiryDate: computeSessionExpiryIso(todayIso, Number(createForm.validityDays) || 180),
      className: createForm.className.trim(),
      allergyAlert: createForm.allergyNote.trim(),
      status: 'active',
    };

    setSaving(true);
    try {
      await saveServicePackageTransaction({
        wsId,
        pkg: newPkg,
        isDemoMode: !user || isDemoMode || !wsId,
      });
      await onSaveSubdoc?.('service_packages', { ...newPkg, isDemo: false, active: true });
      onLogAudit?.('CREATE', 'Thẻ liệu trình', `Tạo thẻ ${pkgId} (${cleanPkgName}) cho ${cleanName}`);
      onToast?.(`Đã tạo thẻ ${pkgId} (${newPkg.totalSessions} buổi).`, 'success');
      setCreateDrawerOpen(false);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể tạo thẻ liệu trình.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmCheckIn = async (e) => {
    e?.preventDefault?.();
    if (!checkInPkg || saving) return;
    if (checkInPkg.derivedStatus === 'frozen') {
      onToast?.('Thẻ đang ở trạng thái Bảo lưu. Vui lòng mở lại thẻ trước khi check-in.', 'error');
      return;
    }
    if (checkInPkg.remainingSessions <= 0) {
      onToast?.('Thẻ đã hết số buổi sử dụng.', 'error');
      return;
    }

    const primaryStaff = activeStaff.find((s) => s.id === checkInForm.staffId);
    const assistantStaff = activeStaff.find((s) => s.id === checkInForm.assistantStaffId);
    const saleStaff = activeStaff.find((s) => s.id === checkInForm.saleStaffId);

    const sessionLog = {
      id: generateRecordId('CHK'),
      date: getTodayKey(),
      dateStr: isoToDmy(getTodayKey()),
      primaryStaffName: primaryStaff?.name || '',
      assistantStaffName: assistantStaff?.name || '',
      saleStaffName: saleStaff?.name || '',
      commissions: [
        primaryStaff ? { staffId: primaryStaff.id, name: primaryStaff.name, role: 'Chính', pct: Number(checkInForm.primaryCommPct) || 0 } : null,
        assistantStaff ? { staffId: assistantStaff.id, name: assistantStaff.name, role: 'Phụ', pct: Number(checkInForm.assistantCommPct) || 0 } : null,
        saleStaff ? { staffId: saleStaff.id, name: saleStaff.name, role: 'Sale', pct: Number(checkInForm.saleCommPct) || 0 } : null,
      ].filter(Boolean),
      tipAmount: Math.max(0, Number(checkInForm.tipAmount) || 0),
      technicalFormula: checkInForm.technicalFormula.trim(),
      inBody:
        checkInForm.inBodyWeight || checkInForm.inBodyFatPct || checkInForm.inBodyMuscleKg
          ? {
              weight: checkInForm.inBodyWeight,
              fatPct: checkInForm.inBodyFatPct,
              muscleKg: checkInForm.inBodyMuscleKg,
            }
          : null,
      beforePhotoUrl: sanitizeModuleImageUrl(checkInForm.beforePhotoUrl),
      afterPhotoUrl: sanitizeModuleImageUrl(checkInForm.afterPhotoUrl),
      emr:
        checkInForm.symptoms || checkInForm.diagnosis || checkInForm.selectedTeeth.length > 0 || checkInForm.refractionOdSphere
          ? {
              symptoms: checkInForm.symptoms.trim(),
              diagnosis: checkInForm.diagnosis.trim(),
              selectedTeeth: checkInForm.selectedTeeth,
              refraction: {
                odSphere: checkInForm.refractionOdSphere,
                odCyl: checkInForm.refractionOdCyl,
                odAxis: checkInForm.refractionOdAxis,
                osSphere: checkInForm.refractionOsSphere,
                osCyl: checkInForm.refractionOsCyl,
                osAxis: checkInForm.refractionOsAxis,
                pd: checkInForm.refractionPd,
              },
              petVaccineName: checkInForm.petVaccineName,
              petNextVaccineDate: checkInForm.petNextVaccineDate,
            }
          : null,
      babyProfile:
        checkInForm.babyAgeMonths || checkInForm.babyWeightKg
          ? {
              ageMonths: checkInForm.babyAgeMonths,
              weightKg: checkInForm.babyWeightKg,
              ...suggestBabyDiaperAndMilk(checkInForm.babyAgeMonths, checkInForm.babyWeightKg),
            }
          : null,
      classAttendance: {
        status: checkInForm.attendanceStatus,
        pickupPerson: checkInForm.pickupPerson.trim(),
        lunchIncluded: Boolean(checkInForm.lunchIncluded),
      },
      note: checkInForm.note.trim(),
    };

    const deductSession = checkInForm.attendanceStatus !== 'excused_no_deduct';
    const nextUsed = deductSession
      ? Math.min(checkInPkg.totalSessions, checkInPkg.usedSessions + 1)
      : checkInPkg.usedSessions;
    const nextStatus = nextUsed >= checkInPkg.totalSessions ? 'completed' : 'active';

    setSaving(true);
    try {
      const guestOrDemo = !user || isDemoMode || !wsId;
      if (checkInPkg._partner && deductSession) {
        await checkInCustomerPackageTransaction({
          user,
          wsId,
          customer: checkInPkg._partner,
          packageId: checkInPkg.id,
          staffId: primaryStaff?.id || '',
          staffName: primaryStaff?.name || '',
          note: `${checkInForm.note || checkInForm.technicalFormula || 'Check-in buổi'}`.trim(),
          isDemoMode: guestOrDemo,
        });
      }

      const updatedPkg = {
        ...checkInPkg,
        _partner: undefined,
        usedSessions: nextUsed,
        status: nextStatus,
        allergyAlert: checkInForm.allergyAlert.trim(),
        lastEmr: sessionLog.emr || checkInPkg.lastEmr || null,
        lastBabyProfile: sessionLog.babyProfile || checkInPkg.lastBabyProfile || null,
        sessionLogs: [sessionLog, ...(Array.isArray(checkInPkg.sessionLogs) ? checkInPkg.sessionLogs : [])].slice(0, 30),
      };
      delete updatedPkg._partner;
      delete updatedPkg.derivedStatus;
      delete updatedPkg.remainingSessions;

      await saveServicePackageTransaction({
        wsId,
        pkg: updatedPkg,
        isDemoMode: guestOrDemo,
      });
      await onSaveSubdoc?.('service_packages', { ...updatedPkg, isDemo: false, active: true });

      onLogAudit?.(
        'UPDATE',
        'Check-in Gói buổi',
        `Check-in ${checkInPkg.id} (${checkInPkg.customerName}): ${nextUsed}/${checkInPkg.totalSessions} buổi`
      );
      onToast?.(
        `Đã check-in ${checkInPkg.customerName} (${nextUsed}/${checkInPkg.totalSessions} buổi).`,
        'success'
      );
      setCheckInPkg(null);
    } catch (err) {
      onToast?.(translateAppError(err, 'Không thể check-in buổi.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmFreezeToggle = async () => {
    const target = confirmFreezePkg;
    setConfirmFreezePkg(null);
    if (!target) return;
    const isFrozen = target.derivedStatus === 'frozen';
    const nextStatus = isFrozen ? 'active' : 'frozen';
    const cleanPkg = {
      ...target,
      status: nextStatus,
      frozenAt: isFrozen ? '' : getTodayKey(),
    };
    delete cleanPkg._partner;
    delete cleanPkg.derivedStatus;
    delete cleanPkg.remainingSessions;

    await saveServicePackageTransaction({
      wsId,
      pkg: cleanPkg,
      isDemoMode: !user || isDemoMode || !wsId,
    });
    await onSaveSubdoc?.('service_packages', { ...cleanPkg, isDemo: false, active: true });
    onToast?.(
      isFrozen ? `Đã mở lại thẻ ${target.id}.` : `Đã bảo lưu thẻ ${target.id}.`,
      'success'
    );
  };

  const handleSaveTransferClass = async (e) => {
    e?.preventDefault?.();
    if (!transferPkg || !transferTargetClass.trim()) return;
    const cleanPkg = {
      ...transferPkg,
      className: transferTargetClass.trim(),
    };
    delete cleanPkg._partner;
    delete cleanPkg.derivedStatus;
    delete cleanPkg.remainingSessions;

    await saveServicePackageTransaction({
      wsId,
      pkg: cleanPkg,
      isDemoMode: !user || isDemoMode || !wsId,
    });
    await onSaveSubdoc?.('service_packages', { ...cleanPkg, isDemo: false, active: true });
    onToast?.(`Đã chuyển ${transferPkg.customerName} sang "${transferTargetClass.trim()}".`, 'success');
    setTransferPkg(null);
    setTransferTargetClass('');
  };

  const vietQrData = useMemo(() => {
    if (!vietQrPkg) return null;
    const amount = Math.max(100000, Number(vietQrPkg.price) || 1500000);
    const shopTitle = shopBrand?.shopName || workspace?.shopName || preset?.defaultShopName || 'Cửa hàng';
    const msg = `Chào ${vietQrPkg.customerName}, gói "${vietQrPkg.packageName}" (${vietQrPkg.id}) hiện còn ${vietQrPkg.remainingSessions}/${vietQrPkg.totalSessions} buổi. Anh/chị gia hạn hoặc thanh toán học phí ${formatVnd(amount)} qua chuyển khoản ${shopTitle} nhé.`;
    const qrUrl =
      workspace?.accountNo && workspace?.bankBin
        ? buildVietQrUrl({
            bankBin: workspace.bankBin,
            accountNo: workspace.accountNo,
            accountName: workspace.accountName || shopTitle,
            amount,
            addInfo: `GIAHAN ${vietQrPkg.id}`,
          })
        : '';
    return { amount, msg, qrUrl };
  }, [vietQrPkg, workspace, shopBrand, preset]);

  const babySuggestion = useMemo(
    () => suggestBabyDiaperAndMilk(checkInForm.babyAgeMonths, checkInForm.babyWeightKg),
    [checkInForm.babyAgeMonths, checkInForm.babyWeightKg]
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar */}
      <header className="sm:sticky sm:top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-3 sm:px-4 xl:px-5 py-2.5 flex items-center justify-between gap-2 flex-nowrap">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto xl:overflow-visible no-scrollbar">
          <div className="relative w-44 sm:w-48 xl:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã PKG, khách, SĐT, tên gói..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-base lg:text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-800"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <FilterDropdown
            label="Trạng thái thẻ"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'ALL', label: 'Tất cả thẻ' },
              { value: 'active', label: 'Đang sử dụng' },
              { value: 'low', label: 'Sắp hết (≤ 2 buổi)' },
              { value: 'frozen', label: 'Đang bảo lưu' },
              { value: 'expired', label: 'Đã hết hạn' },
            ]}
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setCreateForm((p) => ({
              ...p,
              customerId: activeCustomers[0]?.id || '',
              productId: packageProducts[0]?.id || '',
              packageName: packageProducts[0]?.name ? `Thẻ ${packageProducts[0].name}` : '',
              price: Number(packageProducts[0]?.price) || 1500000,
            }));
            setCreateDrawerOpen(true);
          }}
          className="h-9 px-3 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Cấp thẻ / Gói mới</span>
        </button>
      </header>

      {/* Flat Divider KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 border-b border-slate-200 divide-y md:divide-y-0 md:divide-x divide-slate-100 bg-white flex-shrink-0">
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Tổng thẻ liệu trình / khóa</p>
          <p className="text-base font-bold font-heading text-slate-900 tabular-nums mt-0.5">
            {kpis.total} thẻ
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Đang hoạt động</p>
          <p className="text-base font-bold font-heading text-[var(--fdl-primary-text)] tabular-nums mt-0.5">
            {kpis.activeCount} thẻ
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Sắp hết (≤ 2 buổi)</p>
          <p className={`text-base font-bold font-heading tabular-nums mt-0.5 ${kpis.lowCount > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
            {kpis.lowCount} thẻ
          </p>
        </div>
        <div className="px-5 py-3">
          <p className="text-[11px] font-light text-slate-900">Đang bảo lưu</p>
          <p className="text-base font-bold font-heading text-sky-700 tabular-nums mt-0.5">
            {kpis.frozenCount} thẻ
          </p>
        </div>
      </div>

      {/* Master List */}
      <div className="flex-1 min-h-0 overflow-auto">
        <MobileListView isEmpty={filtered.length === 0} emptyText="Chưa có thẻ liệu trình / gói buổi nào.">
          {filtered.map((pkg) => (
            <MobileListRow
              key={`mob-${pkg.id}`}
              onClick={() => openCheckInDrawer(pkg)}
              title={`${pkg.customerName} • ${pkg.packageName}`}
              rightTop={`${pkg.usedSessions}/${pkg.totalSessions} buổi`}
              subtitle={`${pkg.id} • ${pkg.customerPhone || 'Chưa có SĐT'}${pkg.expiryDate ? ` • HSD ${isoToDmy(pkg.expiryDate)}` : ''}`}
              rightBottom={
                <span
                  className={
                    pkg.derivedStatus === 'low'
                      ? 'text-amber-700 font-semibold'
                      : pkg.derivedStatus === 'frozen'
                      ? 'text-sky-700 font-semibold'
                      : pkg.derivedStatus === 'expired'
                      ? 'text-rose-600 font-semibold'
                      : 'text-[var(--fdl-primary-text)] font-semibold'
                  }
                >
                  {pkg.derivedStatus === 'low'
                    ? `Sắp hết (${pkg.remainingSessions})`
                    : pkg.derivedStatus === 'frozen'
                    ? 'Bảo lưu'
                    : pkg.derivedStatus === 'expired'
                    ? 'Hết hạn'
                    : `Còn ${pkg.remainingSessions} buổi`}
                </span>
              }
            />
          ))}
        </MobileListView>

        <table className="hidden md:table w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700">
              <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-28">Mã PKG</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Khách hàng / Học viên</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200">Tên gói / Lớp học</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-32">Tiến độ buổi</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-28">Hạn dùng</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-32">Trạng thái</th>
              <th className="sticky top-0 z-20 bg-white px-4 py-2.5 border-b border-slate-200 w-64 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {filtered.map((pkg) => (
              <tr key={pkg.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-2.5 font-semibold text-slate-900 tabular-nums">{pkg.id}</td>
                <td className="px-4 py-2.5">
                  <p className="font-semibold text-slate-900">{pkg.customerName}</p>
                  <p className="text-[11px] text-slate-500">
                    {pkg.customerPhone || '—'}
                    {pkg.allergyAlert ? (
                      <span className="ml-1.5 text-rose-600 font-semibold">• Dị ứng: {pkg.allergyAlert}</span>
                    ) : null}
                  </p>
                </td>
                <td className="px-4 py-2.5">
                  <p className="font-medium text-slate-900">{pkg.packageName}</p>
                  {pkg.className && <p className="text-[11px] text-slate-500">Lớp: {pkg.className}</p>}
                </td>
                <td className="px-4 py-2.5 tabular-nums">
                  <p className="font-bold text-slate-900">
                    {pkg.usedSessions}/{pkg.totalSessions} buổi
                  </p>
                  <p className="text-[11px] text-slate-500">Còn {pkg.remainingSessions} buổi</p>
                </td>
                <td className="px-4 py-2.5 text-slate-700 tabular-nums">
                  {pkg.expiryDate ? isoToDmy(pkg.expiryDate) : 'Không giới hạn'}
                </td>
                <td className="px-4 py-2.5">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${
                      pkg.derivedStatus === 'low'
                        ? 'text-amber-700'
                        : pkg.derivedStatus === 'frozen'
                        ? 'text-sky-700'
                        : pkg.derivedStatus === 'expired'
                        ? 'text-rose-600'
                        : 'text-[var(--fdl-primary-text)]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        pkg.derivedStatus === 'low'
                          ? 'bg-amber-500'
                          : pkg.derivedStatus === 'frozen'
                          ? 'bg-sky-500'
                          : pkg.derivedStatus === 'expired'
                          ? 'bg-rose-500'
                          : 'bg-[var(--fdl-primary)]'
                      }`}
                    />
                    {pkg.derivedStatus === 'low'
                      ? 'Sắp hết (≤ 2)'
                      : pkg.derivedStatus === 'frozen'
                      ? 'Bảo lưu'
                      : pkg.derivedStatus === 'expired'
                      ? 'Hết hạn'
                      : pkg.derivedStatus === 'completed'
                      ? 'Hoàn tất'
                      : 'Đang dùng'}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                  <button
                    type="button"
                    onClick={() => openCheckInDrawer(pkg)}
                    className="h-7 px-2.5 rounded-md bg-[var(--fdl-primary)] text-white text-[11px] font-semibold hover:bg-[var(--fdl-primary-hover)]"
                  >
                    Check-in
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmFreezePkg(pkg)}
                    className="h-7 px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700"
                  >
                    {pkg.derivedStatus === 'frozen' ? 'Mở lại' : 'Bảo lưu'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTransferPkg(pkg);
                      setTransferTargetClass(pkg.className || '');
                    }}
                    className="h-7 px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700"
                  >
                    Chuyển lớp
                  </button>
                  <button
                    type="button"
                    onClick={() => setVietQrPkg(pkg)}
                    className="h-7 px-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700"
                  >
                    VietQR
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-xs text-slate-500">
                  Không có thẻ liệu trình / gói buổi nào phù hợp.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Create PKG Drawer */}
      <SideDrawer
        open={createDrawerOpen}
        onClose={() => setCreateDrawerOpen(false)}
        title="Cấp thẻ liệu trình / Gói buổi (PKG-)"
        subtitle="Tự động đồng bộ vào hồ sơ Khách hàng & Check-in trừ buổi"
        onSubmit={handleCreatePackage}
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateDrawerOpen(false)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : 'Lưu thẻ PKG-'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">Chọn khách hàng / học viên</label>
            <SaasSelect
              size="md"
              value={createForm.customerId}
              onChange={(cid) => {
                const found = activeCustomers.find((c) => c.id === cid);
                setCreateForm((p) => ({
                  ...p,
                  customerId: cid,
                  customerName: found?.name || p.customerName,
                  customerPhone: found?.phone || p.customerPhone,
                }));
              }}
              options={[
                { value: '', label: 'Nhập khách mới bên dưới' },
                ...activeCustomers.map((c) => ({ value: c.id, label: `${c.name} (${c.phone || c.id})` })),
              ]}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Tên khách *</label>
              <input
                type="text"
                value={createForm.customerName}
                onChange={(e) => setCreateForm((p) => ({ ...p, customerName: e.target.value }))}
                placeholder="Nguyễn Minh Anh"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">SĐT</label>
              <input
                type="tel"
                value={createForm.customerPhone}
                onChange={(e) => setCreateForm((p) => ({ ...p, customerPhone: e.target.value }))}
                placeholder="0909..."
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-700 block mb-1">Tên gói liệu trình / Khóa học *</label>
            <input
              type="text"
              value={createForm.packageName}
              onChange={(e) => setCreateForm((p) => ({ ...p, packageName: e.target.value }))}
              placeholder="VD: Gói Chăm sóc da 10 buổi / IELTS 24 buổi"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Tổng số buổi</label>
              <input
                type="number"
                min="1"
                value={createForm.totalSessions}
                onChange={(e) => setCreateForm((p) => ({ ...p, totalSessions: Number(e.target.value) || 1 }))}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Hạn (ngày)</label>
              <input
                type="number"
                min="0"
                value={createForm.validityDays}
                onChange={(e) => setCreateForm((p) => ({ ...p, validityDays: Number(e.target.value) || 0 }))}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Giá trị gói (đ)</label>
              <input
                type="number"
                min="0"
                step="50000"
                value={createForm.price}
                onChange={(e) => setCreateForm((p) => ({ ...p, price: Number(e.target.value) || 0 }))}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Lớp / Nhóm</label>
              <input
                type="text"
                value={createForm.className}
                onChange={(e) => setCreateForm((p) => ({ ...p, className: e.target.value }))}
                placeholder="VD: IELTS 5.5 Tối 3-5"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Tiền sử dị ứng (nếu có)</label>
              <input
                type="text"
                value={createForm.allergyNote}
                onChange={(e) => setCreateForm((p) => ({ ...p, allergyNote: e.target.value }))}
                placeholder="VD: Dị ứng Penicillin"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
          </div>
        </div>
      </SideDrawer>

      {/* Check-in + Multi-staff Commission + Before/After + EMR/Baby/Class Drawer */}
      <SideDrawer
        open={Boolean(checkInPkg)}
        onClose={() => setCheckInPkg(null)}
        title={`Check-in buổi • ${checkInPkg?.id || ''}`}
        subtitle={`${checkInPkg?.customerName || ''} • ${checkInPkg?.packageName || ''} (Còn ${checkInPkg?.remainingSessions ?? 0}/${checkInPkg?.totalSessions ?? 0} buổi)`}
        widthClass="max-w-lg"
        onSubmit={handleConfirmCheckIn}
        footer={
          <>
            <button
              type="button"
              onClick={() => setCheckInPkg(null)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : 'Xác nhận Check-in (-1 buổi)'}
            </button>
          </>
        }
      >
        {/* Red Allergy Warning */}
        {checkInForm.allergyAlert && (
          <div className="border-l-2 border-rose-500 pl-3 py-1.5 text-xs text-rose-700 font-semibold">
            Cảnh báo Dị ứng thuốc / hoạt chất: {checkInForm.allergyAlert}
          </div>
        )}

        {/* Domain Tabs inside Check-in */}
        <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-white">
          {[
            { id: 'service', label: 'KTV & Trước/Sau' },
            { id: 'emr', label: 'EMR / Răng / Mắt / Pet' },
            { id: 'baby', label: 'Mẹ & Bé' },
            { id: 'class', label: 'Lớp & Mầm non' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCheckInTab(t.id)}
              className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition ${
                checkInTab === t.id
                  ? 'bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] font-semibold'
                  : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {checkInTab === 'service' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">Thợ / HLV chính</label>
                <SaasSelect
                  size="md"
                  value={checkInForm.staffId}
                  onChange={(v) => setCheckInForm((p) => ({ ...p, staffId: v }))}
                  options={[{ value: '', label: 'Chọn nhân viên' }, ...activeStaff.map((s) => ({ value: s.id, label: s.name }))]}
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">Thợ phụ / Trợ giảng</label>
                <SaasSelect
                  size="md"
                  value={checkInForm.assistantStaffId}
                  onChange={(v) => setCheckInForm((p) => ({ ...p, assistantStaffId: v }))}
                  options={[{ value: '', label: 'Không có' }, ...activeStaff.map((s) => ({ value: s.id, label: s.name }))]}
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">Sale tư vấn</label>
                <SaasSelect
                  size="md"
                  value={checkInForm.saleStaffId}
                  onChange={(v) => setCheckInForm((p) => ({ ...p, saleStaffId: v }))}
                  options={[{ value: '', label: 'Không có' }, ...activeStaff.map((s) => ({ value: s.id, label: s.name }))]}
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="text-[11px] text-slate-600 block mb-1">% Chính</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={checkInForm.primaryCommPct}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, primaryCommPct: Number(e.target.value) || 0 }))}
                  className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-1">% Phụ</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={checkInForm.assistantCommPct}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, assistantCommPct: Number(e.target.value) || 0 }))}
                  className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-1">% Sale</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={checkInForm.saleCommPct}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, saleCommPct: Number(e.target.value) || 0 }))}
                  className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-1">Tiền Tip (đ)</label>
                <input
                  type="number"
                  min="0"
                  step="10000"
                  value={checkInForm.tipAmount}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, tipAmount: Number(e.target.value) || 0 }))}
                  className="w-full h-9 px-2 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3 space-y-2">
              <label className="text-[11px] font-semibold text-slate-700 block">
                Công thức kỹ thuật (Pha màu / Năng lượng máy)
              </label>
              <input
                type="text"
                value={checkInForm.technicalFormula}
                onChange={(e) => setCheckInForm((p) => ({ ...p, technicalFormula: e.target.value }))}
                placeholder="VD: Màu 7/73 + Oxy 6% tỷ lệ 1:1 / Laser 1064nm 1.4J"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] text-slate-600 block mb-1">InBody Cân (kg)</label>
                <input
                  type="text"
                  value={checkInForm.inBodyWeight}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, inBodyWeight: e.target.value }))}
                  placeholder="58.5"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-1">% Mỡ cơ thể</label>
                <input
                  type="text"
                  value={checkInForm.inBodyFatPct}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, inBodyFatPct: e.target.value }))}
                  placeholder="22.4%"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-1">Khối cơ (kg)</label>
                <input
                  type="text"
                  value={checkInForm.inBodyMuscleKg}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, inBodyMuscleKg: e.target.value }))}
                  placeholder="24.1"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3 grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-700 block">Ảnh Trước (Before)</span>
                {checkInForm.beforePhotoUrl && (
                  <img src={checkInForm.beforePhotoUrl} alt="Trước" className="w-20 h-20 rounded-lg border border-slate-200 object-cover" />
                )}
                <label className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  Tải ảnh Trước
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadPhoto('beforePhotoUrl', e.target.files?.[0])} />
                </label>
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-700 block">Ảnh Sau (After)</span>
                {checkInForm.afterPhotoUrl && (
                  <img src={checkInForm.afterPhotoUrl} alt="Sau" className="w-20 h-20 rounded-lg border border-slate-200 object-cover" />
                )}
                <label className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                  <Camera className="w-3.5 h-3.5" />
                  Tải ảnh Sau
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadPhoto('afterPhotoUrl', e.target.files?.[0])} />
                </label>
              </div>
            </div>
          </div>
        )}

        {checkInTab === 'emr' && (
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Dị ứng thuốc (Cảnh báo đỏ)</label>
              <input
                type="text"
                value={checkInForm.allergyAlert}
                onChange={(e) => setCheckInForm((p) => ({ ...p, allergyAlert: e.target.value }))}
                placeholder="VD: Dị ứng Paracetamol / Penicillin"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">Triệu chứng lâm sàng</label>
                <input
                  type="text"
                  value={checkInForm.symptoms}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, symptoms: e.target.value }))}
                  placeholder="VD: Đau răng hàm dưới phải..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">Chẩn đoán & Chỉ định</label>
                <input
                  type="text"
                  value={checkInForm.diagnosis}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, diagnosis: e.target.value }))}
                  placeholder="VD: Viêm tủy R46, điều trị nội nha"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
                />
              </div>
            </div>

            {/* Dental Tooth Chart 1-8 */}
            <div className="border-t border-slate-100 pt-3 space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-700 block">Sơ đồ Răng Nha khoa (Răng 1 - 8)</label>
              <div className="grid grid-cols-8 gap-1">
                {TOOTH_NUMBERS.map((num) => {
                  const key = `R${num}`;
                  const active = checkInForm.selectedTeeth.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setCheckInForm((p) => ({
                          ...p,
                          selectedTeeth: active
                            ? p.selectedTeeth.filter((x) => x !== key)
                            : [...p.selectedTeeth, key],
                        }))
                      }
                      className={`h-8 rounded border text-xs font-semibold tabular-nums ${
                        active
                          ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Eye Refraction */}
            <div className="border-t border-slate-100 pt-3 space-y-2">
              <label className="text-[11px] font-semibold text-slate-700 block">Khúc xạ mắt (Cầu / Trụ / Trục / PD)</label>
              <div className="grid grid-cols-4 gap-1.5">
                <input
                  type="text"
                  value={checkInForm.refractionOdSphere}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, refractionOdSphere: e.target.value }))}
                  placeholder="MP Cầu"
                  className="h-8 px-2 rounded border border-slate-200 text-xs"
                />
                <input
                  type="text"
                  value={checkInForm.refractionOdCyl}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, refractionOdCyl: e.target.value }))}
                  placeholder="MP Trụ"
                  className="h-8 px-2 rounded border border-slate-200 text-xs"
                />
                <input
                  type="text"
                  value={checkInForm.refractionOdAxis}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, refractionOdAxis: e.target.value }))}
                  placeholder="MP Trục"
                  className="h-8 px-2 rounded border border-slate-200 text-xs"
                />
                <input
                  type="text"
                  value={checkInForm.refractionPd}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, refractionPd: e.target.value }))}
                  placeholder="PD (mm)"
                  className="h-8 px-2 rounded border border-slate-200 text-xs"
                />
                <input
                  type="text"
                  value={checkInForm.refractionOsSphere}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, refractionOsSphere: e.target.value }))}
                  placeholder="MT Cầu"
                  className="h-8 px-2 rounded border border-slate-200 text-xs"
                />
                <input
                  type="text"
                  value={checkInForm.refractionOsCyl}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, refractionOsCyl: e.target.value }))}
                  placeholder="MT Trụ"
                  className="h-8 px-2 rounded border border-slate-200 text-xs"
                />
                <input
                  type="text"
                  value={checkInForm.refractionOsAxis}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, refractionOsAxis: e.target.value }))}
                  placeholder="MT Trục"
                  className="h-8 px-2 rounded border border-slate-200 text-xs"
                />
              </div>
            </div>

            {/* Pet Vaccination */}
            <div className="border-t border-slate-100 pt-3 grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-600 block mb-1">Mũi tiêm Thú y</label>
                <input
                  type="text"
                  value={checkInForm.petVaccineName}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, petVaccineName: e.target.value }))}
                  placeholder="VD: Vacxin 7 bệnh mũi 2"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-1">Hẹn tiêm mũi kế</label>
                <input
                  type="date"
                  value={checkInForm.petNextVaccineDate}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, petNextVaccineDate: e.target.value }))}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
                />
              </div>
            </div>
          </div>
        )}

        {checkInTab === 'baby' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">Tuổi của Bé (tháng)</label>
                <input
                  type="number"
                  min="0"
                  value={checkInForm.babyAgeMonths}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, babyAgeMonths: e.target.value }))}
                  placeholder="VD: 8"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-700 block mb-1">Cân nặng hiện tại (kg)</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={checkInForm.babyWeightKg}
                  onChange={(e) => setCheckInForm((p) => ({ ...p, babyWeightKg: e.target.value }))}
                  placeholder="VD: 8.5"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs tabular-nums"
                />
              </div>
            </div>
            <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1.5 space-y-1 text-xs">
              <p className="font-semibold text-slate-900">Gợi ý tự động cho Bé:</p>
              <p className="text-slate-700">
                Size tã gợi ý: <strong>{babySuggestion.diaperSize}</strong>
              </p>
              <p className="text-slate-700">
                Số sữa phù hợp: <strong>{babySuggestion.milkStep}</strong>
              </p>
            </div>
          </div>
        )}

        {checkInTab === 'class' && (
          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Trạng thái điểm danh buổi học</label>
              <SaasSelect
                size="md"
                value={checkInForm.attendanceStatus}
                onChange={(v) => setCheckInForm((p) => ({ ...p, attendanceStatus: v }))}
                options={[
                  { value: 'present', label: 'Có mặt (-1 buổi)' },
                  { value: 'absent_unexcused', label: 'Nghỉ không phép (-1 buổi)' },
                  { value: 'makeup', label: 'Học bù (-1 buổi)' },
                  { value: 'excused_no_deduct', label: 'Nghỉ có phép (Không trừ buổi)' },
                ]}
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Người đưa / đón (Mầm non bán trú)</label>
              <input
                type="text"
                value={checkInForm.pickupPerson}
                onChange={(e) => setCheckInForm((p) => ({ ...p, pickupPerson: e.target.value }))}
                placeholder="VD: Mẹ bé / Bà ngoại"
                className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={checkInForm.lunchIncluded}
                onChange={(e) => setCheckInForm((p) => ({ ...p, lunchIncluded: e.target.checked }))}
                className="accent-[var(--fdl-primary)]"
              />
              Có suất ăn trưa bán trú hôm nay
            </label>
          </div>
        )}

        <div className="border-t border-slate-100 pt-3">
          <label className="text-[11px] font-semibold text-slate-700 block mb-1">Ghi chú buổi thực hiện</label>
          <input
            type="text"
            value={checkInForm.note}
            onChange={(e) => setCheckInForm((p) => ({ ...p, note: e.target.value }))}
            placeholder="Ghi chú tiến triển hoặc lịch hẹn buổi tiếp theo..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
          />
        </div>
      </SideDrawer>

      {/* Transfer Class Drawer */}
      <SideDrawer
        open={Boolean(transferPkg)}
        onClose={() => setTransferPkg(null)}
        title={`Chuyển lớp • ${transferPkg?.customerName || ''}`}
        subtitle={transferPkg?.packageName || ''}
        onSubmit={handleSaveTransferClass}
        footer={
          <>
            <button
              type="button"
              onClick={() => setTransferPkg(null)}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold"
            >
              Lưu chuyển lớp
            </button>
          </>
        }
      >
        <div>
          <label className="text-[11px] font-semibold text-slate-700 block mb-1">Tên lớp / Nhóm mới</label>
          <input
            type="text"
            value={transferTargetClass}
            onChange={(e) => setTransferTargetClass(e.target.value)}
            placeholder="VD: IELTS 6.5 Tối 2-4-6"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-base lg:text-xs"
          />
        </div>
      </SideDrawer>

      {/* VietQR Tuition / Renewal Reminder Drawer */}
      <SideDrawer
        open={Boolean(vietQrPkg)}
        onClose={() => setVietQrPkg(null)}
        title="Nhắc gia hạn / Học phí VietQR"
        subtitle={`${vietQrPkg?.customerName || ''} • ${vietQrPkg?.id || ''}`}
        footer={
          <button
            type="button"
            onClick={async () => {
              if (!vietQrData?.msg) return;
              try {
                await navigator.clipboard?.writeText(vietQrData.msg);
                onToast?.('Đã sao chép tin nhắn nhắc học phí / gia hạn.', 'success');
              } catch {
                onToast?.(vietQrData.msg, 'info');
              }
            }}
            className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
            Sao chép tin nhắn gửi Zalo
          </button>
        }
      >
        {vietQrData && (
          <div className="space-y-3">
            {vietQrData.qrUrl ? (
              <div className="flex justify-center">
                <img src={vietQrData.qrUrl} alt="VietQR" className="w-44 h-44 rounded-lg border border-slate-200" />
              </div>
            ) : (
              <p className="text-xs text-amber-700">
                Chưa cấu hình Số tài khoản ngân hàng trong Cài đặt Thanh toán để tạo ảnh VietQR tự động.
              </p>
            )}
            <div className="border-l-2 border-slate-200 pl-3 py-1.5 text-xs text-slate-700 leading-relaxed">
              {vietQrData.msg}
            </div>
          </div>
        )}
      </SideDrawer>

      {/* Confirm Freeze / Unfreeze */}
      <ConfirmDialog
        open={Boolean(confirmFreezePkg)}
        title={confirmFreezePkg?.derivedStatus === 'frozen' ? 'Mở lại thẻ đang bảo lưu?' : 'Bảo lưu thẻ liệu trình / khóa học?'}
        description={
          confirmFreezePkg?.derivedStatus === 'frozen'
            ? `Khôi phục trạng thái hoạt động cho thẻ ${confirmFreezePkg?.id || ''} của ${confirmFreezePkg?.customerName || ''}.`
            : `Tạm dừng đếm hạn sử dụng cho thẻ ${confirmFreezePkg?.id || ''} (${confirmFreezePkg?.remainingSessions || 0} buổi còn lại).`
        }
        confirmLabel={confirmFreezePkg?.derivedStatus === 'frozen' ? 'Mở lại thẻ' : 'Xác nhận bảo lưu'}
        tone="primary"
        onConfirm={handleConfirmFreezeToggle}
        onClose={() => setConfirmFreezePkg(null)}
      />
    </div>
  );
}
