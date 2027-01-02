import React from 'react';

const LatencyBadge = ({ timeStr, durationMs }) => {
    const ms = durationMs !== undefined ? Number(durationMs) : parseFloat(timeStr) || 0;
    const tone =
        ms > 500
            ? 'text-rose-600 dark:text-rose-400'
            : ms > 200
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-emerald-600 dark:text-emerald-400';

    return (
        <span className={`font-mono text-[11px] font-medium tabular-nums whitespace-nowrap ${tone}`}>
            {Number.isFinite(ms) ? `${ms} ms` : timeStr || '0 ms'}
        </span>
    );
};

export default LatencyBadge;
