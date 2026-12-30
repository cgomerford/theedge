# Ballpark 3D kit

- `web/` the viewer. `flight.js` (physics) and `ballpark.js` (3D scene) are plain scripts with no build step.
- `build_lidar_park.py` turns public USGS laser scans into a `.glb` model of a real park.
- `web/parks.json` 30 parks: fence, heights, location, azimuth, altitude, scan name.
- `web/homers.json` 180 home runs from the 2026 regular season.

## Make a real park model

One-time setup (Python 3.9, kept outside iCloud):

    /usr/bin/python3 -m venv ~/ballpark-scans/venv
    ~/ballpark-scans/venv/bin/pip install numpy scipy requests "laspy[lazrs]" pyproj trimesh pillow

Then, from this folder:

    ~/ballpark-scans/venv/bin/python check_alignment.py PHI       # scan wall against parks.json, in feet
    ~/ballpark-scans/venv/bin/python build_lidar_park.py PHI --raw
    ~/ballpark-scans/venv/bin/python build_stands.py PHI          # measure the decks -> web/stands/PHI.json
    ~/ballpark-scans/venv/bin/python compare_stands.py PHI        # score the rebuilt model against the scan
    python3 -m http.server --directory web                        # open http://localhost:8000

The model is written to `web/models/` and used when the park has `"model"` in `web/parks.json`.
Downloads are cached in `~/ballpark-scans`. PHI uses the City of Philadelphia 2022 scan from NOAA.
Parks with `"stands"` get seating rebuilt from measurements (needs Node for the two scripts above). Add `?raw`
to the address to see the raw scan instead. `web/stands/<ID>_outline.json` is the outer wall, traced by hand.
The field and fence stay as measured.

## Status

The builder has been tested only on an artificial scan with a known answer (home plate found within 3 ft,
rotation within 0.3 degrees). It has not yet been run against the live USGS files.
Toronto and Miami have no scan in the index. Retractable-roof parks and Tropicana Field may have been scanned
with the roof shut. The Globe Life Field scan (2018) predates the finished park. The script skips a park when
it cannot see a field that matches the fence line.

## Credits

Outlines: GeomMLBStadiums, copyright 2018 Ben Dilday, MIT licence. Scans: USGS 3D Elevation Program, public domain.
Data: Baseball Savant and MLB Stats API.
