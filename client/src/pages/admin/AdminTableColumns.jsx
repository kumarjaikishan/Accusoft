import React from "react";
import dayjs from "dayjs";
import { 
  Pencil, 
  Trash2, 
  User, 
  BadgeCheck, 
  CircleAlert,
  Lock
} from "lucide-react";

const getDesktopColumns = ({ setForm, setModal, deleteUser, toggleVaultAccess, vaultBusyId }) => [
  { 
    name: "#", 
    selector: (_, i) => i + 1, 
    width: "60px",
    cell: (_, i) => <span className="text-xs font-semibold text-slate-400">{i + 1}</span>
  },
  {
    name: "User",
    selector: (row) => row.name,
    cell: (row) => (
      <div className="flex items-center gap-3 py-1">
        <div className="w-[34px] h-[34px] rounded-full overflow-hidden shrink-0 ring-2 ring-slate-100 dark:ring-slate-800 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
          {row?.imgsrc ? (
            <img src={row.imgsrc} alt={row?.name || "User Avatar"} className="w-full h-full object-cover" />
          ) : (
            <User className="w-4 h-4 text-slate-500" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
              {row?.name || "Unnamed"}
            </p>
            {row?.isadmin && (
              <span className="px-1.5 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300 text-[10px] font-bold border border-purple-200/50 dark:border-purple-800/50">
                Admin
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
            {row?.email}
          </p>
        </div>
      </div>
    ),
    grow: 2,
  },
  { 
    name: "Phone", 
    selector: (row) => row.phone || "-", 
    width: "120px",
    cell: (row) => <span className="text-xs font-medium text-slate-600 dark:text-slate-300 font-mono">{row.phone || "-"}</span>
  },
  {
    name: "Records",
    selector: (row) => row.totalExpenses,
    sortable: true,
    width: "95px",
    cell: (row) => (
      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold font-mono">
        {row.totalExpenses || 0}
      </span>
    ),
    footer: ({ data }) => {
      const total = (data || []).reduce((sum, u) => sum + (u.totalExpenses || 0), 0);
      return (
        <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 text-xs font-black font-mono border border-emerald-200/50 dark:border-emerald-800/50">
          {total.toLocaleString()}
        </span>
      );
    },
  },
  {
    name: "Last Active",
    selector: (row) => row.lastActivity,
    sortable: true,
    width: "150px",
    cell: (row) => (
      <span className="text-[11.5px] text-slate-500 dark:text-slate-400 font-medium">
        {row.lastActivity ? dayjs(row.lastActivity).format("DD MMM YY, hh:mm A") : "Never"}
      </span>
    ),
  },
  {
    name: "Verified",
    selector: (row) => row.isverified,
    sortable: true,
    width: "105px",
    cell: (row) => (
      <div className="flex items-center">
        {row.isverified ? (
          <span
            title="Email Verified"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/50 shadow-sm"
          >
            <BadgeCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Verified
          </span>
        ) : (
          <span
            title="Unverified Email"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 border border-rose-200/50 dark:border-rose-800/50 shadow-sm"
          >
            <CircleAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            Pending
          </span>
        )}
      </div>
    ),
  },
  {
    name: "Vault",
    selector: (row) => Boolean(row.isadmin || row.vaultEnabled),
    sortable: true,
    width: "115px",
    cell: (row) => {
      if (row.isadmin) {
        return (
          <span
            title="Enabled by default for Admin accounts"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/50"
          >
            <Lock className="w-3 h-3" />
            Always On
          </span>
        );
      }
      const isEnabled = row.vaultEnabled === true;
      const isBusy = vaultBusyId === row._id;
      return (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => toggleVaultAccess(row)}
          title={isEnabled ? "Click to disable Vault access" : "Click to enable Vault access"}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent-ring) ${
            isBusy ? "opacity-50 pointer-events-none cursor-not-allowed" : "cursor-pointer"
          } ${
            isEnabled
              ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
          }`}
        >
          <Lock className="w-3 h-3" />
          {isEnabled ? "Allowed" : "Off"}
        </button>
      );
    },
  },
  {
    name: "Actions",
    width: "90px",
    cell: (row) => (
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => {
            setForm(row);
            setModal(true);
          }}
          title="Edit User"
          className="p-1.5 rounded-lg bg-(--accent-soft) text-(--accent-text) hover:bg-(--accent) hover:text-white transition-all cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => deleteUser(row._id)}
          title="Delete User"
          className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white transition-all cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    ),
  },
];

const getMobileColumns = ({ setForm, setModal, deleteUser, toggleVaultAccess, vaultBusyId }) => [
  {
    name: "User",
    selector: (row) => row.name,
    cell: (row) => (
      <div className="flex items-center gap-2 py-1">
        <div className="w-7 h-7 rounded-full overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
          {row?.imgsrc ? (
            <img src={row.imgsrc} alt={row?.name || "User Avatar"} className="w-full h-full object-cover" />
          ) : (
            <User className="w-3.5 h-3.5 text-slate-500" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
              {row?.name || "User"}
            </p>
            {row?.isverified ? (
              <BadgeCheck className="w-3 h-3 text-emerald-500 shrink-0" />
            ) : (
              <CircleAlert className="w-3 h-3 text-rose-500 shrink-0" />
            )}
          </div>
          <p className="text-[9.5px] text-slate-400 truncate">
            {row?.phone || row?.email}
          </p>
        </div>
      </div>
    ),
    grow: 2,
  },
  {
    name: "Active",
    selector: (row) => row.lastActivity,
    sortable: true,
    width: "82px",
    cell: (row) => (
      <span className="text-[9.5px] font-medium text-slate-600 dark:text-slate-400 leading-tight">
        {row.lastActivity ? dayjs(row.lastActivity).format("DD MMM, hh:mm A") : "Never"}
      </span>
    ),
  },
  {
    name: "Rec",
    selector: (row) => row.totalExpenses,
    width: "42px",
    cell: (row) => (
      <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 font-mono">
        {row.totalExpenses || 0}
      </span>
    ),
    footer: ({ data }) => {
      const total = (data || []).reduce((sum, u) => sum + (u.totalExpenses || 0), 0);
      return (
        <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 font-mono">
          {total.toLocaleString()}
        </span>
      );
    },
  },
  {
    name: "Act",
    width: "82px",
    cell: (row) => (
      <div className="flex items-center gap-1">
        {!row.isadmin && (
          <button
            type="button"
            disabled={vaultBusyId === row._id}
            onClick={() => toggleVaultAccess(row)}
            title={row.vaultEnabled ? "Disable Vault" : "Enable Vault"}
            className={`p-1 rounded-md border transition-colors ${
              vaultBusyId === row._id ? "opacity-50 pointer-events-none" : "cursor-pointer"
            } ${
              row.vaultEnabled
                ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-800/60"
                : "bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700"
            }`}
          >
            <Lock className="w-3 h-3" />
          </button>
        )}
        <button
          onClick={() => {
            setForm(row);
            setModal(true);
          }}
          className="p-1 rounded-lg bg-(--accent-soft) text-(--accent-text)"
        >
          <Pencil className="w-3 h-3" />
        </button>
        <button
          onClick={() => deleteUser(row._id)}
          className="p-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    ),
  },
];

export const getAdminTableColumns = ({ isMobile, setForm, setModal, deleteUser, toggleVaultAccess, vaultBusyId }) =>
  isMobile
    ? getMobileColumns({ setForm, setModal, deleteUser, toggleVaultAccess, vaultBusyId })
    : getDesktopColumns({ setForm, setModal, deleteUser, toggleVaultAccess, vaultBusyId });
