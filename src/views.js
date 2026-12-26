import { Box3, Vector3 } from "three";

const farol = ({ gname }) =>
  ["Farol e carenagem", "Grade do farol", "Óptica"].includes(gname) ||
  gname.startsWith("Pisca 1 /");
const garfo = ({ cat, gname }) => cat === 7 || gname === "Para-lama dianteiro";
const frente = (u) =>
  farol(u) || garfo(u) || u.cat === 2 || u.cat === 12 || u.gname === "Painel";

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
    accept: (u) => u.cat >= 13 && u.cat <= 16,
    dir: [0.46, 0.18, 1],
    end: [0.63, 0.35, 1],
    frames: [0, 4],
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
    accept: (u) => u.gname === "Painel",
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
