import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { Filter, X } from 'lucide-react';
import EChartBox from '../EChartBox';

export default function BiChartCard({
  title,
  subtitle,
  option,
  heightClass = 'h-60',
  wideScroll = false,
  crossFilterType = null,
  crossFilter = null,
  onChartClick = null,
  onClearCrossFilter = null,
  footer = null,
}) {
  const wrapRef = useRef(null);
  const clickRef = useRef(onChartClick);
  clickRef.current = onChartClick;

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof echarts?.getInstanceByDom !== 'function') return undefined;
    const chartEl = wrap.querySelector('div');
    if (!chartEl) return undefined;
    const instance = echarts.getInstanceByDom(chartEl);
    if (!instance || typeof instance.on !== 'function') return undefined;

    const handleClick = (params) => {
      if (typeof clickRef.current === 'function') {
        clickRef.current(params);
      }
    };
    instance.off('click');
    instance.on('click', handleClick);
    return () => {
      if (!instance.isDisposed?.()) {
        instance.off('click', handleClick);
      }
    };
  }, [option]);

  const isSourceActive =
    Boolean(crossFilter?.type) &&
    Boolean(crossFilterType) &&
    crossFilter.type === crossFilterType;

  return (
    <div className="bg-white p-4 flex flex-col justify-between gap-2 min-w-0">
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <h3 className="text-[13px] font-semibold font-heading text-slate-900 leading-snug">
            {title}
          </h3>
          {subtitle ? (
            <p className="text-[11px] font-light text-slate-900 mt-0.5 truncate">
              {subtitle}
            </p>
          ) : null}
        </div>
        {isSourceActive && typeof onClearCrossFilter === 'function' ? (
          <button
            type="button"
            onClick={onClearCrossFilter}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--fdl-primary)] bg-[var(--fdl-primary-soft)] text-[var(--fdl-primary-text)] text-[11px] font-medium shrink-0 hover:brightness-95 transition"
            title="Bỏ lọc chéo"
          >
            <Filter className="w-3 h-3" />
            <span className="truncate max-w-[90px]">{crossFilter.label || crossFilter.value}</span>
            <X className="w-3 h-3" />
          </button>
        ) : null}
      </div>

      <div className={wideScroll ? 'overflow-x-auto no-scrollbar' : 'min-w-0'}>
        <div ref={wrapRef} className={wideScroll ? 'min-w-[620px] sm:min-w-0' : 'min-w-0'}>
          <EChartBox option={option} className={`w-full ${heightClass}`} />
        </div>
      </div>

      {footer ? <div className="pt-1 border-t border-slate-100">{footer}</div> : null}
    </div>
  );
}
