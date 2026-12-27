import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  MoreVertical,
  Plus,
  Search,
  Settings,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import BankPicker from '../components/BankPicker';
import ConfirmDialog from '../components/ConfirmDialog';
import SaasSelect from '../components/SaaSSelect';
import FilterDropdown from '../components/FilterDropdown';
import SideDrawer from '../components/SideDrawer';
import GuidedSetupChecklist from '../components/GuidedSetupChecklist';
import { canCreateProduct, computeMaxAssemblableQty, computeRecipeCost, computeRecipeRetailValue } from '../services/quota';
import { evaluateBomSetup } from '../services/setupProgress';

const fmtVndInput = (val) => {
  const n = Number(String(val ?? '').replace(/[^\d]/g, ''));
  return n > 0 ? new Intl.NumberFormat('vi-VN').format(n) : '';
};

function MoneyInput({ value, onChange, readOnly = false, placeholder = '0', className = '' }) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');
  const [composing, setComposing] = useState(false);

  const rawClean = (v) => String(v ?? '').replace(/[^\d]/g, '');

  return (
    <input
      type="text"
      inputMode="numeric"
      readOnly={readOnly}
      value={readOnly || !focused ? fmtVndInput(value) : draft}
      placeholder={placeholder}
      className={className}
      onFocus={() => {
        if (readOnly) return;
        setFocused(true);
        setDraft(rawClean(value));
      }}
      onCompositionStart={() => setComposing(true)}
      onCompositionEnd={(e) => {
        setComposing(false);
        const clean = rawClean(e.currentTarget.value);
        setDraft(clean);
        onChange?.(clean);
      }}
      onChange={(e) => {
        if (readOnly) return;
        const val = e.target.value;
        setDraft(val);
        if (!composing && !e.nativeEvent?.isComposing) {
          onChange?.(rawClean(val));
        }
      }}
      onBlur={() => {
        if (readOnly) return;
        setFocused(false);
        setComposing(false);
        const clean = rawClean(draft);
        setDraft(clean);
        onChange?.(clean);
      }}
    />
  );
}
import { encryptText } from '../services/crypto';
import { getProductVisual, resizeImageToDataUrl } from '../services/shopTheme';
import { deleteWorkspaceCompletely, trackQuotaHitTelemetry } from '../services/posStore';

function ProductThumbnail({ product }) {
  const src = product?.imageUrl || product?.image || '';
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={product?.displayName || product?.name || ''}
        onError={() => setImgError(true)}
        className="w-9 h-9 rounded-md object-cover border border-slate-200 shrink-0"
      />
    );
  }

  const visual = getProductVisual(product);
  if (visual.colorHex) {
    return (
      <div
        className="w-9 h-9 rounded-md border border-slate-200 flex items-center justify-center text-xs font-semibold shrink-0"
        style={{ backgroundColor: `${visual.colorHex}18`, color: visual.colorHex }}
        title={product?.displayName || product?.name || ''}
      >
        {visual.initials}
      </div>
    );
  }

  return (
    <div
      className="w-9 h-9 rounded-md bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center text-xs font-semibold shrink-0"
      title={product?.displayName || product?.name || ''}
    >
      {visual.initials}
    </div>
  );
}

