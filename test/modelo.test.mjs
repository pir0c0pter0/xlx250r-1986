import { pixelRatio } from "../src/studio.js";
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
test("170 conjuntos com oito posições e todas as peças presentes", () => {
  assert.equal(groups.length, 170);
  assert.equal(
    groups.reduce((count, g) => count + g.children.length, 0),
    5546,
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
    "partida.webp",
    "articulacao.webp",
    "magneto.webp",
    "topo.webp",
    "farol.webp",
    "eletrica.webp",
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
  assert.equal(scene.children.length, 170);
  const objects = scene.children.flatMap((group) => group.children);
  assert.equal(objects.length, 5546);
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

test("37 vistas acessíveis e conjuntos da dianteira", () => {
  const html = readFileSync("docs/index.html", "utf8");
  const tabs = Array.from(
    html.matchAll(/<button\s+data-view="([^"]+)"/g),
    (m) => m[1],
  );
  assert.deepEqual(tabs.toSorted(), modes.map((m) => m.key).sort());
  assert.equal(new Set(tabs).size, 37);
  const selected = (key) =>
    groups.filter((g) => modes.find((m) => m.key === key).accept(g.extras));
  const front = selected("frente");
  assert.equal(front.length, 50);
  for (const [key, count] of [
    ["guidao", 15],
    ["esquerdo", 3],
    ["direito", 3],
    ["ignicao", 2],
    ["fixadores", 2],
    ["chave", 1],
    ["painel", 3],
    ["farol", 11],
    ["eletrica", 6],
    ["buzina", 2],
    ["fusiveis", 3],
    ["roda", 8],
    ["garfo", 18],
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
    ["partida", 7],
    ["encaixe", 7],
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
  assert.equal(selected.flatMap((g) => g.children).length, 946);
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

function partsOf(group, prefix) {
  return groups
    .find((g) => g.extras.gname === group)
    .children.map((i) => glb.nodes[i])
    .filter((n) => n.extras.part.startsWith(prefix));
}
test("as duas pedaleiras têm os dentes assentados no aro e a ponte na altura da base", () => {
  // No glTF, Y é a altura. Todas as peças do estribo compartilham o movimento do grupo.
  function bounds(node) {
    const mesh = glb.meshes[node.mesh].primitives[0];
    const { min, max } = glb.accessors[mesh.attributes.POSITION];
    return new Box3(new Vector3(...min), new Vector3(...max)).translate(
      new Vector3(...node.translation),
    );
  }
  for (const side of ["direitas", "esquerdas"]) {
    const group = "Pedaleiras " + side;
    const [rim] = partsOf(group, "Pedaleira vazada").map(bounds);
    const teeth = partsOf(group, "Dente do apoio").map(bounds);
    assert.equal(teeth.length, 18);
    for (const tooth of teeth) {
      assert.ok(rim.intersectsBox(tooth), group);
      assert.ok(tooth.min.y < rim.max.y && tooth.max.y > rim.max.y, group);
    }
    for (const part of ["Ponte do apoio", "Eixo do apoio", "Braço do apoio"]) {
      const [box] = partsOf(group, part).map(bounds);
      assert.ok(rim.intersectsBox(box), part);
    }
  }
});

test("grade com dois montantes superiores e dois inferiores, centro livre", () => {
  const posts = partsOf("Grade do farol", "Montante parcial");
  const bars = partsOf("Grade do farol", "Travessa fina")
    .map((n) => n.translation[1])
    .sort((a, b) => a - b);
  assert.equal(bars.length, 2);
  assert.equal(posts.length, 4);
  for (const sign of [-1, 1]) {
    const side = posts.filter((n) => Math.sign(n.translation[2]) === sign);
    assert.ok(side.some((n) => n.translation[1] < bars[0]));
    assert.ok(side.some((n) => n.translation[1] > bars[1]));
  }
});
test("o tanque se estreita junto ao banco e o respiro acompanha a tampa", () => {
  const [tank] = partsOf("Tanque", "Tanque estampado");
  const mesh = glb.meshes[tank.mesh].primitives[0];
  const attr = glb.accessors[mesh.attributes.POSITION];
  const view = glb.bufferViews[attr.bufferView];
  const offset =
    28 + raw.readUInt32LE(12) + (view.byteOffset ?? 0) + (attr.byteOffset ?? 0);
  function widthAt(x) {
    let max = 0;
    for (let i = 0; i < attr.count; i++) {
      const p = offset + i * (view.byteStride ?? 12);
      if (Math.abs(raw.readFloatLE(p) + tank.translation[0] - x) < 0.008)
        max = Math.max(max, Math.abs(raw.readFloatLE(p + 8)));
    }
    return max * 2;
  }
  assert.ok(widthAt(0.17) > 0.29 && widthAt(0.17) < 0.31);
  assert.ok(widthAt(-0.12) > 0.18 && widthAt(-0.12) < 0.21);
  assert.equal(
    partsOf("Tampa e respiro", "Tubo de respiro do tanque").length,
    1,
  );
});
test("vistas do magneto e do cabeçote mostram os dois lados do RFVC", () => {
  const visible = (key) =>
    groups.filter((g) => modes.find((m) => m.key === key).accept(g.extras));
  assert.deepEqual(visible("magneto"), visible("motor"));
  assert.equal(visible("rfvc").length, 5);
  for (const [group, part, n] of [
    ["Cabeçote", "Fio usinado", 4],
    ["Cabeçote", "Aleta do cabeçote", 4],
    ["Cilindro e aletas", "Aleta de arrefecimento", 6],
    ["Cilindro e aletas", "Fio usinado", 0],
    ["Tampa de válvulas", "Inscrição • RFVC", 2],
    ["Tampa de válvulas", "Tampão do eixo", 4],
    ["Tampa de válvulas", "Tampa de visita", 4],
    ["Vela e cachimbo", "Cachimbo de alta tensão", 1],
    ["Tampa esquerda", "Proteção do pinhão • duas janelas", 1],
    ["Tampa esquerda", "Bujão de inspeção", 2],
    ["Tampa direita", "Aresta faceada do filtro", 5],
  ])
    assert.equal(partsOf(group, part).length, n, part);
});
test("o desenho respeita os limites de pixels durante os gestos e em repouso", () => {
  for (const [w, h, dpr] of [
    [390, 844, 3],
    [3840, 2160, 2],
    [1024, 768, 1],
  ]) {
    const move = pixelRatio(w, h, dpr, true),
      rest = pixelRatio(w, h, dpr, false);
    assert.ok(move <= rest && rest <= dpr);
    assert.ok(move ** 2 * w * h <= 850001 && rest ** 2 * w * h <= 3200001);
  }
  assert.ok(pixelRatio(390, 844, 3, false) > pixelRatio(390, 844, 3, true));
});

test("buzina com oito aberturas e caixa com tampa independente sob a óptica", () => {
  const part = (group, prefix) => {
    const items = partsOf(group, prefix);
    assert.equal(items.length, 1, prefix);
    return items[0];
  };
  const face = part("Grade da buzina", "Calota da buzina");
  const button = part("Grade da buzina", "Botão central dourado");
  const lid = part("Tampa dos fusíveis", "Tampa HONDA");
  const lens = part("Óptica", "Lente abaulada");
  const lips = partsOf("Grade da buzina", "Lábio estampado da buzina");
  assert.equal(lips.length, 8);
  for (const lip of lips) {
    const radius = Math.hypot(
      ...lip.translation.map((v, i) => v - face.translation[i]),
    );
    assert.ok(radius > 0.016 && radius < 0.019);
  }
  assert.equal(new Set(lips.map((n) => n.translation.join())).size, 8);
  assert.ok(button.translation[2] < 0 && lid.translation[2] > 0);
  for (const item of [button, lid])
    assert.ok(item.translation[1] < lens.translation[1]);
  part("Tampa dos fusíveis", "Inscrição • HONDA");
  part("Caixa de fusíveis", "Chicote da caixa de fusíveis");
  assert.equal(partsOf("Fusíveis", "Cartucho de fusível").length, 2);
  assert.equal(partsOf("Ignição e regulador", "Buzina").length, 0);
  assert.equal(partsOf("Mesas do garfo", "Nervura da buzina").length, 0);
  for (const key of ["buzina", "fusiveis", "eletrica"]) {
    const mode = modes.find((v) => v.key === key);
    assert.equal(
      new Set(Object.values(mode.offsets).map((pos) => pos.join())).size,
      Object.keys(mode.offsets).length,
    );
  }
});

test("partida com haste e ponteira solidárias e articulação na base", () => {
  const mode = (key) => modes.find((m) => m.key === key);
  const selected = (key) => groups.filter((g) => mode(key).accept(g.extras));
  const pedal = selected("partida");
  assert.deepEqual(selected("encaixe"), pedal);
  assert.deepEqual(selected("instalado"), groups);
  assert.deepEqual(selected("ponteira").map((g) => g.extras.gname), ["Pedal de partida"]);
  assert.equal(pedal.flatMap((g) => g.children).length, 23);
  for (const [group, part] of [
    ["Pedal de partida", "Haste reta de partida"],
    ["Pedal de partida", "Ponteira • recartilhado"],
    ["Eixo da partida", "Eixo estriado"],
    ["Articulação da partida", "Abraçadeira estriada"],
    ["Esfera do pedal de partida", "Esfera de indexação"],
    ["Mola do pedal de partida", "Mola de posicionamento"],
  ]) assert.equal(partsOf(group, part).length, 1, part);
  const positionCount = (frame) => new Set(
    pedal.map((g) => g.extras.pose.slice(frame * 3, frame * 3 + 3).join()),
  ).size;
  assert.deepEqual([0, 1, 2, 3, 6, 7].map(positionCount), [1, 1, 1, 7, 1, 1]);
  const center = new Vector3();
  const closed = mode("encaixe").focus(center, 0);
  const open = mode("encaixe").focus(center, 1);
  assert.ok(open.every((v, i) => v > closed[i]));
  assert.ok(center.y > 0.4 && center.z > 0);
});

test("a oclusão acompanha a ordem de vértices do GLB público e a sombra de contato", () => {
  const map = gunzipSync(readFileSync("docs/contato.gz"));
  const floor = 768 * 320;
  let vertices = 0;
  function visit(id) {
    const node = glb.nodes[id];
    for (const p of glb.meshes[node.mesh]?.primitives ?? []) {
      if (glb.materials[p.material].name !== "Lente do painel")
        vertices += glb.accessors[p.attributes.POSITION].count;
    }
    node.children?.forEach(visit);
  }
  glb.scenes[glb.scene].nodes.forEach(visit);
  assert.equal(map.length, floor + 3 * vertices);
  assert.ok(map.subarray(0, floor).some((value) => value > 0));
  const ao = map.subarray(floor);
  assert.ok(ao.every((n) => n % 4 === 0));
  assert.ok(ao.some((n, i) => i % 3 && n !== ao[i - (i % 3)]));
});

test("Estúdio é o único perfil disponível e os menus começam ocultos", () => {
  const html = readFileSync("docs/index.html", "utf8");
  assert.match(html, /id="estudio" aria-pressed="true" disabled>Estúdio</);
  for (const id of ["atual", "natural"])
    assert.match(html, new RegExp('id="' + id + '"[^>]* hidden>'));
  assert.match(html, /<body class="menus-hidden">/);
  assert.match(html, /id="menus"[^>]*aria-label="Mostrar menus"[^>]*aria-expanded="false"/);
});

test("a luz Natural preserva o mapa HDR 2:1", async () => {
  const { HDRLoader } = await import("three/addons/loaders/HDRLoader.js");
  const hdr = readFileSync("docs/camdeboo-road.hdr");
  const result = new HDRLoader().parse(hdr.buffer.slice(hdr.byteOffset,hdr.byteOffset+hdr.length));
  assert.equal(result.width, 1024);
  assert.equal(result.height, 512);
});
