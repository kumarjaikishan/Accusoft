import React from 'react';
import dayjs from 'dayjs';
import { Pencil, Trash2 } from 'lucide-react';

const HighlightText = ({ text, query }) => {
  const str = text == null ? '' : String(text);
  const q = typeof query === 'string' ? query.trim() : '';
  if (!q || !str) return str;

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = str.split(regex);

  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="bg-amber-200/65 dark:bg-amber-400/25 text-inherit"
      >
        {part}
      </mark>
    ) : (
      part
    )
  );
};

const getDesktopColumns = ({ setDataForEdit, deleteExpense, paginationContext, searchQuery }) => [
  {
    name: 'S.No',
    cell: (row, index) => (paginationContext.currentPage - 1) * paginationContext.rowsPerPage + index + 1,
    width: '70px',
  },
  {
    name: 'Ledger',
    selector: (row) => row.ledger?.ledger,
    sortable: true,
    width: '140px',
    cell: (row) => (
      <span className="capitalize text-content font-medium">
        <HighlightText text={row.ledger?.ledger} query={searchQuery} />
      </span>
    ),
    footer: () => <span className="uppercase text-[11px] font-black tracking-wider text-slate-500 dark:text-slate-400">Total:</span>,
  },
  {
    name: 'Amt',
    selector: (row) => row.amount,
    sortable: true,
    width: '100px',
    cell: (row) => <span className="font-mono font-semibold text-content">₹{row.amount}</span>,
    footer: ({ displayData }) => {
      const total = displayData.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
      return <span className="font-mono font-bold text-blue-600 dark:text-blue-400 text-xs">₹{total.toLocaleString()}</span>;
    },
  },
  {
    name: 'Narration',
    selector: (row) => row.narration,
    cell: (row) => <HighlightText text={row.narration} query={searchQuery} />,
    wrap: true,
  },
  {
    name: 'Date',
    selector: (row) => dayjs(row.date).format('DD MMM, YYYY'),
    width: '120px',
  },
  {
    name: 'Action',
    cell: (row) => (
      <div className="flex items-center gap-1">
        <button
          type="button"
          title="Edit"
          onClick={() => setDataForEdit(row)}
          className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:bg-sky-500/12 hover:text-sky-600 dark:hover:bg-sky-400/12 dark:hover:text-sky-300 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50 transition-colors duration-150 cursor-pointer"
        >
          <Pencil size={14} />
        </button>
        <button
          type="button"
          title="Delete"
          onClick={() => deleteExpense(row._id)}
          className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:bg-rose-500/12 hover:text-rose-600 dark:hover:bg-rose-400/12 dark:hover:text-rose-400 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50 transition-colors duration-150 cursor-pointer"
        >
          <Trash2 size={14} />
        </button>
      </div>
    ),
    ignoreRowClick: true,
    width: '80px',
  },
];

const getMobileColumns = ({ setDataForEdit, deleteExpense, paginationContext, searchQuery }) => [

  {
    name: 'Ledger',
    selector: (row) => row.ledger?.ledger,
    sortable: true,
    width: '95px',
    cell: (row) => (
      <span className="capitalize text-content font-medium text-xs">
        <HighlightText text={row.ledger?.ledger} query={searchQuery} />
      </span>
    ),
    footer: () => <span className="uppercase text-[10px] font-black tracking-wider text-slate-500 dark:text-slate-400">Total:</span>,
  },
  {
    name: '₹',
    selector: (row) => row.amount,
    sortable: true,
    width: '60px',
    cell: (row) => <span className="font-mono font-semibold text-content text-xs"> {row.amount}</span>,
    footer: ({ displayData }) => {
      const total = displayData.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
      return <span className="font-mono font-bold text-blue-600 dark:text-blue-400 text-[11px]">₹{total.toLocaleString()}</span>;
    },
  },
  {
    name: 'Narration',
    selector: (row) => row.narration,
    cell: (row) => (
      <span className="text-[11px]">
        <HighlightText text={row.narration} query={searchQuery} />
      </span>
    ),
    width: '250px',
    wrap: true,
  },
  {
    name: 'Date',
    selector: (row) => dayjs(row.date).format('DD MMM, YYYY'),
    width: '90px',
    cell: (row) => <span className="text-[10px]">{dayjs(row.date).format('DD MMM, YYYY')}</span>,
  },
  {
    name: 'Action',
    width: '70px',
    cell: (row) => (
      <div className="flex items-center gap-1">
        <button
          type="button"
          title="Edit"
          onClick={() => setDataForEdit(row)}
          className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:bg-sky-500/12 hover:text-sky-600 dark:hover:bg-sky-400/12 dark:hover:text-sky-300 active:scale-[0.95] transition-colors duration-150 cursor-pointer"
        >
          <Pencil size={13} />
        </button>
        <button
          type="button"
          title="Delete"
          onClick={() => deleteExpense(row._id)}
          className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:bg-rose-500/12 hover:text-rose-600 dark:hover:bg-rose-400/12 dark:hover:text-rose-400 active:scale-[0.95] transition-colors duration-150 cursor-pointer"
        >
          <Trash2 size={13} />
        </button>
      </div>
    ),
    ignoreRowClick: true,
  },
];

export const getExpenseTableColumns = ({ isMobile, setDataForEdit, deleteExpense, paginationContext, searchQuery }) =>
  isMobile
    ? getMobileColumns({ setDataForEdit, deleteExpense, paginationContext, searchQuery })
    : getDesktopColumns({ setDataForEdit, deleteExpense, paginationContext, searchQuery });
