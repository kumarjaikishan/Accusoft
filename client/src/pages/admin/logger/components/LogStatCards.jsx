import React from 'react';

const LogStatCards = ({ stats }) => {
    const fastRate = stats.totalCalls ? Math.round((stats.fastCount / stats.totalCalls) * 100) : 0;
    const errorRate = stats.totalCalls ? ((stats.errorCount / stats.totalCalls) * 100).toFixed(1) : '0.0';

    const items = [
        {
            label: 'Requests',
            value: stats.totalCalls.toLocaleString(),
            meta: `${stats.minMs} ms fastest`,
        },
        {
            label: 'Avg Latency',
            value: `${stats.avgMs}`,
            unit: 'ms',
            meta: `${stats.maxMs} ms peak`,
        },
        {
            label: 'p95 Latency',
            value: `${stats.p95Ms}`,
            unit: 'ms',
            meta: `${fastRate}% under 200 ms`,
            tone: stats.p95Ms > 500 ? 'text-rose-600 dark:text-rose-400' : stats.p95Ms > 200 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400',
        },
        {
            label: 'Errors',
            value: `${stats.errorCount}`,
            meta: `${errorRate}% failure rate`,
            tone: stats.errorCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-slate-100',
        },
    ];

    return (
        <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/70 dark:divide-slate-800 overflow-hidden">
            {items.map((item, idx) => (
                <div
                    key={item.label}
                    className={`px-4 py-3 ${idx % 2 === 1 ? 'border-l border-slate-200/70 dark:border-slate-800 lg:border-l-0' : ''}`}
                >
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        {item.label}
                    </p>
                    <div className="flex items-baseline gap-1 mt-1">
                        <span className={`text-xl font-semibold tabular-nums tracking-tight ${item.tone || 'text-slate-900 dark:text-slate-100'}`}>
                            {item.value}
                        </span>
                        {item.unit && (
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                                {item.unit}
                            </span>
                        )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {item.meta}
                    </p>
                </div>
            ))}
        </div>
    );
};

export default LogStatCards;
