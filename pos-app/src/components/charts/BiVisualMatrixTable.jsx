import React from 'react';
import { Download } from 'lucide-react';
import { fmtBiShort, fmtBiVnd } from '../../utils/biMetrics';

function MiniSparkline({ values = [], color = 'var(--fdl-primary, #334155)' }) {
  const pts = (values || []).map((v) => Number(v) || 0);
  if (pts.length < 2) {
    return <span className="text-[11px] font-light text-slate-900">—</span>;
  }
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const range = max - min || 1;
  const w = 84;
  const h = 22;
  const coords = pts
    .map((v, idx) => {
      const x = Math.round((idx / (pts.length - 1)) * (w - 4) + 2);
      const y = Math.round(h - 3 - ((v - min) / range) * (h - 6));
      return `${x},${y}`;
    })
    .join(' ');
  const lastX = w - 2;
  const lastY = Math.round(h - 3 - ((pts[pts.length - 1] - min) / range) * (h - 6));
  const strokeColor = color.startsWith('var(') ? '#334155' : color;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="inline-block overflow-visible">
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
      <circle cx={lastX} cy={lastY} r="2.2" fill={strokeColor} />
    </svg>
  );
}

export default function BiVisualMatrixTable({
  title,
  subtitle,
  columns = [],
  rows = [],
  totalsRow = null,
  primaryColor = '#334155',
  onExport = null,
}) {
  const colMaxMap = {};
  columns.forEach((col) => {
    if (col.dataBar || col.heatmap) {
      const vals = rows.map((r) => Math.abs(Number(r[col.key]) || 0));
      colMaxMap[col.key] = Math.max(1, ...vals);
    }
  });

  const formatCell = (col, val) => {
    if (col.money && typeof val === 'number') return fmtBiVnd(val);
    if (col.shortMoney && typeof val === 'number') return fmtBiShort(val);
    if (col.pct && typeof val === 'number') return `${val.toFixed(1)}%`;
    return val ?? '—';
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold font-heading text-slate-900">{title}</h3>
          {subtitle ? (
            <p className="text-[11px] font-light text-slate-900 mt-0.5">{subtitle}</p>
          ) : null}
        </div>
        {typeof onExport === 'function' ? (
          <button
            type="button"
            onClick={onExport}
            disabled={rows.length === 0}
            className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất Excel</span>
          </button>
        ) : null}
      </div>

      <div className="overflow-x-auto bg-white">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200">
              {columns.map((col, idx) => (
                <th
                  key={col.key}
                  className={`sticky top-0 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 whitespace-nowrap ${
                    idx === 0 ? 'left-0 z-30 md:z-20' : 'z-20'
                  } ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-xs font-light text-slate-900"
                >
                  Chưa có dữ liệu trong kỳ đã chọn.
                </td>
              </tr>
            ) : (
              rows.map((row, rIdx) => (
                <tr
                  key={row.id || row.label || row.name || rIdx}
                  className="group align-middle hover:bg-slate-50 hover:shadow-[inset_4px_0_0_0_var(--fdl-primary)] [&>td]:border-b [&>td]:border-slate-100 transition-colors"
                >
                  {columns.map((col, cIdx) => {
                    const rawVal = row[col.key];
                    const maxVal = colMaxMap[col.key] || 1;
                    const ratio =
                      typeof rawVal === 'number'
                        ? Math.min(1, Math.max(0, Math.abs(rawVal) / maxVal))
                        : 0;
                    const isNeg = typeof rawVal === 'number' && rawVal < 0;
                    const heatAlpha = col.heatmap && typeof rawVal === 'number' ? (0.04 + ratio * 0.16).toFixed(2) : null;
                    const heatBg = heatAlpha
                      ? isNeg
                        ? `rgba(225, 29, 72, ${heatAlpha})`
                        : `rgba(30, 41, 59, ${heatAlpha})`
                      : undefined;

                    return (
                      <td
                        key={col.key}
                        style={heatBg ? { backgroundColor: heatBg } : undefined}
                        className={`px-3.5 py-2.5 text-[13px] ${
                          cIdx === 0
                            ? 'sticky left-0 z-10 bg-white group-hover:bg-slate-50 md:static md:bg-transparent md:group-hover:bg-transparent font-medium text-slate-900'
                            : 'text-slate-900'
                        } ${
                          col.align === 'right' ? 'text-right tabular-nums whitespace-nowrap' : 'text-left'
                        } ${col.bold ? 'font-semibold' : ''} ${
                          isNeg ? 'text-rose-600' : ''
                        }`}
                      >
                        {col.sparkline ? (
                          <MiniSparkline
                            values={Array.isArray(rawVal) ? rawVal : []}
                            color={primaryColor}
                          />
                        ) : col.dataBar && typeof rawVal === 'number' ? (
                          <div className="space-y-1 min-w-[100px]">
                            <div className="tabular-nums">{formatCell(col, rawVal)}</div>
                            <div className="h-1.5 w-full rounded-sm bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-sm transition-all"
                                style={{
                                  width: `${Math.round(ratio * 100)}%`,
                                  backgroundColor: isNeg ? '#e11d48' : primaryColor,
                                }}
                              />
                            </div>
                          </div>
                        ) : (
                          formatCell(col, rawVal)
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
          {totalsRow && rows.length > 0 ? (
            <tfoot>
              <tr className="bg-slate-50/80 border-t border-slate-200 font-bold text-slate-900">
                {columns.map((col, cIdx) => (
                  <td
                    key={col.key}
                    className={`px-3.5 py-2.5 text-[13px] ${
                      cIdx === 0 ? 'sticky left-0 z-10 bg-slate-50/95 md:static md:bg-transparent' : ''
                    } ${
                      col.align === 'right' ? 'text-right tabular-nums whitespace-nowrap' : 'text-left'
                    }`}
                  >
                    {col.sparkline ? '' : formatCell(col, totalsRow[col.key])}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </section>
  );
}
