import React from 'react';

const COLORS = {
    GET: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    POST: 'text-sky-700 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
    PUT: 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
    DELETE: 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
    PATCH: 'text-slate-700 dark:text-slate-300 bg-slate-500/10 border-slate-500/20',
};

const MethodBadge = ({ method }) => {
    const m = (method || 'GET').toUpperCase();
    const colorClass = COLORS[m] || 'text-slate-600 dark:text-slate-400 bg-slate-500/10 border-slate-500/20';
    return (
        <span className={`inline-flex items-center justify-center min-w-[44px] px-1.5 py-0.5 text-[10px] font-semibold font-mono rounded border shrink-0 ${colorClass}`}>
            {m}
        </span>
    );
};

export default MethodBadge;
