import React, { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';

export default function EChartBox({ option, className = 'w-full h-56', style }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const hasEnteredRef = useRef(false);
  const isVisibleRef = useRef(false);
  const needsReplayRef = useRef(false);
  const latestOptionRef = useRef(option);
  const lastAppliedOptRef = useRef(null);
  const lastSizeRef = useRef({ w: 0, h: 0 });
  const [inView, setInView] = useState(false);

  latestOptionRef.current = option;

  const isReducedMotion = () =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const applyChartOption = (chart, opt, replay = false) => {
    if (!chart || !opt) return;
    lastAppliedOptRef.current = opt;
    if (replay) chart.clear();
    const reduced = isReducedMotion();
    const animConfig = reduced
      ? {
          animation: false,
          animationDuration: 0,
          animationDurationUpdate: 0,
          animationDelay: 0,
        }
      : {
          animation: true,
          animationDuration: 550,
          animationEasing: 'cubicOut',
          animationDelay: (idx) => Math.min(idx * 25, 160),
          animationDurationUpdate: 400,
          animationEasingUpdate: 'cubicOut',
        };
    chart.setOption(
      {
        ...animConfig,
        textStyle: { fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif' },
        ...opt,
        ...(reduced
          ? {
              animation: false,
              animationDuration: 0,
              animationDurationUpdate: 0,
              animationDelay: 0,
            }
          : {}),
      },
      true
    );
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, null, { renderer: 'svg' });
    chartRef.current = chart;
    lastSizeRef.current = { w: el.clientWidth, h: el.clientHeight };

    let rafId = 0;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w === lastSizeRef.current.w && h === lastSizeRef.current.h) return;
      lastSizeRef.current = { w, h };
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (chartRef.current && !chartRef.current.isDisposed()) {
          chartRef.current.resize();
        }
      });
    });
    ro.observe(el);

    applyChartOption(chart, latestOptionRef.current, false);
    hasEnteredRef.current = true;
    isVisibleRef.current = true;
    setInView(true);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
      lastAppliedOptRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chartRef.current || !option) return;
    if (lastAppliedOptRef.current === option) return;
    applyChartOption(chartRef.current, option, false);
    if (!chartRef.current.isDisposed()) {
      chartRef.current.resize();
    }
  }, [option]);

  return <div ref={containerRef} className={className} style={style} />;
}
