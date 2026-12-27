import * as T from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";

// Camdeboo Road, Poly Haven, CC0. Só entra na iluminação e nos reflexos.
export async function luzNatural(renderer) {
  const res = await fetch("./camdeboo-road.hdr?v=1");
  if (!res.ok) throw Error("HDRI " + res.status);
  const raw = new Uint8Array(await res.arrayBuffer());
  const hdr = new HDRLoader().setDataType(T.FloatType).parse(raw.buffer);
  const pixels = new Uint16Array(hdr.data.length);
  for (let i = 0; i < pixels.length; i++) {
    // A direcional fornece o disco do sol e a sombra. Comprimir só o pico do HDR.
    const v = hdr.data[i];
    pixels[i] = T.DataUtils.toHalfFloat(v <= 8 ? v : 8 + Math.log1p(v - 8));
  }
  const map = new T.DataTexture(
    pixels,
    hdr.width,
    hdr.height,
    T.RGBAFormat,
    T.HalfFloatType,
  );
  map.mapping = T.EquirectangularReflectionMapping;
  map.colorSpace = T.LinearSRGBColorSpace;
  map.flipY = true;
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  const generator = new T.PMREMGenerator(renderer);
  const env = generator.fromEquirectangular(map);
  map.dispose();
  generator.dispose();
  return env.texture;
}

// Canais RG normal tangente, B rugosidade e A grãos aderidos à superfície.
export function microMapa() {
  const n = 256,
    values = new Float32Array(n * n),
    map = new Uint8Array(n * n * 4);
  let seed = 250;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < values.length; i++) values[i] = rand();
  const at = (x, y) => values[(x & 255) + n * (y & 255)];
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (x + y * n);
      map[i] = 128 + 116 * (at(x - 1, y) - at(x + 1, y));
      map[i + 1] = 128 + 116 * (at(x, y - 1) - at(x, y + 1));
      map[i + 2] = 255 * at(x, y);
      map[i + 3] = rand() > 0.989 ? 255 : 0;
    }
  const t = new T.DataTexture(map, n, n);
  t.generateMipmaps = true;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

export function optica(s, kind) {
  if (kind === "polimero") {
    // Aproximação de dispersão de uma camada fina, com contraluz e queda nas bordas.
    s.fragmentShader = s.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      vec3 N=inverseTransformDirection(normal,viewMatrix);
      float contra=pow(max(0.,.5-.5*dot(N,normalize(vec3(3.,7.,4.)))),2.);
      float caminho=1./max(.23,abs(dot(normal,geometryViewDir)));
      outgoingLight+=diffuseColor.rgb*(.10+.68*contra)*(1.-exp(-.74*caminho));
      #include <opaque_fragment>
    `,
    );
  } else if (kind === "farol") {
    s.vertexShader =
      "varying vec3 vShell;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vShell=position;",
      );
    s.fragmentShader =
      "varying vec3 vShell;\n" +
      s.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      // Integra a luz espalhada apenas no volume da parábola, em metros.
      if(gl_FrontFacing && emissive.r>.001){
        vec3 d=inverseTransformDirection(vec3(0.,0.,-1.),viewMatrix);
        vec3 axis=normalize(vec3(.99027,.13917,0.));
        vec3 p=vShell-vec3(.536,1.028,0.);
        float integral=0.;
        for(int i=0;i<10;i++){
          vec3 q=p+d*(float(i)+.5)*.008;
          float h=dot(q,axis);
          vec3 r=q-axis*h;
          float radius=dot(r,r);
          if(h>.017 || h<-.066+radius/.086 || radius>.0055)continue;
          vec3 toLamp=q+axis*.034;
          integral+=.0016*exp(-float(i)*.082)/(.00015+dot(toLamp,toLamp));
        }
        outgoingLight+=emissive*.11*integral;
      }
      #include <opaque_fragment>
    `,
      );
  }
}

