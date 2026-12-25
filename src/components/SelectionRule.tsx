import { useLayoutEffect, useRef } from "react";

// Measure actual button edges so translated text, wrapping and RTL share one indicator.
export default function SelectionRule({ selected }: { selected: string }) {
  const rule = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const marker = rule.current;
    const parent = marker?.parentElement;
    const tab = document.getElementById(selected);
    if (!marker || !parent || !tab) return;
    const update = () => {
      marker.style.width = `${tab.offsetWidth}px`;
      marker.style.transform = `translate(${tab.offsetLeft}px, ${tab.offsetTop + tab.offsetHeight - 3}px)`;
    };
    update();
    if (!window.ResizeObserver) return;
    const observer = new ResizeObserver(update);
    observer.observe(parent);
    parent.querySelectorAll("button").forEach(button => observer.observe(button));
    return () => observer.disconnect();
  }, [selected]);
  return <div ref={rule} className="selection-rule" aria-hidden="true" />;
}
