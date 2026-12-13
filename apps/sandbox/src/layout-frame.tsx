import { useLayoutEffect, useRef, useState } from "react";

import type { ReactNode } from "react";
import type { LayoutId } from "./url-state";

/**
 * Hosts a view in one of the layout presets, below the control bar. Every preset renders the view at
 * the same place in the tree, so switching layouts keeps its state.
 */
export function LayoutFrame({
  layout,
  children,
}: {
  layout: LayoutId;
  children: ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState("");

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (layout !== "resizable" || !box) return;
    const observer = new ResizeObserver(() =>
      setSize(`${box.offsetWidth}×${box.offsetHeight}`)
    );
    observer.observe(box);
    return () => {
      observer.disconnect();
      // Dragging the corner sets an inline size, which must not carry over to the next preset.
      box.style.width = "";
      box.style.height = "";
    };
  }, [layout]);

  return (
    <main className="frame-host" data-layout={layout}>
      {layout === "flex" && <header className="frame-header">Header</header>}
      {layout === "resizable" && (
        <output className="frame-size" aria-label="Frame size">
          {size}
        </output>
      )}
      <div ref={boxRef} className="frame-box">
        {children}
      </div>
      {layout === "flex" && <footer className="frame-footer">Footer</footer>}
    </main>
  );
}
