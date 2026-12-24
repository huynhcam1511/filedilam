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

  const applyChartOption = (chart, opt, replay = false) => {
    if (!chart || !opt) return;
    lastAppliedOptRef.current = opt;
    if (replay) chart.clear();
    chart.setOption(
      {
        animation: true,
        animationDuration: 650,
        animationEasing: 'cubicOut',
        animationDelay: (idx) => Math.min(idx * 25, 160),
        animationDurationUpdate: 450,
        animationEasingUpdate: 'cubicOut',
        textStyle: { fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif' },
        ...opt,
      },
      { notMerge: replay }
    );
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, null, { renderer: 'canvas' });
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

    let io = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isVisibleRef.current = entry.isIntersecting;
          if (entry.isIntersecting) {
            const firstEnter = !hasEnteredRef.current;
            hasEnteredRef.current = true;
            if ((firstEnter || needsReplayRef.current) && latestOptionRef.current) {
              const shouldClear = needsReplayRef.current;
              needsReplayRef.current = false;
              applyChartOption(chart, latestOptionRef.current, shouldClear);
            }
            setInView(true);
          }
        },
        { threshold: 0.15 }
      );
      io.observe(el);
    } else {
      hasEnteredRef.current = true;
      isVisibleRef.current = true;
      setInView(true);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (io) io.disconnect();
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
      lastAppliedOptRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chartRef.current || !option) return;
    if (hasEnteredRef.current && (isVisibleRef.current || inView)) {
      if (lastAppliedOptRef.current === option) return;
      applyChartOption(chartRef.current, option, false);
    } else if (hasEnteredRef.current) {
      needsReplayRef.current = true;
    }
  }, [option, inView]);

  return <div ref={containerRef} className={className} style={style} />;
}
