import React, { useState, useMemo, useCallback, useEffect } from "react";
import {
    Download,
    Printer,
    RotateCcw,
    Search,
    X,
    FileSpreadsheet,
} from "lucide-react";
import { useSelector, useDispatch } from "react-redux";
import { setnarrow, setloader } from "../../store/login";
import { downloadCSV } from "../../utils/csvExport";
import DataTable from "../../components/common/DataTable";
import dayjs from "dayjs";
import { getReportTableColumns } from "./reportTableColumns";
import { useTableStyles } from "../../components/dataTableStyle";
import { useApi } from "../../utils/useApi";
import DatePicker from "../../components/common/DatePicker";
import SelectInput from "../../components/common/SelectInput";

const PRESETS = [
    { id: "thisMonth", label: "This Month" },
    { id: "last30Days", label: "Last 30 Days" },
    { id: "last90Days", label: "Last 90 Days" },
    { id: "thisYear", label: "This Year" },
];

const getPresetDates = (presetId) => {
    const today = dayjs().format("YYYY-MM-DD");
    if (presetId === "thisMonth") {
        return {
            from: dayjs().startOf("month").format("YYYY-MM-DD"),
            to: dayjs().endOf("month").format("YYYY-MM-DD"),
        };
    }
    if (presetId === "last30Days") {
        return { from: dayjs().subtract(30, "day").format("YYYY-MM-DD"), to: today };
    }
    if (presetId === "last90Days") {
        return { from: dayjs().subtract(90, "day").format("YYYY-MM-DD"), to: today };
    }
    if (presetId === "thisYear") {
        return { from: dayjs().startOf("year").format("YYYY-MM-DD"), to: today };
    }
    return { from: dayjs().subtract(1, "month").format("YYYY-MM-DD"), to: today };
};

const fmtINR = (n) =>
    (Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

const TableSkeleton = () => (
    <div className="w-full px-4 py-3 space-y-2.5 animate-pulse">
        {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-4 py-2 border-b border-slate-100 dark:border-slate-800/80 last:border-b-0">
                <div className="h-3.5 w-8 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-3.5 w-28 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-3.5 w-20 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-3.5 flex-1 bg-slate-100 dark:bg-slate-800/60 rounded" />
                <div className="h-3.5 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
            </div>
        ))}
    </div>
);

