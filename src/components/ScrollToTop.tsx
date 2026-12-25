import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

export default function ScrollToTop() {
  const { pathname, hash, key } = useLocation();
  const navigation = useNavigationType();
  const previousPath = useRef(pathname);
  const positions = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const routeChanged = previousPath.current !== pathname;
    previousPath.current = pathname;
    const history = positions.current;
    const backTo = routeChanged && navigation === "POP" ? history.get(key) : undefined;
    const main = document.getElementById("main-content");
    main?.setAttribute("tabindex", "-1");
    if (backTo !== undefined || !hash) window.scrollTo(0, backTo ?? 0);

    const remember = () => {
      history.set(key, window.scrollY);
      if (history.size > 50) history.delete(history.keys().next().value!);
    };
    const frame = window.requestAnimationFrame(() => {
      if (backTo !== undefined) {
        if (routeChanged) main?.focus({ preventScroll: true });
        window.scrollTo(0, backTo);
      } else if (hash) {
        let id = hash.slice(1);
        try { id = decodeURIComponent(id); } catch { /* Keep a literal percent sign. */ }
        const target = document.getElementById(id);
        if (target) {
          if (!target.matches("a, button, input, select, textarea, [tabindex]")) target.setAttribute("tabindex", "-1");
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: "start" });
        }
      } else if (routeChanged) main?.focus({ preventScroll: true });
      remember();
      window.addEventListener("scroll", remember, { passive: true });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", remember);
    };
  }, [pathname, hash, key, navigation]);

  return null;
}
