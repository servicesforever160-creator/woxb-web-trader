"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import "./theme-toggle-circular.css";

export interface ThemeToggleCircularProps {
  children: React.ReactNode;
  onToggle?: () => void;
  className?: string;
  speed?: number;
  blur?: number;
}

export function ThemeToggleCircular({
  children,
  onToggle,
  className,
  speed = 0.5,
  blur = 0,
}: ThemeToggleCircularProps) {
  const [isTransitioning, setIsTransitioning] = React.useState(false);

  const handleClick = async (
    e: React.MouseEvent<HTMLDivElement>
  ) => {
    const root = document.documentElement;
    if (!onToggle || isTransitioning || root.hasAttribute("data-theme-transition")) return;

    // Apply immediately when animation is unavailable or reduced motion is preferred.
    if (
      !document.startViewTransition ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      onToggle();
      return;
    }

    setIsTransitioning(true);

    const bounds = e.currentTarget.getBoundingClientRect();
    const x = e.detail === 0 ? bounds.left + bounds.width / 2 : e.clientX;
    const y = e.detail === 0 ? bounds.top + bounds.height / 2 : e.clientY;
    const radius = Math.hypot(
      Math.max(x, root.clientWidth - x),
      Math.max(y, root.clientHeight - y),
    );

    const isDark = root.classList.contains("dark");

    const transitionDirection = isDark
      ? "to-light"
      : "to-dark";

    root.style.setProperty("--theme-x", `${x}px`);
    root.style.setProperty("--theme-y", `${y}px`);
    root.style.setProperty("--theme-transition-radius", `${radius}px`);
    root.style.setProperty(
      "--theme-transition-duration",
      `${speed}s`
    );
    root.style.setProperty(
      "--theme-transition-blur",
      `${blur}px`
    );

    root.setAttribute(
      "data-theme-transition",
      transitionDirection
    );

    try {
      const transition = document.startViewTransition(() => {
        // Commit the theme and its effects before the new document is captured.
        flushSync(() => {
          onToggle();
        });
      });

      await transition.finished;
    } catch (error) {
      console.error("Theme transition error:", error);
    } finally {
      root.removeAttribute("data-theme-transition");

      root.style.removeProperty("--theme-x");
      root.style.removeProperty("--theme-y");
      root.style.removeProperty("--theme-transition-radius");
      root.style.removeProperty(
        "--theme-transition-duration"
      );
      root.style.removeProperty(
        "--theme-transition-blur"
      );

      setIsTransitioning(false);
    }
  };

  return (
    <div
      onClick={handleClick}
      className={className}
      style={{
        pointerEvents: isTransitioning ? "none" : "auto",
      }}
    >
      {children}
    </div>
  );
}
