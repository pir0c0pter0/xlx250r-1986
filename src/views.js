import { Box3, Vector3 } from "three";

const buzina = {
  Buzina: [0, 0, 0],
  "Grade da buzina": [0.082, 0.026, 0],
};
const fusiveis = {
  "Caixa de fusíveis": [0, 0, 0],
  Fusíveis: [0.061, 0.019, 0],
  "Tampa dos fusíveis": [0.131, 0.039, 0],
};
const eletrica = {
  "Suporte da elétrica": [0, 0, 0],
  Buzina: [0.064, 0.012, -0.048],
  "Grade da buzina": [0.134, 0.032, -0.062],
  "Caixa de fusíveis": [0.056, 0.009, 0.054],
  Fusíveis: [0.117, 0.027, 0.076],
  "Tampa dos fusíveis": [0.187, 0.048, 0.099],
};

const farol = ({ gname }) =>
  Object.hasOwn(eletrica, gname) ||
  ["Farol e carenagem", "Grade do farol", "Óptica"].includes(gname) ||
  gname.startsWith("Pisca 1 /");
const garfo = ({ cat, gname }) => cat === 7 || gname === "Para-lama dianteiro";
const painel = (u) =>
  ["Painel", "Tambor da ignição", "Chave de ignição"].includes(u.gname);
const frente = (u) =>
  farol(u) || garfo(u) || u.cat === 2 || u.cat === 12 || painel(u);

function detalhe(key, dir, end, offsets) {
  return {
    key,
    dir,
    end,
    offsets,
    frames: [0],
    accept: ({ gname }) => Object.hasOwn(offsets, gname),
  };
}
function punho(lado) {
  const s = lado === "esquerdo" ? 1 : -1;
  return detalhe(lado, [-0.79, 0.64, -s * 0.12], [-0.97, 0.53, -s * 0.47], {
    ["Interruptores " + lado + "s"]: [0, 0, 0],
    ["Teclas do punho " + lado]: [-0.006, 0.103, -0.032 * s],
    ["Fixação do punho " + lado]: [-0.04, -0.068, 0.026 * s],
  });
}

const cuboTraseiro = {
  "Cubo • traseira": [0, 0, 0],
  "Rolamento traseira": [0, 0, 0.1],
  "Rolamento traseira.001": [0, 0, -0.1],
  "Freio • traseira": [0, 0, 0.22],
  "Espelho do freio traseira": [0, 0, 0.38],
  "Eixo • traseira": [0, -0.19, 0.3],
  "Flange da coroa": [0, 0, -0.23],
  Coroa: [0, 0, -0.4],
};
const suspensao = {
  "Articulação Pro-Link": [0.04, -0.14, 0.05],
  "Mola helicoidal": [-0.166, 0.06, 0],
  Amortecedor: [0.08, 0.03, 0],
};
const bagageiro = {
  Bagageiro: [0, 0.125, 0],
  "Suportes do bagageiro": [0, 0, 0],
  "Fixação do bagageiro": [0.04, -0.102, 0],
};
const lanterna = {
  "Lanterna traseira": [0, 0, 0],
  "Refletor da lanterna": [-0.094, 0.019, 0],
  "Lâmpada de freio": [-0.172, 0.036, 0],
  "Lente da lanterna": [-0.26, 0.055, 0],
};
const pisca = {
  "Pisca -1 / -1": [0, 0, 0],
  "Óptica do pisca direito": [-0.073, 0, 0],
  "Lente do pisca direito": [-0.145, 0, 0],
};
const rabeta = {
  "Para-lama traseiro": [0, 0, 0],
  "Suporte da placa": [-0.066, -0.135, 0],
  Bagageiro: [0, 0.31, 0],
  "Suportes do bagageiro": [0, 0.16, 0],
  "Fixação do bagageiro": [0.165, 0.06, 0],
  "Lanterna traseira": [-0.16, -0.012, 0],
  "Refletor da lanterna": [-0.268, 0.012, 0],
  "Lâmpada de freio": [-0.345, 0.035, 0],
  "Lente da lanterna": [-0.448, 0.06, 0],
  "Pisca -1 / -1": [0, 0.015, 0.139],
  "Óptica do pisca direito": [-0.093, 0.015, 0.139],
  "Lente do pisca direito": [-0.179, 0.015, 0.139],
  "Pisca -1 / 1": [0, 0.015, -0.139],
  "Óptica do pisca esquerdo": [-0.093, 0.015, -0.139],
  "Lente do pisca esquerdo": [-0.179, 0.015, -0.139],
};

const partida = {
  "Pedal de partida": [-0.022, 0.046, 0],
  "Articulação da partida": [0, 0, 0],
  "Eixo da partida": [0, 0, -0.073],
  "Trava do pedal de partida": [-0.022, 0.046, 0.06],
  "Aperto da partida": [-0.049, 0.014, 0],
  "Mola do pedal de partida": [0.031, 0.014, 0],
  "Esfera do pedal de partida": [0.044, 0.02, 0],
};

