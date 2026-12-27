import { modes, fitView } from "../src/views.js";
import { Box3, Vector3, Quaternion } from "three";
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
test("158 conjuntos com oito posições e todas as peças presentes", () => {
  assert.equal(groups.length, 158);
  assert.equal(
    groups.reduce((count, g) => count + g.children.length, 0),
    5356,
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
  for (const name of [
    "app.js",
    "moto.webp",
    "traseira.webp",
    "rabeta.webp",
    "lanterna.webp",
    "pisca.webp",
    "bagageiro.webp",
    "relacao.webp",
    "tambor.webp",
    "tanque.webp",
    "motor.webp",
    "farol.webp",
    "guidao.webp",
    "ignicao.webp",
    "fixadores.webp",
    "direita.webp",
    "esquerda.webp",
    "ponteira.webp",
    "coletor.webp",
    "escape.webp",
    "explodida.webp",
    "painel.webp",
    "icone.svg",
    "THIRD-PARTY.txt",
  ])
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
  assert.equal(scene.children.length, 158);
  const objects = scene.children.flatMap((group) => group.children);
  assert.equal(objects.length, 5356);
  assert.ok(objects.every((object) => object.userData.part));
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

test("28 vistas acessíveis e conjuntos da dianteira", () => {
  const html = readFileSync("docs/index.html", "utf8");
  const tabs = Array.from(
    html.matchAll(/<button\s+data-view="([^"]+)"/g),
    (m) => m[1],
  );
  assert.deepEqual(tabs.toSorted(), modes.map((m) => m.key).sort());
  assert.equal(new Set(tabs).size, 28);
  const selected = (key) =>
    groups.filter((g) => modes.find((m) => m.key === key).accept(g.extras));
  const front = selected("frente");
  assert.equal(front.length, 44);
  for (const [key, count] of [
    ["guidao", 15],
    ["esquerdo", 3],
    ["direito", 3],
    ["ignicao", 2],
    ["fixadores", 2],
    ["chave", 1],
    ["painel", 3],
    ["farol", 5],
    ["roda", 8],
    ["garfo", 12],
  ]) {
    const subset = selected(key);
    assert.equal(subset.length, count);
    assert.ok(subset.every((g) => front.includes(g)));
  }
  assert.ok(front.every((g) => !g.extras.gname.includes("traseir")));
  const rim = selected("roda").find(
    (g) => g.extras.gname === "Aro e raios • dianteira",
  );
  assert.equal(
    rim.children.filter((i) => /^Raio \d{2}/.test(glb.nodes[i].name)).length,
    36,
  );
});

test("o enquadramento considera a rotação da câmera e a separação das peças visíveis", () => {
  const group = (x, visible) => ({
    visible,
    position: new Vector3(x, 0, 0),
    children: [
      {
        geometry: {
          boundingBox: new Box3(new Vector3(-1, -2, -3), new Vector3(1, 2, 3)),
        },
      },
    ],
  });
  const center = new Vector3();
  const [w, h] = fitView(
    [group(-1, true), group(5, true), group(80, false)],
    new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2),
    center,
  );
  assert.ok(center.distanceTo(new Vector3(2, 0, 0)) < 1e-6);
  assert.ok(w >= 4 && w < 5 && h >= 8 && h < 10);
});

test("vistas explodidas de detalhe separam cada conjunto com seu próprio deslocamento", () => {
  for (const [key, count] of [
    ["guidao", 15],
    ["esquerdo", 3],
    ["direito", 3],
    ["ignicao", 2],
    ["fixadores", 2],
    ["escapamento", 6],
    ["tanque", 3],
    ["relacao", 4],
    ["balanca", 5],
    ["cubo", 8],
    ["tambor", 3],
    ["pneu", 10],
    ["prolink", 3],
    ["rabeta", 15],
    ["lanterna", 4],
    ["pisca", 3],
    ["bagageiro", 3],
  ]) {
    const view = modes.find((m) => m.key === key);
    const names = groups
      .filter((g) => view.accept(g.extras))
      .map((g) => g.extras.gname);
    assert.equal(names.length, count);
    assert.deepEqual(names.sort(), Object.keys(view.offsets).sort());
    const moves = Object.values(view.offsets);
    assert.ok(moves.every((v) => v.length === 3 && v.every(Number.isFinite)));
    assert.equal(new Set(moves.map((v) => v.join())).size, count);
    assert.deepEqual(view.frames, [0]);
  }
});

test("os punhos, a chave e os parafusos correspondem às vistas de detalhe", () => {
  const itens = (key) =>
    groups
      .filter((g) => modes.find((m) => m.key === key).accept(g.extras))
      .flatMap((g) => g.children.map((i) => glb.nodes[i].extras.part));
  const chave = itens("chave");
  assert.ok(chave.includes("Argola bipartida"));
  assert.ok(chave.every((nome) => itens("ignicao").includes(nome)));
  assert.ok(itens("ignicao").every((nome) => itens("painel").includes(nome)));
  assert.ok(itens("esquerdo").includes("Buzina • botão amarelo"));
  assert.ok(itens("direito").includes("Relevo • ENGINE"));
  assert.equal(
    itens("fixadores").filter((n) => n.startsWith("Parafuso flangeado • M8"))
      .length,
    4,
  );
});

test("a boca fica no tanque e o motor inclui os detalhes do RFVC", () => {
  const parts = (group) =>
    groups
      .find((g) => g.extras.gname === group)
      .children.map((i) => glb.nodes[i].extras.part);
  assert.ok(parts("Tanque").includes("Gargalo"));
  assert.ok(parts("Tampa e respiro").includes("Tampa de combustível"));
  assert.ok(parts("Cilindro e aletas").includes("Tubo de lubrificação"));
  assert.ok(parts("Tampa direita").includes("Domo da embreagem"));
  assert.ok(parts("Tampa esquerda").includes("Domo do alternador"));
  const motor = modes.find((m) => m.key === "motor");
  const selected = groups.filter((g) => motor.accept(g.extras));
  assert.equal(selected.length, 34);
  assert.equal(selected.flatMap((g) => g.children).length, 954);
});

test("a rabeta inclui as duas setas, a lanterna de dois filamentos e o bagageiro", () => {
  const select = (key) =>
    groups.filter((g) => modes.find((m) => m.key === key).accept(g.extras));
  const rear = select("rabeta");
  for (const key of ["lanterna", "pisca", "bagageiro", "lampada"])
    assert.ok(select(key).every((group) => rear.includes(group)));
  for (const side of ["direito", "esquerdo"])
    for (const part of ["Óptica", "Lente"])
      assert.ok(
        rear.some((g) => g.extras.gname === part + " do pisca " + side),
      );
  const bulb = select("lampada");
  assert.equal(bulb.length, 1);
  assert.ok(select("lanterna").includes(bulb[0]));
  assert.equal(
    bulb[0].children.filter((i) =>
      glb.nodes[i].extras.part.startsWith("Filamento da lâmpada"),
    ).length,
    2,
  );
});

test("traseira reúne roda, transmissão, suspensão e comando do freio", () => {
  const view = modes.find((m) => m.key === "traseira");
  const rear = groups.filter((g) => view.accept(g.extras));
  assert.equal(rear.length, 20);
  assert.deepEqual(view.frames, [0, 2, 3]);
  const parts = (group) =>
    rear
      .find((g) => g.extras.gname === group)
      .children.map((i) => glb.nodes[i].extras.part);
  assert.equal(
    parts("Aro e raios • traseira").filter((n) => n.startsWith("Raio traseiro"))
      .length,
    36,
  );
  assert.equal(
    parts("Corrente").filter((n) => n.startsWith("Rolete 520")).length,
    98,
  );
  assert.ok(parts("Coroa").includes("Coroa • 40 dentes"));
  assert.ok(parts("Pinhão").includes("Pinhão • 14 dentes"));
  assert.ok(parts("Varão e regulador").includes("Varão de freio"));
  for (const key of [
    "relacao",
    "balanca",
    "cubo",
    "tambor",
    "pneu",
    "prolink",
  ]) {
    const detail = modes.find((m) => m.key === key);
    assert.ok(
      groups
        .filter((g) => detail.accept(g.extras))
        .every((g) => rear.includes(g)),
    );
  }
});
