# Changelog

## [0.2.0](https://github.com/davidng10/react-data-griddle/compare/0.1.0...v0.2.0) (2026-12-20)


### Features

* **development:** create dev sandbox for ease of development ([#9](https://github.com/davidng10/react-data-griddle/issues/9)) ([ede728e](https://github.com/davidng10/react-data-griddle/commit/ede728ea4e7094067dc818e16da2fc898c300260))
* **grid:** grid polish and refactors ([#11](https://github.com/davidng10/react-data-griddle/issues/11)) ([49c8d9d](https://github.com/davidng10/react-data-griddle/commit/49c8d9df3ce661c899c0af3901230b903f301aa2))
* **styling:** refactor to single border colour ([#13](https://github.com/davidng10/react-data-griddle/issues/13)) ([9bcbc11](https://github.com/davidng10/react-data-griddle/commit/9bcbc115d10e2b9beae5320fc0ca17bb4d6f601f))

## 0.1.0 — 2026-10-11

Initial experimental release of Data Griddle - a React data grid. Public APIs.

- Virtualized rows and center columns, with left and right frozen columns.
- Cell navigation, range selection, checkbox row selection and stable-ID imperative focus.
- Built-in and custom editors, synchronous validation and asynchronous commit handlers.
- Mouse and touch resizing and within-zone reordering, including a floating header preview.
- Touch hold-and-drag selection and double-tap editing.
- Custom cell/header/checkbox rendering, CSS theme variables, controlled and uncontrolled state.
- Initial loading, retained-data refresh and empty-result presentation.

Requires matching React/React DOM `^18.3.1 || ^19.2.6` and an explicit import of
`data-griddle/styles.css`. Documentation is provided in the README and repository guides.

### Known limitations

- Automated packed-consumer verification covers desktop Chromium, Vite and both Next.js routers;
  it does not establish a full browser, physical-device or screen-reader support matrix.
- Some iPhone Safari gestures have maintainer confirmation; Android, mobile IME, zoom,
  forced colors and assistive-technology coverage remain incomplete.
- Keyboard column resizing/reordering and pen drag gestures are outside this release's scope.
- Applications must adapt frozen columns to narrow layouts and provide any nonvirtualized table view.
- No grid-level sorting, filtering or clipboard API; applications own their data and persistence.

See [verification evidence](./docs/PACKAGE_VERIFICATION.md),
[accessibility limitations](./docs/MANUAL_TESTING.md) and the [release checklist](./docs/RELEASING.md).
