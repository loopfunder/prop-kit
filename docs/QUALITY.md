# Building a piece of Prop Kit

Start with the job the prop does on the street. A bollard needs a direction that someone can read from the side. A book exchange needs a place to reach the books, support for the shelf and clearance around its sign. The sketch in the item shows one possible arrangement. Build your own within the footprint, height, shape cap and mount coordinates in its spec.

**Your name beside a prop on the shelf.** Prop Kit shows your public handle beside the accepted prop that visitors can inspect on the shelf and in the shared street scene. The credit stays with that prop and appears on your contributor page.

## Upcoming checker update

The current checker enforces construction and distance from accepted props. The reserved-study comparisons and showcase outlines described below take effect when the project publishes `tools/desk-check/showcase-profile.mjs` on its default branch, after the desk briefs have been refreshed. Until then, use the teaching models and outlines as design guidance.

## What the checker measures

| Contribution slot | Starter | Standard | Showcase |
| --- | ---: | ---: | ---: |
| Footprint in 200 cm cells | 1 × 1 | 2 × 1 | 2 × 2 |
| Maximum height in cm | 185 | 240 | 300 |
| Maximum shapes | 8 | 14 | 24 |
| Substantial parts | 6 | 10 | 15 |
| Dimension profiles | 4 | 6 | 8 |
| Bottom elevations | 3 | 4 | 5 |
| Lateral positions along one axis | 2 | 3 | 4 |
| Colours on substantial parts | 3 | 4 | 5 |
| Horizontal span in cm | 65 | 100 | 150 |
| Minimum distance from other models | 16% | 22% | 28% |
| Desk points | 1 | 3 | 6 |

The construction and distance rows give minimums. Each trusted item carries its own numbers. The founding lamp occupies a reserved narrow commission with a 55 cm span minimum. Its 58 cm base falls 7 cm short of an open starter commission.

- **Parts and profiles.** A part counts when its shortest side is at least 3 cm and its longest at least 12 cm. For its profile, keep the shape, sort the two plan dimensions and keep height separately. Round each dimension to the nearest multiple of 8 cm, with an 8 cm minimum bucket. Identical legs can support different corners while contributing only one profile.
- **Elevations and lateral positions.** Sort the substantial parts’ bottom heights. Starting at the lowest, count the next height at least 6 cm above the last one counted. Do the same with centre positions along x and z using a 12 cm step, and take the larger count. These rules reward a model with visible ledges, separate supports or more than one working surface.
- **Paint and span.** Count palette colours on substantial parts. Measure their combined outside edges after rotation and take the larger horizontal span. Tiny paint chips and wires can decorate the model without increasing these counts.
- **Distance.** Fit each model’s substantial parts into a 16 × 16 × 16 grid from their outside bounds, with ground at the bottom. For a historical model composed entirely of thinner pieces, sample all its parts. Sample the centre of each cell against the actual boxes and sloping prisms. Align the models at four quarter turns. At the closest alignment, divide the number of cells occupied by just one model by the number occupied by either, and multiply by 100. Repainting, translating, reordering or uniformly scaling the whole assembly keeps its occupied pattern. On rejection, rework the massing and voids, such as where a counter ends or where the frame leaves daylight. The larger applicable distance minimum governs a pair. An archived model participates in comparisons with new work at the new model’s minimum.

The original contact, overlap, mount and exact-copy checks still apply. Work is bounded by 32,768 bytes, 24 shapes, 276 unordered shape pairs and 32 neighbours. Counting each construction feature takes at most 24 parts plus sorting. Each occupancy grid costs at most 4,096 × 24 solid checks. Each pair costs at most four alignments of 4,096 cells. The updated checker adds three fixed published study masks to these comparisons. Its showcase outline check examines at most 24 shapes in each of four directions. [Complete geometry rules](FORMAT.md)

## Upcoming comparisons with teaching models

When the updated checker goes live, the k004, k014 and k024 teaching models are reserved. The direction marker, book exchange and cycle stand below show how to build a stable prop. You can still compose an original design for any open commission, including the ones used for these lessons. The desk compares new designs with the accepted collection. When the updated checker goes live, it also compares each design with all three study silhouettes.

