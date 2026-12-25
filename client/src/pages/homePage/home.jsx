import React, { useState, useEffect, useMemo, lazy, Suspense } from "react";
import {
  IndianRupee,
  ShoppingBag,
  Wallet,
  Scale,
  Clock,
  BarChart3,
  LineChart as LineChartIcon,
} from "lucide-react";

import { useSelector, useDispatch } from "react-redux";
import { header, setloader } from "../../store/login";
import { useApi } from "../../utils/useApi";
import { useChartPreferences } from "./hooks/useChartPreferences";

import dayjs from "dayjs";
import isBetween from "dayjs/plugin/isBetween";

dayjs.extend(isBetween);

// 🚀 LAZY LOAD HEAVY CHART ENGINE (~191 kB)
const ExpenseTrendChart = lazy(() => import("./ExpenseTrendChart"));

const Home = () => {
  const dispatch = useDispatch();
  const { request, loading: apiLoading } = useApi();

  const mode = useSelector((state) => state.theme?.mode || "light");

  const [sums, setSums] = useState({});
  const [monthlyData, setMonthlyData] = useState([]);
  const [recent, setRecent] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [isMobileView, setIsMobileView] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false
  );

  const { monthsToShow, setMonthsToShow, chartType, setChartType, amountFormat, setAmountFormat, amountPosition, setAmountPosition } = useChartPreferences();

  useEffect(() => {
    dispatch(header("Dashboard"));
  }, [dispatch]);

  useEffect(() => {
    dispatch(setloader(apiLoading));
  }, [apiLoading, dispatch]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await request({ url: "homesummary", method: "GET" });
        if (cancelled) return;
        setSums(res?.sums || {});
        setMonthlyData(res?.monthlyData || []);
        setRecent(res?.recent || []);
      } catch (error) {
        // Handled by useApi
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const isMob = window.innerWidth < 768;
      setIsMobileView(isMob);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const fmt = (n) =>
    typeof n === "number"
      ? n.toLocaleString("en-IN", { maximumFractionDigits: 2 })
      : n || 0;

  // Match exact backend homeSummary ranges: Today = today; Last Week = yesterday-6d through yesterday
  const todayDay = dayjs();
  const weekEnd = todayDay.subtract(1, "day");
  const weekStart = weekEnd.subtract(6, "day");
  const todayDateLabel = todayDay.format("DD MMM, YYYY");
  const weekRangeLabel =
    weekStart.year() === weekEnd.year()
      ? `${weekStart.format("DD MMM")} – ${weekEnd.format("DD MMM, YYYY")}`
      : `${weekStart.format("DD MMM, YYYY")} – ${weekEnd.format("DD MMM, YYYY")}`;

  return (
    <div
      className="min-h-screen bg-transparent p-2.5 sm:p-4 lg:p-6"
    >
      {/* 1-per-row on small mobile, 2 on tablet, 4 on desktop */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-4 sm:mb-6">
        {[
          {
            amt: sums.todaysum,
            label: "Today",
            subtitle: todayDateLabel,
            icon: <IndianRupee className="w-4 h-4 sm:w-5 sm:h-5" />,
            iconBg: "from-indigo-500 to-purple-500",
            border: 'border-indigo-400'
          },
          {
            amt: sums.weeksum,
            label: "Last Week",
            subtitle: weekRangeLabel,
            icon: <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />,
            iconBg: "from-yellow-400 to-orange-500",
            border: 'border-yellow-400'
          },
          {
            amt: sums.monthsum,
            label: "Last Month",
            avg: sums.dailyAvg,
            avgLabel: "Daily Avg",
            icon: <Wallet className="w-4 h-4 sm:w-5 sm:h-5" />,
            iconBg: "from-cyan-500 to-blue-500",
            border: 'border-cyan-400',
          },
          {
            amt: sums.yearsum,
            label: "Last Year",
            avg: sums.monthlyAvg,
            avgLabel: "Monthly Avg",
            icon: <Scale className="w-4 h-4 sm:w-5 sm:h-5" />,
            iconBg: "from-emerald-500 to-green-600",
            border: 'border-emerald-400'
          },
        ].map((item, i) => (
          <div
            key={i}
            style={{ animationDelay: `${i * 100}ms` }}
            className={`bg-white dark:bg-slate-900 rounded-2xl border-l-4 ${item.border} px-3 py-2 sm:p-4 shadow-sm dark:shadow-none dark:border-white/5 hover:shadow-lg hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between animate-fade-in-up`}
          >
            {/* Top Section */}
            <div className="flex justify-between items-center sm:items-start">
              <div className="min-w-0 pr-1">
                <p className="text-[10px] sm:text-xs font-semibold text-slate-400 dark:text-slate-400 uppercase tracking-wider truncate">{item.label}</p>
                {isLoading ? (
                  <div className="h-5 sm:h-7 w-24 sm:w-28 mt-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
                ) : (
                  <h2 className="text-base sm:text-2xl font-bold text-slate-700 dark:text-slate-200 mt-0.5 truncate tracking-tight">
                    ₹ {fmt(item.amt)}
                  </h2>
                )}
              </div>

              <div
                className={`text-white p-1.5 sm:p-2.5 rounded-xl bg-linear-to-br ${item.iconBg} shadow-sm shrink-0`}
              >
                {item.icon}
              </div>
            </div>

            {/* Bottom Footer Section */}
            <div className="mt-1.5 sm:mt-3 pt-1 sm:pt-2 border-t border-slate-100 dark:border-slate-800/80">
              {item.avg !== undefined || item.avgLabel ? (
                <div className="flex items-center justify-between text-[10px] sm:text-[11px]">
                  <span className="text-slate-400 dark:text-slate-500 font-medium truncate">{item.avgLabel}:</span>
                  {isLoading ? (
                    <span className="inline-block h-3 w-14 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  ) : (
                    <span className="font-extrabold text-indigo-600 dark:text-indigo-400 font-mono">
                      ₹ {fmt(item.avg)}
                    </span>
                  )}
                </div>
              ) : (
                <div className="text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-500 truncate font-medium">
                  {item.subtitle}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* CHART + RECENT SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* RESPONSIVE CHART CARD */}
        <div className="bg-white dark:bg-slate-900 shadow-sm dark:shadow-none border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3 sm:p-4 lg:col-span-2 flex flex-col justify-between animate-fade-in-up delay-200">
          {/* Header & Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800/80">
            <div>
              <h3 className="font-bold text-sm sm:text-base text-slate-800 dark:text-slate-100">
                Monthly Expense Trend
              </h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                Spending overview & pattern
              </p>
            </div>

            {/* Responsive Controls */}
            <div className="flex items-center gap-1.5">
              {/* Month Presets */}
              <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800/90 p-0.5 rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-xs">
                {[
                  { value: 3, label: "3M" },
                  { value: 6, label: "6M" },
                  { value: 12, label: "12M" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMonthsToShow(opt.value)}
                    className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg font-semibold transition cursor-pointer text-[10px] sm:text-xs ${
                      monthsToShow === opt.value
                        ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Chart Type Toggle */}
              <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800/90 p-0.5 rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-xs">
                <button
                  type="button"
                  onClick={() => setChartType("bar")}
                  className={`p-1 sm:px-2 sm:py-1 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1 text-[10px] sm:text-xs ${
                    chartType === "bar"
                      ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
                  }`}
                  title="Bar Chart"
                >
                  <BarChart3 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Bar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartType("line")}
                  className={`p-1 sm:px-2 sm:py-1 rounded-lg font-semibold transition cursor-pointer flex items-center gap-1 text-[10px] sm:text-xs ${
                    chartType === "line"
                      ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
                  }`}
                  title="Line Chart"
                >
                  <LineChartIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Line</span>
                </button>
              </div>

              {/* Amount Position Toggle (Top vs Inside) - Bar chart only */}
              {chartType === "bar" && (
                <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800/90 p-0.5 rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-xs">
                  <button
                    type="button"
                    onClick={() => setAmountPosition("top")}
                    className={`px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-lg font-semibold transition cursor-pointer text-[10px] sm:text-xs ${
                      amountPosition === "top"
                        ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
                    }`}
                    title="Display amount on top of bar"
                  >
                    Top
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmountPosition("inside")}
                    className={`px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-lg font-semibold transition cursor-pointer text-[10px] sm:text-xs ${
                      amountPosition === "inside"
                        ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
                    }`}
                    title="Display amount inside bar"
                  >
                    Inside
                  </button>
                </div>
              )}

              {/* Amount Format Toggle (Short vs Full) */}
              <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800/90 p-0.5 rounded-xl border border-slate-200/60 dark:border-slate-700/60 text-xs">
                <button
                  type="button"
                  onClick={() => setAmountFormat("compact")}
                  className={`px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-lg font-semibold transition cursor-pointer text-[10px] sm:text-xs ${
                    amountFormat === "compact"
                      ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
                  }`}
                  title="Short format (e.g. ₹54k, ₹2.0L)"
                >
                  Short
                </button>
                <button
                  type="button"
                  onClick={() => setAmountFormat("full")}
                  className={`px-1.5 py-0.5 sm:px-2.5 sm:py-1 rounded-lg font-semibold transition cursor-pointer text-[10px] sm:text-xs ${
                    amountFormat === "full"
                      ? "bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-sm"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-700"
                  }`}
                  title="Full format (e.g. ₹11,580)"
                >
                  Full
                </button>
              </div>
            </div>
          </div>

          {/* Chart Responsive Canvas Container */}
          {isLoading ? (
            <div
              aria-label="Loading chart"
              className="h-52.5 sm:h-67.5 lg:h-75 w-full pt-8 pb-6 px-3 sm:px-6 flex items-end justify-between gap-2 sm:gap-3 animate-pulse"
            >
              {[38, 56, 48, 62, 44, 78, 52, 66, 40, 88, 58, 72].map((pct, idx) => (
                <div key={idx} className="flex-1 flex flex-col items-center justify-end gap-2 h-full">
                  <div
                    className="w-full max-w-8 rounded-t-md bg-slate-200 dark:bg-slate-800"
                    style={{ height: `${pct}%` }}
                  />
                  <div className="h-2.5 w-7 sm:w-9 rounded bg-slate-200/80 dark:bg-slate-800/80" />
                </div>
              ))}
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="h-52.5 sm:h-67.5 lg:h-75 w-full flex items-center justify-center bg-slate-50/50 dark:bg-slate-800/30 rounded-xl animate-pulse">
                  <span className="text-xs font-semibold text-slate-400">Loading chart...</span>
                </div>
              }
            >
              <ExpenseTrendChart
                filteredMonths={monthlyData.slice(-monthsToShow)}
                chartType={chartType}
                mode={mode}
                isMobileView={isMobileView}
                amountFormat={amountFormat}
                amountPosition={amountPosition}
              />
            </Suspense>
          )}
        </div>

        {/* RECENT SPEND FEED */}
        <div className="bg-white dark:bg-slate-900 shadow-sm dark:shadow-none border border-slate-200/80 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 overflow-hidden animate-fade-in-up delay-300">
          <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100 dark:border-slate-800/80">
            <div className="p-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <Clock className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-sm sm:text-base text-slate-800 dark:text-slate-100">
              Recent Spend
            </h3>
          </div>

          {isLoading ? (
            <div className="space-y-2 animate-pulse" aria-label="Loading recent transactions">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex justify-between items-start gap-3 p-2 sm:p-2.5 rounded-xl"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-4/5 rounded bg-slate-200/70 dark:bg-slate-800/70" />
                  </div>
                  <div className="h-4 w-14 rounded bg-slate-200 dark:bg-slate-800 shrink-0 mt-0.5" />
                </div>
              ))}
            </div>
          ) : recent.length > 0 ? (
            <div className="space-y-1.5">
              {recent.map((item, index) => (
                <div
                  key={index}
                  style={{ animationDelay: `${(index + 1) * 70}ms` }}
                  className="flex justify-between items-start gap-2 p-2 sm:p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/80 transition duration-200 hover:translate-x-0.5 animate-fade-in-up"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-200 flex flex-wrap items-center gap-1">
                      <span className="text-slate-500 dark:text-slate-400">{dayjs(item.date).format('DD/MM/YY')}</span>
                      <span className="text-slate-300 dark:text-slate-600">•</span>
                      <span className="capitalize font-bold text-slate-800 dark:text-slate-100">{item?.ledger?.ledger}</span>
                    </p>

                    <p className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.narration || "No narration"}
                    </p>
                  </div>

                  <div className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 font-mono shrink-0">
                    ₹ {fmt(item.amount)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-10 text-slate-400 dark:text-slate-500 animate-fade-in">
              <div className="flex items-center justify-center w-10 h-10 mb-2 rounded-full bg-indigo-50 dark:bg-indigo-950/40">
                <Clock className="w-5 h-5 text-indigo-500" />
              </div>
              <p className="text-xs font-semibold">
                No recent transactions
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Home;
