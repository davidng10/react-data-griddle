import { useEffect, useState } from "react";

import { ControlBar } from "./control-bar";
import { LayoutFrame } from "./layout-frame";
import { PlaygroundView } from "./playground-view";
import { parseState, serializeState } from "./url-state";

import "./sandbox.css";

const VIEWS = [
  { id: "playground", label: "Playground", Component: PlaygroundView },
];

export default function App() {
  const [state, setState] = useState(() =>
    parseState(
      location.search,
      VIEWS.map((view) => view.id)
    )
  );
  // Changing the key remounts the view, so the grid creates its stores again.
  const [mountKey, setMountKey] = useState(0);
  const remount = () => setMountKey((key) => key + 1);

  useEffect(() => {
    history.replaceState(null, "", serializeState(state));
  }, [state]);

  const { Component: View } =
    VIEWS.find((view) => view.id === state.view) ?? VIEWS[0];

  return (
    <ControlBar
      state={state}
      views={VIEWS}
      onChange={setState}
      onRemount={remount}
    >
      <LayoutFrame layout={state.layout}>
        <View key={`${state.view}:${mountKey}`} />
      </LayoutFrame>
    </ControlBar>
  );
}
