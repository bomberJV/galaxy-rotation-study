# Galaxy Rotation Study

Explore the observed light and gas motions of NGC 3198, NGC 2403, IC 2574 and DDO 154. Turn each light field from the Earth view to face-on or edge-on, trace its gas speed against the stars-and-gas prediction, and compare two dark-halo models. The full population experiment changes the assumed stellar mass for the same sample of 100 galaxies.

## Run

Use Node.js 22.2 or later. The static build and tests use the Node standard library. With the source extracted, run:

```sh
npm test
npm run build
```

Open `dist/index.html`. The galaxy fields, charts, measurements, fonts and controls work offline. In the simplified mobile viewer, swipe across the stars to turn or tilt the camera. A swipe holds the automatic orbit while you inspect the disk. Resume orbit returns to the moving camera. The adjacent `dist/source.zip` contains the rebuildable source. Copy both files to the same static web directory to host this edition. References to the original research, source survey and Galaxy Sandbox open their respective public sites.

## Observations and interpretation

The DR9 optical cutouts supply the four observed light fields. The Earth view preserves the projected survey coordinates. Depth, point brightness and perspective away from that view are modeled. SPARC adopts 75° for IC 2574’s inclination, whereas a THINGS fit gives approximately 53°, so its face-on appearance is especially uncertain. The rotating camera explores a fixed light field. The separate orbit illustration compares two recorded speeds at one radius on a shared clock.

The four example curves have 162 measured radii. The working-paper selection retains 100 of the original 175 galaxies and 2,742 radii. The model comparison reads the paper's recorded results, including parameter-bound flags and the 5 km/s uncertainty floor. NFW and Burkert denote two possible dark-halo density profiles.

- [SPARC catalog and original rotation-curve references](https://astroweb.case.edu/SPARC/)
- [Working-paper source, fits and reproduction instructions](https://github.com/bomberJV/dark-matter-research/tree/3bb891e3775fa404e420bdb936e6ca9c656326ba)
- [Legacy Surveys / D. Lang (Perimeter Institute)](https://www.legacysurvey.org/acknowledgment/)
- [THINGS disk geometry](https://doi.org/10.1088/0004-6256/136/6/2648)

## Reproduce the optical assets

The four original 640-pixel cutouts are in `survey/`. Their original URLs, disk inclinations and position angles are recorded in `src/sparc-volume-data.js`. Each file in `research/` is an original frozen working-paper export. Galaxy distances and inclinations used during image preparation are listed in `survey/geometry.json`.

To regenerate the survey atlases and the four 3D light fields used by the script-free phone viewer, use Python 3.12 and install the versions in `scripts/requirements-images.txt`. Then run the following commands from the repository root.

```sh
python scripts/build-light-maps.py
python scripts/build-phone-fields.py
npm test
```

## Studio integration

The reusable modules and CSS in `src/` are the project source. For a Studio import, `npm run export:studio -- PATH_TO_STAGING` stages those files and the optical assets at `PATH_TO_STAGING/public/home/`. The site owns its public URL, header, metadata and Projects link. It can distribute `dist/source.zip` as its source download. The existing Galaxy Sandbox and dark-matter working paper retain their independent repositories.

## Credits

Brandon Frank Han-Chween Huang designed and built the study. Original code uses Apache 2.0. Original writing and research results use CC BY 4.0. Legacy Surveys imagery and both fonts retain the upstream credits and licenses in [NOTICE](NOTICE) and [licenses](licenses).

