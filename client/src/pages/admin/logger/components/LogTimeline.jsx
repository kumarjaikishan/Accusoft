import React, { useState } from 'react';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { ChevronDown, ChevronRight, Copy, Check } from 'lucide-react';
import MethodBadge from './badges/MethodBadge';
import StatusBadge from './badges/StatusBadge';
import LatencyBadge from './badges/LatencyBadge';

dayjs.extend(relativeTime);

const LogTimeline = ({
    displayedLogs,
    activeGroup,
    endpointAvgMap,
    maxLogLatency,
    onRunTestCall,
    testLoading,
}) => {
    const [expandedId, setExpandedId] = useState(null);
    const [copiedId, setCopiedId] = useState(null);

    const handleCopy = (e, log) => {
        e.stopPropagation();
        const payload = JSON.stringify(
            {
                method: log.method,
                endpoint: `/${log.endpoint}`,
                status: log.status,
                durationMs: log.durationMs,
                timestamp: new Date(log.timestamp).toISOString(),
                ...(log.error ? { error: log.error } : {}),
            },
            null,
            2
        );
        navigator.clipboard?.writeText(payload).catch(() => {});
        setCopiedId(log.id);
        setTimeout(() => setCopiedId(null), 1500);
    };

    return (
        <section className="lg:col-span-8 xl:col-span-9 flex flex-col min-w-0">
            <div className="px-3.5 py-2 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/60">
                <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Request Log
                    </span>
                    {activeGroup && (
                        <>
                            <span className="text-slate-300 dark:text-slate-700">/</span>
                            <MethodBadge method={activeGroup.method} />
                            <span className="font-mono text-xs text-slate-700 dark:text-slate-200 truncate">
                                /{activeGroup.endpoint}
                            </span>
                        </>
                    )}
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {displayedLogs.length} {displayedLogs.length === 1 ? 'event' : 'events'}
                </span>
            </div>

            <div className="max-h-[560px] overflow-y-auto thin-scrollbar">
                {displayedLogs.length > 0 ? (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {/* Column header */}
                        <div className="hidden sm:grid sm:grid-cols-[20px_58px_1fr_64px_120px_86px] items-center gap-3 px-3.5 py-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-slate-800/60 sticky top-0 bg-white/95 dark:bg-slate-900/95 z-10">
                            <span />
                            <span>Method</span>
                            <span>Endpoint</span>
                            <span>Status</span>
                            <span className="text-right">Latency</span>
                            <span className="text-right">Time</span>
                        </div>

                        {displayedLogs.map((log) => {
                            const isExpanded = expandedId === log.id;
                            const pct = Math.min(100, Math.max(4, (log.durationMs / maxLogLatency) * 100));
                            const avgForEp = endpointAvgMap?.[log.key] ?? 0;
                            const barColor =
                                log.durationMs > 500
                                    ? 'bg-rose-500'
                                    : log.durationMs > 200
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500';

                            return (
                                <div key={log.id} className="transition-colors">
                                    <button
                                        type="button"
                                        onClick={() => setExpandedId(isExpanded ? null : log.id)}
                                        className={`w-full text-left px-3.5 py-2.5 grid grid-cols-[18px_1fr_auto] sm:grid-cols-[20px_58px_1fr_64px_120px_86px] items-center gap-2.5 sm:gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer ${
                                            isExpanded ? 'bg-slate-50/80 dark:bg-slate-800/35' : ''
                                        }`}
                                    >
                                        <span className="text-slate-400 flex items-center">
                                            {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                        </span>

                                        <span className="hidden sm:flex items-center">
                                            <MethodBadge method={log.method} />
                                        </span>

                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span className="sm:hidden shrink-0">
                                                    <MethodBadge method={log.method} />
                                                </span>
                                                <span className="font-mono text-xs text-slate-800 dark:text-slate-200 truncate">
                                                    /{log.endpoint}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 mt-0.5 sm:hidden text-[11px] tabular-nums">
                                                <StatusBadge status={log.status} success={log.success} />
                                                <LatencyBadge timeStr={log.time} durationMs={log.durationMs} />
                                            </div>
                                        </div>

                                        <span className="hidden sm:flex items-center">
                                            <StatusBadge status={log.status} success={log.success} />
                                        </span>

                                        <div className="hidden sm:flex items-center justify-end gap-2">
                                            <div className="w-12 h-1 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden shrink-0">
                                                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                                            </div>
                                            <LatencyBadge timeStr={log.time} durationMs={log.durationMs} />
                                        </div>

                                        <span className="text-[11px] text-slate-500 dark:text-slate-400 text-right tabular-nums whitespace-nowrap">
                                            {dayjs(log.timestamp).format('HH:mm:ss')}
                                        </span>
                                    </button>

                                    {isExpanded && (
                                        <div className="px-4 sm:pl-11 sm:pr-4 pb-3 pt-1 bg-slate-50/70 dark:bg-slate-950/40 border-t border-slate-100 dark:border-slate-800/60 space-y-2 text-xs">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                                                    <span>
                                                        Timestamp:{' '}
                                                        <span className="font-mono text-slate-900 dark:text-slate-100">
                                                            {dayjs(log.timestamp).format('DD MMM YYYY, HH:mm:ss.SSS')}
                                                        </span>
                                                        <span className="text-slate-400 ml-1.5">
                                                            ({dayjs(log.timestamp).fromNow()})
                                                        </span>
                                                    </span>
                                                    {avgForEp > 0 && (
                                                        <span>
                                                            Endpoint avg:{' '}
                                                            <span className="font-mono text-slate-900 dark:text-slate-100">
                                                                {avgForEp} ms
                                                            </span>
                                                        </span>
                                                    )}
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={(e) => handleCopy(e, log)}
                                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                                >
                                                    {copiedId === log.id ? (
                                                        <>
                                                            <Check size={11} className="text-emerald-500" /> Copied
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Copy size={11} /> Copy JSON
                                                        </>
                                                    )}
                                                </button>
                                            </div>

                                            <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">
                                                /{log.endpoint}
                                            </div>

                                            {log.error && (
                                                <div className="p-2 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 font-mono text-[11px]">
                                                    {log.error}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="py-16 px-4 text-center space-y-2.5">
                        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                            No matching log entries
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                            Admin API calls made in this browser are recorded automatically. Send a test ping to capture your first entry.
                        </p>
                        <button
                            type="button"
                            onClick={onRunTestCall}
                            disabled={testLoading}
                            className="mt-2 inline-flex items-center px-3 py-1.5 text-xs font-medium text-white bg-(--accent) hover:opacity-90 rounded-md transition cursor-pointer disabled:opacity-50"
                        >
                            Ping test endpoint
                        </button>
                    </div>
                )}
            </div>
        </section>
    );
};

export default LogTimeline;