// Cada retrovisor usa a tangente central do vidro convexo. Projeção ortográfica
// da própria moto em um alvo pequeno, sem piso, ambiente de fundo ou recursão.
export function retrovisores(renderer, scene, groups, floor) {
  const mirrors = [];
  for (const group of groups.filter((g) => g.name.startsWith("Retrovisor "))) {
    const obj = group.children.find(
      (o) => o.material.name === "Retrovisor • vidro prateado",
    );
    if (!obj) continue;
    const original = obj.material;
    const s = group.name.endsWith("-1") ? 1 : -1;
    const normal = new T.Vector3(-1, 0.135, s * 0.285).normalize();
    const center = new T.Vector3(0.199, 1.331, s * 0.314).addScaledVector(
      normal,
      0.014,
    );
    const target = new T.WebGLRenderTarget(192, 192, {
      type: renderer.extensions.has("EXT_color_buffer_float")
        ? T.HalfFloatType
        : T.UnsignedByteType,
    });
    const camera = new T.OrthographicCamera(
      -0.066,
      0.066,
      0.066,
      -0.066,
      0.01,
      5,
    );
    const matrix = new T.Matrix4();
    const mat = original.clone();
    mat.roughness = 0.075;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.nVidro = { value: normal };
      shader.uniforms.cVidro = { value: center };
      shader.uniforms.espelho = { value: target.texture };
      shader.uniforms.reprojecao = { value: matrix };
      shader.vertexShader =
        "uniform vec3 nVidro,cVidro; uniform mat4 reprojecao; varying vec2 coord;\n" +
        shader.vertexShader
          .replace(
            "#include <beginnormal_vertex>",
            `
        #include <beginnormal_vertex>
        vec3 local=position-cVidro;
        objectNormal=normalize(nVidro+1.02*(local-nVidro*dot(local,nVidro)));
      `,
          )
          .replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n coord=.5+.5*(reprojecao*modelMatrix*vec4(position,1.)).xy;",
          );
      shader.fragmentShader =
        "uniform sampler2D espelho; varying vec2 coord;\n" +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
        vec4 reflexo=texture2D(espelho,coord);
        outgoingLight=outgoingLight*(1.-.89*reflexo.a)+reflexo.rgb*.83;
        #include <opaque_fragment>
      `,
        );
    };
    mirrors.push({
      group,
      original,
      mat,
      obj,
      center,
      normal,
      target,
      camera,
      matrix,
    });
  }
  return (cam, enabled) => {
    for (const m of mirrors) m.obj.material = m.original;
    if (!enabled) return 0;
    cam.updateMatrixWorld();
    const frustum = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(
        cam.projectionMatrix,
        cam.matrixWorldInverse,
      ),
    );
    const eye = cam.getWorldDirection(new T.Vector3());
    let count = 0;
    const old = floor.visible,
      dirty = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    floor.visible = false;
    const hidden = mirrors.map((m) => m.group.visible);
    mirrors.forEach((m) => (m.group.visible = false));
    mirrors.forEach(
      ({ group, obj, center, normal, camera, target, matrix, mat }, i) => {
        const p = center.clone().add(group.position);
        if (
          !hidden[i] ||
          eye.dot(normal) > -0.1 ||
          !frustum.intersectsSphere(new T.Sphere(p, 0.06))
        )
          return;
        const dir = eye.clone().reflect(normal);
        // Abertura de 132 mm. A câmera virtual fica atrás do plano tangente.
        camera.position.copy(p).addScaledVector(dir, -0.1);
        camera.up.copy(cam.up).reflect(normal);
        camera.lookAt(p);
        camera.updateMatrixWorld();
        matrix.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        );
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        obj.material = mat;
        count++;
      },
    );
    mirrors.forEach((m, i) => (m.group.visible = hidden[i]));
    floor.visible = old;
    renderer.shadowMap.needsUpdate = dirty;
    return count;
  };
}

// Somente nas vistas de roda. Três instantes da mesma exposição com o freio
// e o eixo imóveis. A rotação é aplicada ao redor do cubo nas coordenadas do GLB.
export function demonstrarGiro(renderer, scene, groups, draw) {
  const button = document.getElementById("giro");
  let running = false,
    view = "",
    start = 0,
    enabled = false;
  const rotating = groups.filter((g) =>
    /^(Pneu |Aro e raios • |Cubo • |Coroa$|Flange da coroa$)/.test(g.name),
  );
  const targets = Array.from(
    { length: 3 },
    () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType }),
  );
  const combine = new T.Scene(),
    flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const material = new T.ShaderMaterial({
    uniforms: {
      a: { value: targets[0].texture },
      b: { value: targets[1].texture },
      c: { value: targets[2].texture },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader:
      "varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `varying vec2 st;uniform sampler2D a,b,c;
      void main(){
        vec4 v=(texture2D(a,st)+2.*texture2D(b,st)+texture2D(c,st))*.25;
        gl_FragColor=vec4(v.rgb/max(v.a,.001),v.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  combine.add(new T.Mesh(new T.PlaneGeometry(2, 2), material));
  function play(flag) {
    running = flag;
    start = performance.now();
    button.textContent = running ? "Parar giro" : "Girar roda";
    button.setAttribute("aria-pressed", String(running));
    if (!running) renderer.shadowMap.needsUpdate = true;
    draw();
  }
  button.onclick = () => play(!running);
  return {
    get running() {
      return running;
    },
    pose(current, assembled) {
      enabled =
        renderer.extensions.has("EXT_color_buffer_float") &&
        assembled &&
        ["roda", "pneu"].includes(current);
      if ((!enabled || current !== view) && running) play(false);
      view = current;
      button.hidden = !enabled;
    },
    render(cam) {
      if (!running) return false;
      const front = view === "roda",
        x = front ? 0.6925 : -0.6925,
        y = front ? 0.347 : 0.332;
      const selected = rotating.filter((g) => g.visible);
      const size = renderer.getDrawingBufferSize(new T.Vector2());
      const k = Math.min(1, Math.sqrt(440000 / (size.x * size.y)));
      const t = (performance.now() - start) * 0.001;
      const saved = selected.map((g) => g.position.clone());
      for (let i = 0; i < 3; i++) {
        const angle = -3.8 * t + (i - 1) * 0.009;
        selected.forEach((g, j) => {
          g.rotation.z = angle;
          g.position
            .copy(saved[j])
            .add(
              new T.Vector3(
                x - x * Math.cos(angle) + y * Math.sin(angle),
                y - y * Math.cos(angle) - x * Math.sin(angle),
                0,
              ),
            );
        });
        targets[i].setSize(Math.floor(size.x * k), Math.floor(size.y * k));
        renderer.setRenderTarget(targets[i]);
        renderer.render(scene, cam);
      }
      selected.forEach((g, j) => {
        g.rotation.z = 0;
        g.position.copy(saved[j]);
        g.updateMatrixWorld(true);
      });
      renderer.setRenderTarget(null);
      renderer.render(combine, flat);
      draw();
      return true;
    },
  };
}