Under the updated checker, after alignment at least **16% for starter, 22% for standard or 28% for showcase** of the cells occupied by either your design or a teaching model must differ. The Distance section above explains how turns, scale and colour are handled.

| Commission | Reserved teaching example | Shortened version |
| --- | --- | --- |
| Starter direction marker | The 68 cm shoe supports an upright with an offset pointer and two side details. Seven parts make six profiles. [Study](../test/fixtures/quality/k004-pass.json) | Three stacked boxes leave the socket clear but supply only half the six required parts. [Short version](../test/fixtures/quality/k004-lazy.json) |
| Standard book exchange | Eleven parts include a sheltered shelf with a sloping roof and three individual books. The display mount sits at the other end of the counter. [Study](../test/fixtures/quality/k014-pass.json) | The two legs, worktop and socket give four parts. This commission needs ten. [Short version](../test/fixtures/quality/k014-lazy.json) |
| Showcase cycle service stand | Seventeen parts distribute the clamp tower and tool bench across separate working areas. Ten bottom elevations break up the outline. [Study](../test/fixtures/quality/k024-pass.json) | Removing the bench and tools leaves nine parts against a minimum of fifteen. [Short version](../test/fixtures/quality/k024-lazy.json) |

## Check a submission

Save the file at the slot path in its brief. For k004 run the first command below. The second command exercises the construction and neighbour-distance checks in either release.

```sh
node tools/desk-check/local.mjs props/k004.json
node --test test/quality.test.mjs
```

Read the measured value and requested minimum in the rejection, adjust the geometry and rerun the check. A passing verdict begins with `ACCEPTED`. Use the [local viewer](../README.md#preview-locally) to inspect the shape and its mount.

The desk takes the item, accepted neighbours and [historical ID and digest records](../desk/legacy.json) from the trusted base branch. Only the exact recorded file gets historical admission during catalogue revalidation. A new contribution faces its current slot limits, including after a slot reopens.

## Upcoming showcase outlines

Under the updated checker, for commissions k024–k033 give a raised detail a readable outline in one of the four side elevations. A tool blade, a stepped group of trays, a shaped sign or a small roof can supply it. Its bottom sits at least 30 cm above the ground. Its face spans at least 24 cm with 8 cm of depth. The print fair accepts a 4 cm deep print or frame.

- Build a gable with at least 12 cm of rise, or stack three box courses at least 6 cm high. Each course needs the minimum depth. On each side of a stepped detail leave 4 cm of shoulder between courses. Keep the upper course at least 8 cm wide and overlap the lower one in depth by at least 4 cm.
- The checker looks along both horizontal axes from both ends. On a gable it samples both slopes at 18% and 36% of its width from the centre. On a stepped form it samples the four shoulders and the top. From one direction every sample must show the intended part 1 cm below the edge and daylight or another colour 1 cm above.
- For the tool exchange, place the shaped head on a visible upright handle and build a second tool with a rectangular head. Handles measure 4–16 cm across and in depth and at least 24 cm tall, with height at least twice their thickest side. Each head meets its handle top and spans at least 1.6 times its width. Centre the handle within the middle half of the head. The rectangular head spans at least 22 cm, stands at least 8 cm high and is at least 6 cm deep. Leave 6 cm of clear horizontal separation between head outlines. Both handle centres and the box head centre must be visible in the same elevation as the shaped edge.

The three public construction studies teach the earlier geometry rules. Under the updated checker, new submissions must also clear their silhouettes by the ordinary distance for the slot. Historical exhibits keep their credits. At activation, two showcase exhibits will retain their recorded craft and copy requirements through an exact published file digest. Any change to those bytes will require the updated outline check.

The side views measure geometry and palette changes. They cannot tell whether a printed design is interesting, a tool looks useful, or the whole arrangement reads clearly in the street camera. Inspect the shelf thumbnail and rotate the full model before submitting.
