import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  clearDraft,
  clearPosInvoicesDraft,
  getDraftStorageKey,
  getPosInvoicesDraftKey,
  hasMeaningfulDraft,
  readDraft,
  readPosInvoicesDraft,
  useFormDraft,
  writeDraft,
  writePosInvoicesDraft,
} from './draftStorage.js';

function createMockLocalStorage({ throwOnSet = false } = {}) {
  const store = new Map();
  return {
    _store: store,
    getItem(k) {
      return store.has(String(k)) ? store.get(String(k)) : null;
    },
    setItem(k, v) {
      if (throwOnSet) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(String(k), String(v));
    },
    removeItem(k) {
      store.delete(String(k));
    },
    clear() {
      store.clear();
    },
  };
}

function createHookHarness(renderFn) {
  const states = [];
  const refs = [];
  const callbacks = [];
  const effects = [];
  let hookIdx = 0;
  let stateIdx = 0;
  let refIdx = 0;
  let cbIdx = 0;
  let effIdx = 0;
  let latestResult = null;
  let mounted = true;

  const ReactInternals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;

  function depsChanged(prevDeps, nextDeps) {
    if (!prevDeps || !nextDeps) return true;
    if (prevDeps.length !== nextDeps.length) return true;
    for (let i = 0; i < nextDeps.length; i += 1) {
      if (!Object.is(prevDeps[i], nextDeps[i])) return true;
    }
    return false;
  }

  let stateChangedInEffect = false;

  function runEffects() {
    for (let i = 0; i < effects.length; i += 1) {
      const eff = effects[i];
      if (eff.shouldRun) {
        eff.shouldRun = false;
        if (typeof eff.cleanup === 'function') {
          eff.cleanup();
        }
        const cleanup = eff.create();
        eff.cleanup = typeof cleanup === 'function' ? cleanup : null;
      }
    }
  }

  const dispatcher = {
    useState(initial) {
      const idx = stateIdx++;
      if (idx >= states.length) {
        states.push(typeof initial === 'function' ? initial() : initial);
      }
      const setState = (next) => {
        const prev = states[idx];
        const resolved = typeof next === 'function' ? next(prev) : next;
        if (!Object.is(prev, resolved)) {
          states[idx] = resolved;
          stateChangedInEffect = true;
        }
      };
      return [states[idx], setState];
    },
    useRef(initial) {
      const idx = refIdx++;
      if (idx >= refs.length) {
        refs.push({ current: initial });
      }
      return refs[idx];
    },
    useCallback(fn, deps) {
      const idx = cbIdx++;
      if (idx >= callbacks.length || depsChanged(callbacks[idx].deps, deps)) {
        callbacks[idx] = { fn, deps };
      }
      return callbacks[idx].fn;
    },
    useEffect(create, deps) {
      const idx = effIdx++;
      const prev = effects[idx];
      const changed = !prev || depsChanged(prev.deps, deps);
      effects[idx] = {
        create,
        deps,
        cleanup: prev ? prev.cleanup : null,
        shouldRun: changed,
      };
    },
  };

  function render(...args) {
    if (!mounted) throw new Error('Harness unmounted');
    let passes = 0;
    do {
      stateChangedInEffect = false;
      stateIdx = 0;
      refIdx = 0;
      cbIdx = 0;
      effIdx = 0;
      hookIdx += 1;
      const prevDispatcher = ReactInternals.ReactCurrentDispatcher.current;
      ReactInternals.ReactCurrentDispatcher.current = dispatcher;
      try {
        latestResult = renderFn(...args);
      } finally {
        ReactInternals.ReactCurrentDispatcher.current = prevDispatcher;
      }
      runEffects();
      passes += 1;
    } while (stateChangedInEffect && passes < 5);
    return latestResult;
  }

  function unmount() {
    mounted = false;
    for (let i = 0; i < effects.length; i += 1) {
      if (typeof effects[i].cleanup === 'function') {
        effects[i].cleanup();
        effects[i].cleanup = null;
      }
    }
  }

  return {
    render,
    unmount,
    get current() {
      return latestResult;
    },
    get renderCount() {
      return hookIdx;
    },
  };
}

