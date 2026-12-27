import {
  luzNatural,
  microMapa,
  optica,
  retrovisores,
  demonstrarGiro,
} from "./effects.js";
import * as T from "three";
import { gunzipSync } from "three/addons/libs/fflate.module.js";

// Luz de estúdio construída no aparelho. As janelas ficam no mapa de reflexão.
function ambiente(renderer) {
  const room = new T.Scene();
  const backdrop = new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: `varying vec3 v;
    void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 v;
    float janela(vec3 d,vec3 center,vec2 size,float soft){
      vec3 n=normalize(center),u=normalize(cross(n,vec3(0.,1.,0.))),w=cross(u,n);
      vec2 xy=abs(vec2(dot(d,u),dot(d,w)) / max(0.001,dot(n,d)));
      return step(.0,dot(n,d))*(1.-smoothstep(size.x-soft,size.x+soft,xy.x))*(1.-smoothstep(size.y-soft,size.y+soft,xy.y));
    }
    void main(){
      vec3 d=normalize(v);
      vec3 col=mix(vec3(.32,.31,.30),vec3(.035,.038,.045),smoothstep(-.65,-.08,d.y));
      col+=vec3(.53,.56,.62)*smoothstep(.16,.96,d.y);
      col+=vec3(3.6,3.5,3.4)*janela(d,vec3(.32,.8,1.),vec2(1.18,.21),.09);
      col+=vec3(2.5,2.45,2.36)*janela(d,vec3(-.72,.28,.9),vec2(.13,.43),.035);
      col+=vec3(2.,2.15,2.48)*janela(d,vec3(1.,.3,-.26),vec2(.26,.62),.06);
      col+=vec3(2.7,2.8,3.1)*janela(d,vec3(-.6,.63,-1.),vec2(1.15,.21),.06);
      col+=vec3(1.8)*janela(d,vec3(-1.,.04,-.46),vec2(.06,.55),.025);
      col+=vec3(1.65)*janela(d,vec3(.3,-.33,-1.),vec2(.88,.065),.035);
      col+=vec3(.85,.81,.76)*janela(d,vec3(.47,-.24,1.),vec2(.77,.08),.04);
      gl_FragColor=vec4(col,1.);
    }`,
  });
  const sphere = new T.SphereGeometry(5, 32, 16);
  room.add(new T.Mesh(sphere, backdrop));
  const pmrem = new T.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.012);
  pmrem.dispose();
  sphere.dispose();
  backdrop.dispose();
  return env.texture;
}