const Report = () => {
    const dispatch = useDispatch();
    const { user, ledgerlist } = useSelector((state) => state.userexplist);
    const { request, loading } = useApi();
    const baseTableStyles = useTableStyles();

    const initialInputs = useMemo(
        () => ({
            from: dayjs().subtract(1, "month").format("YYYY-MM-DD"),
            to: dayjs().format("YYYY-MM-DD"),
            ledger: "all",
        }),
        []
    );

    const [inputs, setInputs] = useState(initialInputs);
    const [appliedInputs, setAppliedInputs] = useState(initialInputs);
    const [searchQuery, setSearchQuery] = useState("");
    const [isMobile, setIsMobile] = useState(() =>
        typeof window !== "undefined" ? window.innerWidth < 768 : false
    );
    const [currentPage, setCurrentPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [rawItems, setRawItems] = useState([]);
    const [serverSum, setServerSum] = useState(0);

    const activePreset = useMemo(() => {
        for (const p of PRESETS) {
            const range = getPresetDates(p.id);
            if (range.from === inputs.from && range.to === inputs.to) return p.id;
        }
        return null;
    }, [inputs.from, inputs.to]);

    const handleDateChange = useCallback((e) => {
        const { name, value } = e.target;
        setInputs((prev) => {
            const updated = { ...prev, [name]: value };
            setAppliedInputs(updated);
            return updated;
        });
    }, []);

    const handleSelectChange = useCallback((e) => {
        const { name, value } = e.target;
        setInputs((prev) => {
            const updated = { ...prev, [name]: value };
            setAppliedInputs(updated);
            return updated;
        });
    }, []);

    const setPresetRange = useCallback((presetId) => {
        const { from, to } = getPresetDates(presetId);
        setInputs((prev) => {
            const updated = { ...prev, from, to };
            setAppliedInputs(updated);
            return updated;
        });
    }, []);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const params = new URLSearchParams({
                    from: appliedInputs.from,
                    to: appliedInputs.to,
                });
                if (appliedInputs.ledger && appliedInputs.ledger !== "all") {
                    params.set("ledger", appliedInputs.ledger);
                }
                const res = await request({ url: `explistrange?${params.toString()}`, method: "GET" });
                if (cancelled) return;
                setRawItems(res?.items || []);
                setServerSum(Number(res?.sumAmount || 0));
            } catch {
                if (!cancelled) {
                    setRawItems([]);
                    setServerSum(0);
                }
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [appliedInputs.from, appliedInputs.to, appliedInputs.ledger, request]);

    useEffect(() => {
        setCurrentPage(1);
    }, [appliedInputs, searchQuery]);

    const filteredData = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return rawItems;
        return rawItems.filter(
            (item) =>
                (item.narration || "").toLowerCase().includes(q) ||
                (item.ledger?.ledger || "").toLowerCase().includes(q) ||
                String(item.amount ?? "").includes(q)
        );
    }, [rawItems, searchQuery]);

    const insights = useMemo(() => {
        const count = filteredData.length;
        const total = searchQuery.trim()
            ? filteredData.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0)
            : serverSum || filteredData.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);

        const daySpan = Math.max(1, dayjs(appliedInputs.to).diff(dayjs(appliedInputs.from), "day") + 1);
        const dailyAvg = total / daySpan;

        let maxItem = null;
        const categoryMap = {};
        filteredData.forEach((item) => {
            const amt = parseFloat(item.amount) || 0;
            if (!maxItem || amt > maxItem.amt) {
                maxItem = { amt, ledger: item.ledger?.ledger || "General" };
            }
            const cat = (item.ledger?.ledger || "Other").toLowerCase();
            categoryMap[cat] = (categoryMap[cat] || 0) + amt;
        });

        const breakdown = Object.entries(categoryMap)
            .map(([name, amount]) => ({
                name,
                amount,
                pct: total > 0 ? (amount / total) * 100 : 0,
            }))
            .sort((a, b) => b.amount - a.amount);

        return { count, total, daySpan, dailyAvg, maxItem, breakdown };
    }, [filteredData, searchQuery, serverSum, appliedInputs.from, appliedInputs.to]);

    const clearSearch = useCallback(() => {
        setInputs(initialInputs);
        setAppliedInputs(initialInputs);
        setSearchQuery("");
    }, [initialInputs]);

    const handlePrint = useCallback(() => {
        dispatch(setnarrow(true));
        setTimeout(() => window.print(), 200);
    }, [dispatch]);

    const handleExportCSV = useCallback(() => {
        downloadCSV(
            filteredData,
            [
                { label: "Ledger", key: "ledger.ledger" },
                { label: "Amount", key: "amount" },
                { label: "Date", key: "date" },
                { label: "Narration", key: "narration" },
            ],
            `${user?.name || "Expense"}-Report-${appliedInputs.from}-to-${appliedInputs.to}`
        );
    }, [filteredData, user?.name, appliedInputs.from, appliedInputs.to]);

    useEffect(() => {
        const onResize = () => setIsMobile(window.innerWidth < 768);
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    useEffect(() => {
        dispatch(setloader(loading));
    }, [loading, dispatch]);

    const customTableStyles = useMemo(
        () => ({
            ...baseTableStyles,
            headRow: {
                ...baseTableStyles?.headRow,
                style: {
                    ...baseTableStyles?.headRow?.style,
                    borderTopLeftRadius: "0px",
                    borderTopRightRadius: "0px",
                },
            },
        }),
        [baseTableStyles]
    );

    const columns = useMemo(
        () =>
            getReportTableColumns({
                isMobile,
                paginationContext: { currentPage, rowsPerPage },
                totalSum: insights.total,
            }),
        [isMobile, currentPage, rowsPerPage, insights.total]
    );

    const categoryOptions = useMemo(
        () => [
            { value: "all", label: "All Categories" },
            ...ledgerlist.map((val) => ({
                value: val.ledger,
                label: val.ledger,
            })),
        ],
        [ledgerlist]
    );

    return (
        <div className="min-h-screen bg-[#f8fafc] dark:bg-[#0b1120] p-3 sm:p-5 space-y-4 font-sans text-slate-800 dark:text-slate-100 animate-in fade-in duration-150">
            {/* ---------------- PRINT-ONLY STATEMENT HEADER ---------------- */}
            <div className="hidden print:block pb-3 mb-3 border-b-2 border-slate-900">
                <div className="flex items-start justify-between">
                    <div>
                        <h1 className="text-xl font-bold text-slate-900">Expense Report</h1>
                        <p className="text-xs text-slate-600 mt-0.5">
                            {user?.name || "Account"} · {dayjs(appliedInputs.from).format("DD MMM YYYY")} –{" "}
                            {dayjs(appliedInputs.to).format("DD MMM YYYY")} ·{" "}
                            <span className="capitalize">
                                {appliedInputs.ledger === "all" ? "All Categories" : appliedInputs.ledger}
                            </span>
                        </p>
                    </div>
                    <div className="text-right font-mono">
                        <div className="text-lg font-bold text-slate-900">₹{fmtINR(insights.total)}</div>
                        <div className="text-xs text-slate-600">{insights.count} entries</div>
                    </div>
                </div>
            </div>

            {/* ---------------- PAGE HEADER ---------------- */}
            <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                        Expense Report
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {dayjs(appliedInputs.from).format("DD MMM YYYY")} – {dayjs(appliedInputs.to).format("DD MMM YYYY")}
                        <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                        <span className="capitalize">
                            {appliedInputs.ledger === "all" ? "All categories" : appliedInputs.ledger}
                        </span>
                    </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={handleExportCSV}
                        disabled={filteredData.length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-(--accent) hover:opacity-90 active:scale-[0.98] text-white rounded-md text-xs font-medium transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent-ring) disabled:opacity-50 disabled:pointer-events-none"
                    >
                        <Download size={13} />
                        <span>Export CSV</span>
                    </button>

                    <button
                        type="button"
                        onClick={handlePrint}
                        disabled={filteredData.length === 0}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] text-slate-700 dark:text-slate-200 rounded-md text-xs font-medium transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent-ring) disabled:opacity-50 disabled:pointer-events-none"
                    >
                        <Printer size={13} />
                        <span>Print</span>
                    </button>
                </div>
            </header>

            {/* ---------------- UNIFIED KPI SUMMARY STRIP ---------------- */}
            <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/70 dark:divide-slate-800 overflow-hidden print:hidden">
                <div className="px-4 py-3">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Total Spend
                    </p>
                    {loading ? (
                        <div className="h-7 w-24 mt-1 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                    ) : (
                        <p className="text-xl font-semibold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-100 mt-1">
                            ₹{fmtINR(insights.total)}
                        </p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {insights.count} {insights.count === 1 ? "record" : "records"}
                    </p>
                </div>

                <div className="px-4 py-3 border-l border-slate-200/70 dark:border-slate-800 lg:border-l-0">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Daily Average
                    </p>
                    {loading ? (
                        <div className="h-7 w-20 mt-1 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                    ) : (
                        <p className="text-xl font-semibold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-100 mt-1">
                            ₹{fmtINR(insights.dailyAvg)}
                        </p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        Across {insights.daySpan} {insights.daySpan === 1 ? "day" : "days"}
                    </p>
                </div>

                <div className="px-4 py-3">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Highest Entry
                    </p>
                    {loading ? (
                        <div className="h-7 w-20 mt-1 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                    ) : (
                        <p className="text-xl font-semibold font-mono tabular-nums tracking-tight text-slate-900 dark:text-slate-100 mt-1">
                            ₹{fmtINR(insights.maxItem?.amt || 0)}
                        </p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 capitalize truncate">
                        {insights.maxItem ? insights.maxItem.ledger : "No entries"}
                    </p>
                </div>

                <div className="px-4 py-3 border-l border-slate-200/70 dark:border-slate-800 lg:border-l-0">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                        Top Category
                    </p>
                    {loading ? (
                        <div className="h-7 w-24 mt-1 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
                    ) : (
                        <p className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-1 capitalize truncate">
                            {insights.breakdown[0]?.name || "—"}
                        </p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                        {insights.breakdown[0]
                            ? `₹${fmtINR(insights.breakdown[0].amount)} (${Math.round(insights.breakdown[0].pct)}%)`
                            : "—"}
                    </p>
                </div>
            </div>

            {/* ---------------- COMPACT FILTER PANEL ---------------- */}
            <div className="relative z-30 overflow-visible bg-white dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-800 p-3.5 sm:p-4 space-y-3 print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800/80">
                    <div className="neu-segmented-track inline-flex flex-wrap items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
                        {PRESETS.map((preset) => {
                            const isActive = activePreset === preset.id;
                            return (
                                <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => setPresetRange(preset.id)}
                                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                        isActive
                                            ? "neu-segmented-active bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs"
                                            : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                                    }`}
                                >
                                    {preset.label}
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={clearSearch}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                        <RotateCcw size={12} />
                        Reset
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                    <DatePicker
                        label="Start Date"
                        name="from"
                        value={inputs.from}
                        onChange={handleDateChange}
                        placeholder="Select start date"
                    />
                    <DatePicker
                        label="End Date"
                        name="to"
                        value={inputs.to}
                        onChange={handleDateChange}
                        placeholder="Select end date"
                    />
                    <SelectInput
                        label="Category"
                        name="ledger"
                        value={inputs.ledger}
                        onChange={handleSelectChange}
                        options={categoryOptions}
                        placeholder="Select category"
                    />
                    <div className="w-full">
                        <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                            Search Entries
                        </label>
                        <div className="relative">
                            <Search
                                size={14}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                            />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Narration, ledger, amount..."
                                className="w-full h-[42px] pl-9 pr-8 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/80 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-(--accent-ring) focus:border-(--accent-border) transition"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery("")}
                                    aria-label="Clear search"
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* ---------------- COMPACT CATEGORY BREAKDOWN (ALL CATEGORIES ONLY) ---------------- */}
            {appliedInputs.ledger === "all" && !loading && insights.breakdown.length > 1 && (
                <div className="bg-white dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-800 px-4 py-3 print:hidden">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Category Share
                        </span>
                        <span className="text-[11px] text-slate-400">Click a category to filter</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {insights.breakdown.slice(0, 8).map((cat) => (
                            <button
                                key={cat.name}
                                type="button"
                                onClick={() => {
                                    const match = ledgerlist.find(
                                        (l) => l.ledger?.toLowerCase() === cat.name
                                    );
                                    if (match) {
                                        const updated = { ...inputs, ledger: match.ledger };
                                        setInputs(updated);
                                        setAppliedInputs(updated);
                                    }
                                }}
                                className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border border-slate-200/80 dark:border-slate-700/80 hover:border-(--accent-border) hover:bg-(--accent-soft) text-[11px] transition-colors cursor-pointer"
                            >
                                <span className="capitalize font-medium text-slate-700 dark:text-slate-200">
                                    {cat.name}
                                </span>
                                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                    ₹{fmtINR(cat.amount)}
                                </span>
                                <span className="font-mono tabular-nums text-[10px] text-(--accent-text)">
                                    {Math.round(cat.pct)}%
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* ---------------- DATA TABLE CONTAINER ---------------- */}
            <div className="neu-table-card bg-white dark:bg-slate-900 rounded-lg border border-slate-200/80 dark:border-slate-800 overflow-hidden">
                <DataTable
                    embedded
                    columns={columns}
                    data={filteredData}
                    highlightOnHover
                    pagination
                    paginationDefaultPage={currentPage}
                    onChangePage={(page) => setCurrentPage(page)}
                    onChangeRowsPerPage={(num) => {
                        setRowsPerPage(num);
                        setCurrentPage(1);
                    }}
                    customStyles={customTableStyles}
                    progressPending={loading}
                    progressComponent={<TableSkeleton />}
                    noDataComponent={
                        <div className="py-14 px-4 text-center space-y-2">
                            <FileSpreadsheet
                                size={28}
                                className="mx-auto text-slate-300 dark:text-slate-600"
                            />
                            <p className="font-medium text-sm text-slate-700 dark:text-slate-200">
                                No records for this period
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                                Try expanding your date range, clearing your search query, or switching to All Categories.
                            </p>
                            <button
                                type="button"
                                onClick={clearSearch}
                                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                                <RotateCcw size={12} />
                                Reset filters
                            </button>
                        </div>
                    }
                />
            </div>
        </div>
    );
};

export default Report;
