# Ballpark 3D kit

- `web/` the viewer. `flight.js` (physics) and `ballpark.js` (3D scene) are plain scripts with no build step.
- `build_lidar_park.py` turns public USGS laser scans into a `.glb` model of a real park.
- `web/parks.json` 30 parks: fence, heights, location, azimuth, altitude, scan name.
- `web/homers.json` 180 home runs from the 2026 regular season.

## Make a real park model

    pip3 install numpy scipy requests "laspy[lazrs]" pyproj trimesh
    python3 build_lidar_park.py PHI

Then:

1. Move `models/PHI.glb` into `web/models/`.
2. Add `"model": "models/PHI.glb"` to PHI in `web/parks.json`.
3. Run `python3 -m http.server --directory web` and open http://localhost:8000

The scan replaces the drawn seating. The field and fence stay as measured.

## Citizens Bank Park

`web/parks/phi.js` is the finished park. It is built from named parts (decks, canopy, towers, pavilions) at sizes measured
in the City of Philadelphia 2022 scan, not from a mesh of the scan. Compared with the scan on a 3 ft grid:
seating and roof within a median 0.5 ft (91% within 5 ft), lower bowl 1.1 ft (99%), left field 0.9 ft (84%), all structures 0.6 ft (88%).
Any park with a function in `window.ParkModels[ID]` is used in place of the generic stands.

Drawn by eye: colours, window patterns, trees, columns and floors hidden from above, dugouts.
The scoreboard is the size it was in March 2022.

## Credits

Outlines: GeomMLBStadiums, copyright 2018 Ben Dilday, MIT licence. Scans: City of Philadelphia 2022 via NOAA (licence not stated on the pages checked); USGS 3D Elevation Program, public domain.
Data: Baseball Savant and MLB Stats API.
