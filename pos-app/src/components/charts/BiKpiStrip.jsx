import React from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';

function DeltaLine({ prefix, delta }) {
  if (!delta) return null;
  const toneCls =
    delta.tone === 'positive'
      ? 'text-emerald-700' // semantic-status
      : delta.tone === 'negative'
      ? 'text-rose-600'
      : 'text-slate-600';
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${toneCls}`}>
      {delta.tone === 'positive' ? (
        <TrendingUp className="w-3 h-3 shrink-0" />
      ) : delta.tone === 'negative' ? (
        <TrendingDown className="w-3 h-3 shrink-0" />
      ) : null}
      <span>
        {prefix}: {delta.text}
      </span>
    </span>
  );
}

export default function BiKpiStrip({ items = [] }) {
  const safeItems = (items || []).slice(0, 4);
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200 divide-y lg:divide-y-0 lg:divide-x divide-slate-100 bg-white flex-shrink-0">
      {safeItems.map((k) => (
        <div key={k.label} className="px-4 sm:px-5 py-3 min-w-0">
          <div className="text-[11px] font-light text-slate-900 truncate">{k.label}</div>
          <div
            className={`text-base sm:text-lg font-bold font-heading mt-0.5 tabular-nums truncate ${
              k.tone === 'danger'
                ? 'text-rose-600'
                : k.tone === 'positive'
                ? 'text-emerald-700' // semantic-status
                : k.accent
                ? 'text-[var(--fdl-primary-text)]'
                : 'text-slate-900'
            }`}
          >
            {k.value}
          </div>
          {(k.vsPrev || k.vsYoy || k.subtext) && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-1">
              {k.vsPrev ? <DeltaLine prefix={k.vsPrevLabel || 'So kỳ trước'} delta={k.vsPrev} /> : null}
              {k.vsYoy ? <DeltaLine prefix={k.vsYoyLabel || 'So cùng kỳ'} delta={k.vsYoy} /> : null}
              {k.subtext ? (
                <span className="text-[11px] font-light text-slate-700 truncate">{k.subtext}</span>
              ) : null}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
