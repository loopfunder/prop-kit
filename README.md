# Prop Kit

Prop Kit is a shelf of modular 3D street scenery built one file at a time.
Turn a prop, inspect its attachment point, or see every accepted piece in
one street. The shelf credits the builder and links to the prop's source
JSON for reuse.

## Contribute

Choose an open shelf slot through the Help Build desk. Each of the 30 open
items has a brief, footprint, shape and height limits, and an exact upward
mount. The first three props are examples.

1. Read the corresponding item in `desk/items/` and [the format](docs/FORMAT.md).
2. Add its one file, such as `props/k004.json`, and run the local check with
   `npm run check -- props/k004.json`.
3. Submit it through the desk, or open a pull request titled `k004` with only
   that one addition. Use the public `lease_ref` on the PR's Lease line.
   See [the contribution rules](CONTRIBUTING.md).

The desk link from the viewer goes to the [Prop Kit board](https://loopfunder.com/help-build/prop-kit).

## Preview locally

Use Node 22 or later. The viewer is a static site using the pre-existing
local renderer. It needs an HTTP file server and a WebGL 2 browser for the
3D view. Metadata and downloads are available without WebGL 2.

```sh
npm run registry
npm run serve
```

Open `http://localhost:8080/`. Drag to orbit and scroll to zoom, or use the
labelled keyboard controls. Choose a prop from the shelf to open its
`#k###` link. Use `npm run registry -- --no-history` when previewing a
folder without repository metadata. Regenerate the index after editing props.

```sh
npm test
node tools/desk-check/make-items.mjs
```

The generator writes all 33 item definitions. Maintainer checkouts with the
private proof designs in `witnesses/` can regenerate them with `--witnesses`. To test
without invoking repository tooling, use `PROP_KIT_NO_GIT=1 npm test`.

## How acceptance and deployment work

The read-only `desk-check` workflow runs from the trusted base checkout. It
extracts one submitted data file, validates it against the base work item,
and checks its geometry against all props already on base. The app can also
remove a single merged file through the existing guarded removal path.
Creator-review items follow the desk's review window. Review covers the
visual brief, craft, suitability and rights.

On main, the Pages workflow generates `props/index.json` from contributions
and their adding commits and publishes the static viewer. A public repository
can serve the same files from its Pages project subdirectory or a custom
domain. Set Pages source to GitHub Actions, require `desk-check` on main,
and give the desk app its existing branch and merge permissions.

Code is [Apache 2.0](LICENSE). Prop JSON is [CC BY 4.0](LICENSE-PROPS).
See [NOTICE](NOTICE) for attribution and the vendored renderer's licence.
