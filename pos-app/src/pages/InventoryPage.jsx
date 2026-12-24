import React, { useMemo, useRef, useState } from 'react';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Camera,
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
import SaasSelect from '../components/SaaSSelect';
import { canCreateProduct, computeRecipeCost } from '../services/quota';
import { encryptText } from '../services/crypto';
import { resizeImageToDataUrl } from '../services/shopTheme';
import { deleteWorkspaceCompletely, trackQuotaHitTelemetry } from '../services/posStore';

export default function InventoryPage({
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
  onLocalImageUpdate,
  onLocalProductPatch,
}) {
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
  const [price, setPrice] = useState('');
  const [wholesalePrice, setWholesalePrice] = useState('');
  const [cost, setCost] = useState('');
  const [stock, setStock] = useState('20');
  const [minStock, setMinStock] = useState('5');
  const [prodNote, setProdNote] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [newRecipeRows, setNewRecipeRows] = useState([]);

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

  const openEditDrawer = (prod) => {
    setOpenMenuId(null);
    setEditTarget(prod);
    setName(prod.displayName || prod.name || '');
    setCategory(prod.category || 'Đồ uống');
    setPrice(String(prod.price ?? 0));
    setCost(String(prod.cost ?? 0));
    setStock(String(prod.stock ?? 0));
    setImageUrl(prod.imageUrl || prod.image || '');
    setEditOutOfStock(!!prod.isOutOfStock);
    setEditVariants(Array.isArray(prod.variants) ? prod.variants.map((v) => ({ ...v })) : []);
    setDrawerMode('edit');
  };

  const handleSaveEditProduct = async (e) => {
    e.preventDefault();
    if (!editTarget || !name.trim()) return;
    const cleanVariants = editVariants
      .filter((v) => String(v.name || '').trim())
      .map((v) => ({ name: String(v.name).trim(), extraPrice: Number(v.extraPrice) || 0 }));
    const patch = {
      name: name.trim(),
      displayName: name.trim(),
      category: category.trim() || 'Sản phẩm',
      price: Number(price) || 0,
      cost: Number(cost) || 0,
      stock: Number(stock) || 0,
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
      const matchKind =
        stockKindFilter === 'all' ||
        (stockKindFilter === 'mat' && isMat) ||
        (stockKindFilter === 'sem' && isSem) ||
        (stockKindFilter === 'prd' && !isMat && !isSem);
      const matchQ =
        !q ||
        (p.displayName || p.name || '').toLowerCase().includes(q) ||
        (p.id || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q);
      return matchKind && matchQ;
    });
  }, [products, query, stockKindFilter]);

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
    const actualNum = Math.max(0, Number(stocktakeActual) || 0);
    onLocalProductPatch?.(target.id, { stock: actualNum });
    if (user?.uid && wsId) {
      setDoc(doc(db, 'webapp_workspaces', wsId, 'products', target.id), { stock: actualNum, updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
    }
    setDrawerMode(null);
    setStocktakeNote('');
    setMsg(`Đã cập nhật tồn kho thực tế "${target.displayName || target.name}" thành ${actualNum}.`);
  };

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (!canCreateProduct(products.length, limits)) {
      await trackQuotaHitTelemetry(user.uid);
      setMsg('Đã chạm giới hạn số sản phẩm của gói hiện tại.');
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
    const finalCost = Number(cost) > 0 ? Number(cost) : autoCost;
    const storedName = privacyPin ? await encryptText(name.trim(), privacyPin) : name.trim();
    await setDoc(doc(db, 'webapp_workspaces', wsId, 'products', id), {
      id,
      name: storedName,
      category: itemKind === 'MAT' ? 'Nguyên liệu' : itemKind === 'SEM' ? 'Bán thành phẩm' : (category.trim() || 'Sản phẩm'),
      unit: unitName || 'Cái',
      sku: sku.trim(),
      price: itemKind === 'MAT' ? 0 : (Number(price) || 0),
      wholesalePrice: Number(wholesalePrice) || 0,
      cost: finalCost,
      stock: Number(stock) || 0,
      minStock: Math.max(0, Number(minStock) || 5),
      isMaterial: itemKind === 'MAT',
      isSemiFinished: itemKind === 'SEM',
      ...(cleanRecipe.length > 0 ? { recipe: cleanRecipe } : {}),
      note: prodNote.trim(),
      imageUrl: imageUrl || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setName('');
    setSku('');
    setPrice('');
    setWholesalePrice('');
    setCost('');
    setStock('20');
    setMinStock('5');
    setProdNote('');
    setImageUrl('');
    setNewRecipeRows([]);
    setDrawerMode(null);
    setMsg(`Đã thêm ${itemKind === 'MAT' ? 'nguyên liệu' : itemKind === 'SEM' ? 'bán thành phẩm' : 'sản phẩm'} mới.`);
  };

  const handleDeleteProduct = async (id) => {
    setOpenMenuId(null);
    await deleteDoc(doc(db, 'webapp_workspaces', wsId, 'products', id));
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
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

  const formatVnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + ' đ';

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-white overflow-hidden">
      {/* Toolbar 1 hàng chuẩn Full-Bleed SaaS */}
      <header className="sticky top-0 z-30 flex-shrink-0 border-b border-slate-200 bg-white px-5 py-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1">
            {[
              { id: 'all', label: 'Tất cả' },
              { id: 'prd', label: 'Thành phẩm' },
              { id: 'sem', label: 'Bán thành phẩm' },
              { id: 'mat', label: 'Nguyên liệu' },
            ].map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setStockKindFilter(k.id)}
                className={`h-9 px-3 rounded-lg text-xs font-medium border transition whitespace-nowrap ${
                  stockKindFilter === k.id
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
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
            <button
              type="button"
              onClick={() => {
                setCategory(catalogCategoryOptions[0] || 'Sản phẩm');
                setDrawerMode('product');
              }}
              className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition"
            >
              <Plus className="w-3.5 h-3.5" /> Thêm sản phẩm
            </button>
          </div>
        </header>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-5 py-3 border-b border-slate-100 bg-slate-50/50 flex-shrink-0">
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Tổng mã hàng</p>
          <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">{products.length} mã</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Sản phẩm đang bán</p>
          <p className="text-base font-bold text-emerald-700 tabular-nums mt-0.5">
            {products.filter((p) => !p.isMaterial && !p.isSemiFinished).length} SP
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Sắp hết hàng (&le; 5)</p>
          <p className={`text-base font-bold tabular-nums mt-0.5 ${products.some((p) => Number(p.stock ?? 0) <= 5) ? 'text-amber-600' : 'text-slate-700'}`}>
            {products.filter((p) => Number(p.stock ?? 0) <= 5).length} mã
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-medium text-slate-500">Giá trị tồn kho (giá vốn)</p>
          <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
            {formatVnd(products.reduce((s, p) => s + (Number(p.cost) || 0) * Math.max(0, Number(p.stock) || 0), 0))}
          </p>
        </div>
      </div>

      {/* Full-Bleed Table */}
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">Mã SP</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">Tên sản phẩm</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200">Danh mục</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200 text-right">Giá bán</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200 text-right">Tồn kho</th>
              <th className="sticky top-0 z-20 bg-white px-3 py-2 border-b border-slate-200 w-10"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr
                key={p.id}
                className="group align-middle hover:bg-slate-50/70 [&>td]:border-b [&>td]:border-slate-100 transition-colors"
              >
                <td className="px-3 py-2 text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                  {p.id}
                </td>
                <td className="px-3 py-2 text-xs font-normal text-slate-800">
                  <div className="flex items-center gap-2.5">
                    {(p.imageUrl || p.image) && (
                      <img
                        src={p.imageUrl || p.image}
                        alt=""
                        className="w-6 h-6 rounded object-cover border border-slate-200 shrink-0"
                      />
                    )}
                    <div>
                      <span className="font-normal text-slate-800">{p.displayName || p.name}</span>
                      {preset?.enableRecipe && (p.isMaterial || (Array.isArray(p.recipe) && p.recipe.length > 0)) && (
                        <div className="text-[11px] font-normal text-slate-400">
                          {p.isMaterial
                            ? (preset?.id === 'ecom' ? 'Vật tư / Nguyên liệu đóng gói' : 'Nguyên liệu (ẩn quầy bán)')
                            : `${preset?.id === 'ecom' ? 'Combo đóng gói' : 'Định lượng'}: ${p.recipe.length} thành phần`}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2 text-xs font-normal text-slate-500">
                  {p.category || 'Sản phẩm'}
                </td>
                <td className="px-3 py-2 text-right text-xs font-normal text-slate-800 tabular-nums whitespace-nowrap">
                  {formatVnd(p.price)}
                </td>
                <td className="px-3 py-2 text-right text-xs font-medium tabular-nums whitespace-nowrap">
                  <span className={p.isOutOfStock ? 'text-slate-400 line-through' : Number(p.stock ?? 0) <= 5 ? 'text-rose-500' : 'text-emerald-600'}>
                    {p.isOutOfStock ? 'Tạm hết' : (p.stock ?? 0)}
                  </span>
                </td>
                <td className="px-3 py-2 text-right relative">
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
                        <span>Sửa món &amp; Size/Topping</span>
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
                        <span>{p.isOutOfStock ? 'Mở bán lại món' : 'Báo tạm hết món'}</span>
                      </button>
                      {preset?.enableRecipe && (
                        <button
                          type="button"
                          onClick={() => openRecipeDrawer(p)}
                          className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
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
                        <span>Đổi ảnh món</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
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
                <td colSpan={6} className="px-4 py-12 text-center text-xs text-slate-400">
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
      {drawerMode === 'product' && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30">
          <form
            onSubmit={handleAddProduct}
            className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col justify-between shadow-2xl"
          >
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900">
                  Thêm sản phẩm ({products.length}
                  {limits.maxProducts === -1 ? '' : `/${limits.maxProducts}`})
                </h3>
                <button
                  type="button"
                  onClick={() => setDrawerMode(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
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
                        if (k.id === 'MAT') setCategory('Nguyên liệu');
                        else if (k.id === 'SEM') setCategory('Bán thành phẩm');
                        else if (category === 'Nguyên liệu' || category === 'Bán thành phẩm') {
                          setCategory(catalogCategoryOptions[0] || 'Sản phẩm');
                        }
                      }}
                      className={`h-8 rounded-md text-xs font-semibold transition ${
                        itemKind === k.id
                          ? 'bg-white text-emerald-700 shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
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
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-emerald-600"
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
                {itemKind !== 'MAT' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Giá bán lẻ</label>
                    <input
                      type="number"
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="0"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giá vốn</label>
                  <input
                    type="number"
                    value={cost}
                    onChange={(e) => setCost(e.target.value)}
                    placeholder="0"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn ban đầu</label>
                  <input
                    type="number"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
                  />
                </div>
                {itemKind === 'MAT' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Cảnh báo tồn ít</label>
                    <input
                      type="number"
                      min="0"
                      value={minStock}
                      onChange={(e) => setMinStock(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
                    />
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {itemKind !== 'MAT' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Giá sỉ (tùy chọn)</label>
                    <input
                      type="number"
                      min="0"
                      value={wholesalePrice}
                      onChange={(e) => setWholesalePrice(e.target.value)}
                      placeholder="0"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Quy cách / Ghi chú</label>
                    <input
                      type="text"
                      value={prodNote}
                      onChange={(e) => setProdNote(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>
                )}
                {itemKind !== 'MAT' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mã SKU / Vạch (tùy chọn)</label>
                    <input
                      type="text"
                      value={sku}
                      onChange={(e) => setSku(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                  </div>
                )}
              </div>
              {itemKind !== 'MAT' && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        {preset?.recipeLabel || 'Định lượng / Thành phần Combo'}
                      </div>
                      <div className="text-[11px] text-slate-500">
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
                      <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1">
                        <span>Giá vốn theo định lượng:</span>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          {formatVnd(computeRecipeCost(newRecipeRows, products))}
                        </span>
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
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setDrawerMode(null)}
                className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Lưu Sản Phẩm
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Side Drawer Cài đặt VietQR & Bảo mật */}
      {drawerMode === 'settings' && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30">
          <form
            onSubmit={handleSaveSettings}
            className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col justify-between shadow-2xl"
          >
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900">Cài đặt VietQR &amp; Bảo mật</h3>
                <button
                  type="button"
                  onClick={() => setDrawerMode(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên cửa hàng in phiếu</label>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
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
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Chủ tài khoản (không dấu)</label>
                <input
                  type="text"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  <span>Mã hóa Riêng tư (Zero-Knowledge AES-GCM)</span>
                </div>
                <input
                  type="password"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Nhập mã PIN bí mật (tùy chọn)"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                <span className="text-xs text-slate-500">Nghỉ sử dụng?</span>
                <button
                  type="button"
                  onClick={handleDeleteAll}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1"
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> Xóa vĩnh viễn dữ liệu
                </button>
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setDrawerMode(null)}
                className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Lưu Cài Đặt
              </button>
            </div>
          </form>
        </div>
      )}
      {drawerMode === 'edit' && editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 flex justify-end">
          <form
            onSubmit={handleSaveEditProduct}
            className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col justify-between shadow-2xl"
          >
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Sửa thông tin món</h3>
                  <div className="text-xs font-mono text-slate-400">{editTarget.id}</div>
                </div>
                <button type="button" onClick={() => setDrawerMode(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tên sản phẩm *</label>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Danh mục</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-800 focus:outline-none focus:border-emerald-600"
                >
                  {!catalogCategoryOptions.includes(category) && category && (
                    <option value={category}>{category}</option>
                  )}
                  {catalogCategoryOptions.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giá bán *</label>
                  <input type="number" required min="0" value={price} onChange={(e) => setPrice(e.target.value)} className="w-full h-10 px-2.5 rounded-lg border border-slate-200 text-sm tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Giá vốn</label>
                  <input type="number" min="0" value={cost} onChange={(e) => setCost(e.target.value)} className="w-full h-10 px-2.5 rounded-lg border border-slate-200 text-sm tabular-nums" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tồn kho</label>
                  <input type="number" value={stock} onChange={(e) => setStock(e.target.value)} className="w-full h-10 px-2.5 rounded-lg border border-slate-200 text-sm tabular-nums" />
                </div>
              </div>
              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input type="checkbox" checked={editOutOfStock} onChange={(e) => setEditOutOfStock(e.target.checked)} className="accent-rose-600 w-4 h-4" />
                <span className="text-xs font-semibold text-slate-800">Tạm ngừng bán / Báo hết hàng ngoài quầy</span>
              </label>
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Size / Topping tùy chọn</span>
                  <button
                    type="button"
                    onClick={() => setEditVariants((prev) => [...prev, { name: '', extraPrice: 5000 }])}
                    className="h-7 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1"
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
                      placeholder="VD: Size L / Trân châu"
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
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button type="button" onClick={() => setDrawerMode(null)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold">Hủy</button>
              <button type="submit" className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">Lưu Thay Đổi</button>
            </div>
          </form>
        </div>
      )}

      {drawerMode === 'recipe' && recipeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 flex justify-end">
          <form
            onSubmit={handleSaveRecipe}
            className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col justify-between shadow-2xl"
          >
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{preset?.recipeLabel || 'Định lượng & Nguyên liệu'}</h3>
                  <div className="text-xs text-slate-500 mt-0.5">{recipeTarget.displayName || recipeTarget.name}</div>
                </div>
                <button type="button" onClick={() => setDrawerMode(null)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recipeIsMaterial}
                  onChange={(e) => setRecipeIsMaterial(e.target.checked)}
                  className="accent-emerald-600 w-4 h-4"
                />
                <span className="text-xs font-semibold text-slate-800">
                  Đây là Nguyên liệu / Vật tư (ẩn khỏi Quầy bán hàng)
                </span>
              </label>

              {!recipeIsMaterial && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">Thành phần trừ kho khi bán 1 đơn vị</span>
                    <button
                      type="button"
                      onClick={() => {
                        const firstMat = products.find((p) => p.id !== recipeTarget.id);
                        setRecipeRows((prev) => [...prev, { materialId: firstMat?.id || '', qty: 1 }]);
                      }}
                      className="h-7 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1"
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
                    <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                      Chưa gắn công thức. Khi bán món này, hệ thống sẽ trừ tồn kho của chính nó.
                    </div>
                  )}

                  {recipeRows.length > 0 && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-900">Giá vốn ước tính từ công thức:</span>
                      <span className="font-extrabold text-emerald-700 tabular-nums">
                        {formatVnd(computeRecipeCost(recipeRows, products))}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setDrawerMode(null)}
                className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Lưu Định Lượng
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Side Drawer Xuất hủy / Hao hụt cuối ngày */}
      {drawerMode === 'waste' && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30">
          <form
            onSubmit={handleSaveWaste}
            className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col justify-between shadow-2xl"
          >
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900">Phiếu Xuất hủy / Hao hụt</h3>
                <button
                  type="button"
                  onClick={() => setDrawerMode(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-3 text-xs">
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
                    placeholder="VD: Bánh mì tồn cuối ca tối..."
                    className="w-full h-9 px-3 rounded-lg border border-slate-200"
                  />
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                  Hệ thống sẽ trừ tồn kho ngay lập tức và tự động ghi nhận giá trị hao hụt (theo giá vốn) vào Sổ Thu–Chi để báo cáo Lời/Lỗ chính xác.
                </div>
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setDrawerMode(null)}
                className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-9 px-5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                Xác nhận Xuất hủy
              </button>
            </div>
          </form>
        </div>
      )}

      {drawerMode === 'prep' && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 flex justify-end">
          <form onSubmit={handleConfirmPrep} className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between">
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Phiếu Sơ chế Bán thành phẩm (SEM-)</h3>
                  <p className="text-[11px] text-slate-500">Xuất nguyên liệu (MAT-) theo định lượng để cộng tồn Bán thành phẩm.</p>
                </div>
                <button type="button" onClick={() => setDrawerMode(null)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-3 text-xs">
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
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button type="button" onClick={() => setDrawerMode(null)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600">
                Hủy
              </button>
              <button type="submit" className="h-9 px-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">
                Xác nhận Sơ chế
              </button>
            </div>
          </form>
        </div>
      )}

      {drawerMode === 'stocktake' && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 flex justify-end">
          <form onSubmit={handleConfirmStocktake} className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between">
            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Kiểm kho &amp; Điều chỉnh tồn thực tế</h3>
                  <p className="text-[11px] text-slate-500">Cân bằng tồn kho phần mềm với số đếm thực tế tại cửa hàng.</p>
                </div>
                <button type="button" onClick={() => setDrawerMode(null)} className="text-slate-400 hover:text-slate-700">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-3 text-xs">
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
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Số lượng đếm thực tế</label>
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
              </div>
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button type="button" onClick={() => setDrawerMode(null)} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600">
                Hủy
              </button>
              <button type="submit" className="h-9 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold">
                Lưu tồn thực tế
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
