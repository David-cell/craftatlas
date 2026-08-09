const fs = require('fs');
let f = fs.readFileSync('src/components/MapExperience.tsx', 'utf8');

// Change disableClusteringAtZoom from 13 to 14 (maxZoom) so clusters never fully dissolve
// Instead, they keep breaking into smaller clusters until max zoom
f = f.replace('disableClusteringAtZoom: 13,', 'disableClusteringAtZoom: 14,');

// Normalize line endings
f = f.replace(/\r?\n/g, '\r\n');

fs.writeFileSync('src/components/MapExperience.tsx', f);
console.log('disableClusteringAtZoom: 14');
