import { useEffect, useLayoutEffect, useState } from "react";

import { ControlBar } from "./control-bar";
import { LayoutFrame } from "./layout-frame";
import { PlaygroundView } from "./playground-view";
import { parseLayout, parseTheme, serializeUrlState } from "./url-state";

import "@/app/grid-dark.css";
import "./sandbox.css";

export default function App() {
  const [layout, setLayout] = useState(() => parseLayout(location.search));
  const [theme, setTheme] = useState(() => parseTheme(location.search));
  // Changing the key remounts the view, so the grid creates its stores again.
  const [mountKey, setMountKey] = useState(0);
  const remount = () => setMountKey((key) => key + 1);

  useEffect(() => {
    history.replaceState(null, "", serializeUrlState({ layout, theme }));
  }, [layout, theme]);

  // On <html>, where the dark theme and the grid's open editor look for it.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  return (
    <ControlBar
      layout={layout}
      onLayoutChange={setLayout}
      theme={theme}
      onThemeChange={setTheme}
      onRemount={remount}
    >
      <LayoutFrame layout={layout}>
        <PlaygroundView key={mountKey} />
      </LayoutFrame>
    </ControlBar>
  );
}
