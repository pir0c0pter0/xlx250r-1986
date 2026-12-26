import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const raw = gunzipSync(readFileSync("docs/xlx.glb.gz"));
const glb = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)));
const groups = glb.nodes.filter((n) => n.extras?.gname);
test("GLB 2.0 autocontido, sem caminhos privados", () => {
  assert.equal(raw.subarray(0, 4).toString(), "glTF");
  assert.equal(raw.readUInt32LE(4), 2);
  assert.equal(raw.readUInt32LE(8), raw.length);
  assert.ok(!glb.images?.length && glb.buffers.every((x) => !x.uri));
  assert.doesNotMatch(
    JSON.stringify(glb),
    /\/root\/|\/sdcard\/|content:\/\/|IMG_20|photos\.app|file:\/\//,
  );
  const rear = groups.find((o) => o.extras.gname === "Para-lama traseiro");
  const names = rear.children.map((i) => glb.nodes[i].name);
  assert.ok(names.includes("Modelo XLX") && names.includes("Modelo 250R"));
});
test("131 conjuntos com oito posições e todas as peças presentes", () => {
  assert.equal(groups.length, 131);
  assert.equal(
    groups.reduce((count, g) => count + g.children.length, 0),
    1822,
  );
  for (const g of groups) {
    const { pose, cat } = g.extras;
    assert.ok(pose.length === 24 && pose.every(Number.isFinite));
    assert.ok(pose.slice(0, 3).every((x) => x === 0));
    assert.ok(cat >= 1 && cat <= 19);
    for (const ix of g.children) assert.ok(glb.meshes[glb.nodes[ix].mesh]);
  }
  for (const n of [
    "Painel",
    "Grade do farol",
    "Pedal de partida",
    "Primário • fundição",
    "Secundário • fundição",
  ])
    assert.ok(groups.some((g) => g.extras.gname === n));
});
test("a página usa arquivos locais e o pacote compilado", () => {
  assert.equal(
    readFileSync("src/index.html", "utf8"),
    readFileSync("docs/index.html", "utf8"),
  );
  for (const name of ["app.js", "moto.webp", "icone.svg", "THIRD-PARTY.txt"])
    assert.ok(readFileSync("docs/" + name).length > 0);
});
test("o mesmo descompactador e leitor 3D do navegador abrem a cena", async () => {
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const { gunzipSync: decode } = await import(
    "three/addons/libs/fflate.module.js"
  );
  const { scene } = await new GLTFLoader().parseAsync(
    decode(readFileSync("docs/xlx.glb.gz")).buffer,
    "",
  );
  assert.equal(scene.children.length, 131);
  const rear = scene.children.find(
    (g) => g.userData.gname === "Para-lama traseiro",
  );
  assert.deepEqual(
    rear.children
      .map((o) => o.userData.part)
      .filter((name) => /^(Modelo|Inscrição)/.test(name))
      .sort(),
    ["Inscrição • B R A S I L", "Inscrição • BR", "Modelo 250R", "Modelo XLX"],
  );
});
