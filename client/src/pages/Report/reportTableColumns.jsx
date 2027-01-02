import React from "react";
import dayjs from "dayjs";

const formatCurrency = (val) =>
  `₹${(parseFloat(val) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const formatDate = (date) => (date ? dayjs(date).format("DD MMM YYYY") : "—");

const dateSortValue = (row) => {
  const t = dayjs(row.date).valueOf();
  return Number.isFinite(t) ? t : 0;
};

const getDesktopColumns = ({ paginationContext, totalSum }) => [
  {
    name: "#",
    cell: (_, i) => (
      <span className="text-slate-400 font-mono tabular-nums text-[11px]">
        {(paginationContext.currentPage - 1) * paginationContext.rowsPerPage + i + 1}
      </span>
    ),
    width: "56px",
  },
  {
    name: "Ledger",
    selector: (row) => row.ledger?.ledger || "",
    sortable: true,
    width: "160px",
    cell: (row) => (
      <span className="capitalize text-slate-800 dark:text-slate-200 font-medium truncate">
        {row.ledger?.ledger || "—"}
      </span>
    ),
    footer: () => (
      <span className="uppercase text-[10px] font-semibold tracking-wider text-slate-500 dark:text-slate-400">
        Page / Total
      </span>
    ),
  },
  {
    name: "Amount",
    selector: (row) => Number(row.amount || 0),
    sortable: true,
    right: true,
    width: "120px",
    cell: (row) => (
      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {formatCurrency(row.amount)}
      </span>
    ),
    footer: ({ displayData }) => {
      const pageTotal = displayData.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
      return (
        <div className="text-right font-mono tabular-nums leading-tight">
          <div className="text-xs font-semibold text-(--accent-text)">{formatCurrency(pageTotal)}</div>
          {totalSum !== pageTotal && (
            <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
              All: {formatCurrency(totalSum)}
            </div>
          )}
        </div>
      );
    },
  },
  {
    name: "Narration",
    selector: (row) => row.narration || "",
    grow: 2,
    wrap: true,
    cell: (row) => (
      <span className="text-slate-600 dark:text-slate-300 leading-relaxed">
        {row.narration || "—"}
      </span>
    ),
  },
  {
    name: "Date",
    selector: dateSortValue,
    sortable: true,
    right: true,
    width: "126px",
    cell: (row) => (
      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
        {formatDate(row.date)}
      </span>
    ),
  },
];

const getMobileColumns = ({ paginationContext, totalSum }) => [
  {
    name: "#",
    cell: (_, i) => (
      <span className="text-[11px] font-mono tabular-nums text-slate-400">
        {(paginationContext.currentPage - 1) * paginationContext.rowsPerPage + i + 1}
      </span>
    ),
    width: "46px",
  },
  {
    name: "Ledger",
    selector: (row) => row.ledger?.ledger || "",
    sortable: true,
    width: "100px",
    cell: (row) => (
      <span className="capitalize text-[11px] font-medium text-slate-800 dark:text-slate-200 truncate">
        {row.ledger?.ledger || "—"}
      </span>
    ),
    footer: () => (
      <span className="uppercase text-[10px] font-semibold tracking-wider text-slate-500 dark:text-slate-400">
        Total
      </span>
    ),
  },
  {
    name: "Amount",
    selector: (row) => Number(row.amount || 0),
    sortable: true,
    right: true,
    width: "82px",
    cell: (row) => (
      <span className="text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {formatCurrency(row.amount)}
      </span>
    ),
    footer: ({ displayData }) => {
      const pageTotal = displayData.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
      return (
        <div className="text-right font-mono tabular-nums leading-tight">
          <div className="text-[11px] font-semibold text-(--accent-text)">{formatCurrency(pageTotal)}</div>
          {totalSum !== pageTotal && (
            <div className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400">
              All: {formatCurrency(totalSum)}
            </div>
          )}
        </div>
      );
    },
  },
  {
    name: "Narration",
    selector: (row) => row.narration || "—",
    cell: (row) => (
      <div className="min-w-[200px] text-[11px] text-slate-600 dark:text-slate-300">
        {row.narration || "—"}
      </div>
    ),
  },
  {
    name: "Date",
    selector: dateSortValue,
    sortable: true,
    right: true,
    width: "92px",
    cell: (row) => (
      <span className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
        {row.date ? dayjs(row.date).format("DD MMM YY") : "—"}
      </span>
    ),
  },
];

export const getReportTableColumns = ({ isMobile, paginationContext, totalSum = 0 }) =>
  isMobile
    ? getMobileColumns({ paginationContext, totalSum })
    : getDesktopColumns({ paginationContext, totalSum });
