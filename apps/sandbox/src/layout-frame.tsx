import { useEffect, useRef, useState } from "react";

import type { ReactNode } from "react";
import type { LayoutId } from "./url-state";

/** Hosts a view in one of the layout presets, below the control bar. */
export function LayoutFrame({
  layout,
  children,
}: {
  layout: LayoutId;
  children: ReactNode;
}) {
  return (
    <main className="frame-host" data-layout={layout}>
      <Frame layout={layout}>{children}</Frame>
    </main>
  );
}

function Frame({
  layout,
  children,
}: {
  layout: LayoutId;
  children: ReactNode;
}) {
  switch (layout) {
    case "full":
      return <div className="frame-full">{children}</div>;
    case "flex":
      return (
        <div className="frame-flex">
          <header className="frame-flex-header">Header</header>
          <div className="frame-flex-content">{children}</div>
          <footer className="frame-flex-footer">Footer</footer>
        </div>
      );
    case "fixed":
      return <div className="frame-fixed">{children}</div>;
    case "resizable":
      return <ResizableFrame>{children}</ResizableFrame>;
    case "unsized":
      // Nothing may size this one: it shows the grid in a parent with no height.
      return <div>{children}</div>;
  }
}

function ResizableFrame({ children }: { children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState("");

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() =>
      setSize(`${box.offsetWidth}×${box.offsetHeight}`)
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="frame-resizable">
      <output className="frame-resizable-size" aria-label="Frame size">
        {size}
      </output>
      <div ref={boxRef} className="frame-resizable-box">
        {children}
      </div>
    </div>
  );
}
