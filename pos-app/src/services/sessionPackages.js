let lastPkgSeq = 0;

function nextPkgId() {
  lastPkgSeq = Math.max(Date.now(), lastPkgSeq + 1);
  return `PKG-${String(lastPkgSeq % 1000000).padStart(6, '0')}`;
}

function getSafeTodayIso(todayIso) {
  const clean = String(todayIso || '').trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  return new Date().toISOString().slice(0, 10);
}

function isoToVnDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return '';
  return iso.split('-').reverse().join('/');
}

export function resolveProductSessionCount(product) {
  if (!product || typeof product !== 'object') return 0;
  if (product.isMaterial || product.isSemiFinished) return 0;

  const rawExplicit = product.sessionCount ?? product.packageSessions ?? 0;
  const explicit = Math.floor(Number(rawExplicit) || 0);
  if (Number.isFinite(explicit) && explicit >= 2) {
    return Math.min(200, explicit);
  }

  const categoryText = String(product.category || '');
  const nameText = String(product.name || '');
  const combined = `${categoryText} ${nameText}`.toLowerCase();
  const hasPackageKeyword = /(?:liệu\s*trình|gói|khóa|thẻ|combo)/i.test(combined);
  if (!hasPackageKeyword) return 0;

  const match = /\b(\d{1,3})\s*buổi\b/i.exec(nameText);
  if (!match) return 0;
  const parsed = Number(match[1]);
  if (Number.isInteger(parsed) && parsed >= 2 && parsed <= 200) {
    return parsed;
  }
  return 0;
}

export function computeSessionExpiryIso(purchasedIso, validityDays) {
  const days = Math.floor(Number(validityDays) || 0);
  if (!Number.isFinite(days) || days <= 0) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(purchasedIso || '').trim());
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return '';
  }
  probe.setUTCDate(probe.getUTCDate() + days);
  return probe.toISOString().slice(0, 10);
}

export function isSessionPackageExpired(pkg, todayIso) {
  if (!pkg || typeof pkg !== 'object') return false;
  if (pkg.status === 'expired') return true;
  const exp = String(pkg.expiryDate || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(exp)) return false;
  const today = getSafeTodayIso(todayIso);
  return today > exp;
}

export function isSessionPackageUsable(pkg, todayIso) {
  if (!pkg || typeof pkg !== 'object') return false;
  if (pkg.status === 'cancelled' || pkg.status === 'expired') return false;
  if (isSessionPackageExpired(pkg, todayIso)) return false;
  const total = Math.max(0, Math.floor(Number(pkg.totalSessions) || 0));
  const used = Math.max(0, Math.floor(Number(pkg.usedSessions) || 0));
  return total > 0 && used < total;
}

export function formatSessionProgressLabel(pkg, todayIso) {
  const total = Math.max(0, Math.floor(Number(pkg?.totalSessions) || 0));
  const used = Math.max(0, Math.min(total, Math.floor(Number(pkg?.usedSessions) || 0)));
  const remaining = Math.max(0, total - used);
  const base = `Đã dùng ${used}/${total} buổi • Còn ${remaining} buổi`;
  if (pkg?.status === 'cancelled') {
    return `${base} • Đã hủy`;
  }
  if (isSessionPackageExpired(pkg, todayIso)) {
    return `${base} • Hết hạn`;
  }
  return base;
}

function capSessionPackagesList(packages, maxCount = 30) {
  if (!Array.isArray(packages) || packages.length <= maxCount) return packages;
  const active = [];
  const inactive = [];
  for (const pkg of packages) {
    if (pkg && pkg.status === 'active') {
      active.push(pkg);
    } else {
      inactive.push(pkg);
    }
  }
  if (active.length >= maxCount) {
    return active.slice(0, maxCount);
  }
  return [...active, ...inactive.slice(0, maxCount - active.length)];
}

