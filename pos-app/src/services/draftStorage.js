import { useCallback, useEffect, useRef, useState } from 'react';

const DRAFT_ENVELOPE_FLAG = '__fdlDraft';

function getSafeLocalStorage() {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function normalizeKeySegment(raw, fallback = 'default') {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  return s.replace(/\s+/g, '_');
}

function resolveInitialValue(initialValue) {
  return typeof initialValue === 'function' ? initialValue() : initialValue;
}

function isPlainObject(val) {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    for (const key of keysA) {
      if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
      if (!deepEqual(a[key], b[key])) return false;
    }
    return true;
  }
  return false;
}

export function getDraftStorageKey(scope, wsId = 'demo') {
  const cleanScope = normalizeKeySegment(scope, 'form');
  const cleanWsId = normalizeKeySegment(wsId, 'demo');
  return `fdl_draft_${cleanScope}_${cleanWsId}`;
}

export function hasMeaningfulDraft(value, initialValue) {
  const hasBaseline = arguments.length >= 2 && initialValue !== undefined;
  if (hasBaseline && deepEqual(value, initialValue)) {
    return false;
  }

  if (value == null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return Number.isFinite(value) && value !== 0;
  if (typeof value === 'boolean') {
    return hasBaseline ? value !== initialValue : false;
  }
  if (Array.isArray(value)) {
    if (hasBaseline && Array.isArray(initialValue)) {
      if (value.length === 0) return false;
      return value.some((item, idx) => hasMeaningfulDraft(item, initialValue[idx]));
    }
    return value.some((item) => hasMeaningfulDraft(item));
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value);
    if (keys.length === 0) return false;
    if (hasBaseline && isPlainObject(initialValue)) {
      return keys.some((key) => {
        if (Object.prototype.hasOwnProperty.call(initialValue, key)) {
          if (deepEqual(value[key], initialValue[key])) return false;
          return hasMeaningfulDraft(value[key], initialValue[key]);
        }
        return hasMeaningfulDraft(value[key]);
      });
    }
    return keys.some((key) => hasMeaningfulDraft(value[key]));
  }
  return false;
}

function readDraftEnvelope(storageKey) {
  if (!storageKey) return null;
  const storage = getSafeLocalStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(String(storageKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      parsed[DRAFT_ENVELOPE_FLAG] === true
    ) {
      if (parsed.value === undefined) return null;
      return {
        value: parsed.value,
        savedAt: Number.isFinite(Number(parsed.savedAt)) ? Number(parsed.savedAt) : null,
      };
    }
    return { value: parsed, savedAt: null };
  } catch {
    return null;
  }
}

export function readDraft(storageKey, fallback = null) {
  const envelope = readDraftEnvelope(storageKey);
  if (!envelope) return fallback;
  return envelope.value !== undefined ? envelope.value : fallback;
}

