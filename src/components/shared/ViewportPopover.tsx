"use client";

import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject, type MouseEventHandler } from "react";
import { createPortal } from "react-dom";
import { useEscapeToClose } from "@/lib/ui/overlay-esc";

interface Props {
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  width?: number;
  align?: "end" | "start" | "center";
  onClick?: MouseEventHandler<HTMLDivElement>;
}

/** Portaling avoids clipping by frosted headers; clamp both axes after wrapping,
 * rotation, scrolling, and visual-viewport changes (including a soft keyboard). */
export function ViewportPopover({
  anchorRef, onClose, children, className = "", width = 288, align = "end", onClick,
}: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0, width, maxHeight: 0, flip: false });

  useLayoutEffect(() => {
    const measure = () => {
      const anchor = anchorRef.current;
      const menu = menuRef.current;
      if (!anchor || !menu) return;
      const viewport = window.visualViewport;
      const styles = getComputedStyle(menu);
      const inset = (side: string) => Math.max(8, parseFloat(styles.getPropertyValue(`--safe-${side}`)) || 0);
      const x = viewport?.offsetLeft ?? 0;
      const y = viewport?.offsetTop ?? 0;
      const left = x + inset("left");
      const top = y + inset("top");
      const right = x + (viewport?.width ?? window.innerWidth) - inset("right");
      const bottom = y + (viewport?.height ?? window.innerHeight) - inset("bottom");
      const rect = anchor.getBoundingClientRect();
      const menuWidth = Math.max(0, Math.min(width, right - left));
      const targetLeft = align === "start" ? rect.left
        : align === "center" ? rect.left + rect.width / 2 - menuWidth / 2
        : rect.right - menuWidth;
      const below = Math.max(0, bottom - rect.bottom - 4);
      const above = Math.max(0, rect.top - top - 4);
      const flip = below < menu.scrollHeight && above > below;
      const maxHeight = Math.max(0, Math.min(bottom - top, flip ? above : below));
      const height = Math.min(menu.scrollHeight, maxHeight);
      const next = {
        left: Math.max(left, Math.min(targetLeft, right - menuWidth)),
        top: Math.max(top, Math.min(flip ? rect.top - height - 4 : rect.bottom + 4, bottom - height)),
        width: menuWidth,
        maxHeight,
        flip,
      };
      setPosition((prev) => Object.keys(next).every((key) => prev[key as keyof typeof next] === next[key as keyof typeof next]) ? prev : next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (anchorRef.current) observer.observe(anchorRef.current);
    if (menuRef.current) observer.observe(menuRef.current);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    window.visualViewport?.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("scroll", measure);
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!anchorRef.current?.contains(target) && !menuRef.current?.contains(target)) onClose();
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      window.visualViewport?.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("scroll", measure);
      document.removeEventListener("pointerdown", outside);
    };
  }, [anchorRef, width, align, onClose]);

  useEscapeToClose(onClose);

  const { flip, ...bounds } = position;
  const style = {
    ...bounds,
    "--safe-left": "env(safe-area-inset-left, 0px)",
    "--safe-top": "env(safe-area-inset-top, 0px)",
    "--safe-right": "env(safe-area-inset-right, 0px)",
    "--safe-bottom": "env(safe-area-inset-bottom, 0px)",
    "--overlay-pop-origin": `${flip ? "bottom" : "top"} ${align === "start" ? "left" : align === "center" ? "center" : "right"}`,
    "--overlay-pop-y": flip ? "6px" : "-6px",
  };

  return createPortal(
    <div ref={menuRef} data-viewport-popover style={style} onClick={onClick}
      className={`fixed z-40 overflow-y-auto overscroll-contain ${className}`}>
      {children}
    </div>,
    document.body,
  );
}
