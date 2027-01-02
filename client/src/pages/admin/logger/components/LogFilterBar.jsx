import React from 'react';
import { Search, X } from 'lucide-react';

const METHODS = ['ALL', 'GET', 'POST', 'PUT', 'DELETE'];
const STATUS_FILTERS = [
    { id: 'ALL', label: 'All' },
    { id: 'OK', label: '2xx' },
    { id: 'ERROR', label: 'Errors' },
    { id: 'SLOW', label: '>200ms' },
];

const LogFilterBar = ({
    search,
    setSearch,
    selectedMethod,
    setSelectedMethod,
    statusFilter,
    setStatusFilter,
    sortBy,
    setSortBy,
}) => {
    return (
        <div className="px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center gap-2.5 justify-between">
            <div className="relative w-full lg:w-72 shrink-0">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                    type="text"
                    placeholder="Filter by endpoint path..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full h-8 pl-8 pr-7 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-(--accent-ring) focus:border-(--accent-border) transition"
                />
                {search && (
                    <button
                        type="button"
                        onClick={() => setSearch('')}
                        aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                        <X size={13} />
                    </button>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <div className="neu-segmented-track inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                    {METHODS.map((m) => {
                        const active = selectedMethod === m;
                        return (
                            <button
                                key={m}
                                type="button"
                                onClick={() => setSelectedMethod(m)}
                                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                                    active
                                        ? 'neu-segmented-active bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                {m}
                            </button>
                        );
                    })}
                </div>

                <div className="neu-segmented-track inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                    {STATUS_FILTERS.map((f) => {
                        const active = statusFilter === f.id;
                        return (
                            <button
                                key={f.id}
                                type="button"
                                onClick={() => setStatusFilter(f.id)}
                                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                                    active
                                        ? 'neu-segmented-active bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                }`}
                            >
                                {f.label}
                            </button>
                        );
                    })}
                </div>

                <button
                    type="button"
                    onClick={() => setSortBy(sortBy === 'NEWEST' ? 'SLOWEST' : 'NEWEST')}
                    className="h-7 px-2.5 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                    Sort: <span className="text-slate-900 dark:text-slate-100">{sortBy === 'NEWEST' ? 'Newest' : 'Slowest'}</span>
                </button>
            </div>
        </div>
    );
};

export default LogFilterBar;