export function writeDraft(storageKey, value) {
  if (!storageKey || value === undefined) return false;
  const storage = getSafeLocalStorage();
  if (!storage) return false;
  try {
    const payload = {
      [DRAFT_ENVELOPE_FLAG]: true,
      savedAt: Date.now(),
      value,
    };
    storage.setItem(String(storageKey), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(storageKey) {
  if (!storageKey) return false;
  const storage = getSafeLocalStorage();
  if (!storage) return false;
  try {
    storage.removeItem(String(storageKey));
    return true;
  } catch {
    return false;
  }
}

export function getPosInvoicesDraftKey(wsId = 'demo') {
  const cleanWsId = normalizeKeySegment(wsId, 'demo');
  return `fdl_pos_draft_invoices_${cleanWsId}`;
}

export function readPosInvoicesDraft(wsId = 'demo') {
  const envelope = readDraftEnvelope(getPosInvoicesDraftKey(wsId));
  if (!envelope || !envelope.value || typeof envelope.value !== 'object') {
    return null;
  }
  const rawInvoices = Array.isArray(envelope.value.invoices)
    ? envelope.value.invoices.filter((inv) => inv && typeof inv === 'object')
    : [];
  if (rawInvoices.length === 0) return null;
  const activeId = String(envelope.value.activeInvoiceId || rawInvoices[0]?.id || '');
  const resolvedActiveId = rawInvoices.some((inv) => inv.id === activeId)
    ? activeId
    : String(rawInvoices[0]?.id || '');
  return {
    invoices: rawInvoices,
    activeInvoiceId: resolvedActiveId,
    savedAt: envelope.savedAt || null,
  };
}

export function writePosInvoicesDraft(wsId = 'demo', payload) {
  const key = getPosInvoicesDraftKey(wsId);
  const invoices = Array.isArray(payload?.invoices)
    ? payload.invoices.filter((inv) => inv && typeof inv === 'object')
    : [];
  if (invoices.length === 0) {
    clearDraft(key);
    return false;
  }
  const activeId = String(payload?.activeInvoiceId || invoices[0]?.id || '');
  return writeDraft(key, {
    invoices,
    activeInvoiceId: activeId,
  });
}

export function clearPosInvoicesDraft(wsId = 'demo') {
  return clearDraft(getPosInvoicesDraftKey(wsId));
}

export function useFormDraft(storageKey, initialValue, options = {}) {
  const {
    enabled = true,
    debounceMs = 250,
    autoRestore = true,
    onRestore,
  } = options || {};

  const initialValueRef = useRef(initialValue);
  initialValueRef.current = initialValue;

  const onRestoreRef = useRef(onRestore);
  onRestoreRef.current = onRestore;

  const getInitialHydration = () => {
    const baseline = resolveInitialValue(initialValueRef.current);
    if (!enabled || !storageKey) {
      return { value: baseline, hasDraft: false, savedAt: null };
    }
    const envelope = readDraftEnvelope(storageKey);
    if (envelope && hasMeaningfulDraft(envelope.value, baseline)) {
      return {
        value: autoRestore ? envelope.value : baseline,
        hasDraft: true,
        savedAt: envelope.savedAt,
      };
    }
    return { value: baseline, hasDraft: false, savedAt: null };
  };

  const initialHydrationRef = useRef(null);
  if (initialHydrationRef.current === null) {
    initialHydrationRef.current = getInitialHydration();
  }

  const [value, setValueState] = useState(initialHydrationRef.current.value);
  const [hasDraft, setHasDraft] = useState(initialHydrationRef.current.hasDraft);
  const [savedAt, setSavedAt] = useState(initialHydrationRef.current.savedAt);

  const timerRef = useRef(null);
  const pendingValueRef = useRef(null);
  const hasPendingWriteRef = useRef(false);
  const userTouchedRef = useRef(false);
  const prevContextRef = useRef({ storageKey, enabled });

  const cancelPendingTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    hasPendingWriteRef.current = false;
    pendingValueRef.current = null;
  }, []);

  const flushPendingWrite = useCallback(
    (targetKey, nextVal) => {
      if (!targetKey) return;
      const baseline = resolveInitialValue(initialValueRef.current);
      if (hasMeaningfulDraft(nextVal, baseline)) {
        const ok = writeDraft(targetKey, nextVal);
        if (ok) {
          setHasDraft(true);
          setSavedAt(Date.now());
        }
      } else {
        clearDraft(targetKey);
        setHasDraft(false);
        setSavedAt(null);
      }
      hasPendingWriteRef.current = false;
      pendingValueRef.current = null;
    },
    []
  );

  useEffect(() => {
    const prev = prevContextRef.current;
    if (prev.storageKey === storageKey && prev.enabled === enabled) {
      return;
    }
    cancelPendingTimer();
    userTouchedRef.current = false;
    prevContextRef.current = { storageKey, enabled };

    const baseline = resolveInitialValue(initialValueRef.current);
    if (enabled && storageKey) {
      const envelope = readDraftEnvelope(storageKey);
      if (envelope && hasMeaningfulDraft(envelope.value, baseline)) {
        setValueState(autoRestore ? envelope.value : baseline);
        setHasDraft(true);
        setSavedAt(envelope.savedAt);
        if (autoRestore) {
          onRestoreRef.current?.(envelope.value, envelope.savedAt);
        }
        return;
      }
    }
    setValueState(baseline);
    setHasDraft(false);
    setSavedAt(null);
  }, [storageKey, enabled, autoRestore, cancelPendingTimer]);

  useEffect(() => {
    if (!enabled || !storageKey || !userTouchedRef.current) {
      return undefined;
    }
    const baseline = resolveInitialValue(initialValueRef.current);
    if (!hasMeaningfulDraft(value, baseline)) {
      cancelPendingTimer();
      clearDraft(storageKey);
      setHasDraft(false);
      setSavedAt(null);
      return undefined;
    }

    if (debounceMs <= 0) {
      flushPendingWrite(storageKey, value);
      return undefined;
    }

    pendingValueRef.current = value;
    hasPendingWriteRef.current = true;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      flushPendingWrite(storageKey, pendingValueRef.current);
    }, debounceMs);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [value, enabled, storageKey, debounceMs, cancelPendingTimer, flushPendingWrite]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (hasPendingWriteRef.current && prevContextRef.current.enabled && prevContextRef.current.storageKey) {
        const baseline = resolveInitialValue(initialValueRef.current);
        if (hasMeaningfulDraft(pendingValueRef.current, baseline)) {
          writeDraft(prevContextRef.current.storageKey, pendingValueRef.current);
        }
        hasPendingWriteRef.current = false;
        pendingValueRef.current = null;
      }
    };
  }, []);

  const setValue = useCallback((nextOrUpdater) => {
    userTouchedRef.current = true;
    setValueState((prev) =>
      typeof nextOrUpdater === 'function' ? nextOrUpdater(prev) : nextOrUpdater
    );
  }, []);

  const handleClearDraft = useCallback(
    (clearOptions) => {
      cancelPendingTimer();
      userTouchedRef.current = false;
      if (storageKey) {
        clearDraft(storageKey);
      }
      setHasDraft(false);
      setSavedAt(null);

      const shouldReset =
        clearOptions !== false &&
        !(clearOptions && typeof clearOptions === 'object' && clearOptions.reset === false);
      if (shouldReset) {
        const nextReset =
          clearOptions &&
          typeof clearOptions === 'object' &&
          clearOptions.resetTo !== undefined
            ? clearOptions.resetTo
            : resolveInitialValue(initialValueRef.current);
        setValueState(nextReset);
      }
    },
    [storageKey, cancelPendingTimer]
  );

  const restoreDraft = useCallback(() => {
    if (!enabled || !storageKey) return null;
    const envelope = readDraftEnvelope(storageKey);
    const baseline = resolveInitialValue(initialValueRef.current);
    if (!envelope || !hasMeaningfulDraft(envelope.value, baseline)) {
      return null;
    }
    cancelPendingTimer();
    userTouchedRef.current = false;
    setValueState(envelope.value);
    setHasDraft(true);
    setSavedAt(envelope.savedAt);
    onRestoreRef.current?.(envelope.value, envelope.savedAt);
    return envelope.value;
  }, [enabled, storageKey, cancelPendingTimer]);

  return {
    value,
    setValue,
    hasDraft: Boolean(enabled && hasDraft),
    clearDraft: handleClearDraft,
    savedAt: enabled ? savedAt : null,
    restoreDraft,
  };
}
