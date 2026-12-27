import { modes, fitView } from "./views.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { gunzipSync } from "three/addons/libs/fflate.module.js";
const $ = (id) => document.getElementById(id),
  stage = $("stage"),
  load = $("load"),
  bar = $("spread"),
  buttons = [...$("views").children];
const V = (...v) => new T.Vector3(...v);
async function init() {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  stage.prepend(renderer.domElement);
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 70);
  cam.position.set(5, 4, 16);
  const orbit = new OrbitControls(cam, renderer.domElement);
  orbit.enableDamping = false;
  orbit.rotateSpeed = 0.78;
  orbit.zoomSpeed = 1.14;
  orbit.minZoom = 0.33;
  orbit.maxZoom = 48;
  orbit.screenSpacePanning = true;
  const pmrem = new T.PMREMGenerator(renderer),
    room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
  scene.environmentIntensity = 0.78;
  scene.add(new T.HemisphereLight(0xffffff, 0xdce4f1, 1.2));
  function light(x, y, z, power, hue) {
    const l = new T.DirectionalLight(hue, power);
    l.position.set(x, y, z);
    scene.add(l);
  }
  light(3, 6, 4, 1.58, 0xfff8ef);
  light(-4, 2, -3, 1.12, 0xd3e0ff);
  const tex = document.createElement("canvas");
  tex.width = tex.height = 200;
  const ctx = tex.getContext("2d"),
    grad = ctx.createRadialGradient(100, 100, 0, 100, 100, 100);
  grad.addColorStop(0, "#15284338");
  grad.addColorStop(1, "#15284300");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 200, 200);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(2.55, 0.76),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(tex),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.01;
  scene.add(shadow);
  const req = await fetch("./xlx.glb.gz?v=rb1");
  if (!req.ok) throw Error("GLB " + req.status);
  const packed = new Uint8Array(await req.arrayBuffer());
  $("progress").textContent = "Organizando os conjuntos…";
  let data =
    packed[0] === 31 && packed[1] === 139
      ? gunzipSync(packed).buffer
      : packed.buffer;
  const gltf = await new GLTFLoader().parseAsync(data, "");
  data = null;
  const groups = [],
    materials = new Map();
  let pieces = 0;
  const tankDecals = new Map();
  const lampMaterials = new Set();
  const lampButton = $("light");
  const lightModes = ["rabeta", "lanterna", "lampada", "pisca"];
  function setLight(on) {
    lampButton.setAttribute("aria-pressed", String(on));
    lampButton.querySelector("span").textContent = on ? "Apagar" : "Acender";
    for (const m of lampMaterials)
      m.emissiveIntensity = on ? m.userData.power : 0;
    draw();
  }
  lampButton.onclick = () =>
    setLight(lampButton.getAttribute("aria-pressed") !== "true");
  function surface(m, group) {
    // As faixas ficam a menos de 1 mm da chapa. Ajustar a profundidade
    // só no tanque para preservar o acabamento nas outras peças.
    const decal =
      group === "Tanque" &&
      /^(Azul • faixas|Azul royal|Branco • esmalte|Branco • decalques)/.test(
        m.name,
      );
    const cache = decal ? tankDecals : materials;
    if (!cache.has(m)) {
      let n = new T.MeshStandardMaterial({
        name: m.name,
        color: m.color,
        roughness: Math.max(m.roughness, 0.2),
        metalness: Math.min(0.85, m.metalness),
        side: T.DoubleSide,
      });
      if (
        /Vidro prismático|Policarbonato (âmbar|rubi)|Quartzo da lâmpada/.test(
          n.name,
        )
      ) {
        n.transparent = true;
        n.opacity = n.name.includes("âmbar")
          ? 0.4
          : n.name.includes("rubi")
            ? 0.42
            : 0.3;
        n.depthWrite = false;
        n.side = T.FrontSide;
        n.metalness = 0.13;
        n.roughness = 0.13;
      }
      if (/vermelho|azul|vinil/i.test(n.name)) {
        n.color.multiplyScalar(0.84);
        n.roughness = 0.31;
      }
      // Só materiais exclusivos da rabeta recebem a simulação de luz.
      if (
        /^(Policarbonato rubi|Prismas da lanterna|Filamento • tungstênio|Policarbonato âmbar • facetas)/.test(
          n.name,
        )
      ) {
        const amber = n.name.includes("âmbar");
        const wire = n.name.startsWith("Filamento");
        n.emissive.set(wire ? 0xffd078 : amber ? 0xff7405 : 0xff0810);
        n.userData.power = wire ? 8 : amber ? 2.2 : n.transparent ? 0.65 : 2.6;
        n.emissiveIntensity = 0;
        lampMaterials.add(n);
      }
      if (decal) {
        n.polygonOffset = true;
        n.polygonOffsetFactor = -0.86;
        n.polygonOffsetUnits = n.name.includes("decalques") ? -96 : -42;
      }
      cache.set(m, n);
    }
    return cache.get(m);
  }
  for (let node of gltf.scene.children) {
    if (!node.userData.gname) continue;
    const g = new T.Group();
    g.name = node.userData.gname;
    g.userData = node.userData;
    const byMat = new Map();
    // Cada filho direto é um objeto do Blender. O carregador pode dividir
    // um objeto com vários materiais em malhas separadas.
    pieces += node.children.length;
    node.updateMatrixWorld(true);
    node.traverse((o) => {
      if (!o.isMesh) return;
      if (o.material.name === "Lente do painel") return;
      const geo = o.geometry;
      const n = surface(o.material, g.name);
      if (!byMat.has(n)) byMat.set(n, []);
      geo.applyMatrix4(o.matrixWorld);
      byMat.get(n).push(geo);
    });
    for (const [m, geos] of byMat) {
      const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos);
      if (!geo) throw Error("Malha " + g.name);
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      const obj = new T.Mesh(geo, m);
      g.add(obj);
      if (geos.length > 1) geos.forEach((k) => k.dispose());
    }
    groups.push(g);
    scene.add(g);
  }
  gltf.scene.clear();
  if (groups.length !== 158) throw Error("Conjuntos " + groups.length);
  let mode = 0,
    selected = null,
    solo = false,
    spread = 0,
    animation = 0,
    base = V(),
    span = 2.4,
    height = 1.8,
    renderId = 0;
  function draw() {
    if (!renderId)
      renderId = requestAnimationFrame(() => {
        renderId = 0;
        renderer.render(scene, cam);
      });
  }
  orbit.addEventListener("change", draw);
  function resize() {
    let w = stage.clientWidth,
      h = stage.clientHeight;
    if (!h || !w) return;
    const a = w / h,
      wide = Math.max(span, height * a);
    cam.top = wide / (2 * a);
    cam.bottom = -cam.top;
    cam.right = wide / 2;
    cam.left = -cam.right;
    cam.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    draw();
  }
  function home() {
    const m = modes[mode],
      dir = V(...m.dir)
        .lerp(V(...m.end), spread)
        .normalize();
    if (solo) dir.copy(cam.position).sub(orbit.target).normalize();
    if (!solo && ["painel", "ignicao"].includes(m.key)) cam.up.set(0.8, 0.6, 0);
    else if (m.key === "chave") cam.up.set(-0.6, 0.8, 0);
    else cam.up.set(0, 1, 0);
    cam.position.copy(dir);
    cam.lookAt(0, 0, 0);
    [span, height] = fitView(groups, cam.quaternion, base);
    cam.position.copy(base).addScaledVector(dir, 12);
    cam.zoom = 1;
    cam.updateProjectionMatrix();
    orbit.target.copy(base);
    orbit.update();
    resize();
  }
  function paint(updateView = true) {
    const m = modes[mode],
      k = m.frames,
      r = spread * (k.length - 1),
      a = Math.floor(r),
      b = Math.min(k.length - 1, a + 1),
      mix = r - a;
    for (const g of groups) {
      g.visible = solo ? g === selected : m.accept(g.userData);
      if (!g.visible) continue;
      if (mode === 2 && g.name.endsWith("mangotes") && spread < 0.05) {
        g.visible = false;
        continue;
      }
      let poses = g.userData.pose;
      g.position
        .fromArray(poses, k[a] * 3)
        .lerp(V().fromArray(poses, k[b] * 3), mix);
      if (m.offsets)
        g.position.addScaledVector(V(...m.offsets[g.name]), spread);
      if (mode === 1 || mode === 2) {
        const offset = mode === 1 ? V(0, -1.34, 0) : V(-0.95, -1.4, 0.18);
        if (mode === 2) {
          const ref = groups.find((z) => z.name === "Acionamento progressivo")
            .userData.pose;
          offset.fromArray(ref, 15);
          offset.y -= 0.079;
        }
        g.position.addScaledVector(offset, -spread);
      }
    }
    shadow.visible = !solo && mode === 0 && spread < 0.16;
    shadow.material.opacity = 1 - spread / 0.16;
    bar.value = Math.round(100 * spread);
    $("value").value = bar.value + "%";
    $("toggle").textContent = spread > 0.5 ? "Montar" : "Explodir";
    if (updateView) home();
    else draw();
  }
  const labels = {
    "Pisca -1 / -1": "Pisca traseiro direito",
    "Pisca -1 / 1": "Pisca traseiro esquerdo",
    "Retrovisor -1": "Retrovisor direito",
    "Retrovisor 1": "Retrovisor esquerdo",
    "Comandos manuais -1": "Manete de freio",
    "Comandos manuais 1": "Manete de embreagem",
    "Curva de escape -1": "Coletor superior",
    "Curva de escape 1": "Coletor inferior",
  };
  function showSelection(g) {
    selected = g;
    $("selection").hidden = !g;
    if (g) $("part").textContent = labels[g.name] ?? g.name;
    $("solo").textContent = solo ? "Voltar" : "Isolar";
    $("line").hidden =
      solo || ["painel", "chave", "lampada"].includes(modes[mode].key);
  }
  function clear() {
    let refit = solo;
    solo = false;
    showSelection(null);
    if (refit) paint();
  }
  function setMode(m) {
    animation++;
    solo = false;
    mode = m;
    lampButton.hidden = !lightModes.includes(modes[m].key);
    setLight(false);
    spread = 0;
    showSelection(null);
    buttons.forEach((b) =>
      b.setAttribute("aria-pressed", b.dataset.view === modes[m].key),
    );
    paint();
  }
  const viewIndex = (key) =>
    Math.max(
      0,
      modes.findIndex((m) => m.key === key),
    );
  for (const button of buttons) {
    button.onclick = () => {
      const key = button.dataset.view;
      history.replaceState(null, "", "#" + key);
      setMode(viewIndex(key));
    };
  }
  $("reset").onclick = () => {
    animation++;
    solo = false;
    showSelection(null);
    paint();
  };
  $("solo").onclick = () => {
    if (solo) {
      clear();
      return;
    }
    solo = true;
    showSelection(selected);
    paint();
  };
  $("close").onclick = clear;
  $("full").onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };
  if (!document.fullscreenEnabled) $("full").hidden = true;
  bar.oninput = () => {
    animation++;
    showSelection(null);
    spread = bar.value / 100;
    paint();
  };
  $("toggle").onclick = () => {
    showSelection(null);
    const start = performance.now(),
      from = spread,
      to = spread > 0.5 ? 0 : 1,
      id = ++animation;
    const tick = (now) => {
      if (id !== animation) return;
      let t = Math.min(1, (now - start) / 1050);
      spread = from + (to - from) * (t * t * (3 - 2 * t));
      paint();
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const touches = new Set(),
    ray = new T.Raycaster();
  let tap = null;
  const can = renderer.domElement;
  can.addEventListener("pointerdown", (e) => {
    animation++;
    touches.add(e.pointerId);
    tap = touches.size === 1 ? [e.clientX, e.clientY, performance.now()] : null;
  });
  can.addEventListener("pointercancel", (e) => {
    tap = null;
    touches.delete(e.pointerId);
  });
  can.addEventListener("pointerup", (e) => {
    touches.delete(e.pointerId);
    if (
      !tap ||
      solo ||
      performance.now() - tap[2] > 410 ||
      Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 7
    )
      return;
    const rect = can.getBoundingClientRect();
    ray.setFromCamera(
      new T.Vector2(
        (2 * (e.clientX - rect.x)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.y)) / rect.height,
      ),
      cam,
    );
    const hit = ray.intersectObjects(
      groups.filter((g) => g.visible),
      true,
    )[0];
    showSelection(hit?.object.parent || null);
  });
  new ResizeObserver(resize).observe(stage);
  const startView = () => {
    let view = location.hash.slice(1).toLowerCase();
    setMode(viewIndex(view === "escape" ? "escapamento" : view));
    if (view === "explodida") {
      spread = 1;
      paint();
    }
  };
  window.addEventListener("hashchange", startView);
  startView();
  renderer.render(scene, cam);
  load.hidden = true;
  document.documentElement.dataset.ready = "true";
  window.xlxInfo = () => ({
    mode,
    spread,
    groups: groups.length,
    visible: groups.filter((g) => g.visible).length,
    pieces,
    calls: renderer.info.render.calls,
    xyz: cam.position.toArray(),
    zoom: cam.zoom,
  });
}
init().catch((e) => {
  load.hidden = false;
  $("progress").textContent =
    "Não foi possível abrir o 3D. Confira a conexão e o suporte a WebGL 2. " +
    e.message;
  console.error(e);
});
