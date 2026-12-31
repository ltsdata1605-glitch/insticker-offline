import React from 'react';

/** Khung dùng chung của hai phần Ảnh và Phiếu: danh sách bên trái, cột cài đặt bên phải. */

export const STATION_GRID = 'grid h-full min-h-0 grid-cols-[minmax(0,1fr)_340px] gap-4';

export const ListCard: React.FC<{ title: string; count?: number; actions?: React.ReactNode; className?: string; children: React.ReactNode }> = ({ title, count, actions, className = '', children }) => (
    <section aria-label={title} className={`flex min-h-0 flex-col rounded-card border border-slate-200 bg-white ${className}`}>
        <header className="flex min-h-12 items-center gap-2 border-b border-slate-200 px-4 py-2">
            <h2 className="mr-auto text-[14px] font-black text-slate-900">{title} {count !== undefined && <span className="ml-1 font-bold text-slate-500 tabular-nums">{count}</span>}</h2>
            {actions}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{children}</div>
    </section>
);

/** Cột cài đặt bên phải */
export const SettingsColumn: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <aside aria-label={label} className="min-h-0 overflow-y-auto rounded-card border border-slate-200 bg-white scrollbar-thin">{children}</aside>
);

export const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <section aria-label={title} className="space-y-2 border-b border-slate-100 px-4 py-3.5 last:border-b-0">
        <h3 className="text-[13px] font-bold text-slate-900">{title}</h3>
        {children}
    </section>
);

export const Hint: React.FC<{ children: React.ReactNode; bad?: boolean }> = ({ children, bad }) => (
    <p role={bad ? 'alert' : undefined} className={`text-[12px] leading-[17px] ${bad ? 'font-semibold text-rose-700' : 'text-slate-500'}`}>{children}</p>
);
