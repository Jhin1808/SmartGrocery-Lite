const fs = require("node:fs");
const path = require("node:path");

const destination = path.join(process.argv[2], "ocr");
fs.mkdirSync(destination, { recursive: true });
for (const file of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
]) {
  fs.copyFileSync(path.join("node_modules", file), path.join(destination, path.basename(file)));
}
