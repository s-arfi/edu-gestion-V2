"use client";

import { useEffect, useState, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/**
 * Submit button with confirm dialog. Confirm is wired only after mount so
 * SSR markup stays identical (avoids hydration mismatch from browser APIs).
 */
export function ConfirmSubmit({
  message = "Confirmer cette suppression ?",
  className,
  children,
  onClick,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { message?: string }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
  }, []);

  return (
    <button
      type="submit"
      className={cn(
        "text-sm font-medium text-danger hover:underline disabled:opacity-50",
        className
      )}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (!ready) {
          event.preventDefault();
          return;
        }
        if (!window.confirm(message)) {
          event.preventDefault();
        }
      }}
      {...props}
    >
      {children}
    </button>
  );
}
