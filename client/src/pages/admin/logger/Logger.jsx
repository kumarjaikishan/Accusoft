import React, { useEffect } from 'react';
import { toast } from '../../../utils/toast';
import { confirmDialog } from '../../../utils/confirm';
import { useApi } from '../../../utils/useApi';
import { useLoggerData } from './hooks/useLoggerData';
import LoggerHeader from './components/LoggerHeader';
import LogStatCards from './components/LogStatCards';
import LogFilterBar from './components/LogFilterBar';
import LogEndpointSidebar from './components/LogEndpointSidebar';
import LogTimeline from './components/LogTimeline';

const Logger = () => {
    const {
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
        filteredGroupedEndpoints,
        displayedLogs,
        stats,
        maxLogLatency,
    } = useLoggerData();

    const { request, loading: testLoading } = useApi();

    useEffect(() => {
        loadLogs();
    }, [loadLogs]);

    const handleClearLogs = async () => {
        const willClear = await confirmDialog({
            title: 'Clear API Logs?',
            text: 'This removes all locally saved request telemetry from this browser.',
            icon: 'warning',
            buttons: ['Cancel', 'Clear Logs'],
            dangerMode: true,
        });

        if (willClear) {
            clearLogs();
            toast.success('API logs cleared');
        }
    };

    const handleExportJSON = () => {
        try {
            const blob = new Blob([JSON.stringify(rawLogs, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `accusoft_api_logs_${Date.now()}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast.success('Telemetry exported to JSON');
        } catch {
            toast.error('Failed to export logs');
        }
    };

    const handleRunTestCall = async () => {
        try {
            await request({ url: 'userdata', method: 'GET' });
            loadLogs();
            toast.success('Test request recorded');
        } catch {
            loadLogs();
        }
    };

    return (
        <div className="w-full p-3 sm:p-5 space-y-4 text-slate-800 dark:text-slate-100 min-h-[calc(100vh-var(--navheight))] animate-in fade-in duration-150">
            <LoggerHeader
                onRunTestCall={handleRunTestCall}
                onLoadLogs={loadLogs}
                onExportJSON={handleExportJSON}
                onClearLogs={handleClearLogs}
                testLoading={testLoading}
                hasLogs={rawLogs.length > 0}
            />

            <LogStatCards stats={stats} />

            {/* Unified Split-Pane Log Console */}
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                <LogFilterBar
                    search={search}
                    setSearch={setSearch}
                    selectedMethod={selectedMethod}
                    setSelectedMethod={setSelectedMethod}
                    statusFilter={statusFilter}
                    setStatusFilter={setStatusFilter}
                    sortBy={sortBy}
                    setSortBy={setSortBy}
                />

                <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                    <LogEndpointSidebar
                        filteredGroupedEndpoints={filteredGroupedEndpoints}
                        activeKey={activeKey}
                        setActiveKey={setActiveKey}
                        totalLogsCount={rawLogs.length}
                    />

                    <LogTimeline
                        displayedLogs={displayedLogs}
                        activeGroup={activeGroup}
                        endpointAvgMap={endpointAvgMap}
                        maxLogLatency={maxLogLatency}
                        onRunTestCall={handleRunTestCall}
                        testLoading={testLoading}
                    />
                </div>
            </div>
        </div>
    );
};

export default Logger;
