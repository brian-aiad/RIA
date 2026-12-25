import type { PointerEvent } from "react";

export function resetArrow({ currentTarget }: { currentTarget: HTMLElement }) {
  currentTarget.style.removeProperty("--arrow-x");
  currentTarget.style.removeProperty("--arrow-y");
}

function moveArrow(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse" || event.buttons ||
      !matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
  const target = event.currentTarget;
  const box = target.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - .5;
  const y = (event.clientY - box.top) / box.height - .5;
  target.style.setProperty("--arrow-x", `${x * 4}px`);
  target.style.setProperty("--arrow-y", `${y * 4}px`);
}

export const arrowFeedback = {
  onPointerMove: moveArrow,
  onPointerLeave: resetArrow,
  onPointerCancel: resetArrow,
  onPointerDown: resetArrow,
  onBlur: resetArrow,
};

// All routes are eagerly bundled. Only warm the responsive public desk photo.
const warmed = new Set<string>();
export function preparePhoto(src: string) {
  const network = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (network?.saveData || network?.effectiveType?.includes("2g") || !navigator.onLine ||
      matchMedia("(prefers-reduced-data: reduce)").matches || warmed.has(src)) return;
  warmed.add(src);
  const photo = new Image();
  photo.fetchPriority = "low";
  photo.onerror = () => warmed.delete(src);
  photo.sizes = "(max-width: 900px) 100vw, 42vw";
  photo.srcset = `${src.replace(".webp", "-sm.webp")} 640w, ${src} 1100w`;
  photo.src = src;
}
