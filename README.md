# Prop Kit

Prop Kit is a shelf of modular 3D street scenery built one file at a time.
Turn a prop, inspect its attachment point, or see every accepted piece in
one street. The shelf credits the builder and links to the prop's source
JSON for reuse.

**Your name beside a prop on the shelf.** Prop Kit shows your public handle beside the accepted prop that visitors can inspect on the shelf and in the shared street scene. The credit stays with that prop and appears on your contributor page.

## Contribute

Choose an open shelf slot through the Help Build desk. The 30 contribution slots range from small markers to street furniture and corner fixtures. Each illustrated brief lists a tier, build estimate, footprint and exact upward mount. The first three props are founding examples.

The [quality guide](docs/QUALITY.md) describes two checks that take effect when the updated checker goes live. Until the project publishes `tools/desk-check/showcase-profile.mjs` on its default branch, the checker compares new work with accepted neighbours. The update adds comparisons with three teaching models and a raised-outline check for showcase pieces.

Run `node --test test/quality.test.mjs` for the current construction and distance checks. Once the updated checker is published, run `node --test test/quality.test.mjs test/showcase-profile.test.mjs` to include the new comparisons and outline checks.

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

The generator writes all 33 item definitions. The optional `--witnesses` flag runs a maintainer’s private draft generator when present. The checked tier examples live in [the quality guide](docs/QUALITY.md#upcoming-comparisons-with-teaching-models). To run the tests with repository history disabled, use `PROP_KIT_NO_GIT=1 npm test`.

## How acceptance and deployment work

The read-only `desk-check` workflow runs from the trusted base checkout. It
extracts one submitted data file, validates it against the base work item,
and checks its geometry against all props already on base. The app can also
remove a single merged file through the existing guarded removal path.
A prop that passes the check is merged automatically. The program is the
only gate: nobody approves a prop by hand.

On main, the Pages workflow generates `props/index.json` from contributions
and their adding commits, refreshes the shelf and slot thumbnails, and publishes the static viewer. A public repository
can serve the same files from its Pages project subdirectory or a custom
domain. Set Pages source to GitHub Actions, require `desk-check` on main,
and give the desk app its existing branch and merge permissions.

Code is [Apache 2.0](LICENSE). Prop JSON is [CC BY 4.0](LICENSE-PROPS).
See [NOTICE](NOTICE) for attribution and the vendored renderer's licence.

## Watch the street being built

Below the piece index, choose a block under **Explore building spots**. Select a marker with a click, Enter or Space. **Claim this spot** opens the matching board card. The existing **View whole street** control opens the installed pieces together. **Happening now** lists work in progress and recent placements.

**Replay** or `?replay=1` opens the street history. Pause, move through the dates with the slider, change speed or return to live. An outline represents a former piece whose model is no longer published. If the history is unavailable, replay shows the published pieces without dates. Reduced motion starts replay paused and visitor markers hidden.

The viewer reads the project's public activity every 15 seconds while visible. The published index supplies slot briefs, credits and model paths. Each source backs off independently and stops after three consecutive failures. Reloading starts a new attempt. The optional presence module shares anonymous focus coordinates until the page is hidden, replay begins or the visitor chooses **Hide visitors**.

With an existing Playwright installation and headless Chromium, run the local interaction checks at both widths:

```sh
node tools/verify-viewer-browser.mjs
```

The checks intercept all requests. The optional sharing export uses the same installed browser plus FFmpeg. It keeps the original film and poster at `shots/replay.webm` and `shots/replay.jpg`. To render the current public edition and timeline to `shots/build-history.webm` and `shots/build-history.jpg`, run:

```sh
node tools/make-replay.mjs --published-data
```

Omit `--published-data` to render the local registry in published order without any external requests. Both tools accept `--browser=/absolute/path/to/chromium` and `--single-process`.
