import{n as e}from"./rolldown-runtime-CbXtAM7H.js";import{d as t}from"./redux-iNUvM_K6.js";import{t as n}from"./vendor-CF9e-ViQ.js";import{nt as r}from"./ui-C7-DptpJ.js";var i=e(t(),1),a=n(),o=(0,i.forwardRef)(({label:e,id:t,name:n,type:r=`text`,value:i,onChange:o,placeholder:s,disabled:c=!1,required:l=!1,error:u,helperText:d,startAdornment:f,endAdornment:p,className:m=``,inputClassName:h=``,containerClassName:g=``,rows:_,multiline:v=!1,inputMode:y,pattern:b,...x},S)=>{let C=t||n,w=`
    w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl font-medium
    bg-white dark:bg-slate-800/95
    text-slate-800 dark:text-slate-100
    border border-slate-300/85 dark:border-slate-700
    shadow-[0_1px_2px_rgba(15,23,42,0.04)]
    hover:border-slate-400/80 dark:hover:border-slate-600
    focus:bg-white dark:focus:bg-slate-800 focus:border-(--accent-border) focus:ring-2 focus:ring-(--accent-ring)
    placeholder:text-slate-400 dark:placeholder:text-slate-500
    disabled:opacity-50 disabled:bg-slate-100 dark:disabled:bg-slate-800/50 disabled:cursor-not-allowed
    transition-all duration-150 outline-none
    ${u?`!border-rose-500 !ring-rose-500/20`:``}
    ${f?`pl-8`:``}
    ${p?`pr-8`:``}
    ${h}
  `;return(0,a.jsxs)(`div`,{className:`w-full flex flex-col gap-1.5 ${g}`,children:[e&&(0,a.jsxs)(`label`,{htmlFor:C,className:`text-xs font-semibold text-slate-700 dark:text-slate-300 select-none`,children:[e,` `,l&&(0,a.jsx)(`span`,{className:`text-rose-500`,children:`*`})]}),(0,a.jsxs)(`div`,{className:`relative w-full flex items-center`,children:[f&&(0,a.jsx)(`div`,{className:`absolute left-3 flex items-center pointer-events-none text-slate-400 dark:text-slate-500 text-xs sm:text-sm`,children:f}),v?(0,a.jsx)(`textarea`,{ref:S,id:C,name:n,value:i,onChange:o,placeholder:s,disabled:c,required:l,rows:_||3,className:`${w} resize-none`,...x}):(0,a.jsx)(`input`,{ref:S,id:C,name:n,type:r,value:i,onChange:o,placeholder:s,disabled:c,required:l,inputMode:y,pattern:b,className:w,...x}),p&&(0,a.jsx)(`div`,{className:`absolute right-3 flex items-center text-slate-400 dark:text-slate-500 text-xs sm:text-sm`,children:p})]}),d&&(0,a.jsx)(`span`,{className:`text-[11px] ${u?`text-rose-500 font-medium`:`text-slate-400`}`,children:d})]})});o.displayName=`TextInput`;var s=({children:e,onClick:t,type:n=`button`,variant:i=`primary`,size:o=`md`,disabled:s=!1,loading:c=!1,icon:l,iconPosition:u=`left`,className:d=``,...f})=>{let p={sm:`h-8 px-3 text-xs gap-1.5 rounded-lg`,md:`h-10 px-4 text-xs sm:text-sm gap-2 rounded-xl`,lg:`h-12 px-6 text-sm sm:text-base gap-2.5 rounded-xl font-bold`},m={primary:`bg-[var(--maincolor,#4f46e5)] hover:opacity-90 active:opacity-95 text-white shadow-xs focus-visible:ring-2 focus-visible:ring-[var(--maincolor)]/50`,secondary:`bg-slate-100 hover:bg-slate-200 active:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 focus-visible:ring-2 focus-visible:ring-slate-400/50`,danger:`bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white shadow-xs focus-visible:ring-2 focus-visible:ring-rose-500/50`,outline:`bg-white dark:bg-slate-800/80 border border-slate-300/90 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 shadow-[0_1px_2px_rgba(15,23,42,0.04)] focus-visible:ring-2 focus-visible:ring-slate-400/50`,ghost:`hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 focus-visible:ring-2 focus-visible:ring-slate-400/50`};return(0,a.jsxs)(`button`,{type:n,onClick:t,disabled:s||c,className:`
        inline-flex items-center justify-center font-semibold
        transition-all duration-150 select-none outline-none cursor-pointer
        disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none
        ${p[o]||p.md}
        ${m[i]||m.primary}
        ${d}
      `,...f,children:[c?(0,a.jsx)(r,{className:`animate-spin shrink-0`,size:o===`sm`?14:o===`lg`?20:16}):l&&u===`left`&&(0,a.jsx)(l,{size:o===`sm`?14:o===`lg`?18:16,className:`shrink-0`}),(0,a.jsx)(`span`,{children:e}),!c&&l&&u===`right`&&(0,a.jsx)(l,{size:o===`sm`?14:o===`lg`?18:16,className:`shrink-0`})]})};export{o as n,s as t};