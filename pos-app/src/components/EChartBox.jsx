import React, { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';

export default function EChartBox({ option, className = 'w-full h-56', style }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const hasEnteredRef = useRef(false);
  const isVisibleRef = useRef(false);
  const needsReplayRef = useRef(false);
  const latestOptionRef = useRef(option);
  const [inView, setInView] = useState(false);

  latestOptionRef.current = option;

  const applyChartOption = (chart, opt, replay = false) => {
    if (!chart || !opt) return;
    if (replay) chart.clear();
    chart.setOption(
      {
        animation: true,
        animationDuration: 1500,
        animationEasing: 'quarticOut',
        animationDelay: (idx) => Math.min(idx * 90, 600),
        animationDurationUpdate: 1100,
        animationEasingUpdate: 'cubicInOut',
        textStyle: { fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif' },
        ...opt,
      },
      { notMerge: replay }
    );
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, null, { renderer: 'svg' });
    chartRef.current = chart;

    const ro = new ResizeObserver(() => {
      chart.resize();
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
            setInView(true);
            if ((firstEnter || needsReplayRef.current) && latestOptionRef.current) {
              const shouldClear = needsReplayRef.current;
              needsReplayRef.current = false;
              applyChartOption(chart, latestOptionRef.current, shouldClear);
            }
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
      if (io) io.disconnect();
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chartRef.current || !option) return;
    if (hasEnteredRef.current && (isVisibleRef.current || inView)) {
      applyChartOption(chartRef.current, option, false);
    } else if (hasEnteredRef.current) {
      needsReplayRef.current = true;
    }
  }, [option, inView]);

  return <div ref={containerRef} className={className} style={style} />;
}