describe('draftStorage — pure helpers & SSR safety', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    globalThis.localStorage = createMockLocalStorage();
  });

  afterEach(() => {
    if (originalLocalStorage === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = originalLocalStorage;
    }
  });

  it('generates clean scoped storage keys with demo fallback', () => {
    assert.equal(getDraftStorageKey('inventory_create'), 'fdl_draft_inventory_create_demo');
    assert.equal(getDraftStorageKey('orders_create', 'ws_abc'), 'fdl_draft_orders_create_ws_abc');
    assert.equal(getDraftStorageKey('  cashbook  ', ''), 'fdl_draft_cashbook_demo');
    assert.equal(getPosInvoicesDraftKey(), 'fdl_pos_draft_invoices_demo');
    assert.equal(getPosInvoicesDraftKey('ws123'), 'fdl_pos_draft_invoices_ws123');
  });

  it('writes, reads, and clears drafts safely', () => {
    const key = getDraftStorageKey('product', 'ws1');
    assert.equal(readDraft(key, null), null);

    const saved = writeDraft(key, { name: 'Trà đào cam sả', price: 35000 });
    assert.equal(saved, true);

    const loaded = readDraft(key);
    assert.deepEqual(loaded, { name: 'Trà đào cam sả', price: 35000 });

    assert.equal(clearDraft(key), true);
    assert.equal(readDraft(key, { empty: true }).empty, true);
  });

  it('handles corrupt JSON and QuotaExceededError gracefully without throwing', () => {
    const key = getDraftStorageKey('broken', 'ws1');
    globalThis.localStorage.setItem(key, '{bad json');
    assert.equal(readDraft(key, 'fallback'), 'fallback');

    globalThis.localStorage = createMockLocalStorage({ throwOnSet: true });
    assert.equal(writeDraft(key, { name: 'Test' }), false);
  });

  it('is completely safe when localStorage is undefined (SSR / Node)', () => {
    delete globalThis.localStorage;
    const key = getDraftStorageKey('ssr', 'ws1');
    assert.equal(writeDraft(key, { name: 'SSR' }), false);
    assert.equal(readDraft(key, 'ssr-fallback'), 'ssr-fallback');
    assert.equal(clearDraft(key), false);
    assert.equal(readPosInvoicesDraft('ws1'), null);
    assert.equal(writePosInvoicesDraft('ws1', { invoices: [{ id: 'inv-1' }] }), false);

    function SsrProbe() {
      const draft = useFormDraft(key, { name: 'Mặc định' });
      return React.createElement('span', null, draft.value.name);
    }
    const html = renderToStaticMarkup(React.createElement(SsrProbe));
    assert.equal(html, '<span>Mặc định</span>');
  });

  it('accurately detects meaningful drafts with and without baseline initialValue', () => {
    assert.equal(hasMeaningfulDraft(null), false);
    assert.equal(hasMeaningfulDraft(undefined), false);
    assert.equal(hasMeaningfulDraft(''), false);
    assert.equal(hasMeaningfulDraft('   '), false);
    assert.equal(hasMeaningfulDraft(0), false);
    assert.equal(hasMeaningfulDraft([]), false);
    assert.equal(hasMeaningfulDraft({ name: '', price: 0, note: '  ', items: [] }), false);
    assert.equal(hasMeaningfulDraft({ active: true, name: '' }), false);

    assert.equal(hasMeaningfulDraft('Cà phê'), true);
    assert.equal(hasMeaningfulDraft(15000), true);
    assert.equal(hasMeaningfulDraft([{ name: 'Ly' }]), true);
    assert.equal(hasMeaningfulDraft({ name: 'Bánh mì', price: 0 }), true);

    const baseline = { type: 'in', payMode: 'cash', name: '', amount: 0 };
    assert.equal(hasMeaningfulDraft({ ...baseline }, baseline), false);
    assert.equal(hasMeaningfulDraft({ ...baseline, name: 'Thu nợ' }, baseline), true);
    assert.equal(hasMeaningfulDraft({ ...baseline, type: 'out' }, baseline), true);
  });

  it('persists, reads, validates, and clears POS held invoices per workspace', () => {
    assert.equal(readPosInvoicesDraft('ws_a'), null);

    const ok = writePosInvoicesDraft('ws_a', {
      invoices: [
        { id: 'inv-1', label: 'Hóa đơn 1', cart: [{ id: 'PRD-1', qty: 2 }] },
        { id: 'inv-2', label: 'Hóa đơn 2', cart: [] },
      ],
      activeInvoiceId: 'inv-2',
    });
    assert.equal(ok, true);

    const restoredA = readPosInvoicesDraft('ws_a');
    assert.equal(restoredA.invoices.length, 2);
    assert.equal(restoredA.activeInvoiceId, 'inv-2');
    assert.equal(readPosInvoicesDraft('ws_b'), null);

    // Invalid activeInvoiceId falls back to first invoice
    writePosInvoicesDraft('ws_a', {
      invoices: [{ id: 'inv-9', label: 'Hóa đơn 9', cart: [] }],
      activeInvoiceId: 'missing-id',
    });
    assert.equal(readPosInvoicesDraft('ws_a').activeInvoiceId, 'inv-9');

    // Empty invoices clears the draft
    assert.equal(writePosInvoicesDraft('ws_a', { invoices: [], activeInvoiceId: '' }), false);
    assert.equal(readPosInvoicesDraft('ws_a'), null);

    writePosInvoicesDraft('ws_a', { invoices: [{ id: 'inv-1', cart: [] }], activeInvoiceId: 'inv-1' });
    clearPosInvoicesDraft('ws_a');
    assert.equal(readPosInvoicesDraft('ws_a'), null);
  });
});

