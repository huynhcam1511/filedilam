import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Database,
  FilePlus2,
  Loader2,
  MapPin,
  Sparkles,
  Store,
  User,
  X,
} from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  BUSINESS_TYPE_LIST,
  getDefaultBusinessTypesForIndustry,
  INDUSTRY_PRESETS,
  resolveIndustryPreset,
} from '../services/industryPresets';
import { slugifyShopName } from '../services/quota';
import { generateShopCode } from '../services/posStore';

const SALUTATIONS = ['Anh', 'Chị', 'Bạn', 'Shop'];

const OPEN_HOUR_PRESETS = [
  '07:00 – 22:00',
  '08:00 – 21:00',
  '06:00 – 23:00',
  '24/7',
];

const SALES_CHANNELS = [
  'Tại quầy (POS)',
  'Shopee',
  'TikTok Shop',
  'Zalo / Facebook',
  'Giao hàng / COD',
  'Khách sỉ / Đại lý',
];

const INDUSTRY_GROUPS = [
  {
    title: 'Bán lẻ & TMĐT',
    ids: ['retail_fnb', 'fashion', 'grocery', 'ecom', 'cosmetics', 'pharmacy', 'electronics', 'mom_baby'],
  },
  {
    title: 'F&B & Dịch vụ',
    ids: ['restaurant', 'spa_salon', 'rental', 'hotel_homestay', 'clinic', 'wedding', 'garage'],
  },
  {
    title: 'Xây dựng, Sản xuất & Vận tải',
    ids: ['construction', 'interior', 'transport', 'workshop', 'central_kitchen'],
  },
];