export default function InventoryPage({
  mode = 'commerce', // 'commerce' | 'materials'
  user,
  wsId,
  workspace,
  products,
  orders,
  limits,
  privacyPin,
  setPrivacyPin,
  preset,
  catalogs,
  onGoStockIn,
  onGoProduction,
  onNavigateTab,
  onLocalImageUpdate,
  onLocalProductAdd,
  onLocalProductPatch,
  onLocalProductDelete,
  onLogAudit,
}) {
  const isMaterialsMode = mode === 'materials';
  const bomSetup = useMemo(
    () => (isMaterialsMode ? evaluateBomSetup({ products, orders }) : null),
    [isMaterialsMode, products, orders]
  );
  const catalogCategoryOptions = useMemo(() => {
    const base = Array.isArray(catalogs?.productCategories) && catalogs.productCategories.length
      ? catalogs.productCategories
      : ['Đồ uống', 'Đồ ăn', 'Đóng chai', 'Topping', 'Combo'];
    const merged = [...base];
    if (!merged.includes('Nguyên liệu')) merged.push('Nguyên liệu');
    if (!merged.includes('Bán thành phẩm')) merged.push('Bán thành phẩm');
    return merged;
  }, [catalogs]);
  const [query, setQuery] = useState('');
  const [stockKindFilter, setStockKindFilter] = useState('all'); // 'all' | 'prd' | 'sem' | 'mat'
  const [drawerMode, setDrawerMode] = useState(null); // null | 'product' | 'edit' | 'settings' | 'recipe' | 'waste' | 'prep' | 'stocktake'
  const [prepTargetId, setPrepTargetId] = useState('');
  const [prepQty, setPrepQty] = useState('5');
  const [stocktakeId, setStocktakeId] = useState('');
  const [stocktakeActual, setStocktakeActual] = useState('');
  const [stocktakeNote, setStocktakeNote] = useState('');
  const [openMenuId, setOpenMenuId] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [editOutOfStock, setEditOutOfStock] = useState(false);
  const [editVariants, setEditVariants] = useState([]);
  const [recipeTarget, setRecipeTarget] = useState(null);
  const [recipeIsMaterial, setRecipeIsMaterial] = useState(false);
  const [recipeRows, setRecipeRows] = useState([]);
  const [wasteProductId, setWasteProductId] = useState('');
  const [wasteQty, setWasteQty] = useState('1');
  const [wasteReason, setWasteReason] = useState('Hết hạn cuối ngày');
  const [wasteNote, setWasteNote] = useState('');

  const [itemKind, setItemKind] = useState('PRD'); // 'PRD' | 'SEM' | 'MAT'
  const [name, setName] = useState('');
  const [category, setCategory] = useState(() => catalogCategoryOptions[0] || 'Sản phẩm');
  const [unitName, setUnitName] = useState(() => (Array.isArray(catalogs?.units) && catalogs.units[0]) || 'Cái');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [brand, setBrand] = useState('');
  const [price, setPrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('20');
  const [minStock, setMinStock] = useState('5');
  const [maxStock, setMaxStock] = useState('100');
  const [allowDirectSale, setAllowDirectSale] = useState(true);
  const [shelfLocation, setShelfLocation] = useState('');
  const [weightGram, setWeightGram] = useState('0');
  const [prodNote, setProdNote] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [newRecipeRows, setNewRecipeRows] = useState([]);
  const [deductMode, setDeductMode] = useState('recipe'); // 'recipe' | 'finished'
  const [showCreateTier2, setShowCreateTier2] = useState(false);
  const [showEditTier2, setShowEditTier2] = useState(false);
  const [createFeedback, setCreateFeedback] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const keepCreateOpenRef = useRef(false);

  const unitOptions = useMemo(
    () => (Array.isArray(catalogs?.units) && catalogs.units.length ? catalogs.units : ['Cái', 'Hộp', 'Bó', 'kg', 'g', 'ml', 'Chai', 'Lon']),
    [catalogs]
  );

  const [shopName, setShopName] = useState(workspace?.shopName || '');
  const [bankBin, setBankBin] = useState(workspace?.bankBin || '970422');
  const [accountNo, setAccountNo] = useState(workspace?.accountNo || '');
  const [accountName, setAccountName] = useState(workspace?.accountName || '');
  const [pinInput, setPinInput] = useState(privacyPin || '');
  const [msg, setMsg] = useState('');
  const rowPhotoTargetRef = useRef(null);
  const rowPhotoInputRef = useRef(null);

  const getKindFlags = (prod) => {
    const idStr = String(prod?.id || '').toUpperCase();
    const catLow = String(prod?.category || '').toLowerCase();
    const isMat = Boolean(prod?.isMaterial || idStr.startsWith('MAT-') || catLow === 'nguyên liệu');
    const isSem = Boolean(prod?.isSemiFinished || idStr.startsWith('SEM-') || catLow === 'bán thành phẩm');
    return { isMat, isSem };
  };

  const resetCreateForm = (kind = isMaterialsMode ? 'MAT' : 'PRD') => {
    setItemKind(kind);
    setCategory(
      kind === 'MAT'
        ? 'Nguyên liệu'
        : kind === 'SEM'
        ? 'Bán thành phẩm'
        : catalogCategoryOptions[0] || 'Sản phẩm'
    );
    setUnitName((Array.isArray(catalogs?.units) && catalogs.units[0]) || 'Cái');
    setName('');
    setSku('');
    setBarcode('');
    setBrand('');
    setPrice('');
    setWholesalePrice('');
    setCost('');
    setStock('20');
    setMinStock('5');
    setMaxStock('100');
    setAllowDirectSale(kind === 'PRD');
    setShelfLocation('');
    setWeightGram('0');
    setProdNote('');
    setImageUrl('');
    setNewRecipeRows([]);
    setDeductMode(kind === 'MAT' ? 'recipe' : 'finished');
    setShowCreateTier2(false);
  };

  const openEditDrawer = (prod) => {
    setOpenMenuId(null);
    const { isMat, isSem } = getKindFlags(prod);
    setEditTarget(prod);
    setName(prod.displayName || prod.name || '');
    setCategory(prod.category || 'Đồ uống');
    setUnitName(prod.unit || unitOptions[0] || 'Cái');
    setSku(prod.sku || '');
    setBarcode(prod.barcode || '');
    setBrand(prod.brand || '');
    setPrice(String(prod.price ?? 0));
    setWholesalePrice(prod.wholesalePrice ? String(prod.wholesalePrice) : '');
    setCost(String(prod.cost ?? 0));
    setStock(String(prod.stock ?? 0));
    setMinStock(String(prod.minStock ?? 5));
    setMaxStock(String(prod.maxStock ?? 100));
    setAllowDirectSale(prod.allowDirectSale !== undefined ? Boolean(prod.allowDirectSale) : (!isMat && !isSem));
    setShelfLocation(prod.shelfLocation || '');
    setWeightGram(String(prod.weightGram ?? 0));
    setProdNote(prod.note || '');
    setImageUrl(prod.imageUrl || prod.image || '');
    setEditOutOfStock(!!prod.isOutOfStock);
    setEditVariants(Array.isArray(prod.variants) ? prod.variants.map((v) => ({ ...v })) : []);
    setShowEditTier2(false);
    setDrawerMode('edit');
  };

  const handleSaveEditProduct = async (e) => {
    e.preventDefault();
    if (!editTarget || !name.trim()) return;
    const { isMat } = getKindFlags(editTarget);
    const cleanVariants = editVariants
      .filter((v) => String(v.name || '').trim())
      .map((v) => ({ name: String(v.name).trim(), extraPrice: Number(v.extraPrice) || 0 }));
    const patch = {
      name: name.trim(),
      displayName: name.trim(),
      category: category.trim() || 'Sản phẩm',
      unit: unitName || 'Cái',
      sku: sku.trim(),
      barcode: barcode.trim(),
      brand: brand.trim(),
      price: Number(price) || 0,
      wholesalePrice: Number(wholesalePrice) || 0,
      cost: Number(cost) || 0,
      stock: Number(stock) || 0,
      minStock: minStock === '' ? 5 : Math.max(0, Number(minStock) || 0),
      maxStock: maxStock === '' ? 100 : Math.max(0, Number(maxStock) || 0),
      allowDirectSale: isMat ? false : Boolean(allowDirectSale),
      shelfLocation: shelfLocation.trim(),
      weightGram: Math.max(0, Number(weightGram) || 0),
      note: prodNote.trim(),
      imageUrl: imageUrl || '',
      isOutOfStock: editOutOfStock,
      variants: cleanVariants,
    };
    if (typeof onLocalProductPatch === 'function') {
      onLocalProductPatch(editTarget.id, patch);
    }
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', editTarget.id),
        { id: editTarget.id, ...patch, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    setDrawerMode(null);
    setEditTarget(null);
    setMsg(`Đã cập nhật thông tin "${patch.name}".`);
  };

  const openWasteDrawer = (prod = null) => {
    setOpenMenuId(null);
    setWasteProductId(prod?.id || products[0]?.id || '');
    setWasteQty('1');
    setWasteReason('Hết hạn cuối ngày');
    setWasteNote('');
    setDrawerMode('waste');
  };

  const handleSaveWaste = async (e) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === wasteProductId);
    const qty = Number(wasteQty) || 0;
    if (!prod || qty <= 0) return;
    const nextStock = Math.max(0, (Number(prod.stock) || 0) - qty);
    if (typeof onLocalProductPatch === 'function') {
      onLocalProductPatch(prod.id, { stock: nextStock });
    }
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', prod.id),
        { id: prod.id, stock: nextStock, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
      const lossAmount = Math.round((Number(prod.cost) || 0) * qty);
      if (lossAmount > 0) {
        const txnId = `TXN-${Date.now().toString().slice(-6)}`;
        setDoc(doc(db, 'webapp_workspaces', wsId, 'cashbook', txnId), {
          id: txnId,
          type: 'expense',
          category: 'Xuất hủy / Hao hụt',
          amount: lossAmount,
          partner: prod.displayName || prod.name,
          note: `Xuất hủy ${qty} ${prod.displayName || prod.name} (${wasteReason}${wasteNote ? ` • ${wasteNote}` : ''})`,
          createdAt: serverTimestamp(),
          createdBy: user.uid,
        }).catch(() => {});
      }
    }
    setDrawerMode(null);
    setMsg(`Đã xuất hủy ${qty} "${prod.displayName || prod.name}" (tồn còn ${nextStock}).`);
    setTimeout(() => setMsg(''), 3500);
  };

  const handleToggleOutOfStock = (prod) => {
    setOpenMenuId(null);
    const next = !prod.isOutOfStock;
    if (typeof onLocalProductPatch === 'function') {
      onLocalProductPatch(prod.id, { isOutOfStock: next });
    }
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', prod.id),
        { id: prod.id, name: prod.name || prod.displayName || 'Sản phẩm', isOutOfStock: next, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    setMsg(next ? `Đã báo tạm hết "${prod.displayName || prod.name}".` : `Đã mở bán lại "${prod.displayName || prod.name}".`);
  };

  const openRecipeDrawer = (prod) => {
    setOpenMenuId(null);
    setRecipeTarget(prod);
    setRecipeIsMaterial(!!prod.isMaterial);
    setRecipeRows(Array.isArray(prod.recipe) ? prod.recipe.map((r) => ({ ...r })) : []);
    setDrawerMode('recipe');
  };

  const handleSaveRecipe = async (e) => {
    e.preventDefault();
    if (!recipeTarget) return;
    const cleanRecipe = recipeIsMaterial
      ? []
      : recipeRows
          .filter((r) => r.materialId && Number(r.qty) > 0)
          .map((r) => ({ materialId: r.materialId, qty: Number(r.qty) }));
    const autoCost = cleanRecipe.length > 0 ? computeRecipeCost(cleanRecipe, products) : Number(recipeTarget.cost || 0);
    const patch = {
      isMaterial: recipeIsMaterial,
      recipe: cleanRecipe,
      cost: autoCost,
    };
    if (typeof onLocalProductPatch === 'function') {
      onLocalProductPatch(recipeTarget.id, patch);
    }
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', recipeTarget.id),
        {
          id: recipeTarget.id,
          name: recipeTarget.name || recipeTarget.displayName || 'Sản phẩm',
          category: recipeTarget.category || 'Sản phẩm',
          price: Number(recipeTarget.price) || 0,
          stock: Number(recipeTarget.stock ?? 20),
          ...patch,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }
    setDrawerMode(null);
    setMsg(`Đã lưu ${preset?.recipeLabel || 'định lượng'} cho "${recipeTarget.displayName || recipeTarget.name}".`);
  };

  const handleRowPhotoSelect = async (e) => {
    const f = e.target.files?.[0];
    const target = rowPhotoTargetRef.current;
    if (!f || !target) return;
    setMsg('');
    try {
      const dataUrl = await resizeImageToDataUrl(f, 280);
      if (typeof onLocalImageUpdate === 'function') {
        onLocalImageUpdate(target.id, dataUrl);
      }
      if (user?.uid && wsId) {
        if (!workspace) {
          await setDoc(
            doc(db, 'webapp_workspaces', wsId),
            {
              ownerUid: user.uid,
              appId: 'pos',
              name: 'Cửa hàng của tôi',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
        await setDoc(
          doc(db, 'webapp_workspaces', wsId, 'products', target.id),
          {
            id: target.id,
            name: target.name || target.displayName || 'Sản phẩm',
            category: target.category || 'Sản phẩm',
            price: Number(target.price) || 0,
            cost: Number(target.cost) || 0,
            stock: Number(target.stock ?? 20),
            imageUrl: dataUrl,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      setMsg(`Đã cập nhật ảnh cho "${target.displayName || target.name}".`);
    } catch (err) {
      setMsg(err?.message || 'Không thể cập nhật ảnh.');
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      const idStr = String(p.id || '').toUpperCase();
      const catLow = String(p.category || '').toLowerCase();
      const isMat = p.isMaterial || idStr.startsWith('MAT-') || catLow === 'nguyên liệu';
      const isSem = p.isSemiFinished || idStr.startsWith('SEM-') || catLow === 'bán thành phẩm';
      const hasRecipe = Array.isArray(p.recipe) && p.recipe.length > 0;
      const isCombo = !isMat && !isSem && hasRecipe && p.deductMode !== 'finished';
      const isManufactured = !isMat && !isSem && hasRecipe && p.deductMode === 'finished';

      if (isMaterialsMode) {
        if (!isMat && !isSem) return false;
        const matchMatTab =
          stockKindFilter === 'all' ||
          (stockKindFilter === 'mat' && isMat) ||
          (stockKindFilter === 'sem' && isSem);
        if (!matchMatTab) return false;
      } else {
        if (isMat || isSem) return false;
        const matchComTab =
          stockKindFilter === 'all' ||
          (stockKindFilter === 'trade' && !hasRecipe) ||
          (stockKindFilter === 'mfg' && isManufactured) ||
          (stockKindFilter === 'combo' && isCombo);
        if (!matchComTab) return false;
      }

      const matchQ =
        !q ||
        (p.displayName || p.name || '').toLowerCase().includes(q) ||
        (p.id || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q);
      return matchQ;
    });
  }, [products, query, stockKindFilter, isMaterialsMode]);

  const semiFinishedItems = useMemo(
    () =>
      products.filter(
        (p) =>
          p.isSemiFinished ||
          String(p.id || '').toUpperCase().startsWith('SEM-') ||
          String(p.category || '').toLowerCase() === 'bán thành phẩm'
      ),
    [products]
  );

  const handleConfirmPrep = async (e) => {
    e.preventDefault();
    const target = semiFinishedItems.find((p) => p.id === prepTargetId) || semiFinishedItems[0];
    if (!target) return;
    const qtyNum = Math.max(0.1, Number(prepQty) || 1);
    const nextSemStock = Number(((Number(target.stock) || 0) + qtyNum).toFixed(2));
    onLocalProductPatch?.(target.id, { stock: nextSemStock });
    if (user?.uid && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId, 'products', target.id), { stock: nextSemStock, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
    }
    const recipe = Array.isArray(target.recipe) ? target.recipe : [];
    recipe.forEach((r) => {
      const mat = products.find((p) => p.id === r.materialId);
      if (!mat) return;
      const used = Math.max(0, Number(r.qty) || 0) * qtyNum;
      const nextMatStock = Math.max(0, Number(((Number(mat.stock) || 0) - used).toFixed(2)));
      onLocalProductPatch?.(mat.id, { stock: nextMatStock });
      if (user?.uid && wsId) {
        setDoc(doc(db, 'webapp_workspaces', wsId, 'products', mat.id), { stock: nextMatStock, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
      }
    });
    setDrawerMode(null);
    setMsg(`Đã sơ chế +${qtyNum} "${target.displayName || target.name}" và tự động trừ nguyên liệu.`);
  };

  const handleConfirmStocktake = async (e) => {
    e.preventDefault();
    const target = products.find((p) => p.id === stocktakeId) || products[0];
    if (!target) return;
    const bookQty = Number(target.stock || 0);
    const actualNum = Math.max(0, Number(stocktakeActual) || 0);
    const diffQty = Number((actualNum - bookQty).toFixed(3));
    const diffValue = Math.round(diffQty * (Number(target.cost) || 0));
    const noteText = stocktakeNote.trim();
    const patch = {
      stock: actualNum,
      lastStocktakeDiffQty: diffQty,
      lastStocktakeDiffValue: diffValue,
      ...(noteText ? { lastStocktakeNote: noteText } : {}),
    };
    onLocalProductPatch?.(target.id, patch);
    if (user?.uid && wsId) {
      setDoc(
        doc(db, 'webapp_workspaces', wsId, 'products', target.id),
        { ...patch, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    onLogAudit?.(
      'UPDATE',
      'Kiểm kho',
      `Kiểm kho "${target.displayName || target.name}" (${target.id}): Tồn máy ${bookQty}, Thực tế ${actualNum}, SL lệch ${diffQty > 0 ? `+${diffQty}` : diffQty}, Giá trị lệch ${diffValue > 0 ? '+' : ''}${formatVnd(diffValue)}${noteText ? ` (${noteText})` : ''}`
    );
    setDrawerMode(null);
    setStocktakeNote('');
    setMsg(`Đã cập nhật tồn kho thực tế "${target.displayName || target.name}" thành ${actualNum} (Lệch ${diffQty > 0 ? `+${diffQty}` : diffQty}).`);
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    const keepOpen = keepCreateOpenRef.current;
    keepCreateOpenRef.current = false;
    const trimmedName = name.trim();
    if (!trimmedName) return;
    if (!canCreateProduct(products.length, limits)) {
      if (user?.uid) await trackQuotaHitTelemetry(user.uid);
      const limitMsg = 'Đã chạm giới hạn số sản phẩm của gói hiện tại.';
      setMsg(limitMsg);
      if (keepOpen) setCreateFeedback(limitMsg);
      return;
    }

    const prefix = itemKind === 'MAT' ? 'MAT' : itemKind === 'SEM' ? 'SEM' : 'PRD';
    const id = `${prefix}-${Date.now().toString().slice(-6)}`;
    const cleanRecipe =
      itemKind !== 'MAT'
        ? newRecipeRows
            .filter((r) => r.materialId && Number(r.qty) > 0)
            .map((r) => ({ materialId: r.materialId, qty: Number(r.qty) }))
        : [];
    const autoCost = cleanRecipe.length > 0 ? computeRecipeCost(cleanRecipe, products) : 0;
    const finalCost = cleanRecipe.length > 0 ? autoCost : (Number(cost) || 0);
    // Thành phẩm SX & Combo không cho nhập tồn tay lúc tạo (tránh tạo tồn ảo khi NVL chưa đủ)
    const isManufacturedOrCombo = itemKind === 'PRD' && cleanRecipe.length > 0;
    const finalInitialStock = isManufacturedOrCombo ? 0 : (Number(stock) || 0);
    const storedName = privacyPin ? await encryptText(trimmedName, privacyPin) : trimmedName;
    const baseProduct = {
      id,
      name: storedName,
      category: itemKind === 'MAT' ? 'Nguyên liệu' : itemKind === 'SEM' ? 'Bán thành phẩm' : (category.trim() || 'Sản phẩm'),
      unit: unitName || 'Cái',
      sku: sku.trim(),
      barcode: barcode.trim(),
      brand: brand.trim(),
      price: Number(price) || 0,
      wholesalePrice: Number(wholesalePrice) || 0,
      cost: finalCost,
      stock: finalInitialStock,
      minStock: minStock === '' ? 5 : Math.max(0, Number(minStock) || 0),
      maxStock: maxStock === '' ? 100 : Math.max(0, Number(maxStock) || 0),
      allowDirectSale: itemKind === 'MAT' ? false : Boolean(allowDirectSale),
      shelfLocation: shelfLocation.trim(),
      weightGram: Math.max(0, Number(weightGram) || 0),
      isMaterial: itemKind === 'MAT',
      isSemiFinished: itemKind === 'SEM',
      ...(cleanRecipe.length > 0 ? { recipe: cleanRecipe, deductMode } : {}),
      note: prodNote.trim(),
      imageUrl: imageUrl || '',
    };

    onLocalProductAdd?.({ ...baseProduct, displayName: trimmedName });
    if (user?.uid && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId, 'products', id), {
        ...baseProduct,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    const savedKind = itemKind;
    resetCreateForm(savedKind);
    onLogAudit?.('CREATE', 'Sản phẩm & Định lượng', `Thêm ${savedKind === 'MAT' ? 'nguyên liệu' : savedKind === 'SEM' ? 'bán thành phẩm' : 'sản phẩm'} "${trimmedName}" (${id})`);
    const okMsg = `Đã thêm "${trimmedName}" (${id}).`;
    setMsg(okMsg);
    if (keepOpen) {
      setCreateFeedback(okMsg);
    } else {
      setCreateFeedback('');
      setDrawerMode(null);
    }
  };

  const handleDeleteProduct = async (id) => {
    setOpenMenuId(null);
    onLocalProductDelete?.(id);
    onLogAudit?.('DELETE', 'Sản phẩm & Định lượng', `Xóa mặt hàng ${id}`);
    if (user?.uid && wsId) {
      deleteDoc(doc(db, 'webapp_workspaces', wsId, 'products', id)).catch(() => {});
    }
    setMsg(`Đã xóa mặt hàng ${id}.`);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (user?.uid && wsId) {
      await setDoc(
        doc(db, 'webapp_workspaces', wsId),
        {
          shopName: shopName.trim() || 'Cửa hàng của tôi',
          bankBin: bankBin.trim(),
          accountNo: accountNo.trim(),
          accountName: accountName.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    setPrivacyPin(pinInput);
    setDrawerMode(null);
    setMsg('Đã lưu thông tin cửa hàng, VietQR & Mã hóa.');
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const prodRows = products.map((p) => ({
      Ma: p.id,
      TenSanPham: p.displayName || p.name,
      DanhMuc: p.category || '',
      GiaBan: p.price || 0,
      GiaVon: p.cost || 0,
      TonKho: p.stock || 0,
    }));
    const orderRows = (orders || []).map((o) => ({
      MaDon: o.id,
      TongTien: o.total || 0,
      GiamGia: o.discount || 0,
      PhuongThuc: o.paymentMethod || 'cash',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prodRows), 'SanPham');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(orderRows), 'DonHang');
    XLSX.writeFile(wb, `FileDiLam_POS_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleDeleteAll = async () => {
    if (!window.confirm('Xác nhận XÓA VĨNH VIỄN toàn bộ sản phẩm và đơn hàng của shop? Không thể hoàn tác!')) {
      return;
    }
    await deleteWorkspaceCompletely(user);
    window.location.reload();
  };

  const handleOpenNewMaterialOrProduct = () => {
    setCreateFeedback('');
    resetCreateForm(isMaterialsMode ? 'MAT' : 'PRD');
    setDrawerMode('product');
  };

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng chuẩn Full-Bleed SaaS */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="relative w-56 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên, mã SP, mã vạch, hãng..."
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[var(--fdl-primary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa từ khóa"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <FilterDropdown
            label="Loại hàng"
            value={stockKindFilter}
            onChange={setStockKindFilter}
            options={
              isMaterialsMode
                ? [
                    { value: 'all', label: 'Tất cả nguyên liệu & bán thành phẩm' },
                    { value: 'mat', label: 'Nguyên liệu' },
                    { value: 'sem', label: 'Bán thành phẩm' },
                  ]
                : [
                    { value: 'all', label: 'Tất cả' },
                    { value: 'trade', label: 'Hàng mua bán' },
                    { value: 'mfg', label: 'Hàng tự sản xuất' },
                    { value: 'combo', label: 'Combo / Set' },
                  ]
            }
          />
          {msg && <span className="text-xs font-semibold text-emerald-700">{msg}</span>}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {semiFinishedItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPrepTargetId(semiFinishedItems[0]?.id || '');
                setPrepQty('5');
                setDrawerMode('prep');
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition"
            >
              Sơ chế BTP
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const first = products[0];
              setStocktakeId(first?.id || '');
              setStocktakeActual(String(first?.stock ?? 0));
              setDrawerMode('stocktake');
            }}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition"
          >
            Kiểm kho
          </button>
          <button
            type="button"
            onClick={() => openWasteDrawer(null)}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-rose-500" /> Xuất hủy
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Xuất Excel
          </button>
            {isMaterialsMode && onGoStockIn && (
              <button
                type="button"
                onClick={onGoStockIn}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition whitespace-nowrap"
              >
                Nhập mua NVL
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenNewMaterialOrProduct}
              className="h-9 px-3.5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1 transition whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> {isMaterialsMode ? 'Thêm Nguyên liệu' : 'Thêm sản phẩm'}
            </button>
          </div>
        </header>

      {isMaterialsMode && bomSetup && bomSetup.completed < bomSetup.total && (
        <div className="px-5 pt-3 flex-shrink-0">
          <GuidedSetupChecklist
            title="Khởi tạo Kho định lượng (BOM)"
            progress={bomSetup}
            storageKey={`fdl_setup_bom_${wsId || 'demo'}`}
            hideWhenComplete
            compact
            onStepAction={(step) => {
              if (step.id === 'add_material') handleOpenNewMaterialOrProduct();
              else if (step.id === 'attach_bom' || step.targetTab === 'production') {
                if (onGoProduction) onGoProduction();
                else onNavigateTab?.('production');
              } else if (step.targetTab && onNavigateTab) onNavigateTab(step.targetTab);
            }}
          />
        </div>
      )}

      {/* KPI Strip */}
      {(() => {
        const kpiSource = products.filter((p) => {
          const idStr = String(p.id || '').toUpperCase();
          const catLow = String(p.category || '').toLowerCase();
          const isMatOrSem =
            p.isMaterial ||
            p.isSemiFinished ||
            idStr.startsWith('MAT-') ||
            idStr.startsWith('SEM-') ||
            catLow === 'nguyên liệu' ||
            catLow === 'bán thành phẩm';
          return isMaterialsMode ? isMatOrSem : !isMatOrSem;
        });
        const lowCount = kpiSource.filter((p) => Number(p.stock ?? 0) <= 5).length;
        const totalVal = kpiSource.reduce((s, p) => s + (Number(p.cost) || 0) * Math.max(0, Number(p.stock) || 0), 0);
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-5 py-3 border-b border-slate-100 bg-slate-50/50 flex-shrink-0">
            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
              <p className="text-[11px] font-light text-slate-900">
                {isMaterialsMode ? 'Tổng mã NVL & BTP' : 'Tổng mã sản phẩm'}
              </p>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">{kpiSource.length} mã</p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
              <p className="text-[11px] font-light text-slate-900">
                {isMaterialsMode ? 'Nguyên liệu (MAT-)' : 'Đang bán trên POS'}
              </p>
              <p className="text-base font-bold text-emerald-700 tabular-nums mt-0.5">
                {isMaterialsMode
                  ? `${kpiSource.filter((p) => p.isMaterial || String(p.id || '').startsWith('MAT-')).length} NL`
                  : `${kpiSource.filter((p) => !p.isOutOfStock).length} SP`}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
              <p className="text-[11px] font-light text-slate-900">
                {isMaterialsMode ? 'NVL sắp hết (≤ 5)' : 'Sắp hết hàng (≤ 5)'}
              </p>
              <p className={`text-base font-bold tabular-nums mt-0.5 ${lowCount > 0 ? 'text-amber-600' : 'text-slate-700'}`}>
                {lowCount} mã
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
              <p className="text-[11px] font-light text-slate-900">
                {isMaterialsMode ? 'Giá trị tồn NVL (giá vốn)' : 'Giá trị tồn kho (giá vốn)'}
              </p>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {formatVnd(totalVal)}
              </p>
            </div>
          </div>
        );
      })()}

      {/* Full-Bleed Table */}
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-xs font-semibold text-slate-700">
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">Mã SP</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">Tên sản phẩm</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200">Danh mục</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right">Giá bán</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 text-right">Tồn kho</th>
              <th className="sticky top-0 z-20 bg-white px-3.5 py-2.5 border-b border-slate-200 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr
                key={p.id}
                className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
              >
                <td className="px-3.5 py-2.5 font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                  {p.id}
                </td>
                <td className="px-3.5 py-2.5 text-[13px] font-normal text-slate-900">
                  <div className="flex items-center gap-2.5">
                    <ProductThumbnail product={p} />
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-slate-900">{p.displayName || p.name}</span>
                        {!p.isMaterial && p.allowDirectSale === false && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 text-[11px] font-medium text-slate-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                            <span>Ẩn POS</span>
                          </span>
                        )}
                      </div>
                      {(p.barcode || p.brand) && (
                        <div className="text-[11px] font-light text-slate-900">
                          {p.brand ? <span>{p.brand}</span> : null}
                          {p.brand && p.barcode ? <span> &bull; </span> : null}
                          {p.barcode ? <span className="font-mono">{p.barcode}</span> : null}
                        </div>
                      )}
                      {preset?.enableRecipe && (p.isMaterial || (Array.isArray(p.recipe) && p.recipe.length > 0)) && (
                        <div className="text-[11px] font-light text-slate-900">
                          {p.isMaterial
                            ? (preset?.id === 'ecom' ? 'Vật tư / Nguyên liệu đóng gói' : 'Nguyên liệu (ẩn quầy bán)')
                            : `${preset?.id === 'ecom' ? 'Combo đóng gói' : 'Định lượng'}: ${p.recipe.length} thành phần`}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-3.5 py-2.5 text-xs font-light text-slate-900">
                  {p.category || 'Sản phẩm'}
                </td>
                <td className="px-3.5 py-2.5 text-right text-xs font-normal text-slate-800 tabular-nums whitespace-nowrap">
                  {formatVnd(p.price)}
                </td>
                <td className="px-3.5 py-2.5 text-right text-xs font-medium tabular-nums whitespace-nowrap">
                  {(() => {
                    const isComboItem = !p.isMaterial && !p.isSemiFinished && Array.isArray(p.recipe) && p.recipe.length > 0 && p.deductMode !== 'finished';
                    if (isComboItem) {
                      const canMake = computeMaxAssemblableQty(p.recipe, products);
                      return (
                        <span className={p.isOutOfStock ? 'text-slate-400 line-through' : canMake <= 5 ? 'text-amber-600' : 'text-emerald-600'}>
                          {p.isOutOfStock ? 'Tạm hết' : `Ghép được ${canMake}`}
                        </span>
                      );
                    }
                    return (
                      <span className={p.isOutOfStock ? 'text-slate-400 line-through' : Number(p.stock ?? 0) <= 5 ? 'text-rose-500' : 'text-emerald-600'}>
                        {p.isOutOfStock ? 'Tạm hết' : (p.stock ?? 0)}
                      </span>
                    );
                  })()}
                </td>
                <td className="px-3.5 py-2.5 text-right relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenuId(openMenuId === p.id ? null : p.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {openMenuId === p.id && (
                    <div className="absolute right-4 top-10 z-40 w-max min-w-[192px] rounded-2xl border border-slate-200/90 bg-white shadow-xl p-1.5 text-left whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditDrawer(p)}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100/80"
                      >
                        <Settings className="w-3.5 h-3.5 text-slate-400" />
                        <span>Chỉnh sửa &amp; Phân loại</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openWasteDrawer(p)}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Xuất hủy / Hao hụt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleOutOfStock(p)}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-amber-700 hover:bg-amber-50"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{p.isOutOfStock ? 'Mở bán lại' : 'Tạm ngưng bán'}</span>
                      </button>
                      {preset?.enableRecipe && (
                        <button
                          type="button"
                          onClick={() => openRecipeDrawer(p)}
                          className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--fdl-primary-text)] hover:bg-[var(--fdl-primary-soft)]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{preset.recipeLabel || 'Định lượng món'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          rowPhotoTargetRef.current = p;
                          if (rowPhotoInputRef.current) {
                            rowPhotoInputRef.current.value = '';
                            rowPhotoInputRef.current.click();
                          }
                        }}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100/80"
                      >
                        <Camera className="w-3.5 h-3.5 text-slate-400" />
                        <span>Đổi hình ảnh</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenMenuId(null);
                          setDeleteTarget(p);
                        }}
                        className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa sản phẩm</span>
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-xs font-light text-slate-900">
                  Không tìm thấy sản phẩm phù hợp.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <input
        ref={rowPhotoInputRef}
        type="file"
        accept="image/*"
        onChange={handleRowPhotoSelect}
        className="hidden"
      />

      {/* Side Drawer Thêm sản phẩm */}
      <SideDrawer
        open={drawerMode === 'product'}
        onClose={() => {
          setCreateFeedback('');
          setDrawerMode(null);
        }}
        title={`Thêm sản phẩm (${products.length}${limits.maxProducts === -1 ? '' : `/${limits.maxProducts}`})`}
        onSubmit={handleAddProduct}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setCreateFeedback('');
                setDrawerMode(null);
              }}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              onClick={() => {
                keepCreateOpenRef.current = true;
              }}
              className="h-9 px-4 rounded-lg border border-[var(--fdl-primary)] bg-white hover:bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold"
            >
              Lưu &amp; Tạo thêm
            </button>
            <button
              type="submit"
              onClick={() => {
                keepCreateOpenRef.current = false;
              }}
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              Lưu Sản Phẩm
            </button>
          </>
        }
      >
        {createFeedback && (
          <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 text-xs font-medium text-slate-900">
            {createFeedback}
          </div>
        )}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Loại mặt hàng</label>
          <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-slate-100 p-0.5">
            {[
              { id: 'PRD', label: 'Thành phẩm' },
              { id: 'SEM', label: 'Bán thành phẩm' },
              { id: 'MAT', label: 'Nguyên liệu' },
            ].map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => {
                  setItemKind(k.id);
                  if (k.id === 'MAT') {
                    setCategory('Nguyên liệu');
                    setAllowDirectSale(false);
                  } else if (k.id === 'SEM') {
                    setCategory('Bán thành phẩm');
                    setAllowDirectSale(false);
                  } else {
                    if (category === 'Nguyên liệu' || category === 'Bán thành phẩm') {
                      setCategory(catalogCategoryOptions[0] || 'Sản phẩm');
                    }
                    setAllowDirectSale(true);
                  }
                }}
                className={`h-8 rounded-md text-xs font-semibold transition ${
                  itemKind === k.id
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
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tên mặt hàng *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[var(--fdl-primary)]"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Danh mục</label>
            <SaasSelect
              value={category}
              size="md"
              onChange={setCategory}
              options={[
                ...(!catalogCategoryOptions.includes(category) && category ? [{ value: category, label: category }] : []),
                ...catalogCategoryOptions.map((c) => ({ value: c, label: c })),
              ]}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị tính</label>
            <SaasSelect
              value={unitName}
              size="md"
              onChange={setUnitName}
              options={[
                ...(!unitOptions.includes(unitName) && unitName ? [{ value: unitName, label: unitName }] : []),
                ...unitOptions.map((u) => ({ value: u, label: u })),
              ]}
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {itemKind === 'MAT' ? 'Giá bán (tùy chọn)' : 'Giá bán lẻ'}
            </label>
            <MoneyInput
              value={price}
              onChange={setPrice}
              placeholder="0"
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {newRecipeRows.length > 0 ? 'Giá vốn (BOM)' : 'Giá vốn'}
            </label>
            <MoneyInput
              readOnly={newRecipeRows.length > 0}
              value={newRecipeRows.length > 0 ? computeRecipeCost(newRecipeRows, products) : cost}
              onChange={setCost}
              placeholder="0"
              className={`w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums ${
                newRecipeRows.length > 0 ? 'bg-slate-50 text-emerald-700' : ''
              }`}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {itemKind === 'PRD' && newRecipeRows.length > 0
                ? (deductMode === 'recipe' ? 'Có thể ghép' : 'Tồn ban đầu')
                : 'Tồn ban đầu'}
            </label>
            {itemKind === 'PRD' && newRecipeRows.length > 0 ? (
              <div className="h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-end text-xs font-semibold tabular-nums text-slate-600">
                {deductMode === 'recipe'
                  ? `${computeMaxAssemblableQty(newRecipeRows, products)} bộ`
                  : '0 (qua Lệnh SX)'}
              </div>
            ) : (
              <input
                type="number"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
              />
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mã vạch (Barcode)</label>
            <input
              type="text"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="VD: 893..."
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Thương hiệu / Hãng</label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="VD: Vinamilk..."
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
            />
          </div>
        </div>
        {itemKind !== 'MAT' && (
          <label className="flex items-center justify-between gap-2.5 pt-3 border-t border-slate-100 cursor-pointer">
            <span className="text-xs font-semibold text-slate-900">Cho phép bán trực tiếp tại POS</span>
            <input
              type="checkbox"
              checked={allowDirectSale}
              onChange={(e) => setAllowDirectSale(e.target.checked)}
              className="accent-[var(--fdl-primary)] w-4 h-4"
            />
          </label>
        )}

        {/* Tier 2: Thông tin mở rộng */}
        <div className="pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={() => setShowCreateTier2((v) => !v)}
            className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
          >
            <span className="inline-flex items-center gap-1.5">
              {showCreateTier2 ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
              <span>Thông tin mở rộng</span>
            </span>
            <span className="text-[11px] font-light text-slate-900">
              Định mức tồn, kệ kho, BOM, ảnh...
            </span>
          </button>

          {showCreateTier2 && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn tối thiểu (cảnh báo)</label>
                  <input
                    type="number"
                    min="0"
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn tối đa</label>
                  <input
                    type="number"
                    min="0"
                    value={maxStock}
                    onChange={(e) => setMaxStock(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {itemKind !== 'MAT' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Giá sỉ (tùy chọn)</label>
                    <MoneyInput
                      value={wholesalePrice}
                      onChange={setWholesalePrice}
                      placeholder="0"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                    />
                  </div>
                )}
                <div className={itemKind === 'MAT' ? 'col-span-2' : ''}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã SKU nội bộ</label>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Vị trí kệ kho</label>
                  <input
                    type="text"
                    value={shelfLocation}
                    onChange={(e) => setShelfLocation(e.target.value)}
                    placeholder="VD: Kệ A2 - Tầng 1"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Trọng lượng (gram)</label>
                  <input
                    type="number"
                    min="0"
                    value={weightGram}
                    onChange={(e) => setWeightGram(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Quy cách / Ghi chú</label>
                <input
                  type="text"
                  value={prodNote}
                  onChange={(e) => setProdNote(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                />
              </div>

              {itemKind !== 'MAT' && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        {preset?.recipeLabel || 'Định lượng / Thành phần Combo'}
                      </div>
                      <div className="text-[11px] font-light text-slate-900">
                        {newRecipeRows.length === 0
                          ? 'Để trống = bán trừ thẳng tồn kho thành phẩm này.'
                          : 'Khi bán sẽ tự động trừ tồn kho từng nguyên liệu bên dưới.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={products.length === 0}
                      onClick={() =>
                        setNewRecipeRows((prev) => [...prev, { materialId: products[0]?.id || '', qty: 1 }])
                      }
                      className="h-7 px-2.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-[11px] font-semibold text-slate-700 shrink-0"
                    >
                      + Gắn NL
                    </button>
                  </div>
                  {newRecipeRows.length > 0 && (
                    <div className="space-y-1.5">
                      {newRecipeRows.map((row, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <div className="flex-1 min-w-0">
                            <SaasSelect
                              value={row.materialId}
                              onChange={(v) =>
                                setNewRecipeRows((prev) => prev.map((r, i) => (i === idx ? { ...r, materialId: v } : r)))
                              }
                              options={products.map((p) => ({
                                value: p.id,
                                label: `${p.displayName || p.name} (${p.unit || 'đv'})`,
                              }))}
                            />
                          </div>
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={row.qty}
                            onChange={(e) =>
                              setNewRecipeRows((prev) => prev.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r)))
                            }
                            className="w-16 h-7 px-2 rounded border border-slate-200 text-xs text-right tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => setNewRecipeRows((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <div className="pt-1.5 space-y-1.5 text-[11px] border-t border-slate-100">
                        <div className="flex items-center justify-between text-slate-900">
                          <span className="font-light">Giá vốn theo định lượng:</span>
                          <span className="font-bold text-emerald-700 tabular-nums">
                            {formatVnd(computeRecipeCost(newRecipeRows, products))}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-900">
                          <span className="font-light">Tổng giá bán tham chiếu (từ NL):</span>
                          <span className="font-semibold text-slate-900 tabular-nums">
                            {formatVnd(computeRecipeRetailValue(newRecipeRows, products))}
                          </span>
                        </div>
                        <div className="pt-1">
                          <div className="text-[11px] font-semibold text-slate-700 mb-1">Cách trừ kho khi bán</div>
                          <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-slate-100 p-0.5">
                            <button
                              type="button"
                              onClick={() => setDeductMode('recipe')}
                              className={`h-7 rounded-md text-[11px] font-semibold transition ${
                                deductMode !== 'finished' ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs' : 'text-slate-600'
                              }`}
                            >
                              Trừ Nguyên liệu khi bán
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeductMode('finished')}
                              className={`h-7 rounded-md text-[11px] font-semibold transition ${
                                deductMode === 'finished' ? 'bg-white text-[var(--fdl-primary-text)] shadow-2xs' : 'text-slate-600'
                              }`}
                            >
                              Trừ tồn TP đã sản xuất
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ảnh sản phẩm (hiển thị ngoài quầy POS)</label>
                <div className="flex items-center gap-3">
                  {imageUrl ? (
                    <img src={imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0" />
                  ) : (
                    <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400 shrink-0">
                      <Camera className="w-4 h-4" />
                    </div>
                  )}
                  <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-slate-500" />
                    <span>{imageUrl ? 'Đổi ảnh' : 'Chọn ảnh'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          const dataUrl = await resizeImageToDataUrl(f, 260);
                          setImageUrl(dataUrl);
                        } catch {}
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </SideDrawer>

      {/* Side Drawer Cài đặt VietQR & Bảo mật */}
      <SideDrawer
        open={drawerMode === 'settings'}
        onClose={() => setDrawerMode(null)}
        title="Cài đặt VietQR & Bảo mật"
        onSubmit={handleSaveSettings}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerMode(null)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Đóng
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              Lưu Cài Đặt
            </button>
          </>
        }
      >
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tên cửa hàng in phiếu</label>
          <input
            type="text"
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ngân hàng nhận QR</label>
            <BankPicker value={bankBin} onChange={setBankBin} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Số tài khoản</label>
            <input
              type="text"
              value={accountNo}
              onChange={(e) => setAccountNo(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs font-mono"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Chủ tài khoản (không dấu)</label>
          <input
            type="text"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Shield className="w-4 h-4 text-[var(--fdl-primary)]" />
            <span>Mã hóa Riêng tư (Zero-Knowledge AES-GCM)</span>
          </div>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Nhập mã PIN bí mật (tùy chọn)"
            className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
          <span className="text-xs font-light text-slate-900">Nghỉ sử dụng?</span>
          <button
            type="button"
            onClick={handleDeleteAll}
            className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1"
          >
            <AlertTriangle className="w-3.5 h-3.5" /> Xóa vĩnh viễn dữ liệu
          </button>
        </div>
      </SideDrawer>

      <SideDrawer
        open={drawerMode === 'edit' && Boolean(editTarget)}
        onClose={() => setDrawerMode(null)}
        title="Chỉnh sửa thông tin"
        subtitle={editTarget?.id}
        onSubmit={handleSaveEditProduct}
        footer={
          <>
            <button type="button" onClick={() => setDrawerMode(null)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50">Hủy</button>
            <button type="submit" className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold">Lưu Thay Đổi</button>
          </>
        }
      >
        {(() => {
          const { isMat: editIsMat } = getKindFlags(editTarget);
          return (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên sản phẩm *</label>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Danh mục</label>
                  <SaasSelect
                    value={category}
                    size="md"
                    onChange={setCategory}
                    options={[
                      ...(!catalogCategoryOptions.includes(category) && category ? [{ value: category, label: category }] : []),
                      ...catalogCategoryOptions.map((c) => ({ value: c, label: c })),
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Đơn vị tính</label>
                  <SaasSelect
                    value={unitName}
                    size="md"
                    onChange={setUnitName}
                    options={[
                      ...(!unitOptions.includes(unitName) && unitName ? [{ value: unitName, label: unitName }] : []),
                      ...unitOptions.map((u) => ({ value: u, label: u })),
                    ]}
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {editIsMat ? 'Giá bán (tùy chọn)' : 'Giá bán *'}
                  </label>
                  <MoneyInput
                    value={price}
                    onChange={setPrice}
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giá vốn</label>
                  <MoneyInput
                    value={cost}
                    onChange={setCost}
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn kho</label>
                  <input type="number" value={stock} onChange={(e) => setStock(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mã vạch (Barcode)</label>
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="VD: 893..."
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Thương hiệu / Hãng</label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="VD: Vinamilk..."
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                  />
                </div>
              </div>
              {!editIsMat && (
                <label className="flex items-center justify-between gap-2.5 pt-3 border-t border-slate-100 cursor-pointer">
                  <span className="text-xs font-semibold text-slate-900">Cho phép bán trực tiếp tại POS</span>
                  <input
                    type="checkbox"
                    checked={allowDirectSale}
                    onChange={(e) => setAllowDirectSale(e.target.checked)}
                    className="accent-[var(--fdl-primary)] w-4 h-4"
                  />
                </label>
              )}
              <label className="flex items-center gap-2.5 pt-2.5 border-t border-slate-100 cursor-pointer">
                <input type="checkbox" checked={editOutOfStock} onChange={(e) => setEditOutOfStock(e.target.checked)} className="accent-rose-600 w-4 h-4" />
                <span className="text-xs font-semibold text-slate-900">Tạm ngừng bán / Báo hết hàng ngoài quầy</span>
              </label>

              {/* Tier 2: Thông tin mở rộng */}
              <div className="pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowEditTier2((v) => !v)}
                  className="w-full flex items-center justify-between py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"
                >
                  <span className="inline-flex items-center gap-1.5">
                    {showEditTier2 ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
                    <span>Thông tin mở rộng</span>
                  </span>
                  <span className="text-[11px] font-light text-slate-900">
                    Định mức tồn, kệ kho, ảnh, phân loại...
                  </span>
                </button>

                {showEditTier2 && (
                  <div className="mt-3 space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn tối thiểu</label>
                        <input
                          type="number"
                          min="0"
                          value={minStock}
                          onChange={(e) => setMinStock(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn tối đa</label>
                        <input
                          type="number"
                          min="0"
                          value={maxStock}
                          onChange={(e) => setMaxStock(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {!editIsMat && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Giá sỉ (tùy chọn)</label>
                          <MoneyInput
                            value={wholesalePrice}
                            onChange={setWholesalePrice}
                            placeholder="0"
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                          />
                        </div>
                      )}
                      <div className={editIsMat ? 'col-span-2' : ''}>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Mã SKU nội bộ</label>
                        <input
                          type="text"
                          value={sku}
                          onChange={(e) => setSku(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Vị trí kệ kho</label>
                        <input
                          type="text"
                          value={shelfLocation}
                          onChange={(e) => setShelfLocation(e.target.value)}
                          placeholder="VD: Kệ A2 - Tầng 1"
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Trọng lượng (gram)</label>
                        <input
                          type="number"
                          min="0"
                          value={weightGram}
                          onChange={(e) => setWeightGram(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Quy cách / Ghi chú</label>
                      <input
                        type="text"
                        value={prodNote}
                        onChange={(e) => setProdNote(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ảnh sản phẩm</label>
                      <div className="flex items-center gap-3">
                        {imageUrl ? (
                          <img src={imageUrl} alt="" className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0" />
                        ) : (
                          <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-slate-400 shrink-0">
                            <Camera className="w-4 h-4" />
                          </div>
                        )}
                        <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                          <Camera className="w-3.5 h-3.5 text-slate-500" />
                          <span>{imageUrl ? 'Đổi ảnh' : 'Chọn ảnh'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              try {
                                const dataUrl = await resizeImageToDataUrl(f, 260);
                                setImageUrl(dataUrl);
                              } catch {}
                            }}
                          />
                        </label>
                      </div>
                    </div>
                    {!editIsMat && (
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-700">Size / Topping tùy chọn</span>
                          <button
                            type="button"
                            onClick={() => setEditVariants((prev) => [...prev, { name: '', extraPrice: 5000 }])}
                            className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" /> Thêm Size/Topping
                          </button>
                        </div>
                        {editVariants.map((v, i) => (
                          <div key={i} className="grid grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              value={v.name}
                              onChange={(e) => setEditVariants((prev) => prev.map((it, idx) => (idx === i ? { ...it, name: e.target.value } : it)))}
                              placeholder={preset?.variantPlaceholder || 'VD: Phân loại 1 / Size M'}
                              className="col-span-6 h-8 px-2 rounded-lg border border-slate-200 text-xs"
                            />
                            <input
                              type="number"
                              value={v.extraPrice}
                              onChange={(e) => setEditVariants((prev) => prev.map((it, idx) => (idx === i ? { ...it, extraPrice: e.target.value } : it)))}
                              placeholder="+đ"
                              className="col-span-4 h-8 px-2 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() => setEditVariants((prev) => prev.filter((_, idx) => idx !== i))}
                              className="col-span-2 h-8 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          );
        })()}
      </SideDrawer>

      <SideDrawer
        open={drawerMode === 'recipe' && Boolean(recipeTarget)}
        onClose={() => setDrawerMode(null)}
        title={preset?.recipeLabel || 'Định lượng & Nguyên liệu'}
        subtitle={recipeTarget ? recipeTarget.displayName || recipeTarget.name : ''}
        onSubmit={handleSaveRecipe}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerMode(null)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Đóng
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold"
            >
              Lưu Định Lượng
            </button>
          </>
        }
      >
        <label className="flex items-center gap-2.5 pb-3 border-b border-slate-100 cursor-pointer">
          <input
            type="checkbox"
            checked={recipeIsMaterial}
            onChange={(e) => setRecipeIsMaterial(e.target.checked)}
            className="accent-[var(--fdl-primary)] w-4 h-4"
          />
          <span className="text-xs font-semibold text-slate-900">
            Đây là Nguyên liệu / Vật tư (ẩn khỏi Quầy bán hàng)
          </span>
        </label>

        {!recipeIsMaterial && recipeTarget && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">Thành phần trừ kho khi bán 1 đơn vị</span>
              <button
                type="button"
                onClick={() => {
                  const firstMat = products.find((p) => p.id !== recipeTarget.id);
                  setRecipeRows((prev) => [...prev, { materialId: firstMat?.id || '', qty: 1 }]);
                }}
                className="h-7 px-2.5 rounded-lg border border-[var(--fdl-primary-border)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm thành phần
              </button>
            </div>

            {recipeRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={row.materialId}
                  onChange={(e) =>
                    setRecipeRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, materialId: e.target.value } : r))
                    )
                  }
                  className="col-span-7 h-9 px-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  <option value="">-- Chọn nguyên liệu --</option>
                  {products
                    .filter((p) => p.id !== recipeTarget.id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName || m.name} (Tồn: {m.stock ?? 0})
                      </option>
                    ))}
                </select>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={row.qty}
                  onChange={(e) =>
                    setRecipeRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r))
                    )
                  }
                  placeholder="SL"
                  className="col-span-3 h-9 px-2 rounded-lg border border-slate-200 text-xs text-right tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setRecipeRows((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-2 h-9 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}

            {recipeRows.length === 0 && (
              <div className="py-4 border-t border-b border-slate-100 text-center text-xs font-light text-slate-900">
                Chưa gắn công thức. Khi bán mặt hàng này, hệ thống sẽ trừ tồn kho trực tiếp.
              </div>
            )}

            {recipeRows.length > 0 && (
              <div className="border-l-2 border-[var(--fdl-primary)] pl-3 py-1 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900">Giá vốn ước tính từ công thức:</span>
                <span className="font-extrabold text-emerald-700 tabular-nums">
                  {formatVnd(computeRecipeCost(recipeRows, products))}
                </span>
              </div>
            )}
          </div>
        )}
      </SideDrawer>

      {/* Side Drawer Xuất hủy / Hao hụt cuối ngày */}
      <SideDrawer
        open={drawerMode === 'waste'}
        onClose={() => setDrawerMode(null)}
        title="Phiếu Xuất hủy / Hao hụt"
        onSubmit={handleSaveWaste}
        footer={
          <>
            <button
              type="button"
              onClick={() => setDrawerMode(null)}
              className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-9 px-5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              Xác nhận Xuất hủy
            </button>
          </>
        }
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Sản phẩm / Nguyên liệu</label>
          <select
            value={wasteProductId}
            onChange={(e) => setWasteProductId(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white font-medium"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.displayName || p.name} (Tồn: {p.stock ?? 0})
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Số lượng hủy</label>
            <input
              type="number"
              min="0.1"
              step="any"
              required
              value={wasteQty}
              onChange={(e) => setWasteQty(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-right font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Lý do xuất hủy</label>
            <select
              value={wasteReason}
              onChange={(e) => setWasteReason(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white"
            >
              <option value="Hết hạn cuối ngày">Hết hạn cuối ngày</option>
              <option value="Đổ vỡ / Pha hỏng">Đổ vỡ / Pha hỏng</option>
              <option value="Hư hỏng bảo quản">Hư hỏng bảo quản</option>
              <option value="Hao hụt khác">Hao hụt khác</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Ghi chú thêm (tùy chọn)</label>
          <input
            type="text"
            value={wasteNote}
            onChange={(e) => setWasteNote(e.target.value)}
            placeholder="VD: Hàng lỗi, hư hỏng hoặc hết hạn..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200"
          />
        </div>
        <div className="border-l-2 border-amber-500 pl-3 py-1 text-xs font-light text-slate-900">
          Hệ thống sẽ trừ tồn kho ngay lập tức và tự động ghi nhận giá trị hao hụt (theo giá vốn) vào Sổ Thu–Chi để báo cáo Lời/Lỗ chính xác.
        </div>
      </SideDrawer>

      <SideDrawer
        open={drawerMode === 'prep'}
        onClose={() => setDrawerMode(null)}
        title="Phiếu sơ chế bán thành phẩm"
        subtitle="Xuất nguyên liệu theo công thức để cộng tồn bán thành phẩm."
        onSubmit={handleConfirmPrep}
        footer={
          <>
            <button type="button" onClick={() => setDrawerMode(null)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50">
              Hủy
            </button>
            <button type="submit" className="h-9 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">
              Xác nhận Sơ chế
            </button>
          </>
        }
      >
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Chọn Bán thành phẩm</label>
          <select
            value={prepTargetId}
            onChange={(e) => setPrepTargetId(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white font-semibold"
          >
            {semiFinishedItems.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} — {s.displayName || s.name} (Tồn: {s.stock})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Số lượng sơ chế thêm</label>
          <input
            type="number"
            min="0.1"
            step="0.1"
            required
            value={prepQty}
            onChange={(e) => setPrepQty(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-slate-200 font-bold text-right tabular-nums"
          />
        </div>
      </SideDrawer>

      <SideDrawer
        open={drawerMode === 'stocktake'}
        onClose={() => setDrawerMode(null)}
        title="Kiểm kho & Điều chỉnh tồn thực tế"
        subtitle="Cân bằng tồn kho phần mềm với số đếm thực tế tại cửa hàng."
        onSubmit={handleConfirmStocktake}
        footer={
          <>
            <button type="button" onClick={() => setDrawerMode(null)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50">
              Hủy
            </button>
            <button type="submit" className="h-9 px-5 rounded-lg bg-[var(--fdl-primary)] hover:bg-[var(--fdl-primary-hover)] text-white text-xs font-semibold">
              Lưu tồn thực tế
            </button>
          </>
        }
      >
        {(() => {
          const target = products.find((p) => p.id === stocktakeId) || products[0];
          const bookQty = Number(target?.stock || 0);
          const actualQty = stocktakeActual === '' ? bookQty : Math.max(0, Number(stocktakeActual) || 0);
          const diffQty = Number((actualQty - bookQty).toFixed(3));
          const diffValue = Math.round(diffQty * (Number(target?.cost) || 0));
          return (
            <>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Chọn mặt hàng kiểm kê</label>
                <select
                  value={stocktakeId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setStocktakeId(id);
                    const found = products.find((p) => p.id === id);
                    setStocktakeActual(String(found?.stock ?? 0));
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id} — {p.displayName || p.name} (Phần mềm: {p.stock ?? 0})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tồn máy</label>
                  <input
                    type="text"
                    readOnly
                    value={bookQty}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-right tabular-nums text-slate-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tồn thực tế</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    required
                    value={stocktakeActual}
                    onChange={(e) => setStocktakeActual(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 font-bold text-right tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100">
                <div>
                  <div className="text-[11px] font-light text-slate-900">SL lệch</div>
                  <div className={`text-sm font-bold tabular-nums mt-0.5 ${diffQty < 0 ? 'text-rose-600' : diffQty > 0 ? 'text-emerald-700' : 'text-slate-700'}`}>
                    {diffQty > 0 ? `+${diffQty}` : diffQty}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-light text-slate-900">Giá trị lệch (VNĐ)</div>
                  <div className={`text-sm font-bold tabular-nums mt-0.5 ${diffValue < 0 ? 'text-rose-600' : diffValue > 0 ? 'text-emerald-700' : 'text-slate-700'}`}>
                    {diffValue > 0 ? `+${formatVnd(diffValue)}` : formatVnd(diffValue)}
                  </div>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ghi chú kiểm kho</label>
                <input
                  type="text"
                  value={stocktakeNote}
                  onChange={(e) => setStocktakeNote(e.target.value)}
                  placeholder="VD: Kiểm kho cuối tuần..."
                  className="w-full h-9 px-3 rounded-lg border border-slate-200"
                />
              </div>
            </>
          );
        })()}
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title="Xóa mặt hàng"
        description={
          deleteTarget
            ? `Bạn có chắc chắn muốn xóa "${deleteTarget.displayName || deleteTarget.name}" (${deleteTarget.id})? Thao tác này không thể hoàn tác.`
            : ''
        }
        confirmLabel="Xóa mặt hàng"
        cancelLabel="Hủy"
        onConfirm={() => {
          if (deleteTarget) handleDeleteProduct(deleteTarget.id);
        }}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
