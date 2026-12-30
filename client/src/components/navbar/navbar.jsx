import React, { useEffect, useState, useRef } from "react";
import { Menu, Leaf, User, Palette, Check, ChevronDown, Layers, Download } from 'lucide-react';
import { Link, NavLink, useLocation } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import { setnarrow } from "../../store/login";
import { toggleTheme, setMainColor, setUiStyle } from "../../store/themeSlice";
import Breadcrumbs from "../Breadcrumb";
import NeuThemeToggle from "../common/NeuThemeToggle";
import { usePwaInstall } from "../../utils/usePwaInstall";

const Navbar = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const isLoginPage = location?.pathname?.includes('login');

  const log = useSelector((state) => state.login);
  const useralldetail = useSelector((state) => state.userexplist);
  const { mode, mainColor, uiStyle = "classic" } = useSelector((state) => state.theme);
  const { canInstall, promptInstall } = usePwaInstall();

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const dropdownRef = useRef(null);

  const presets = [
    { name: "Classic Slate", color: "#1e293b" },
    { name: "Cool Gray / Charcoal", color: "#334155" },
    { name: "Obsidian Midnight", color: "#0f172a" },
    { name: "Royal Sapphire", color: "#0a3d62" },
    { name: "Deep Emerald / Forest", color: "#064e3b" },
    { name: "Imperial Amethyst", color: "#4c1d95" },
    { name: "Rich Burgundy / Wine", color: "#881337" },
    { name: "Warm Bronze / Amber", color: "#78350f" },
    { name: "Soft UI Amber", color: "#f59e0b" },
    { name: "Sunset Orange", color: "#ea580c" },
    { name: "Oceanic Teal", color: "#0f766e" },
    { name: "Nordic Indigo", color: "#312e81" },
    { name: "Noble Plum", color: "#701a75" },
    { name: "Dark Spruce", color: "#14532d" },
  ];

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggleSidebar = (e) => {
    e?.stopPropagation();
    const nextNarrow = !log.narrow;
    if (window.innerWidth >= 1024) {
      localStorage.setItem("desktop_sidebar_collapsed", nextNarrow ? "true" : "false");
    }
    dispatch(setnarrow(nextNarrow));
  };

  const handleTheme = () => {
    dispatch(toggleTheme());
  };

  return (
    <nav
      className={`fixed top-0 h-(--navheightmobile) lg:h-(--navheight) w-full left-0 print:hidden
      ${isLoginPage ? "w-full" : log.narrow
          ? "lg:w-[calc(100%-var(--sidebarnarrow))] lg:left-(--sidebarnarrow)"
          : "lg:w-[calc(100%-var(--sidebarwide))] lg:left-(--sidebarwide)"
        }
      bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm
      border-b border-slate-200/80 dark:border-slate-800
      flex items-center justify-between px-3 sm:px-5 lg:px-6
      transition-[left,width,background-color,border-color] duration-300 z-50`}
    >
      {/* ---------- LEFT: MENU TOGGLE & BREADCRUMBS ---------- */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {!log.islogin && (
          <Link to="/" className="shrink-0 flex items-center">
            <Leaf size={24} style={{ color: mainColor }} />
          </Link>
        )}

        <button
          onClick={toggleSidebar}
          aria-label="Toggle Navigation"
          className="p-1.5 sm:p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0 truncate">
          <Breadcrumbs />
        </div>
      </div>

      {/* ---------- RIGHT: THEME TOGGLE & USER PROFILE ---------- */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* THEME TOGGLE BUTTON */}
        <NeuThemeToggle isDark={mode === "dark"} onToggle={handleTheme} />

        {log.islogin && (
          <span aria-hidden="true" className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-slate-800" />
        )}

        {/* 👤 USER PROFILE & THEME PALETTE DROPDOWN */}
        {log.islogin && (
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setIsProfileOpen(!isProfileOpen)}
              className="flex items-center gap-2.5 p-1 rounded-2xl transition-opacity duration-150 hover:opacity-85 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/60 focus-visible:ring-offset-1"
            >
              <div className="hidden md:flex flex-col text-right leading-tight min-w-0">
                <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate max-w-32.5">
                  {useralldetail?.user?.name || "Account"}
                </span>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 capitalize font-medium">
                  {useralldetail?.user?.userType || "User"}
                </span>
              </div>

              <div className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden ring-1 ring-slate-200 dark:ring-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                {useralldetail?.profilepic ? (
                  <img
                    src={useralldetail.profilepic}
                    alt="Profile"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4 sm:w-5 sm:h-5 text-slate-600 dark:text-slate-300" />
                )}
              </div>

              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 hidden sm:block ${isProfileOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Profile & Color Customizer Dropdown */}
            {isProfileOpen && (
              <div
                className="absolute right-0 mt-2 w-64 sm:w-72 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden z-100 transition-all animate-in zoom-in-95 fade-in duration-150"
              >
                {/* Account Header */}
                <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 ring-1 ring-slate-200 dark:ring-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                      {useralldetail?.profilepic ? (
                        <img
                          src={useralldetail.profilepic}
                          alt="Avatar"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                        {useralldetail?.user?.name}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {useralldetail?.user?.email}
                      </p>
                    </div>
                  </div>

                  <NavLink
                    to="/photo"
                    onClick={() => setIsProfileOpen(false)}
                    className="mt-3 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                  >
                    <User size={13} /> Edit Profile Photo
                  </NavLink>

                  {canInstall && (
                    <button
                      type="button"
                      onClick={async () => {
                        setIsProfileOpen(false);
                        await promptInstall();
                      }}
                      className="mt-2 w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-white text-xs font-semibold hover:opacity-90 transition cursor-pointer"
                      style={{ backgroundColor: mainColor }}
                    >
                      <Download size={13} /> Install App
                    </button>
                  )}
                </div>

                {/* Appearance / UI Look Switcher */}
                <div className="px-3.5 pt-3 pb-2.5 border-b border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <Layers size={14} style={{ color: mainColor }} />
                    <span>Look</span>
                  </div>
                  <div className="neu-segmented-track grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70">
                    {[
                      { id: "classic", label: "Classic" },
                      { id: "neumorphism", label: "Neumorph" },
                      { id: "claymorphism", label: "Clay" },
                    ].map((opt) => {
                      const active = uiStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => dispatch(setUiStyle(opt.id))}
                          aria-pressed={active}
                          className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer ${
                            active
                              ? "neu-segmented-active bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-xs"
                              : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Brand Color Swatches */}
                <div className="p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                    <div className="flex items-center gap-1.5">
                      <Palette size={14} style={{ color: mainColor }} />
                      <span>Accent Color</span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono uppercase">{mainColor}</span>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    {presets.map((item) => (
                      <button
                        key={item.color}
                        onClick={() => dispatch(setMainColor(item.color))}
                        title={item.name}
                        className="w-full h-7 rounded-lg border border-slate-200/80 dark:border-slate-700 shadow-xs relative overflow-hidden transition-transform hover:scale-105 cursor-pointer flex items-center justify-center"
                        style={{
                          background:
                            uiStyle === "neumorphism"
                              ? `linear-gradient(135deg, color-mix(in srgb, ${item.color} 72%, #ffffff) 0%, ${item.color} 100%)`
                              : item.color,
                        }}
                      >
                        {mainColor.toLowerCase() === item.color.toLowerCase() && (
                          <Check size={13} className="text-white drop-shadow-sm" />
                        )}
                      </button>
                    ))}
                  </div>

                  {/* Custom Color Input */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-400 font-medium text-[11px]">Custom Hex:</span>
                    <div className="relative w-7 h-7 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                      <input
                        type="color"
                        value={mainColor}
                        onChange={(e) => dispatch(setMainColor(e.target.value))}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      <div
                        className="w-full h-full shadow-inner"
                        style={{ backgroundColor: mainColor }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;