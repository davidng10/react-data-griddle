import { useEffect, useState } from "react";

import { ControlBar } from "./control-bar";
import { LayoutFrame } from "./layout-frame";
import { PlaygroundView } from "./playground-view";
import { parseLayout, serializeLayout } from "./url-state";

import "./sandbox.css";

export default function App() {
  const [layout, setLayout] = useState(() => parseLayout(location.search));
  // Changing the key remounts the view, so the grid creates its stores again.
  const [mountKey, setMountKey] = useState(0);
  const remount = () => setMountKey((key) => key + 1);

  useEffect(() => {
    history.replaceState(null, "", serializeLayout(layout));
  }, [layout]);

  return (
    <ControlBar layout={layout} onLayoutChange={setLayout} onRemount={remount}>
      <LayoutFrame layout={layout}>
        <PlaygroundView key={mountKey} />
      </LayoutFrame>
    </ControlBar>
  );
}
