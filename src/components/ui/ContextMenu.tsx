"use client";

import {
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { isTyped } from "@/lib/typing";
import { Sym } from "./Sym";

export interface MenuAction {
  id: string;
  title: string;
  symbol: string;
  run: () => unknown;
  isDisabled?: boolean;
  isDanger?: boolean;
}

export interface OpenMenu {
  x: number;
  y: number;
  /** What had the focus, and has it again once the menu is gone. */
  opener: HTMLElement | null;
}

/** 344 A right click, the menu key and Shift+F10 on a row; `fallback` takes the focus back from a field. */
export function useContextMenu(fallback: string) {
  const [open, setOpen] = useState<OpenMenu | null>(null);
  const pressedTyping = useRef<boolean | null>(null);
  const openerIn = (row: HTMLElement) => {
    const active = document.activeElement;
    return active instanceof HTMLElement && row.contains(active) && !isTyped(active)
      ? active
      : row.querySelector<HTMLElement>(fallback);
  };
  return {
    open,
    close: useCallback(() => setOpen(null), []),
    row: {
      // A press moves the focus before the menu is asked for, so whether one was typing is read here.
      onPointerDownCapture: (event: PointerEvent<HTMLElement>) => {
        pressedTyping.current = isTyped(event.target) && document.activeElement === event.target;
      },
      onContextMenu: (event: MouseEvent<HTMLElement>) => {
        // A field being typed in keeps the browser's own menu: its paste and its spelling.
        const isTyping = isTyped(event.target) && pressedTyping.current !== false;
        pressedTyping.current = null;
        if (isTyping) return;
        event.preventDefault();
        setOpen({ x: event.clientX, y: event.clientY, opener: openerIn(event.currentTarget) });
      },
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        pressedTyping.current = null;
        if (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey)) return;
        if (isTyped(event.target)) return;
        event.preventDefault();
        const at = (event.target as HTMLElement).getBoundingClientRect();
        setOpen({ x: at.left, y: at.bottom, opener: openerIn(event.currentTarget) });
      },
    },
  };
}

const EDGE = 8;

/** 344 A menu at the pointer: arrows, Home and End move in it, Escape and a press elsewhere close it. */
export function ContextMenu({
  open,
  label,
  actions,
  onClose,
}: {
  open: OpenMenu;
  label: string;
  actions: MenuAction[];
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const menu = box.current;
    if (!menu) return;
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(EDGE, Math.min(open.x, innerWidth - width - EDGE))}px`;
    menu.style.top = `${Math.max(EDGE, Math.min(open.y, innerHeight - height - EDGE))}px`;
    menu.querySelector<HTMLElement>("button:enabled")?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    const away = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) onClose();
    };
    // A scroll made before the menu opened is told after it, so only a moved row closes it.
    const place = () => open.opener?.getBoundingClientRect();
    const opened = place();
    const scrolled = (event: Event) => {
      const now = place();
      if (opened && now && now.top === opened.top && now.left === opened.left) return;
      away(event);
    };
    document.addEventListener("pointerdown", away, true);
    document.addEventListener("scroll", scrolled, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      document.removeEventListener("scroll", scrolled, true);
      window.removeEventListener("resize", onClose);
    };
  }, [open, onClose]);
  const leave = () => {
    open.opener?.focus();
    onClose();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // The menu is the row's child to React, which would hand the row its keys.
    event.stopPropagation();
    if (event.key === "Tab") return leave();
    if (event.key === "Escape") {
      event.preventDefault();
      return leave();
    }
    const items = [...(box.current?.querySelectorAll<HTMLElement>("button:enabled") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[event.key];
    if (next == null || !items.length) return;
    event.preventDefault();
    items.at(next % items.length)?.focus({ preventScroll: true });
  };
  const choose = async (action: MenuAction) => {
    leave();
    await action.run();
    // A row that moved was taken out and put back, which drops the focus it held.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body && open.opener?.isConnected) open.opener.focus();
    });
  };
  return createPortal(
    <div
      ref={box}
      className="context-menu"
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      onPointerDownCapture={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {actions.map((action) => (
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          key={action.id}
          data-action={action.id}
          className={action.isDanger ? "danger" : undefined}
          disabled={action.isDisabled}
          onClick={(event) => {
            event.stopPropagation();
            void choose(action);
          }}
        >
          <Sym name={action.symbol} />
          {action.title}
        </button>
      ))}
    </div>,
    document.body,
  );
}
