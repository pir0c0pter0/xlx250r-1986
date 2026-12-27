import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// Escala de repouso limitada pelo total de pixels, inclusive em telas 4K.
export function pixelRatio(w, h, dpr, moving) {
  const limit = moving ? 850000 : 3200000;
  return Math.min(moving ? 1.2 : 2.4, dpr, Math.sqrt(limit / (w * h)));
}

function canvasMap(width, height, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext("2d"));
  return new T.CanvasTexture(canvas);
}

export function studio(renderer, scene) {
  const pmrem = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.025);
  scene.environment = env.texture;
  room.dispose();
  pmrem.dispose();
  scene.environmentIntensity = 0.76;
  scene.environmentRotation.y = 0.55;
  scene.add(new T.HemisphereLight(0xfffbf5, 0xc7d3e6, 0.78));
  const key = new T.DirectionalLight(0xfff3e5, 2.15);
  const rim = new T.DirectionalLight(0xd7e8ff, 1.46);
  rim.position.set(-3, 3, -4);
  const fill = new T.DirectionalLight(0xe7efff, 1.04);
  fill.position.set(-4, 1.4, 5);
  scene.add(key, key.target, rim, fill);
  key.castShadow = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const size = Math.min(renderer.capabilities.maxTextureSize, 1536);
  key.shadow.mapSize.set(size, size);
  key.shadow.bias = -0.00022;
  key.shadow.radius = 2;
  const sun = new T.Vector3(3, 7, 4).normalize();

  // A câmera orbita sem recalcular a sombra. Só o deslocamento das peças
  // ou a troca do conjunto visível altera o volume iluminado.
  function updateShadow(center, width, height) {
    const r = Math.max(0.08, Math.hypot(width, height) * 0.61);
    key.target.position.copy(center);
    key.position.copy(center).addScaledVector(sun, r * 3);
    Object.assign(key.shadow.camera, {
      left: -r,
      right: r,
      top: r,
      bottom: -r,
      near: r,
      far: r * 5,
    });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias = r * 0.0015;
    key.shadow.intensity = 0.76;
    renderer.shadowMap.needsUpdate = true;
  }

  // Sombra de contato nos pneus e descanso, em coordenadas do piso.
  const map = canvasMap(768, 320, (ctx) => {
    ctx.translate(384, 160);
    ctx.scale(256, 256);
    function patch(x, z, w, h, alpha) {
      ctx.save();
      ctx.translate(x, z);
      ctx.scale(w, h);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [stop, a] of [
        [0, 1],
        [0.38, 0.6],
        [0.76, 0.1],
        [1, 0],
      ]) {
        grad.addColorStop(stop, "rgba(14,24,41," + alpha * a + ")");
      }
      ctx.fillStyle = grad;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    patch(-0.08, -0.04, 1.32, 0.5, 0.22);
    patch(-0.09, 0, 0.74, 0.31, 0.11);
    for (const x of [-0.6925, 0.6925]) {
      patch(x, 0, 0.38, 0.14, 0.27);
      patch(x, 0, 0.135, x < 0 ? 0.055 : 0.04, 0.64);
    }
    patch(-0.344, -0.283, 0.08, 0.034, 0.5);
  });
  const floor = new T.Mesh(
    new T.PlaneGeometry(3, 1.25),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.002;
  scene.add(floor);
  return { floor, updateShadow, key };
}

export function finish(material) {
  const { name } = material;
  const paint =
    /^(Vermelho • (carroceria|ABS moldado)|Para-lama • plástico|Azul • (sombra|faixa cobalto)|Branco • esmalte)/.test(
      name,
    );
  const m = paint
    ? new T.MeshPhysicalMaterial({ clearcoat: 0.56, clearcoatRoughness: 0.19 })
    : new T.MeshStandardMaterial();
  m.name = name;
  m.color.copy(material.color);
  m.side = T.DoubleSide;
  m.metalness = Math.min(0.91, material.metalness);
  m.roughness = Math.max(0.18, material.roughness);
  if (paint) {
    m.color.multiplyScalar(0.78);
    m.roughness = 0.265;
  } else if (/^(Motor • esmalte|Fundição • grafite)/.test(name)) {
    // O esmalte preto reflete a luz de estúdio por cima da base fundida.
    m.color.set(name.startsWith("Motor") ? 0x292c32 : 0x383b42);
    m.metalness = 0.22;
    m.roughness = name.startsWith("Motor") ? 0.24 : 0.33;
    m.envMapIntensity = 1.35;
  } else if (
    /^(Fixadores • aço|Alumínio • (usinagem|corte)|Faceada •)/.test(name)
  ) {
    m.metalness = 0.53;
    m.envMapIntensity = 1.3;
  } else if (/^Buzina • (esmalte preto|aço estampado)/.test(name)) {
    m.color.set(name.includes("esmalte") ? 0x252627 : 0x2e3032);
    m.metalness = 0.32;
    m.envMapIntensity = 1.35;
  } else if (name === "Fusíveis • ABS granulado") {
    m.color.set(0x3b3c3e);
    m.roughness = 0.46;
  } else if (name === "Azul • vinil") {
    m.roughness = 0.53;
    m.color.multiplyScalar(0.85);
  } else if (/^Borracha|borracha vulcanizada|^Banda de rodagem/.test(name)) {
    m.roughness = 0.64;
  } else if (/^Cromo|liga polida|^Cuba polida/.test(name)) {
    m.roughness = 0.16;
    m.envMapIntensity = 1.15;
  }
  if (name === "Neutro") m.emissive.set(0x16c963);
  return m;
}

// Coordenadas locais da óptica já convertidas para o eixo vertical do glTF.
export function lensUV(geometry) {
  const p = geometry.getAttribute("position");
  const uv = new T.BufferAttribute(new Float32Array(p.count * 2), 2);
  for (let i = 0; i < p.count; i++) {
    uv.setXY(i, 0.5 + p.getZ(i) / 0.15, 0.5 + (p.getY(i) - 1.03) / 0.15);
  }
  geometry.setAttribute("uv", uv);
}

export function headlampMap() {
  return canvasMap(256, 256, (ctx) => {
    const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [t, c] of [
      [0, "#fff"],
      [0.18, "#e8e8e8"],
      [0.55, "#484848"],
      [1, "#111"],
    ])
      grad.addColorStop(t, c);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "rgba(0,0,0,.18)";
    for (let x = 0; x < 256; x += 7) ctx.fillRect(x, 0, 2, 256);
  });
}