export default function OnboardingModal({
  open = false,
  hasTrialSetup = false,
  initialShopName = '',
  initialIndustryId = 'retail_fnb',
  initialBusinessTypes = null,
  initialOwnerName = '',
  initialProvince = '',
  onClose,
  onComplete,
}) {
  const [step, setStep] = useState(1);
  const [salutation, setSalutation] = useState('Anh');
  const [ownerName, setOwnerName] = useState(initialOwnerName || '');
  const [industryId, setIndustryId] = useState(
    initialIndustryId && INDUSTRY_PRESETS[initialIndustryId] ? initialIndustryId : 'retail_fnb'
  );
  const [businessTypes, setBusinessTypes] = useState(() =>
    Array.isArray(initialBusinessTypes) && initialBusinessTypes.length > 0
      ? initialBusinessTypes
      : getDefaultBusinessTypesForIndustry(initialIndustryId || 'retail_fnb')
  );
  const [openHours, setOpenHours] = useState('07:00 – 22:00');
  const [channels, setChannels] = useState(['Tại quầy (POS)']);
  const [mode, setMode] = useState('sample');
  const [shopName, setShopName] = useState(initialShopName || '');
  const [shopCode, setShopCode] = useState(() => generateShopCode());
  const [slugStatus, setSlugStatus] = useState('idle'); // 'idle' | 'checking' | 'available' | 'owned' | 'taken' | 'error'
  const [slugError, setSlugError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const checkSeqRef = useRef(0);

  const cleanShopName = String(shopName || '').trim();
  const derivedSlug = useMemo(
    () => (cleanShopName ? slugifyShopName(cleanShopName) : ''),
    [cleanShopName]
  );

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setSalutation('Anh');
    setOwnerName(initialOwnerName || '');
    setShopName(initialShopName || '');
    setShopCode(generateShopCode());
    setSlugStatus('idle');
    setSlugError('');
    setSubmitting(false);
    const resolvedPreset = resolveIndustryPreset(initialIndustryId || 'retail_fnb');
    const resolvedInd = resolvedPreset.id && resolvedPreset.id !== 'core' ? resolvedPreset.id : 'retail_fnb';
    setIndustryId(resolvedInd);
    setBusinessTypes(
      Array.isArray(initialBusinessTypes) && initialBusinessTypes.length > 0
        ? initialBusinessTypes
        : getDefaultBusinessTypesForIndustry(resolvedInd)
    );
    setOpenHours('07:00 – 22:00');
    setChannels(
      resolvedInd === 'ecom'
        ? ['Shopee', 'TikTok Shop', 'Zalo / Facebook', 'Giao hàng / COD']
        : ['Tại quầy (POS)']
    );
    setMode('sample');
  }, [open, initialIndustryId, initialBusinessTypes, initialOwnerName, initialShopName]);

  useEffect(() => {
    if (!open || step !== 3) return undefined;
    if (!cleanShopName || !derivedSlug) {
      setSlugStatus('idle');
      setSlugError('');
      return undefined;
    }

    const seq = ++checkSeqRef.current;
    setSlugStatus('checking');
    setSlugError('');

    const timer = setTimeout(async () => {
      try {
        const snap = await getDoc(doc(db, 'shop_slugs', derivedSlug));
        if (checkSeqRef.current !== seq) return;
        if (snap.exists()) {
          const data = snap.data() || {};
          const currentUid = auth.currentUser?.uid || '';
          if (currentUid && data.ownerUid === currentUid) {
            setSlugStatus('owned');
            setSlugError('');
          } else {
            setSlugStatus('taken');
            setSlugError('Tên cửa hàng này đã được sử dụng, vui lòng chọn tên khác');
          }
        } else {
          setSlugStatus('available');
          setSlugError('');
        }
      } catch {
        if (checkSeqRef.current !== seq) return;
        setSlugStatus('error');
        setSlugError('');
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [open, step, cleanShopName, derivedSlug]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const groupedIndustries = useMemo(() => {
    const seen = new Set();
    const groups = INDUSTRY_GROUPS.map((g) => ({
      title: g.title,
      items: g.ids
        .map((id) => INDUSTRY_PRESETS[id])
        .filter((item) => {
          if (!item || seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        }),
    })).filter((g) => g.items.length > 0);

    const remaining = Object.values(INDUSTRY_PRESETS).filter(
      (item) => item && item.id !== 'core' && !seen.has(item.id)
    );
    if (remaining.length > 0) {
      groups.push({ title: 'Ngành khác', items: remaining });
    }
    return groups;
  }, []);

  if (!open) return null;

  const selectedPreset = INDUSTRY_PRESETS[industryId] || INDUSTRY_PRESETS.retail_fnb;

  const toggleChannel = (ch) => {
    setChannels((prev) =>
      prev.includes(ch) ? prev.filter((item) => item !== ch) : [...prev, ch]
    );
  };

  const handleFinish = async () => {
    if (submitting) return;
    if (!cleanShopName) {
      setSlugStatus('taken');
      setSlugError('Vui lòng nhập tên cửa hàng của bạn để tiếp tục.');
      return;
    }

    setSubmitting(true);
    setSlugError('');
    try {
      const slug = derivedSlug || slugifyShopName(cleanShopName);
      let existingSnap = null;
      try {
        existingSnap = await getDoc(doc(db, 'shop_slugs', slug));
      } catch {
        existingSnap = null;
      }

      const currentUid = auth.currentUser?.uid || '';
      if (existingSnap && existingSnap.exists()) {
        const data = existingSnap.data() || {};
        if (!currentUid || data.ownerUid !== currentUid) {
          setSlugStatus('taken');
          setSlugError('Tên cửa hàng này đã được sử dụng, vui lòng chọn tên khác');
          setSubmitting(false);
          return;
        }
        setSlugStatus('owned');
      } else if (currentUid) {
        const resolvedInd = industryId || 'retail_fnb';
        const computedWsId = `${currentUid}_pos${
          resolvedInd && resolvedInd !== 'retail_fnb' && resolvedInd !== 'core'
            ? `_${resolvedInd}`
            : ''
        }`;
        try {
          await setDoc(doc(db, 'shop_slugs', slug), {
            slug,
            ownerUid: currentUid,
            wsId: computedWsId,
            shopName: cleanShopName,
            createdAt: serverTimestamp(),
          });
          setSlugStatus('owned');
        } catch (writeErr) {
          const code = writeErr?.code || '';
          if (code === 'permission-denied' || code === 'already-exists') {
            try {
              const recheck = await getDoc(doc(db, 'shop_slugs', slug));
              if (recheck.exists() && recheck.data()?.ownerUid !== currentUid) {
                setSlugStatus('taken');
                setSlugError('Tên cửa hàng này đã được sử dụng, vui lòng chọn tên khác');
                setSubmitting(false);
                return;
              }
            } catch {}
          }
        }
      }

      onComplete?.({
        salutation,
        ownerName: String(ownerName || '').trim(),
        industryId,
        businessTypes: businessTypes.length > 0 ? businessTypes : ['commerce'],
        openHours: String(openHours || '').trim() || '07:00 – 22:00',
        channels: channels.length > 0 ? channels : ['Tại quầy (POS)'],
        mode,
        shopName: cleanShopName,
        shopSlug: slug,
        shopCode,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleBusinessType = (btId) => {
    setBusinessTypes((prev) => {
      if (prev.includes(btId)) {
        return prev.length > 1 ? prev.filter((x) => x !== btId) : prev;
      }
      return [...prev, btId];
    });
  };

  const handleQuickTrialComplete = () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const resolvedName = cleanShopName || initialShopName || selectedPreset.defaultShopName || 'Cửa hàng của tôi';
      onComplete?.({
        salutation,
        ownerName: String(ownerName || initialOwnerName || '').trim(),
        industryId,
        businessTypes: businessTypes.length > 0 ? businessTypes : getDefaultBusinessTypesForIndustry(industryId),
        openHours: '07:00 – 22:00',
        channels: ['Tại quầy (POS)'],
        mode,
        shopName: resolvedName,
        shopSlug: slugifyShopName(resolvedName),
        shopCode,
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (hasTrialSetup) {
    return (
      <div
        className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4 animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-modal-title"
      >
        <div className="max-w-xl w-full bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
          <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-3 mb-2.5">
              <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                {(cleanShopName || initialShopName) && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 truncate">
                    <Store className="w-3.5 h-3.5 text-[var(--fdl-primary)] shrink-0" />
                    <span className="truncate">{cleanShopName || initialShopName}</span>
                  </span>
                )}
                {initialProvince ? (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-light text-slate-900 shrink-0">
                    <MapPin className="w-3 h-3 text-slate-500" />
                    <span>{initialProvince}</span>
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => onClose?.()}
                aria-label="Bỏ qua thiết lập nhanh"
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-900 inline-flex items-center justify-center transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h2
              id="onboarding-modal-title"
              className="text-lg font-bold font-heading text-slate-900 tracking-tight"
            >
              Chọn dữ liệu bắt đầu
            </h2>
            <p className="text-xs font-light text-slate-900 mt-1 leading-relaxed">
              Dùng bộ dữ liệu mẫu để trải nghiệm hay Bắt đầu cửa hàng trống?
            </p>
          </div>

          <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4 bg-white">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMode('sample')}
                className={`text-left rounded-xl border p-4 transition flex flex-col justify-between gap-3 ${
                  mode === 'sample'
                    ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                        mode === 'sample'
                          ? 'bg-[var(--fdl-primary)] border-[var(--fdl-primary)] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <Database className="w-4 h-4" />
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fdl-primary-text)]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                      <span>Dùng thử nhanh</span>
                    </span>
                  </div>
                  <div>
                    <div className="text-sm font-bold font-heading text-slate-900 flex items-center gap-1.5">
                      <span>Dùng bộ dữ liệu mẫu</span>
                      <Sparkles className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
                    </div>
                    <p className="text-xs font-light text-slate-900 mt-1 leading-relaxed">
                      Nạp sẵn sản phẩm, đơn hàng &amp; thu chi mẫu theo ngành {selectedPreset.name}.
                    </p>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold">
                  <span className={mode === 'sample' ? 'text-[var(--fdl-primary-text)]' : 'text-slate-700'}>
                    {mode === 'sample' ? 'Đang chọn phương án này' : 'Nhấn để chọn'}
                  </span>
                  {mode === 'sample' ? <Check className="w-4 h-4 text-[var(--fdl-primary)]" /> : null}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('blank')}
                className={`text-left rounded-xl border p-4 transition flex flex-col justify-between gap-3 ${
                  mode === 'blank'
                    ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                        mode === 'blank'
                          ? 'bg-[var(--fdl-primary)] border-[var(--fdl-primary)] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <FilePlus2 className="w-4 h-4" />
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-900">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                      <span>Bán hàng thật</span>
                    </span>
                  </div>
                  <div>
                    <div className="text-sm font-bold font-heading text-slate-900">
                      Bắt đầu cửa hàng trống
                    </div>
                    <p className="text-xs font-light text-slate-900 mt-1 leading-relaxed">
                      Gian hàng sạch 0 dữ liệu mẫu, tự nhập sản phẩm và giao dịch thực tế.
                    </p>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold">
                  <span className={mode === 'blank' ? 'text-[var(--fdl-primary-text)]' : 'text-slate-700'}>
                    {mode === 'blank' ? 'Đang chọn phương án này' : 'Nhấn để chọn'}
                  </span>
                  {mode === 'blank' ? <Check className="w-4 h-4 text-[var(--fdl-primary)]" /> : null}
                </div>
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 text-[11px] font-light text-slate-900 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Ngành: <strong className="font-semibold text-slate-900">{selectedPreset.name}</strong>
              </span>
              <span>•</span>
              <span>
                Loại hình:{' '}
                <strong className="font-semibold text-slate-900">
                  {BUSINESS_TYPE_LIST.filter((bt) => businessTypes.includes(bt.id))
                    .map((bt) => bt.label)
                    .join(', ') || 'Thương mại'}
                </strong>
              </span>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => onClose?.()}
              className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              Bỏ qua
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleQuickTrialComplete}
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>{submitting ? 'Đang khởi tạo...' : 'Vào cửa hàng ngay'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const stepHeading =
    step === 1
      ? {
          title: 'Xưng hô & Ngành nghề',
          subtitle: 'Thiết lập cách xưng hô và bộ từ ngữ quản lý phù hợp nhất với cửa hàng của bạn.',
        }
      : step === 2
      ? {
          title: 'Thời gian & Kênh bán',
          subtitle: 'Chọn khung giờ hoạt động và các kênh bán hàng đang vận hành mỗi ngày.',
        }
      : {
          title: 'Dữ liệu khởi tạo',
          subtitle: 'Bắt đầu ngay với dữ liệu mẫu trực quan hoặc gian hàng trắng sạch 100%.',
        };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-modal-title"
    >
      <div className="max-w-xl w-full bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5 flex-wrap min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fdl-primary-text)] tabular-nums shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                <span>Bước {step}/3</span>
              </span>
              {initialShopName ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-800 truncate">
                  <Store className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="truncate">{initialShopName}</span>
                </span>
              ) : null}
              {initialProvince ? (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-light text-slate-900 shrink-0">
                  <MapPin className="w-3 h-3 text-slate-500" />
                  <span>{initialProvince}</span>
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => onClose?.()}
              aria-label="Bỏ qua thiết lập nhanh"
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-900 inline-flex items-center justify-center transition shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <h2
            id="onboarding-modal-title"
            className="text-lg font-bold font-heading text-slate-900 tracking-tight"
          >
            {stepHeading.title}
          </h2>
          <p className="text-xs font-light text-slate-900 mt-0.5 leading-relaxed">
            {stepHeading.subtitle}
          </p>

          {/* 3-step progress bar (rounded-sm) */}
          <div className="grid grid-cols-3 gap-1.5 mt-3.5" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`h-1.5 rounded-sm transition-colors ${
                  n <= step ? 'bg-[var(--fdl-primary)]' : 'bg-slate-100'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-white">
          {step === 1 && (
            <>
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-900">
                  Bạn muốn hệ thống xưng hô là gì?
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {SALUTATIONS.map((item) => {
                    const active = salutation === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setSalutation(item)}
                        className={`h-9 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                          active
                            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        <span>{item}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="onboarding-owner-name"
                  className="block text-xs font-semibold text-slate-900"
                >
                  Tên chủ tiệm / Người quản lý
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="onboarding-owner-name"
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder={`VD: ${salutation === 'Shop' ? 'Tiệm Minh Anh' : 'Minh Anh'}`}
                    className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-900">
                    Ngành nghề kinh doanh
                  </label>
                  <span className="text-[11px] font-medium text-[var(--fdl-primary-text)]">
                    Đang chọn: {selectedPreset.name}
                  </span>
                </div>

                <div className="max-h-56 overflow-y-auto pr-1 space-y-3 border-t border-b border-slate-100 py-2.5 bg-white">
                  {groupedIndustries.map((group) => (
                    <div key={group.title} className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-900 px-0.5">
                        {group.title}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {group.items.map((presetItem) => {
                          const selected = industryId === presetItem.id;
                          return (
                            <button
                              key={presetItem.id}
                              type="button"
                              onClick={() => {
                                setIndustryId(presetItem.id);
                                setBusinessTypes(getDefaultBusinessTypesForIndustry(presetItem.id));
                              }}
                              className={`text-left px-3 py-2 rounded-lg border transition flex items-center justify-between gap-2 ${
                                selected
                                  ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-slate-900'
                                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold truncate">
                                  {presetItem.name}
                                </div>
                                <div className="text-[11px] font-light text-slate-900 truncate">
                                  Đơn vị: {presetItem.unitDefault}
                                </div>
                              </div>
                              {selected ? (
                                <Check className="w-4 h-4 text-[var(--fdl-primary)] shrink-0" />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-900">
                    Loại hình hoạt động (có thể chọn nhiều)
                  </label>
                  <span className="text-[11px] font-light text-slate-900">Tự động gợi ý theo ngành</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {BUSINESS_TYPE_LIST.map((bt) => {
                    const checked = businessTypes.includes(bt.id);
                    return (
                      <button
                        key={bt.id}
                        type="button"
                        onClick={() => toggleBusinessType(bt.id)}
                        className={`text-left px-3 py-2 rounded-lg border transition flex items-start gap-2 ${
                          checked
                            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-[var(--fdl-primary)] border-[var(--fdl-primary)] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked ? <Check className="w-3 h-3" /> : null}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-slate-900">{bt.label}</span>
                          <span className="block text-[11px] font-light text-slate-900 leading-snug mt-0.5">
                            {bt.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="space-y-2.5">
                <label
                  htmlFor="onboarding-open-hours"
                  className="block text-xs font-semibold text-slate-900"
                >
                  Khung giờ bán hàng hằng ngày
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {OPEN_HOUR_PRESETS.map((presetHour) => {
                    const active = openHours === presetHour;
                    return (
                      <button
                        key={presetHour}
                        type="button"
                        onClick={() => setOpenHours(presetHour)}
                        className={`h-9 px-2.5 rounded-lg border text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 ${
                          active
                            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{presetHour}</span>
                      </button>
                    );
                  })}
                </div>
                <input
                  id="onboarding-open-hours"
                  type="text"
                  value={openHours}
                  onChange={(e) => setOpenHours(e.target.value)}
                  placeholder="VD: 07:30 – 21:30"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-900">
                    Kênh bán hàng đang dùng
                  </label>
                  <span className="text-[11px] font-light text-slate-900">
                    Chọn 1 hoặc nhiều kênh
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SALES_CHANNELS.map((ch) => {
                    const active = channels.includes(ch);
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => toggleChannel(ch)}
                        className={`px-3 py-2.5 rounded-lg border text-xs font-semibold text-left inline-flex items-center justify-between gap-2 transition ${
                          active
                            ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)]'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">{ch}</span>
                        {active ? (
                          <Check className="w-3.5 h-3.5 shrink-0 text-[var(--fdl-primary)]" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="space-y-1.5">
                <label
                  htmlFor="onboarding-shop-name"
                  className="block text-xs font-semibold text-slate-900"
                >
                  Tên cửa hàng &amp; Đường dẫn gian hàng <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <Store className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="onboarding-shop-name"
                    type="text"
                    value={shopName}
                    onChange={(e) => {
                      setShopName(e.target.value);
                      if (slugError) setSlugError('');
                    }}
                    placeholder="VD: Tiệm Cà Phê Cam"
                    className={`w-full h-10 pl-9 pr-3 rounded-lg border bg-white text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none ${
                      slugStatus === 'taken' || slugError
                        ? 'border-rose-500 focus:border-rose-600'
                        : 'border-slate-200 focus:border-[var(--fdl-primary)]'
                    }`}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-0.5">
                  <span className="font-light text-slate-900">
                    Link gian hàng:{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {`${typeof window !== 'undefined' && window.location?.host ? window.location.host : 'filedilam.web.app'}/?s=${shopCode}`}
                    </span>
                  </span>
                  {slugStatus === 'checking' && (
                    <span className="inline-flex items-center gap-1 text-slate-900 font-light">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>Đang kiểm tra...</span>
                    </span>
                  )}
                  {slugStatus === 'available' && (
                    <span className="inline-flex items-center gap-1.5 text-[var(--fdl-primary-text)] font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                      <span>Tên miền hợp lệ &amp; khả dụng</span>
                    </span>
                  )}
                  {slugStatus === 'owned' && (
                    <span className="inline-flex items-center gap-1.5 text-[var(--fdl-primary-text)] font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                      <span>Tên miền hợp lệ (thuộc tài khoản của bạn)</span>
                    </span>
                  )}
                </div>
                {slugError && (
                  <div className="border-l-2 border-rose-600 pl-2.5 py-0.5 text-xs font-medium text-rose-600">
                    {slugError}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMode('sample')}
                  className={`text-left rounded-xl border p-4 transition flex flex-col justify-between gap-3 ${
                    mode === 'sample'
                      ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                          mode === 'sample'
                            ? 'bg-[var(--fdl-primary)] border-[var(--fdl-primary)] text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <Database className="w-4 h-4" />
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--fdl-primary-text)]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--fdl-primary)]" />
                        <span>Dùng thử nhanh</span>
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-bold font-heading text-slate-900 flex items-center gap-1.5">
                        <span>Có dữ liệu mẫu</span>
                        <Sparkles className="w-3.5 h-3.5 text-[var(--fdl-primary)]" />
                      </div>
                      <p className="text-xs font-light text-slate-900 mt-1 leading-relaxed">
                        Nạp sẵn sản phẩm, đơn hàng &amp; thu chi mẫu theo ngành để làm quen ngay.
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold">
                    <span className={mode === 'sample' ? 'text-[var(--fdl-primary-text)]' : 'text-slate-700'}>
                      {mode === 'sample' ? 'Đang chọn phương án này' : 'Nhấn để chọn'}
                    </span>
                    {mode === 'sample' ? <Check className="w-4 h-4 text-[var(--fdl-primary)]" /> : null}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('blank')}
                  className={`text-left rounded-xl border p-4 transition flex flex-col justify-between gap-3 ${
                    mode === 'blank'
                      ? 'border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)]'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                          mode === 'blank'
                            ? 'bg-[var(--fdl-primary)] border-[var(--fdl-primary)] text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}
                      >
                        <FilePlus2 className="w-4 h-4" />
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-900">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                        <span>Bán hàng thật</span>
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-bold font-heading text-slate-900">
                        Gian hàng trắng
                      </div>
                      <p className="text-xs font-light text-slate-900 mt-1 leading-relaxed">
                        Bắt đầu với gian hàng sạch 0 dữ liệu mẫu, tự nhập sản phẩm thật của bạn.
                      </p>
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold">
                    <span className={mode === 'blank' ? 'text-[var(--fdl-primary-text)]' : 'text-slate-700'}>
                      {mode === 'blank' ? 'Đang chọn phương án này' : 'Nhấn để chọn'}
                    </span>
                    {mode === 'blank' ? <Check className="w-4 h-4 text-[var(--fdl-primary)]" /> : null}
                  </div>
                </button>
              </div>

              <div className="pt-3 border-t border-slate-100 text-xs text-slate-900 space-y-1">
                <div className="font-semibold text-slate-900">Tóm tắt cấu hình đã chọn</div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-light text-slate-900">
                  <span>
                    Xưng hô: <strong className="font-semibold text-slate-900">{salutation}</strong>
                    {ownerName.trim() ? ` (${ownerName.trim()})` : ''}
                  </span>
                  <span>•</span>
                  <span>
                    Ngành: <strong className="font-semibold text-slate-900">{selectedPreset.name}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Giờ bán: <strong className="font-semibold text-slate-900">{openHours || '07:00 – 22:00'}</strong>
                  </span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {step === 1 ? (
              <button
                type="button"
                onClick={() => onClose?.()}
                className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
              >
                Bỏ qua
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center transition"
              >
                Quay lại
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => onClose?.()}
                className="h-9 px-3 rounded-lg text-xs font-medium text-slate-700 hover:text-slate-900 transition"
              >
                Bỏ qua
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(3, s + 1))}
                className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center transition shadow-xs"
              >
                Tiếp tục
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || slugStatus === 'taken'}
                onClick={handleFinish}
                className="h-9 px-4 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-xs"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>{submitting ? 'Đang lưu...' : 'Hoàn tất'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