const engine = {
  accept: (u) => u.cat >= 13 && u.cat <= 16,
  frames: [0, 4],
};

export const modes = [
  {
    key: "moto",
    accept: (u) => true,
    dir: [0.29, 0.175, 1],
    end: [0.63, 0.35, 1],
    frames: [0, 1, 2, 3],
  },
  {
    key: "motor",
    ...engine,
    dir: [0.38, 0.16, 1],
    end: [0.63, 0.35, 1],
  },
  {
    key: "carburador",
    accept: (u) => u.cat === 17,
    dir: [-1, 0.22, 0.31],
    end: [-1, 0.23, 0.18],
    frames: [0, 5],
  },
  {
    key: "painel",
    accept: painel,
    dir: [-0.66, 0.82, 0.015],
    end: [-0.66, 0.82, 0.015],
    frames: [0],
  },

  {
    key: "frente",
    accept: frente,
    dir: [1, 0.21, -0.55],
    end: [0.63, 0.35, 1],
    frames: [0, 1, 2, 3],
  },
  {
    key: "farol",
    accept: farol,
    dir: [1, 0.14, 0.25],
    end: [0.46, 0.28, 1],
    frames: [0, 3],
  },
  {
    key: "roda",
    accept: (u) => u.cat === 2,
    dir: [0.35, 0.19, -1],
    end: [0.63, 0.35, 1],
    frames: [0, 2, 3],
  },
  {
    key: "garfo",
    accept: garfo,
    dir: [0.67, 0.19, -1],
    end: [0.63, 0.35, 1],
    frames: [0, 2, 3],
  },
  {
    key: "guidao",
    accept: (u) => u.cat === 12 && u.gname !== "Cabos de comando",
    dir: [-1, 0.69, 0.08],
    end: [-1, 0.88, 0.03],
    frames: [0],
    // Na vista do piloto, a direita corresponde a +Z no glTF.
    offsets: {
      Guidão: [0, 0, 0],
      "Castanhas do guidão": [-0.044, 0.075, 0],
      "Parafusos das castanhas": [-0.092, 0.16, 0],
      "Teclas do punho esquerdo": [-0.078, 0.121, -0.25],
      "Teclas do punho direito": [-0.078, 0.121, 0.25],
      "Fixação do punho esquerdo": [-0.057, -0.062, -0.25],
      "Fixação do punho direito": [-0.057, -0.062, 0.25],

      "Manopla direita": [-0.066, 0.01, 0.35],
      "Manopla esquerda": [-0.066, 0.01, -0.35],
      "Interruptores direitos": [-0.044, 0.02, 0.25],
      "Interruptores esquerdos": [-0.044, 0.02, -0.25],
      "Comandos manuais -1": [0.1, 0.075, 0.075],
      "Comandos manuais 1": [0.1, 0.075, -0.075],
      "Retrovisor -1": [0.03, 0.205, 0.075],
      "Retrovisor 1": [0.03, 0.205, -0.075],
    },
  },
  {
    key: "escapamento",
    accept: (u) => u.cat === 19,
    dir: [-0.36, 0.19, 1],
    end: [-0.16, 0.36, 1],
    frames: [0],
    offsets: {
      Silencioso: [-0.2, 0, 0],
      "Protetor térmico": [-0.2, 0.24, 0.12],
      "Tubo intermediário": [0, 0, 0],
      "Curva de escape -1": [0.19, 0.104, 0],
      "Curva de escape 1": [0.34, -0.106, 0],
      "Protetor do coletor": [0.19, 0.49, 0.12],
    },
  },
  punho("esquerdo"),
  punho("direito"),
  detalhe("ignicao", [-0.79, 0.88, -0.5], [-0.72, 0.55, -0.87], {
    "Tambor da ignição": [0, 0, 0],
    "Chave de ignição": [-0.036, 0.052, 0.022],
  }),
  detalhe("fixadores", [-1, 0.99, 0.37], [-1, 0.34, 0.42], {
    "Castanhas do guidão": [0, 0, 0],
    "Parafusos das castanhas": [-0.036, 0.073, 0],
  }),
  detalhe("chave", [0.38, 0.38, 0.94], [0.38, 0.38, 0.94], {
    "Chave de ignição": [0, 0, 0],
  }),
  detalhe("tanque", [-0.46, 0.32, 1], [0.35, 0.45, 1], {
    Tanque: [0, 0, 0],
    "Tampa e respiro": [0, 0.164, 0],
    "Torneira e filtro": [-0.074, -0.115, -0.13],
  }),

  {
    key: "traseira",
    dir: [-0.51, 0.23, -1],
    end: [-0.78, 0.39, -1],
    frames: [0, 2, 3],
    accept: (u) =>
      [1, 3, 5].includes(u.cat) ||
      ["Freio traseiro", "Varão e regulador"].includes(u.gname),
  },
  detalhe("relacao", [-0.25, 0.2, -1], [-1, 0.52, -0.69], {
    Coroa: [0, 0, -0.22],
    "Flange da coroa": [0, 0, 0.22],
    Corrente: [0, 0, 0],
    Pinhão: [0, 0, -0.19],
  }),
  detalhe("balanca", [-0.8, 0.57, -1], [-0.62, 0.45, -1], {
    ...suspensao,
    Balança: [0, 0, 0],
    "Capa e guia da corrente": [0, 0.18, -0.2],
  }),
  detalhe("cubo", [-0.42, 0.25, -1], [-1, 0.39, -0.42], cuboTraseiro),
  detalhe("tambor", [-0.48, 0.21, 1], [-1, 0.34, 0.47], {
    "Cubo • traseira": [0, 0, -0.13],
    "Freio • traseira": [0, 0, 0],
    "Espelho do freio traseira": [0, 0, 0.15],
  }),
  detalhe("pneu", [-0.5, 0.22, -1], [-1, 0.39, -0.48], {
    ...cuboTraseiro,
    "Pneu traseira": [-0.65, 0, 0.51],
    "Aro e raios • traseira": [-0.18, 0, 0.08],
  }),
  detalhe("prolink", [-0.64, 0.41, 1], [-0.39, 0.24, 1], suspensao),
  detalhe("rabeta", [-1, 0.46, 0.52], [-0.46, 0.61, 1], rabeta),
  detalhe("lanterna", [-1, 0.29, -0.32], [-0.34, 0.31, -1], lanterna),
  detalhe("pisca", [-1, 0.2, 0.44], [-0.36, 0.43, 1], pisca),
  detalhe("bagageiro", [-0.83, 0.69, 0.79], [-0.6, 0.42, 1], bagageiro),
  {
    key: "lampada",
    dir: [-0.24, 0.26, 1],
    end: [-0.24, 0.26, 1],
    frames: [0],
    accept: ({ gname }) => gname === "Lâmpada de freio",
  },
  {
    key: "magneto",
    ...engine,
    dir: [0.26, 0.16, -1],
    end: [-0.63, 0.35, -1],
  },
  detalhe("rfvc", [0.23, 0.22, 1], [0.56, 0.38, 1], {
    "Cilindro e aletas": [0, 0, 0],
    Junta: [0.013, 0.049, 0],
    Cabeçote: [0.026, 0.098, 0],
    "Tampa de válvulas": [0.064, 0.24, 0],
    "Vela e cachimbo": [0.121, 0.15, 0.063],
  }),
  detalhe("eletrica", [1, 0.3, 0.12], [0.64, 0.48, 1], eletrica),
  detalhe("buzina", [1, 0.38, -0.19], [0.48, 0.47, -1], buzina),
  detalhe("fusiveis", [1, 0.37, 0.22], [0.51, 0.45, 1], fusiveis),
  detalhe("partida", [-0.21, 0.17, 1], [-0.6, 0.34, 1], partida),
  {
    ...detalhe("encaixe", [-0.5, 0.25, 1], [-0.6, 0.34, 1], partida),
    // Acompanhar a abertura da articulação sem enquadrar a haste inteira.
    focus(center, spread) {
      center.set(-0.111, 0.399 + 0.024 * spread, 0.177 - 0.009 * spread);
      return [0.126 + 0.096 * spread, 0.107 + 0.093 * spread];
    },
  },
  {
    key: "ponteira",
    dir: [0.58, 0.47, 1],
    end: [0.58, 0.47, 1],
    frames: [0],
    accept: ({ gname }) => gname === "Pedal de partida",
    focus(center) {
      center.set(-0.042, 0.646, 0.19);
      return [0.125, 0.092];
    },
  },
  {
    key: "instalado",
    dir: [0.18, 0.19, 1],
    end: [0.18, 0.19, 1],
    frames: [0],
    accept: () => true,
    focus(center) {
      center.set(-0.073, 0.517, 0.175);
      return [0.359, 0.401];
    },
  },
];

// As malhas já incorporam as transformações locais. Cada conjunto só se desloca.
export function fitView(groups, quaternion, center) {
  const view = quaternion.clone().invert(),
    bounds = new Box3(),
    p = new Vector3();
  for (const g of groups) {
    if (!g.visible) continue;
    for (const mesh of g.children) {
      const { min, max } = mesh.geometry.boundingBox;
      for (let i = 0; i < 8; i++) {
        p.set(
          i & 1 ? max.x : min.x,
          i & 2 ? max.y : min.y,
          i & 4 ? max.z : min.z,
        );
        bounds.expandByPoint(p.add(g.position).applyQuaternion(view));
      }
    }
  }
  const size = bounds.getSize(p);
  bounds.getCenter(center).applyQuaternion(quaternion);
  return [Math.max(0.06, size.x * 1.12), Math.max(0.06, size.y * 1.11)];
}
