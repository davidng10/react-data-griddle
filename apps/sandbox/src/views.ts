import { lazy } from "react";

import { PlaygroundView } from "./playground-view";

import type { ComponentType } from "react";

export type ViewEntry = { id: string; label: string; Component: ComponentType };

const EXAMPLES_ROOT = "../../docs/examples/";

// Every docs example is built here, so an example that imports docs-only modules fails the build.
const examples = import.meta.glob<{ default: ComponentType }>(
  "../../docs/examples/**/*.tsx"
);

export const VIEWS: ViewEntry[] = [
  { id: "playground", label: "Playground", Component: PlaygroundView },
  ...Object.entries(examples)
    .map(([path, load]) => {
      const name = path.slice(EXAMPLES_ROOT.length, -".tsx".length);
      return { id: `example:${name}`, label: name, Component: lazy(load) };
    })
    .sort((a, b) => a.id.localeCompare(b.id)),
];
