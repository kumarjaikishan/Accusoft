import React from 'react';
import { X } from 'lucide-react';
import { useSelector } from 'react-redux';
import Modalbox from './Modalbox';

/**
 * Standard ModalCard Wrapper Component
 * Uses the user-chosen theme main color (`var(--maincolor)` or Redux `state.theme.mainColor`)
 * for header banners across all application modals.
 */
const ModalCard = ({
    open,
    onClose,
    title,
    children,
    width = '500px',
    maxWidth = '96vw',
    className = ''
}) => {
    const mainColor = useSelector((state) => state.theme?.mainColor);

    return (
        <Modalbox open={open} onClose={onClose}>
            <div
                className={`h-max rounded-[20px] flex flex-col items-center relative bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 ${className}`}
                style={{
                    width: width,
                    maxWidth: maxWidth,
                }}
            >
                {/* Header Banner */}
                <div
                    className="w-full h-[54px] flex items-center justify-center relative px-12 rounded-t-[19px]"
                    style={{ backgroundColor: mainColor || 'var(--maincolor)' }}
                >
                    <h1 className="text-white tracking-tight font-bold text-lg sm:text-xl text-center truncate">
                        {title}
                    </h1>

                    {/* Close Button */}
                    <button
                        onClick={onClose}
                        type="button"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer p-1.5 rounded-lg z-10"
                        title="Close"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Surface Body Container */}
                <div className="w-full bg-white dark:bg-slate-900 rounded-b-[19px] relative">
                    {children}
                </div>
            </div>
        </Modalbox>
    );
};

export default ModalCard;
