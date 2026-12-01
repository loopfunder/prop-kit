# Prop file format

A contribution is one non-executable regular UTF-8 JSON file at the `slot_path` in your work
item, such as `props/k004.json`. The open slots run from `k004` to `k033`.
Read the [quality floor and worked studies](QUALITY.md) alongside the matching `desk/items/<id>.json` before building. Its `spec` fixes the
footprint in cells, maximum height in centimetres, maximum shape count and
the one attachment name and position. CI reads this file from the base branch.

## Complete example

The Marigold stall is the founding prop at `props/k002.json`. Its gable turns
90 degrees above the rear beam. A shorter post at the front right carries
the exposed sign mount. For a new slot, use the dimensions and attachment in its
own work item.

```json
{
  "id": "k002",
  "title": "Marigold stall",
  "attachment": { "name": "sign-mount", "position": [100, 158, 38] },
  "primitives": [
    { "shape": "box", "size": [289, 7, 145], "position": [-9, 0, 1], "color": "#909b91" },
    { "shape": "box", "size": [14, 147, 14], "position": [-132, 7, -43], "color": "#45675a" },
    { "shape": "box", "size": [14, 147, 14], "position": [114, 7, -43], "color": "#45675a" },
    { "shape": "box", "size": [14, 147, 14], "position": [-132, 7, 57], "color": "#45675a" },
    { "shape": "box", "size": [22, 136, 22], "position": [100, 7, 38], "color": "#45675a" },
    { "shape": "box", "size": [34, 15, 26], "position": [100, 143, 38], "color": "#dca44e" },
    { "shape": "box", "size": [269, 12, 26], "position": [-9, 154, -43], "color": "#263b3b" },
    { "shape": "prism", "size": [84, 36, 287], "position": [-9, 166, -39], "rotation_y": 90, "color": "#b96546" },
    { "shape": "box", "size": [12, 72, 43], "position": [-99, 7, 26], "color": "#263b3b" },
    { "shape": "box", "size": [12, 72, 43], "position": [62, 7, 26], "color": "#263b3b" },
    { "shape": "box", "size": [195, 9, 52], "position": [-18, 79, 26], "color": "#e6d2aa" },
    { "shape": "box", "size": [33, 14, 31], "position": [-82, 88, 25], "color": "#dca44e" },
    { "shape": "box", "size": [39, 18, 30], "position": [-15, 88, 25], "color": "#dca44e" },
    { "shape": "box", "size": [35, 11, 28], "position": [53, 88, 25], "color": "#b96546" },
    { "shape": "box", "size": [29, 6, 26], "position": [-82, 102, 25], "color": "#e6d2aa" },
    { "shape": "box", "size": [35, 6, 26], "position": [-15, 106, 25], "color": "#e6d2aa" }
  ]
}
```

## File and fields

The file is at most 32,768 bytes. Save it without a byte order mark or NUL.
Use strict JSON with no comments, trailing commas, duplicate keys or unknown
fields. The keys `__proto__`, `constructor` and `prototype` are forbidden.
The maximum nesting depth is four containers including the root. Write every
number as a literal safe decimal integer, such as `-4` or `25`. Decimal points
and exponents are invalid. `-0` means zero. Data fields accept no URLs or
references to other files.

| Field | Required value |
| --- | --- |
| `id` | Slot ID, exactly the filename without `.json`. |
| `title` | 1–60 Unicode characters. Start with a letter or number. End with a letter, number or combining mark. Inside, use letters, numbers, combining marks, ASCII spaces, commas, hyphens or straight or curly apostrophes. Invisible formatting characters are disallowed. |
| `attachment` | Object with exactly `name` and `position`. Copy both values exactly from `spec.attachment`. |
| `primitives` | Array of 1 to `spec.max_shapes` objects. Order is immaterial. |

Every primitive has these fields.

