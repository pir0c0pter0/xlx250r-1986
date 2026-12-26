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
  const req = await fetch("./xlx.glb.gz");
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
  function surface(m) {
    if (!materials.has(m)) {
      let n = new T.MeshStandardMaterial({
        name: m.name,
        color: m.color,
        roughness: Math.max(m.roughness, 0.2),
        metalness: Math.min(0.85, m.metalness),
        side: T.DoubleSide,
      });
      if (/prismático/.test(n.name)) {
        n.metalness = 0.57;
        n.roughness = 0.18;
      }
      if (/vermelho|azul|vinil/i.test(n.name)) {
        n.color.multiplyScalar(0.84);
        n.roughness = 0.31;
      }
      materials.set(m, n);
    }
    return materials.get(m);
  }
  for (let node of gltf.scene.children) {
    if (!node.userData.gname) continue;
    const g = new T.Group();
    g.name = node.userData.gname;
    g.userData = node.userData;
    const byMat = new Map();
    node.traverse((o) => {
      if (!o.isMesh) return;
      pieces++;
      if (o.material.name === "Lente do painel") return;
      o.updateMatrix();
      const geo = o.geometry;
      const n = surface(o.material);
      if (!byMat.has(n)) byMat.set(n, []);
      geo.applyMatrix4(o.matrix);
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
    g.bounds = new T.Box3().setFromObject(g);
    groups.push(g);
    scene.add(g);
  }
  gltf.scene.clear();
  if (groups.length !== 131) throw Error("Conjuntos " + groups.length);
  const modes = [
    {
      accept: (u) => true,
      dir: [0.29, 0.175, 1],
      end: [0.63, 0.35, 1],
      frames: [0, 1, 2, 3],
    },
    {
      accept: (u) => u.cat >= 13 && u.cat <= 16,
      dir: [0.46, 0.18, 1],
      end: [0.63, 0.35, 1],
      frames: [0, 4],
    },
    {
      accept: (u) => u.cat === 17,
      dir: [-1, 0.22, 0.31],
      end: [-1, 0.23, 0.18],
      frames: [0, 5],
    },
    {
      accept: (u) => u.gname === "Painel",
      dir: [-0.66, 0.82, 0.015],
      end: [-0.66, 0.82, 0.015],
      frames: [0],
    },
  ];
  let mode = 0,
    selected = null,
    solo = false,
    spread = 0,
    animation = 0,
    base = V(),
    span = 2.4,
    ready = false,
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
      wide = Math.max(span, span * 0.747 * a);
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
    if (!solo && mode === 3) cam.up.set(0.8, 0.6, 0);
    else cam.up.set(0, 1, 0);
    cam.position.copy(base).addScaledVector(dir, 12);
    cam.zoom = 1;
    cam.updateProjectionMatrix();
    orbit.target.copy(base);
    orbit.update();
    resize();
  }
  function paint(updateView = true) {
    const m = modes[mode],
      box = new T.Box3(),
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
      box.union(g.bounds.clone().translate(g.position));
    }
    shadow.visible = !solo && mode === 0 && spread < 0.16;
    shadow.material.opacity = 1 - spread / 0.16;
    box.getCenter(base);
    const size = box.getSize(V());
    span = solo
      ? Math.max(0.08, size.length() * 1.43)
      : Math.max(size.x * 1.11, size.y * 1.54, size.z * 1.19);
    if (mode === 0) {
      span = 2.48 + spread * 2.85 + Math.sin(Math.PI * spread) * 0.32;
      if (spread > 0.66) span += (0.39 * (spread - 0.66)) / 0.34;
    }
    if (mode === 1) span = 0.62 + spread * 1.63;
    if (mode === 2) span = 0.263 + spread * 0.436;
    if (mode === 3 && !solo) span = 0.415;
    if (solo) span = Math.max(0.075, size.length() * 1.31);
    bar.value = Math.round(100 * spread);
    $("value").value = bar.value + "%";
    $("toggle").textContent = spread > 0.5 ? "Montar" : "Explodir";
    if (updateView) home();
    else draw();
  }
  function showSelection(g) {
    selected = g;
    $("selection").hidden = !g;
    if (g) $("part").textContent = g.name;
    $("solo").textContent = solo ? "Voltar" : "Isolar";
    $("line").hidden = solo || mode === 3;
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
    spread = 0;
    showSelection(null);
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", i === m));
    paint();
  }
  buttons.forEach((b, i) => (b.onclick = () => setMode(i)));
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
  const localViews = { moto: 0, motor: 1, carburador: 2, painel: 3 };
  const startView = () => {
    let view = location.hash.slice(1).toLowerCase();
    setMode(Object.hasOwn(localViews, view) ? localViews[view] : 0);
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
