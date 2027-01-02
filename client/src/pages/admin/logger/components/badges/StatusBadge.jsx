import React from 'react';

const StatusBadge = ({ status = 200, success = true }) => {
    const code = Number(status || (success ? 200 : 500));
    const isOk = success && code >= 200 && code < 400;
    const dotClass = isOk ? 'bg-emerald-500' : 'bg-rose-500';
    const textClass = isOk
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-rose-700 dark:text-rose-400';

    return (
        <span className={`inline-flex items-center gap-1.5 text-[11px] font-mono font-medium tabular-nums ${textClass}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
            {code}
        </span>
    );
};

export default StatusBadge;