| Field | Required value |
| --- | --- |
| `shape` | `box` or `prism`. A prism is a triangular gable extruded along its local z axis, with its ridge centred above its base. |
| `size` | `[width, height, depth]` in centimetres, each 1–400. Width is along local x before rotation. |
| `position` | `[x, y, z]` in centimetres, each −400 to 400. It locates the centre of the bottom face. |
| `color` | Exact lowercase hex from the shared palette below. |
| `rotation_y` | Optional. 0, 90, 180 or 270 degrees about the centre of the bottom face. Default 0. A 90-degree turn maps local +z to world +x. |

| Color | Hex | Color | Hex |
| --- | --- | --- | --- |
| Ink | `#263b3b` | Ochre | `#dca44e` |
| Pine | `#45675a` | Cream | `#e6d2aa` |
| Teal | `#317d79` | Plum | `#725362` |
| Rust | `#b96546` | Stone | `#909b91` |

## Geometry

- One cell is 200 cm square. The footprint is centred at x = z = 0. The
  x bounds are ±100 times the first footprint value and z bounds are ±100
  times the second. All rotated shapes must stay inside those bounds,
  including at half-centimetre edges. Touching the perimeter is allowed.
- The ground is y = 0. Every shape is at or above it and at or below
  `spec.max_height`. A shape with a higher bottom must have positive-area
  contact with the flat top of at least one box directly below. Exact
  edge or point contact, walls, slopes and ridges do not count as support.
  A prism can rest on a box. Every shape's chain of support reaches the ground.
- Solid interiors must be disjoint. Touching faces, edges and corners is
  allowed. The test uses the slopes of a prism, including when two parts'
  bounding boxes intersect but their solids are clear.
- The attachment is one upward-facing point. It lies strictly inside a
  box's top face at the specified height. The point and the vertical ray
  above it must be clear of all solids extending higher, including their
  edges and corners. The attachment has
  no physical size. The shelf can display the point and its coordinates.
- Boxes use twelve triangles and prisms use eight. The shape cap limits the
  rendered prop to at most 288 triangles.
- Verification rejects inputs that exceed the byte budget. The work after
  parsing is capped at 24 shapes, 276 unordered shape pairs, four geometric
  fingerprints per prop and 32 other base slots. An unreadable or invalid
  merged prop, or two merged props with identical geometry under the copy
  rules below, blocks verification until the base is repaired.

## What counts as a copy

The checker compares the exact set of geometric primitives to each
already merged prop in the base checkout, excluding the current filename
for local preview of an existing file. It ignores the ID, title, paint,
attachment and primitive order. Shape, dimensions, height above ground and
relative horizontal positions count. All four quarter turns and any shared
horizontal translation are equivalent. A box with width and depth swapped
and a quarter turn applied is equivalent to the original box. A prism has
the same geometry after a half turn about its own centre. Mirrors are
distinct unless the geometry also matches a checked turn and translation.
Stacking the same primitive over itself fails the interior-overlap check.
After the exact comparison, the checker also measures the occupied volume of both models.
Subdividing a solid, nudging its dimensions or repainting it can leave the new assembly
too close to its neighbour. Each item sets its own distance and construction minimums.
See the [quality guide](QUALITY.md) for examples and the sampling budget.

## Check and preview

Save the file at its real slot in your checkout and run Node 22 or later.

```sh
node tools/desk-check/local.mjs props/k004.json
npm run registry
npm run serve
```

The check prints `ACCEPTED: k004 (...)` with its shape count, triangle
count, height and footprint. It cannot inspect the pull request diff or
title from a working file. Open `http://localhost:8080/#k004` to inspect
the prop, rotate it and show the mount. Use `npm run registry -- --no-history`
for a preview in a folder without repository metadata.

Start at the specified attachment, make a cap whose top contains it, then
work down to a broad foot or two separated legs. A readable silhouette and
two or three colors travel well between scenes. Use a prism for an awning or
gable, and view every side before submitting. The checker models contact
and clearance. Nobody reviews a prop by hand, so judge balance, appearance,
intent, function and originality yourself before you submit.
