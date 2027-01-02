import React from 'react';
import MethodBadge from './badges/MethodBadge';

const LogEndpointSidebar = ({
    filteredGroupedEndpoints,
    activeKey,
    setActiveKey,
    totalLogsCount,
}) => {
    return (
        <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-slate-800 flex flex-col">
            <div className="px-3.5 py-2 border-b border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/60">
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Endpoints
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {filteredGroupedEndpoints.length}
                </span>
            </div>

            <div className="max-h-64 lg:max-h-[560px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70 thin-scrollbar">
                <button
                    type="button"
                    onClick={() => setActiveKey('ALL')}
                    className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer relative ${
                        activeKey === 'ALL'
                            ? 'bg-(--accent-soft) text-slate-900 dark:text-slate-100'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                >
                    {activeKey === 'ALL' && (
                        <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-(--accent)" />
                    )}
                    <span className="text-xs font-medium">All endpoints</span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {totalLogsCount}
                    </span>
                </button>

                {filteredGroupedEndpoints.map((group) => {
                    const isActive = activeKey === group.key;
                    const avgColor =
                        group.avgMs > 500
                            ? 'text-rose-600 dark:text-rose-400'
                            : group.avgMs > 200
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400';

                    return (
                        <button
                            key={group.key}
                            type="button"
                            onClick={() => setActiveKey(group.key)}
                            className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer relative ${
                                isActive
                                    ? 'bg-(--accent-soft) text-slate-900 dark:text-slate-100'
                                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                            }`}
                        >
                            {isActive && (
                                <span className="absolute left-0 top-0 bottom-0 w-0.5 bg-(--accent)" />
                            )}
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                    <MethodBadge method={group.method} />
                                    <span className="font-mono text-xs truncate" title={group.endpoint}>
                                        /{group.endpoint}
                                    </span>
                                </div>
                                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                                    {group.count}
                                </span>
                            </div>
                            <div className="flex items-center justify-between mt-1 pl-0.5 text-[11px] tabular-nums">
                                <span className={`font-mono ${avgColor}`}>
                                    avg {group.avgMs} ms
                                </span>
                                {group.errorCount > 0 ? (
                                    <span className="text-rose-600 dark:text-rose-400 font-medium">
                                        {group.errorCount} err
                                    </span>
                                ) : (
                                    <span className="text-slate-400 font-mono">
                                        max {group.maxMs} ms
                                    </span>
                                )}
                            </div>
                        </button>
                    );
                })}

                {filteredGroupedEndpoints.length === 0 && (
                    <div className="px-3.5 py-8 text-center text-xs text-slate-400">
                        No endpoints match this filter.
                    </div>
                )}
            </div>
        </aside>
    );
};

export default LogEndpointSidebar;
