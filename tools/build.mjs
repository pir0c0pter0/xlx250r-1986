import { build } from "esbuild";
import { readFile, writeFile, copyFile, mkdir } from "node:fs/promises";
await mkdir("docs", { recursive: true });
await build({
  entryPoints: ["src/app.js"],
  bundle: true,
  format: "iife",
  target: ["es2022"],
  minify: true,
  outfile: "docs/app.js",
  legalComments: "inline",
});
await copyFile("src/index.html", "docs/index.html");
const lic = await readFile("node_modules/three/LICENSE", "utf8");
const fflate = await readFile(
  "node_modules/three/examples/jsm/libs/fflate.module.js",
  "utf8",
);
const notice =
  fflate.slice(0, fflate.indexOf("*/") + 2) +
  "\n" +
  (await readFile("tools/fflate-LICENSE.txt", "utf8"));
await writeFile(
  "docs/THIRD-PARTY.txt",
  lic +
    "\n\nCamdeboo Road HDRI · Poly Haven · CC0\nhttps://polyhaven.com/a/camdeboo_road\n\nfflate\n" +
    notice +
    "\n",
);
await writeFile("docs/.nojekyll", "");
