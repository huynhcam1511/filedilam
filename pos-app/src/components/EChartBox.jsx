import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';

export default function EChartBox({ option, className = 'w-full h-56', style }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, null, { renderer: 'svg' });
    chartRef.current = chart;

    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (chartRef.current && option) {
      chartRef.current.setOption(
        {
          textStyle: { fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif' },
          ...option,
        },
        { notMerge: true }
      );
    }
  }, [option]);

  return <div ref={containerRef} className={className} style={style} />;
}
