// Run with Node. Uses the viewer's own code, so the Python scripts see exactly what the browser builds.
//   node ring.js stations PHI     -> the stations around the field
//   node ring.js mesh PHI         -> the triangles built from web/stands/PHI.json
const fs = require('fs'), path = require('path');
global.window = global;
global.THREE = { ColorManagement: {} };
require('./web/flight.js');
require('./web/ballpark.js');
const [what, id] = process.argv.slice(2);
const park = JSON.parse(fs.readFileSync(path.join(__dirname, 'web/parks.json'))).find(p => p.id === id);
if (what === 'stations') process.stdout.write(JSON.stringify(Ballpark.ring(park)));
else {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'web/stands', id + '.json')));
  const m = Ballpark.measured(data);
  process.stdout.write(JSON.stringify({ pos: m.pos.map(v => Math.round(v * 100) / 100), kind: m.kind }));
}
