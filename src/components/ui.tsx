"use client";

import { X } from "lucide-react";
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-3xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(22,26,46,0.04)]", className)}>{children}</div>;
}

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "light" }) {
  const styles = {
    primary: "bg-brand text-white hover:bg-brand-dark disabled:opacity-50",
    secondary: "bg-brand-soft text-brand hover:bg-[#e3dffe] disabled:opacity-50",
    ghost: "bg-white text-ink border border-line hover:bg-canvas disabled:opacity-50",
    light: "bg-white text-brand hover:bg-brand-soft disabled:opacity-70",
  }[variant];
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-base font-semibold transition active:scale-[0.98]",
        styles,
        className,
      )}
    />
  );
}

export function Flag({ src, alt = "", className, eager }: { src: string; alt?: string; className?: string; eager?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={80}
      height={60}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      className={cx("aspect-[4/3] rounded-xl bg-canvas object-cover ring-1 ring-black/10", className)}
    />
  );
}

export function ProgressBar({ value, max, className }: { value: number; max: number; className?: string }) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cx("h-2.5 w-full overflow-hidden rounded-full bg-line", className)}
    >
      <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Modal({ title, onClose, closeLabel, children }: { title: string; onClose: () => void; closeLabel: string; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-3 sm:items-center" onClick={onClose}>,
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="animate-pop w-full max-w-md rounded-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="rounded-full p-1.5 text-muted hover:bg-canvas">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#5b4cf0" />
      <path d="M20 14v36" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <path d="M22 16h24l-6 9 6 9H22z" fill="#fff" />
    </svg>
  );
}

export function Stat({ label, value, icon }: { label: string; value: ReactNode; icon?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-canvas p-3">
      {icon && <div className="mb-1 text-brand">{icon}</div>}
      <div className="text-xl font-bold tabular-nums">{value}</div>
      <div className="text-xs leading-tight text-muted">{label}</div>
    </div>
  );
}