export function applySessionCheckoutToPackages(
  existingPackages = [],
  {
    cartItems = [],
    orderId = '',
    productsMap = {},
    todayIso,
    validityDaysByProduct = {},
    strictRedeem = false,
  } = {}
) {
  const safeTodayIso = getSafeTodayIso(todayIso);
  const todayVn = isoToVnDate(safeTodayIso);
  const nextPackages = Array.isArray(existingPackages)
    ? existingPackages.filter((p) => p && typeof p === 'object').map((p) => ({ ...p }))
    : [];
  const events = [];

  for (const item of cartItems || []) {
    if (!item || typeof item !== 'object') continue;
    const rawQty = Math.floor(Number(item.qty) || 0);

    if (item.isSessionRedeem === true) {
      const redeemQty = Math.max(0, rawQty || 1);
      if (redeemQty <= 0) continue;

      const targetId = String(item.sessionPackageId || item.packageId || '').trim();
      const idx = targetId ? nextPackages.findIndex((p) => p.id === targetId) : -1;
      const pkg = idx >= 0 ? nextPackages[idx] : null;

      if (!pkg) {
        if (strictRedeem) throw new Error('SESSION_PACKAGE_EXHAUSTED');
        continue;
      }

      const total = Math.max(0, Math.floor(Number(pkg.totalSessions) || 0));
      const curUsed = Math.max(0, Math.floor(Number(pkg.usedSessions) || 0));
      const expired = isSessionPackageExpired(pkg, safeTodayIso);

      if (
        pkg.status === 'cancelled' ||
        pkg.status === 'expired' ||
        expired ||
        total <= 0 ||
        curUsed + redeemQty > total
      ) {
        if (strictRedeem) throw new Error('SESSION_PACKAGE_EXHAUSTED');
        if (expired && pkg.status === 'active') {
          nextPackages[idx] = { ...pkg, status: 'expired' };
        }
        continue;
      }

      const nextUsed = Math.min(total, curUsed + redeemQty);
      const nextStatus = nextUsed >= total ? 'completed' : 'active';
      const updatedPkg = {
        ...pkg,
        usedSessions: nextUsed,
        status: nextStatus,
      };
      nextPackages[idx] = updatedPkg;

      events.push({
        action: 'redeem',
        packageId: updatedPkg.id,
        packageName: updatedPkg.packageName || item.name || 'Gói liệu trình',
        totalSessions: total,
        usedSessions: nextUsed,
        remainingSessions: Math.max(0, total - nextUsed),
        expiryDate: updatedPkg.expiryDate || '',
      });
      continue;
    }

    if (rawQty <= 0) continue;
    const prodDoc = item.id && productsMap ? productsMap[item.id] : null;
    const mergedProd = {
      ...(prodDoc || {}),
      ...item,
      sessionCount:
        prodDoc?.sessionCount ??
        item.sessionCount ??
        prodDoc?.packageSessions ??
        item.packageSessions,
      sessionValidityDays: prodDoc?.sessionValidityDays ?? item.sessionValidityDays,
    };
    const unitSessions = resolveProductSessionCount(mergedProd);
    if (unitSessions < 2) continue;

    const totalSessions = unitSessions * rawQty;
    const validityDays = Math.max(
      0,
      Math.floor(
        Number(
          validityDaysByProduct?.[item.id] ??
            mergedProd.sessionValidityDays ??
            0
        ) || 0
      )
    );
    const expiryDate = computeSessionExpiryIso(safeTodayIso, validityDays);
    const pkgId = nextPkgId();
    const packageName = String(item.name || prodDoc?.name || 'Gói liệu trình').trim();

    const grantedPkg = {
      id: pkgId,
      productId: String(item.id || ''),
      packageName,
      totalSessions,
      usedSessions: 0,
      purchasedAt: safeTodayIso,
      purchasedDateStr: todayVn,
      expiryDate,
      orderId: String(orderId || ''),
      status: 'active',
    };

    nextPackages.unshift(grantedPkg);
    events.push({
      action: 'grant',
      packageId: pkgId,
      packageName,
      totalSessions,
      usedSessions: 0,
      remainingSessions: totalSessions,
      expiryDate,
    });
  }

  return {
    nextPackages: capSessionPackagesList(nextPackages, 30),
    events,
  };
}
