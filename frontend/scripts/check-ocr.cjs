const fs = require('fs');
const {execFileSync} = require('child_process');
const before = require('../package-lock.json').packages;
execFileSync('npm',['install','--package-lock-only','--no-audit','--ignore-scripts','--legacy-peer-deps','tesseract.js@6.0.1','@tesseract.js-data/eng@1.0.0'],{stdio:'inherit'});
const lock = JSON.parse(fs.readFileSync('package-lock.json')).packages;
for (const [path,info] of Object.entries(lock)) if (!before[path] || (path && before[path].version!==info.version)) console.log('OCRDEP '+JSON.stringify([path,info]));