describe('draftStorage — useFormDraft hook behavior', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    globalThis.localStorage = createMockLocalStorage();
  });

  afterEach(() => {
    if (originalLocalStorage === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = originalLocalStorage;
    }
  });

  it('hydrates existing draft on initial React render and ignores when disabled', () => {
    const key = getDraftStorageKey('orders_create', 'ws1');
    writeDraft(key, { customerName: 'Chị Lan', amount: 120000 });

    function Probe({ enabled }) {
      const { value, hasDraft } = useFormDraft(key, { customerName: '', amount: 0 }, { enabled });
      return React.createElement('div', null, `${hasDraft ? 'DRAFT:' : 'CLEAN:'}${value.customerName}`);
    }

    assert.equal(renderToStaticMarkup(React.createElement(Probe, { enabled: true })), '<div>DRAFT:Chị Lan</div>');
    assert.equal(renderToStaticMarkup(React.createElement(Probe, { enabled: false })), '<div>CLEAN:</div>');
  });

  it('supports functional setValue updates, debounced writes, clearDraft, and restoreDraft', async () => {
    const key = getDraftStorageKey('inventory_create', 'ws1');
    const initial = { name: '', price: 0 };

    const harness = createHookHarness(({ storageKey, enabled, debounceMs, autoRestore }) =>
      useFormDraft(storageKey, initial, { enabled, debounceMs, autoRestore })
    );

    const props = { storageKey: key, enabled: true, debounceMs: 15, autoRestore: true };
    let state = harness.render(props);
    assert.equal(state.hasDraft, false);
    assert.deepEqual(state.value, initial);

    // Functional update
    state.setValue((prev) => ({ ...prev, name: 'Cà phê sữa' }));
    state = harness.render(props);
    assert.equal(state.value.name, 'Cà phê sữa');

    // Wait for debounce flush
    await new Promise((r) => setTimeout(r, 35));
    state = harness.render(props);
    assert.equal(state.hasDraft, true);
    assert.ok(state.savedAt > 0);
    assert.deepEqual(readDraft(key), { name: 'Cà phê sữa', price: 0 });

    // Clear draft resets state & removes storage
    state.clearDraft();
    state = harness.render(props);
    assert.equal(state.hasDraft, false);
    assert.equal(state.savedAt, null);
    assert.deepEqual(state.value, initial);
    assert.equal(readDraft(key), null);

    // Manual restoreDraft when autoRestore: false
    writeDraft(key, { name: 'Trà xanh', price: 25000 });
    const manualHarness = createHookHarness(({ storageKey }) =>
      useFormDraft(storageKey, initial, { enabled: true, debounceMs: 0, autoRestore: false })
    );
    let mState = manualHarness.render({ storageKey: key });
    assert.equal(mState.hasDraft, true);
    assert.deepEqual(mState.value, initial);

    const restored = mState.restoreDraft();
    assert.deepEqual(restored, { name: 'Trà xanh', price: 25000 });
    mState = manualHarness.render({ storageKey: key });
    assert.deepEqual(mState.value, { name: 'Trà xanh', price: 25000 });

    harness.unmount();
    manualHarness.unmount();
  });

  it('never overwrites create-mode draft when enabled is false (edit mode) and isolates keys on switch', () => {
    const keyWs1 = getDraftStorageKey('bookings_create', 'ws1');
    const keyWs2 = getDraftStorageKey('bookings_create', 'ws2');
    const initial = { customerName: '', note: '' };

    writeDraft(keyWs1, { customerName: 'Khách Nháp 1', note: '14:00' });

    const harness = createHookHarness(({ storageKey, enabled }) =>
      useFormDraft(storageKey, initial, { enabled, debounceMs: 0 })
    );

    // Edit mode (enabled: false) edits local form without touching keyWs1
    let state = harness.render({ storageKey: keyWs1, enabled: false });
    assert.equal(state.hasDraft, false);
    state.setValue({ customerName: 'Khách Đang Sửa', note: 'Đã xác nhận' });
    state = harness.render({ storageKey: keyWs1, enabled: false });
    assert.equal(state.value.customerName, 'Khách Đang Sửa');
    assert.deepEqual(readDraft(keyWs1), { customerName: 'Khách Nháp 1', note: '14:00' });

    // Switch back to create mode (enabled: true) restores ws1 draft
    state = harness.render({ storageKey: keyWs1, enabled: true });
    assert.equal(state.hasDraft, true);
    assert.equal(state.value.customerName, 'Khách Nháp 1');

    // Switch workspace keyWs1 -> keyWs2 isolates draft cleanly
    state = harness.render({ storageKey: keyWs2, enabled: true });
    assert.equal(state.hasDraft, false);
    assert.deepEqual(state.value, initial);

    harness.unmount();
  });
});
