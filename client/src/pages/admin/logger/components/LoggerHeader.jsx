import React from 'react';
import { Play, RefreshCw, Download, Trash2 } from 'lucide-react';

const LoggerHeader = ({ onRunTestCall, onLoadLogs, onExportJSON, onClearLogs, testLoading, hasLogs }) => {
    return (
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                        API Telemetry Logs
                    </h1>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80">
                        Browser session
                    </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-normal">
                    Request timings, HTTP status codes, and latency distribution captured from admin API calls.
                </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                    type="button"
                    onClick={onRunTestCall}
                    disabled={testLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-(--accent) text-white hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent-ring) transition cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
                >
                    <Play size={12} className={testLoading ? 'animate-pulse' : ''} />
                    <span>{testLoading ? 'Pinging...' : 'Ping API'}</span>
                </button>

                <button
                    type="button"
                    onClick={onLoadLogs}
                    title="Reload logs"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent-ring) transition cursor-pointer"
                >
                    <RefreshCw size={12} />
                    <span className="hidden sm:inline">Refresh</span>
                </button>

                <button
                    type="button"
                    onClick={onExportJSON}
                    disabled={!hasLogs}
                    title="Export logs as JSON"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent-ring) transition cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
                >
                    <Download size={12} />
                    <span className="hidden sm:inline">Export</span>
                </button>

                <button
                    type="button"
                    onClick={onClearLogs}
                    disabled={!hasLogs}
                    title="Clear locally saved logs"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-rose-200/80 dark:border-rose-900/60 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 transition cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
                >
                    <Trash2 size={12} />
                    <span className="hidden sm:inline">Clear</span>
                </button>
            </div>
        </header>
    );
};

export default LoggerHeader;
