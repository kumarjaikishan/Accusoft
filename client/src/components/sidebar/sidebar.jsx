import React, { useState, useEffect } from "react";
import {
    ChevronDown,
    LayoutDashboard,
    LogOut,
    User,
    Landmark,
    BarChart,
    Hourglass,
    Server,
    Book,
    Activity,
    MessageSquare,
    Shield,
    Radio,
    Lock,
    Zap,
    Wrench,
    BookOpen,
    CheckSquare
} from 'lucide-react';

import { Link, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { confirmDialog } from "../../utils/confirm";
import { toast } from "../../utils/toast";
import { header, setnarrow } from "../../store/login";

const Sidebar = () => {
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const location = useLocation();

    const handleNavClick = (title) => {
        if (title) dispatch(header(title));
        if (window.innerWidth < 1024) {
            dispatch(setnarrow(true));
        }
    };

    const log = useSelector((state) => state.login);
    const user = useSelector((state) => state.userexplist?.user);
    const { mode, mainColor } = useSelector((state) => state.theme);

    const isUtilActive = location.pathname.startsWith("/util") || location.pathname === "/vault";
    const isAdminActive = location.pathname.startsWith("/admin") && !location.pathname.startsWith("/admin/slow");
    const isServerActive = location.pathname.startsWith("/admin/slow") || location.pathname.startsWith("/admin/slowworker");

    const [utilOpen, setUtilOpen] = useState(isUtilActive);
    const [adminOpen, setAdminOpen] = useState(isAdminActive);
    const [serverOpen, setServerOpen] = useState(isServerActive);

    // Keep submenus open dynamically based on route switching
    useEffect(() => {
        if (isUtilActive) setUtilOpen(true);
        if (isAdminActive) setAdminOpen(true);
        if (isServerActive) setServerOpen(true);
    }, [isUtilActive, isAdminActive, isServerActive]);

    const menu = [
        { name: "Dashboard", link: "/dashboard", icon: <LayoutDashboard size={18} /> },
        { name: "Expenses", link: "/expense", icon: <Landmark size={18} /> },
        { name: "Analysis", link: "/data_analysis", icon: <Book size={18} /> },
        { name: "Report", link: "/report", icon: <BarChart size={18} /> }
    ];

    const logoutHandler = async () => {
        const confirm = await confirmDialog({
            title: "Are you sure to Logout?",
            text: "You will be redirected to the login page.",
            icon: "warning",
            buttons: ["Cancel", "Logout"],
            dangerMode: true
        });

        if (confirm) {
            dispatch(header("Login"));
            toast.success("Logout successful", { autoClose: 1300 });
            navigate("/logout");
        }
    };

    // Top-Level Main Navigation Style (Semantic & Plain Color)
    const getNavLinkClass = (isActive) =>
        `group relative flex w-full items-center ${log.narrow ? "justify-center px-0" : "px-3"} py-2.5 rounded-xl text-[13.5px] font-semibold transition-all duration-200
     ${isActive
            ? "text-indigo-600 dark:text-indigo-400 bg-indigo-50/80 dark:bg-indigo-950/60 shadow-xs"
            : "text-slate-600 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white"
        }`;

    const getNavLinkStyle = (isActive) =>
        isActive ? {
            backgroundColor: mode === 'dark' ? 'var(--accent-soft)' : `${mainColor}15`,
            color: mode === 'dark' ? '#f8fafc' : mainColor,
            borderLeft: `3px solid ${mode === 'dark' ? 'var(--accent-text)' : mainColor}`,
            borderTopLeftRadius: '4px',
            borderBottomLeftRadius: '4px',
        } : {};

    // Submenu Group Header (Parent Button - Semantic & Plain Color)
    const getSubmenuHeaderClass = (isOpen, isChildActive) =>
        `flex items-center w-full ${log.narrow ? "justify-center px-0" : "justify-between px-3"} py-2.5 rounded-xl text-[13.5px] font-semibold transition-all duration-200 cursor-pointer ${isChildActive
            ? ""
            : "text-slate-600 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white"
        }`;

    const getSubmenuHeaderStyle = (isChildActive) =>
        isChildActive ? {
            color: mode === 'dark' ? '#f1f5f9' : mainColor,
            backgroundColor: mode === 'dark' ? 'var(--accent-soft)' : `${mainColor}12`,
        } : {};

    // Submenu Item (Child Links - Semantic & Plain Color)
    const getSubmenuLinkClass = (isActive) =>
        `group relative flex w-full items-center ${log.narrow ? "justify-center px-0" : "px-2.5"} py-2 rounded-lg text-[13px] transition-all duration-150
     ${isActive
            ? "font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/70 shadow-xs"
            : "font-normal text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100 hover:translate-x-0.5"
        }`;

    const getSubmenuLinkStyle = (isActive) =>
        isActive ? {
            color: mode === 'dark' ? '#f8fafc' : mainColor,
            backgroundColor: mode === 'dark' ? 'var(--accent-soft)' : `${mainColor}18`,
        } : {};

    return (
        <div
            className={`fixed top-0 left-0 h-screen z-102 print:hidden
            bg-white dark:bg-slate-900
            backdrop-blur-xl border-r border-slate-200 dark:border-slate-800
            transition-all duration-300 flex flex-col overflow-x-hidden

            w-(--sidebarwidemobile)
            ${log.narrow
                    ? "-translate-x-full lg:translate-x-0 lg:w-(--sidebarnarrow)"
                    : "translate-x-0 lg:w-(--sidebarwide)"
                }
            `}
        >
            {/* Logo Header */}
            <Link to="/">
                <div className="h-(--navheightmobile) lg:h-(--navheight) flex items-center px-4 border-b border-slate-200 dark:border-slate-800 gap-2.5">
                    <img
                        src="/logo.webp"
                        alt="Accusoft"
                        data-brand-logo="true"
                        className="w-8 h-8 object-contain shrink-0 logo-direct"
                    />
                    <span className={`text-xl font-black tracking-tight whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100"}`}>
                        <span className="text-[#0B1B3D] dark:text-white">Accu</span>
                        <span className="text-[#0070F3] dark:text-[#2E90FA]">soft</span>
                    </span>
                </div>
            </Link>

            {/* Menu Body */}
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1 thin-scrollbar">

                {log.islogin &&
                    menu.map((item, index) => (
                        <NavLink
                            key={index}
                            to={item.link}
                            className={({ isActive }) => getNavLinkClass(isActive)}
                            style={({ isActive }) => getNavLinkStyle(isActive)}
                            onClick={() => handleNavClick(item.name)}
                        >
                            <span className="min-w-5 flex justify-center">{item.icon}</span>
                            <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-3"}`}>
                                {item.name}
                            </span>
                        </NavLink>
                    ))}

                {/* 🧰 Util Parent Dropdown */}
                {log.islogin && (
                    <div className="space-y-0.5">
                        <button
                            type="button"
                            onClick={() => setUtilOpen(!utilOpen)}
                            className={getSubmenuHeaderClass(utilOpen, isUtilActive)}
                            style={getSubmenuHeaderStyle(isUtilActive)}
                        >
                            <div className="flex items-center">
                                <span className="min-w-5 flex justify-center">
                                    <Wrench size={18} />
                                </span>
                                <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-3"}`}>
                                    Util
                                </span>
                            </div>
                            <span className={`transition-transform duration-200 overflow-hidden text-slate-400 ${log.narrow ? "max-w-0 opacity-0" : "opacity-100"} ${utilOpen ? "rotate-180" : ""}`}>
                                <ChevronDown size={15} />
                            </span>
                        </button>

                        {/* ↳ Submenu Items with Tree Guide Line */}
                        <div
                            className={`overflow-hidden transition-all duration-200 ${utilOpen ? "max-h-96 opacity-100" : "max-h-0 opacity-0"}`}
                        >
                            <div className="ml-4.5 pl-2.5 pr-2 py-1.5 border-l-2 border-slate-200 dark:border-slate-800 space-y-1.5">
                                <NavLink
                                    to="/util/ledger"
                                    className={({ isActive }) => getSubmenuLinkClass(isActive)}
                                    style={({ isActive }) => getSubmenuLinkStyle(isActive)}
                                    onClick={() => handleNavClick("Account Ledgers")}
                                >
                                    <BookOpen size={15} className="shrink-0" />
                                    <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-2"}`}>Ledger</span>
                                </NavLink>

                                <NavLink
                                    to="/util/todo"
                                    className={({ isActive }) => getSubmenuLinkClass(isActive)}
                                    style={({ isActive }) => getSubmenuLinkStyle(isActive)}
                                    onClick={() => handleNavClick("Todo List")}
                                >
                                    <CheckSquare size={15} className="shrink-0" />
                                    <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-2"}`}>Todo</span>
                                </NavLink>

                                {!user?.isadmin && user?.vaultEnabled === true && (
                                    <NavLink
                                        to="/vault"
                                        className={({ isActive }) => getSubmenuLinkClass(isActive)}
                                        style={({ isActive }) => getSubmenuLinkStyle(isActive)}
                                        onClick={() => handleNavClick("Credential Vault")}
                                    >
                                        <Lock size={15} className="shrink-0" />
                                        <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-2"}`}>Vault</span>
                                    </NavLink>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* 🛡️ Admin Parent Dropdown */}
                {log.islogin && user?.isadmin && (
                    <div className="space-y-0.5">
                        <button
                            type="button"
                            onClick={() => setAdminOpen(!adminOpen)}
                            className={getSubmenuHeaderClass(adminOpen, isAdminActive)}
                            style={getSubmenuHeaderStyle(isAdminActive)}
                        >
                            <div className="flex items-center">
                                <span className="min-w-5 flex justify-center">
                                    <Shield size={18} />
                                </span>
                                <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-3"}`}>
                                    Admin
                                </span>
                            </div>
                            <span className={`transition-transform duration-200 overflow-hidden text-slate-400 ${log.narrow ? "max-w-0 opacity-0" : "opacity-100"} ${adminOpen ? "rotate-180" : ""}`}>
                                <ChevronDown size={15} />
                            </span>
                        </button>

                        {/* ↳ Submenu Items with Tree Guide Line */}
                        <div
                            className={`overflow-hidden transition-all duration-200 ${adminOpen ? "max-h-96 opacity-100" : "max-h-0 opacity-0"}`}
                        >
                            <div className="ml-4.5 pl-2.5 pr-2 py-1.5 border-l-2 border-slate-200 dark:border-slate-800 space-y-1.5">
                                <NavLink
                                    to="/admin/dashboard"
                                    className={({ isActive }) => getSubmenuLinkClass(isActive)}
                                    style={({ isActive }) => getSubmenuLinkStyle(isActive)}
                                    onClick={() => handleNavClick("Admin Dashboard")}
                                >
                                    <LayoutDashboard size={15} className="shrink-0" />
                                    <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-2"}`}>Dashboard</span>
                                </NavLink>

                                <NavLink
                                    to="/admin/logger"
                                    className={({ isActive }) => getSubmenuLinkClass(isActive)}
                                    style={({ isActive }) => getSubmenuLinkStyle(isActive)}
                                    onClick={() => handleNavClick("System Logs")}
                                >
                                    <Activity size={15} className="shrink-0" />
                                    <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-2"}`}>Logs</span>
                                </NavLink>

                                <NavLink
                                    to="/admin/contacts"
                                    className={({ isActive }) => getSubmenuLinkClass(isActive)}
                                    style={({ isActive }) => getSubmenuLinkStyle(isActive)}
                                    onClick={() => handleNavClick("User Inquiries")}
                                >
                                    <MessageSquare size={15} className="shrink-0" />
                                    <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-2"}`}>Inquiries</span>
                                </NavLink>

                                <NavLink
                                    to="/admin/tips"
                                    className={({ isActive }) => getSubmenuLinkClass(isActive)}
                                    style={({ isActive }) => getSubmenuLinkStyle(isActive)}
                                    onClick={() => handleNavClick("StreamElement")}
                                >
                                    <Radio size={15} className="shrink-0" />
                                    <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-2"}`}>StreamElement</span>
                                </NavLink>

                                <NavLink
                                    to="/admin/vault"
                                    className={({ isActive }) => getSubmenuLinkClass(isActive)}
                                    style={({ isActive }) => getSubmenuLinkStyle(isActive)}
                                    onClick={() => handleNavClick("Credential Vault")}
                                >
                                    <Lock size={15} className="shrink-0" />
                                    <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-2"}`}>Vault</span>
                                </NavLink>
                            </div>
                        </div>
                    </div>
                )}

                {/* ⚙️ Server Testing Parent Dropdown */}
                {log.islogin && user?.isadmin && (
                    <div className="space-y-0.5">
                        <button
                            type="button"
                            onClick={() => setServerOpen(!serverOpen)}
                            className={getSubmenuHeaderClass(serverOpen, isServerActive)}
                            style={getSubmenuHeaderStyle(isServerActive)}
                        >
                            <div className="flex items-center">
                                <span className="min-w-5 flex justify-center">
                                    <Server size={18} />
                                </span>
                                <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-3"}`}>
                                    Benchmarks
                                </span>
                            </div>
                            <span className={`transition-transform duration-200 overflow-hidden text-slate-400 ${log.narrow ? "max-w-0 opacity-0" : "opacity-100"} ${serverOpen ? "rotate-180" : ""}`}>
                                <ChevronDown size={15} />
                            </span>
                        </button>

                        {/* ↳ Submenu Items with Tree Guide Line */}
                        <div
                            className={`overflow-hidden transition-all duration-200 ${serverOpen ? "max-h-40 opacity-100" : "max-h-0 opacity-0"}`}
                        >
                            <div className="ml-4.5 pl-2.5 pr-2 py-1.5 border-l-2 border-slate-200 dark:border-slate-800 space-y-1.5">
                                <NavLink
                                    to="/admin/slow"
                                    className={({ isActive }) => getSubmenuLinkClass(isActive)}
                                    style={({ isActive }) => getSubmenuLinkStyle(isActive)}
                                    onClick={() => handleNavClick("Server Stress (Loop)")}
                                >
                                    <Hourglass size={15} className="shrink-0" />
                                    <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-2"}`}>Server Slow</span>
                                </NavLink>

                                <NavLink
                                    to="/admin/slowworker"
                                    className={({ isActive }) => getSubmenuLinkClass(isActive)}
                                    style={({ isActive }) => getSubmenuLinkStyle(isActive)}
                                    onClick={() => handleNavClick("Worker Threads")}
                                >
                                    <Zap size={15} className="shrink-0" />
                                    <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-2"}`}>Worker Fast</span>
                                </NavLink>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Footer */}
            <div className="px-3 py-3 border-t border-slate-200 dark:border-slate-800">
                {log.islogin ? (
                    <button
                        onClick={logoutHandler}
                        className={`neu-logout-btn w-full flex cursor-pointer items-center ${log.narrow ? 'justify-center px-0' : 'px-3'} py-2.5 rounded-xl 
            bg-transparent border border-transparent text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200/70 dark:hover:border-rose-900/50 active:scale-[0.98] transition-all duration-150 text-[13.5px] font-semibold`}
                    >
                        <span className="min-w-5 flex justify-center"><LogOut size={18} /></span>
                        <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-3"}`}>Logout</span>
                    </button>
                ) : (
                    <NavLink to="/login" className={({ isActive }) => getNavLinkClass(isActive)} style={({ isActive }) => getNavLinkStyle(isActive)} onClick={() => handleNavClick("LogIn")}>
                        <span className="min-w-5 flex justify-center"><User size={18} /></span>
                        <span className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${log.narrow ? "max-w-0 opacity-0" : "max-w-50 opacity-100 ml-3"}`}>Login</span>
                    </NavLink>
                )}
            </div>
        </div>
    );
};

export default Sidebar;