# Saffron Yard

An original curated study for the Prop Kit showcase. Modelled in metres.

## Rebuild

Extract the source ZIP into an empty folder and run the following command from that folder with Blender 5.3.0 on your PATH. The scripts use Blender's bundled Python and glTF exporter.

    blender --background --factory-startup --python-exit-code 1 --python build.py

This builds the assembled scene, writes `saffron-yard.glb`, then lights the model and renders `hero.webp` with Cycles on the CPU. Both outputs go beside the scripts. Timber markings, lettering, cloth stripes and eyelets are geometry. Fine surface grain in the photograph comes from procedural shaders created after export.

## Assemble

Import the GLB at unit scale. It opens as 17 individually named meshes. The two end frames stand 3 m apart on centre. The street and rear rails, the canopy, the merchant's sign and the beam balance have their own mounting pivots.

The three loaded trays have their origin at the centre of the underside. Each tray is 840 × 540 mm. Each bay is 850 × 550 mm inside the battens. Move any tray along the counter by 880 mm to reach the adjacent bay. The seating plane is 1 m above the ground. Move the occupant out of a bay before fitting its replacement.

The packing crate supports the glazed amphora. The stool, both jars and the water crock can be selected and placed separately. Each has a pivot on its seating surface.

## Reuse and credit

Credit the model and render as **Saffron Yard, Prop Kit showcase**. Original model and render are offered under CC BY 4.0, the same art licence used by the project's prop catalogue. Build scripts use the project's Apache 2.0 code licence. Both licence texts are included in the source archive.