const floorBytes = 768 * 320;
export async function loadContact() {
  try {
    const res = await fetch("./contato.gz?v=1");
    if (!res.ok) throw Error("Contato " + res.status);
    const raw = new Uint8Array(await res.arrayBuffer());
    const map = raw[0] === 31 && raw[1] === 139 ? gunzipSync(raw) : raw;
    if (map.length !== floorBytes + 5807463)
      throw Error("Mapa de oclusão incompatível");
    return map;
  } catch (e) {
    console.warn("Usando a sombra básica.", e);
    return null;
  }
}
export function profiles(renderer, scene, key, floor, draw, map) {
  let bytes = map?.subarray(floorBytes),
    offset = 0;
  const mix = { value: new T.Vector3(0, 1, 0) },
    grain = { value: microMapa() },
    grade = { value: 0 };
  const originals = new Map(),
    modified = new Map();
  const envA = scene.environment,
    envB = ambiente(renderer);
  const lights = scene.children.filter((o) => o.isLight);
  const powers = lights.map((l) => l.intensity);
  const [hemi, main, rim, fill] = lights;
  if (main !== key) throw Error("Luzes incompatíveis");
  const originalFloor = floor.material.map;
  const pixels = map?.subarray(0, floorBytes) ?? new Uint8Array(0);
  const rgba = new Uint8Array(4 * pixels.length);
  pixels.forEach((a, i) => {
    rgba[i * 4] = 4;
    rgba[i * 4 + 1] = 7;
    rgba[i * 4 + 2] = 12;
    rgba[i * 4 + 3] = a * 0.87;
  });
  const contact = map ? new T.DataTexture(rgba, 768, 320) : originalFloor;
  map = null;
  if (contact !== originalFloor) {
    contact.flipY = true;
    contact.generateMipmaps = true;
    contact.magFilter = T.LinearFilter;
    contact.minFilter = T.LinearMipmapLinearFilter;
    contact.needsUpdate = true;
  }
  // Reaproveita os dois vidros do próprio GLB no mesmo lote de desenho.
  const lenses = new T.MeshStandardMaterial({
    name: "Lente do painel",
    roughness: 0.105,
    metalness: 1,
    color: 0xf3f8ff,
    transparent: true,
    opacity: 0.065,
    depthWrite: false,
  });
  lenses.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      diffuseColor.a+=.48*pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.);
      #include <opaque_fragment>
    `,
    );
  };
  let on = true,
    hdr = false,
    envC,
    mirrors,
    wheel,
    current = "moto",
    assembled = true,
    reflections = 0;
  const expose = () => wheel?.pose(current, on && assembled);
  function prepare(m) {
    if (originals.has(m)) return;
    const name = m.name;
    const fields = [
      "color",
      "roughness",
      "metalness",
      "envMapIntensity",
      "clearcoat",
      "clearcoatRoughness",
    ];
    const save = () =>
      Object.fromEntries(
        fields
          .filter((k) => k in m)
          .map((k) => [k, k === "color" ? m.color.clone() : m[k]]),
      );
    originals.set(m, save());
    let texture = 0;
    if (m.isMeshPhysicalMaterial) {
      const tank = /^Vermelho • carroceria/.test(name);
      m.clearcoat = tank ? 0.72 : 0.32;
      m.clearcoatRoughness = tank ? 0.1 : 0.18;
      m.roughness = tank ? 0.195 : 0.3;
      m.metalness = 0.035;
      if (/^(Vermelho|Para-lama)/.test(name))
        m.color.set(tank ? 0x9d0e24 : 0xaa1026);
    } else if (/^(Motor • esmalte|Fundição • grafite)/.test(name)) {
      const cover = name.startsWith("Motor");
      m.color.set(cover ? 0x313233 : 0x414143);
      m.roughness = cover ? 0.315 : 0.44;
      m.metalness = 0.21;
      m.envMapIntensity = 0.74;
      texture = cover ? 0.032 : 0.085;
    } else if (/^Cromo|liga polida|^Cuba polida|^Raios •/.test(name)) {
      m.roughness = name.startsWith("Raios") ? 0.24 : 0.125;
      m.metalness = 0.93;
      m.envMapIntensity = 1.07;
    } else if (
      /^(Fixadores • aço|Alumínio • (usinagem|corte)|Faceada •|Partida •|Garfo •)/.test(
        name,
      )
    ) {
      m.metalness = 0.78;
      m.envMapIntensity = 1.12;
      texture = 0.055;
    } else if (name === "Azul • vinil") {
      m.color.set(0x293e70);
      m.roughness = 0.54;
      m.envMapIntensity = 0.72;
      texture = 0.16;
    } else if (
      /^Borracha|borracha vulcanizada|^Banda de rodagem|^Escultura|^Coifa|^Manopla/.test(
        name,
      )
    ) {
      m.roughness = 0.615;
      texture = 0.11;
    } else if (name === "Vermelho • chassi") {
      m.color.set(0x9d1126);
      m.metalness = 0.12;
    }
    modified.set(m, save());
    const scale = /^Motor • esmalte/.test(name)
      ? 0.68
      : name === "Azul • vinil"
        ? 0.66
        : 1;
    const kind = name.startsWith("Policarbonato")
      ? "polimero"
      : name.startsWith("Vidro prismático")
        ? "farol"
        : "";
    m.customProgramCacheKey = () =>
      "xlx-" + Number(on) + "-" + texture + "-" + scale + kind;
    m.onBeforeCompile = (s) => {
      // O cache de programas do r180 reaproveita a última lista de uniformes.
      // Os vínculos precisam sobreviver à troca entre o GLSL original e o detalhado.
      s.uniforms.pesoAO = mix;
      s.uniforms.grade = grade;
      s.uniforms.grain = grain;
      if (!on) return;
      optica(s, kind);
      s.fragmentShader = "uniform float grade;\n" + s.fragmentShader;
      s.vertexShader =
        "attribute vec3 contato; uniform vec3 pesoAO; varying float luz;\n" +
        s.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n luz=clamp(dot(contato,pesoAO)*(255./252.),0.,1.);",
        );
      s.fragmentShader =
        "varying float luz;\n" +
        s.fragmentShader.replace(
          "#include <aomap_fragment>",
          `
        #include <aomap_fragment>
        float ao=mix(.14,1.,luz);
        reflectedLight.indirectDiffuse*=ao;
        reflectedLight.indirectSpecular*=ao*float(${scale});
        reflectedLight.directDiffuse*=mix(.64,1.,ao);
        reflectedLight.directSpecular*=mix(.64,1.,ao)*float(${scale});
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect*=ao;
        #endif
      `,
        );
      // Preserva os meios-tons escuros do esmalte no celular.
      s.fragmentShader = s.fragmentShader.replace(
        "#include <tonemapping_fragment>",
        `
        #include <tonemapping_fragment>
        vec3 c=gl_FragColor.rgb;
        gl_FragColor.rgb+=.008*(1.-c)*c/(c+.004);
        float l=dot(c,vec3(.2126,.7152,.0722));
        gl_FragColor.rgb*=mix(vec3(1.),mix(vec3(.98,1.,1.045),vec3(1.05,1.,.937),smoothstep(.08,.75,l)),grade);
      `,
      );
      if (texture) {
        s.vertexShader =
          "varying vec3 localP;\n" +
          s.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\n localP=position;",
          );
        s.fragmentShader =
          "varying vec3 localP; uniform sampler2D grain;\n" +
          s.fragmentShader
            .replace(
              "#include <roughnessmap_fragment>",
              `
          #include <roughnessmap_fragment>
          vec2 p=vec2(localP.x+localP.z*.57,localP.y+localP.z*.79);
          vec4 micro=texture2D(grain,p*9.);
          vec4 broad=texture2D(grain,p*3.7);
          float grains=smoothstep(.3,.9,broad.a);
          float grainValue=micro.b+broad.b-1.;
          roughnessFactor+=grainValue*${texture};
          diffuseColor.rgb*=1.+grainValue*${texture}*.54;
          // Partículas superficiais reveladas pela luz rasante.
          diffuseColor.rgb+=vec3(.018,.014,.009)*grains;
          roughnessFactor+=.07*grains;
        `,
            )
            .replace(
              "#include <normal_fragment_maps>",
              `
          #include <normal_fragment_maps>
          vec2 slope=(micro.rg-.5)+.6*(broad.rg-.5);
          vec3 u=vec3(slope,slope.x*.57+slope.y*.79);
          vec3 pert=viewMatrix[0].xyz*u.x+viewMatrix[1].xyz*u.y+viewMatrix[2].xyz*u.z;
          normal=normalize(normal+pert*${texture}*.85);
        `,
            );
      }
    };
  }
  function set(enabled, natural = false) {
    hdr = natural;
    grade.value = hdr ? 1 : 0;

    on = enabled;
    lenses.visible = on;
    floor.material.map = on ? contact : originalFloor;
    document.body.classList.toggle("studio", on);
    for (const id of ["atual", "estudio", "natural"])
      document
        .getElementById(id)
        .setAttribute(
          "aria-pressed",
          String(id === (hdr ? "natural" : on ? "estudio" : "atual")),
        );
    expose();
    renderer.toneMapping = on ? T.NeutralToneMapping : T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = on ? 1.06 : 1.03;
    scene.environment = hdr ? envC : on ? envB : envA;
    scene.environmentRotation.y = hdr ? 0.62 : on ? 0 : 0.55;
    scene.environmentIntensity = hdr ? 1.75 : on ? 0.82 : 0.76;
    lights.forEach(
      (l, i) =>
        (l.intensity = (
          hdr ? [0.61, 2.08, 1.05, 0.6] : on ? [0.56, 1.52, 0.82, 0.54] : powers
        )[i]),
    );
    for (const [m, props] of on ? modified : originals) {
      m.setValues(props);
      m.needsUpdate = true;
    }
    draw();
  }
  return {
    lenses,
    attach(geo, m) {
      const len = geo.attributes.position.count * 3;
      geo.setAttribute(
        "contato",
        new T.BufferAttribute(
          bytes
            ? bytes.subarray(offset, offset + len)
            : new Uint8Array(len).fill(252),
          3,
          true,
        ),
      );
      offset += len;
      prepare(m);
    },
    render(cam, moving) {
      reflections = mirrors(cam, on && !moving);
      if (!wheel.render(cam)) renderer.render(scene, cam);
    },
    info() {
      return {
        reflections,
        spinning: wheel.running,
        profile: hdr ? "natural" : on ? "estudio" : "atual",
      };
    },
    ready(groups) {
      mirrors = retrovisores(renderer, scene, groups, floor);
      wheel = demonstrarGiro(renderer, scene, groups, draw);
      const button = document.getElementById("natural");
      const notice = document.getElementById("notice");
      let requested = "estudio";
      const choose = async (id) => {
        requested = id;
        notice.hidden = true;
        if (id === "natural" && !envC) {
          button.disabled = true;
          button.setAttribute("aria-busy", "true");
          notice.textContent = "Carregando luz natural…";
          notice.hidden = false;
          try {
            envC = await luzNatural(renderer);
          } catch (error) {
            console.warn(error);
            if (requested === id) {
              notice.textContent =
                "Luz natural indisponível. Toque em Natural para tentar de novo.";
              setTimeout(() => {
                if (!button.disabled) notice.hidden = true;
              }, 5000);
            }
            return;
          } finally {
            button.disabled = false;
            button.removeAttribute("aria-busy");
          }
          if (requested !== id) return;
          notice.hidden = true;
        }
        set(id !== "atual", id === "natural");
      };
      for (const id of ["atual", "estudio", "natural"]) {
        document.getElementById(id).onclick = () => choose(id);
      }
      if (bytes && offset !== bytes.length)
        throw Error("Mapa de oclusão incompatível");
      bytes = null;

      set(true);
    },
    pose(view, spread, solo) {
      current = view;
      assembled = !solo && spread === 0;
      expose();
      const w = solo ? 0 : 1 - T.MathUtils.smoothstep(spread, 0, 0.1);
      const all = ["moto", "instalado"].includes(view) ? w : 0;
      const motor = ["motor", "magneto"].includes(view) ? w : 0;
      mix.value.set(1 - all - motor, all, motor);
    },
  };
}
