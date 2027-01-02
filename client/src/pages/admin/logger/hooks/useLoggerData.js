import { useState, useMemo, useCallback } from 'react';

const getBaseEndpoint = (urlStr) => {
    if (!urlStr) return 'unknown';
    const cleaned = String(urlStr).replace(/^\/+/, '');
    return cleaned.split('?')[0] || cleaned;
};

const percentile = (sorted, p) => {
    if (!sorted.length) return 0;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
    return Number(sorted[idx].toFixed(2));
};

export const useLoggerData = () => {
    const [rawLogs, setRawLogs] = useState([]);
    const [activeKey, setActiveKey] = useState('ALL');
    const [search, setSearch] = useState('');
    const [selectedMethod, setSelectedMethod] = useState('ALL');
    const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | OK | ERROR | SLOW
    const [sortBy, setSortBy] = useState('NEWEST'); // NEWEST | SLOWEST

    const loadLogs = useCallback(() => {
        try {
            const stored = JSON.parse(localStorage.getItem('apiLogs')) || [];
            const normalized = stored.map((item, idx) => {
                const ep = item.endpoint || 'unknown';
                const baseEp = getBaseEndpoint(ep);
                const meth = (item.method || 'GET').toUpperCase();
                const duration = item.durationMs !== undefined ? Number(item.durationMs) : parseFloat(item.time) || 0;
                const status = Number(item.status || (item.success === false ? 500 : 200));
                const isOk = item.success !== false && status >= 200 && status < 400;
                const key = `${baseEp}_${meth}`;
                return {
                    ...item,
                    id: item.id || `log_${idx}_${item.date1 || Date.now()}`,
                    endpoint: ep,
                    baseEndpoint: baseEp,
                    method: meth,
                    status,
                    success: isOk,
                    durationMs: Number.isFinite(duration) ? duration : 0,
                    time: item.time || `${duration} ms`,
                    key,
                    timestamp: item.date1 || (item.date ? new Date(item.date).getTime() : Date.now()),
                };
            });
            setRawLogs(normalized);
        } catch (e) {
            console.error('Error loading apiLogs', e);
            setRawLogs([]);
        }
    }, []);

    const clearLogs = useCallback(() => {
        localStorage.removeItem('apiLogs');
        setRawLogs([]);
        setActiveKey('ALL');
    }, []);

    const groupedEndpoints = useMemo(() => {
        const groups = {};
        rawLogs.forEach((item) => {
            if (!groups[item.key]) {
                groups[item.key] = {
                    key: item.key,
                    endpoint: item.baseEndpoint || item.endpoint,
                    method: item.method,
                    count: 0,
                    errorCount: 0,
                    totalDuration: 0,
                    maxMs: 0,
                    logs: [],
                };
            }
            groups[item.key].count += 1;
            if (!item.success) groups[item.key].errorCount += 1;
            groups[item.key].totalDuration += item.durationMs;
            if (item.durationMs > groups[item.key].maxMs) groups[item.key].maxMs = item.durationMs;
            groups[item.key].logs.push(item);
        });
        return Object.values(groups)
            .map((g) => ({
                ...g,
                avgMs: Number((g.totalDuration / g.count).toFixed(1)),
            }))
            .sort((a, b) => b.avgMs - a.avgMs);
    }, [rawLogs]);

    const endpointAvgMap = useMemo(() => {
        const map = {};
        groupedEndpoints.forEach((g) => {
            map[g.key] = g.avgMs;
        });
        return map;
    }, [groupedEndpoints]);

    const filteredGroupedEndpoints = useMemo(() => {
        const q = search.trim().toLowerCase();
        return groupedEndpoints.filter((g) => {
            const matchSearch = !q || g.endpoint.toLowerCase().includes(q);
            const matchMethod = selectedMethod === 'ALL' || g.method === selectedMethod;
            return matchSearch && matchMethod;
        });
    }, [groupedEndpoints, search, selectedMethod]);

    const displayedLogs = useMemo(() => {
        const q = search.trim().toLowerCase();
        let list = activeKey !== 'ALL' ? rawLogs.filter((l) => l.key === activeKey) : rawLogs;
        if (q) list = list.filter((l) => l.endpoint.toLowerCase().includes(q));
        if (selectedMethod !== 'ALL') list = list.filter((l) => l.method === selectedMethod);
        if (statusFilter === 'OK') list = list.filter((l) => l.success);
        else if (statusFilter === 'ERROR') list = list.filter((l) => !l.success);
        else if (statusFilter === 'SLOW') list = list.filter((l) => l.durationMs > 200);

        const sorted = list.slice();
        if (sortBy === 'SLOWEST') {
            sorted.sort((a, b) => b.durationMs - a.durationMs);
        } else {
            sorted.sort((a, b) => b.timestamp - a.timestamp);
        }
        return sorted;
    }, [rawLogs, activeKey, search, selectedMethod, statusFilter, sortBy]);

    const stats = useMemo(() => {
        const totalCalls = rawLogs.length;
        if (totalCalls === 0) {
            return { totalCalls: 0, avgMs: 0, p95Ms: 0, minMs: 0, maxMs: 0, fastCount: 0, errorCount: 0 };
        }
        const sortedDurations = rawLogs.map((l) => l.durationMs).sort((a, b) => a - b);
        const sum = sortedDurations.reduce((acc, curr) => acc + curr, 0);
        return {
            totalCalls,
            avgMs: Number((sum / totalCalls).toFixed(1)),
            p95Ms: percentile(sortedDurations, 95),
            minMs: Number(sortedDurations[0].toFixed(1)),
            maxMs: Number(sortedDurations[sortedDurations.length - 1].toFixed(1)),
            fastCount: rawLogs.filter((l) => l.durationMs <= 200).length,
            errorCount: rawLogs.filter((l) => !l.success).length,
        };
    }, [rawLogs]);

    const maxLogLatency = useMemo(
        () => (displayedLogs.length === 0 ? 100 : Math.max(...displayedLogs.map((l) => l.durationMs), 100)),
        [displayedLogs]
    );

    const activeGroup = useMemo(
        () => (activeKey === 'ALL' ? null : groupedEndpoints.find((g) => g.key === activeKey) || null),
        [activeKey, groupedEndpoints]
    );

    return {
        rawLogs,
        loadLogs,
        clearLogs,
        activeKey,
        setActiveKey,
        activeGroup,
        endpointAvgMap,
        search,
        setSearch,
        selectedMethod,
        setSelectedMethod,
        statusFilter,
        setStatusFilter,
        sortBy,
        setSortBy,
        groupedEndpoints,
        filteredGroupedEndpoints,
        displayedLogs,
        stats,
        maxLogLatency,
    };
};
