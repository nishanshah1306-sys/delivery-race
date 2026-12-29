import * as THREE from 'three';
import { BoxCollider, ROAD_HALF, ROAD_LINES, ROAD_WIDTH, WORLD_HALF } from './types';

function makeSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
  ctx.fillStyle = fg;
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface CityBuildResult {
  group: THREE.Group;
  colliders: BoxCollider[];
}

export function buildCity(): CityBuildResult {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];

  // Ground (sidewalk/concrete base)
  const baseGeo = new THREE.PlaneGeometry(WORLD_HALF * 2 + 80, WORLD_HALF * 2 + 80);
  const baseMat = new THREE.MeshLambertMaterial({ color: 0xc2b8a3 });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.04;
  base.receiveShadow = true;
  group.add(base);

  // Asphalt roads
  const roadMat = new THREE.MeshLambertMaterial({ color: 0x2b2f38 });
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf6e27f });
  const zebraMat = new THREE.MeshBasicMaterial({ color: 0xf0f2f5 });

  const roadLen = WORLD_HALF * 2 + 16;

  for (const pos of ROAD_LINES) {
    // Horizontal road (along X)
    const hRoad = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, ROAD_WIDTH), roadMat);
    hRoad.rotation.x = -Math.PI / 2;
    hRoad.position.set(0, 0.01, pos);
    hRoad.receiveShadow = true;
    group.add(hRoad);

    // Vertical road (along Z)
    const vRoad = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_WIDTH, roadLen), roadMat);
    vRoad.rotation.x = -Math.PI / 2;
    vRoad.position.set(pos, 0.012, 0);
    vRoad.receiveShadow = true;
    group.add(vRoad);

    // Center dashed lane markings
    for (let d = -WORLD_HALF + 8; d <= WORLD_HALF - 8; d += 12) {
      if (ROAD_LINES.some((r) => Math.abs(d - r) < ROAD_HALF + 2)) continue;
      const hDash = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.38), dashMat);
      hDash.rotation.x = -Math.PI / 2;
      hDash.position.set(d, 0.025, pos);
      group.add(hDash);

      const vDash = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 5), dashMat);
      vDash.rotation.x = -Math.PI / 2;
      vDash.position.set(pos, 0.025, d);
      group.add(vDash);
    }
  }

  // Zebra crossings near intersections
  for (const ix of ROAD_LINES) {
    for (const iz of ROAD_LINES) {
      for (let s = -5.5; s <= 5.5; s += 2.2) {
        const z1 = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.8), zebraMat);
        z1.rotation.x = -Math.PI / 2;
        z1.position.set(ix + s, 0.028, iz + ROAD_HALF + 1.8);
        group.add(z1);
      }
      // Subtle intersection pad
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(ROAD_WIDTH + 0.5, ROAD_WIDTH + 0.5),
        new THREE.MeshLambertMaterial({ color: 0x333844 }),
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(ix, 0.016, iz);
      group.add(pad);
    }
  }

  // Inner city blocks (4 blocks centered at ±32, ±32)
  const blockCenters = [-32, 32];
  const buildingPalette = [0xf4a261, 0xe76f51, 0x2a9d8f, 0xe9c46a, 0x457b9d, 0xd4a373, 0xa8dadc, 0xc87d87];
  const signs = [
    makeSignTexture('BHOMATO', '#ff3b5c', '#ffffff'),
    makeSignTexture('BLINKSHIT', '#ffd23f', '#181818'),
    makeSignTexture('THWIGGY', '#ff7b00', '#ffffff'),
    makeSignTexture('CHAI ADDA', '#2a9d8f', '#fefae0'),
    makeSignTexture('SILK BOARD', '#1d3557', '#f1faee'),
    makeSignTexture('DARSHINI', '#6a4c93', '#ffca3a'),
  ];

  let bIdx = 0;
  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      // Sidewalk platform
      const padSize = 44;
      const sidewalk = new THREE.Mesh(
        new THREE.BoxGeometry(padSize, 0.35, padSize),
        new THREE.MeshLambertMaterial({ color: 0x8f949e }),
      );
      sidewalk.position.set(bx, 0.14, bz);
      sidewalk.receiveShadow = true;
      group.add(sidewalk);

      // Cluster of 4 buildings per block with open alley gap
      const subOffsets = [
        { ox: -10, oz: -10, w: 16, d: 16 },
        { ox: 10, oz: -10, w: 15, d: 16 },
        { ox: -10, oz: 10, w: 16, d: 15 },
        { ox: 10, oz: 10, w: 15, d: 15 },
      ];

      for (const s of subOffsets) {
        const height = 10 + ((bIdx * 7) % 18);
        const color = buildingPalette[bIdx % buildingPalette.length];
        const x = bx + s.ox;
        const z = bz + s.oz;

        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(s.w, height, s.d),
          new THREE.MeshLambertMaterial({ color }),
        );
        mesh.position.set(x, height / 2 + 0.3, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);

        // Roof trim
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(s.w + 0.6, 0.8, s.d + 0.6),
          new THREE.MeshLambertMaterial({ color: 0x3d405b }),
        );
        roof.position.set(x, height + 0.6, z);
        group.add(roof);

        // Decorative signboard on front face
        const signTex = signs[bIdx % signs.length];
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(8.5, 3.2),
          new THREE.MeshBasicMaterial({ map: signTex }),
        );
        sign.position.set(x, 4.2, z + s.d / 2 + 0.15);
        group.add(sign);

        // Simple window strip bands
        const winMat = new THREE.MeshBasicMaterial({ color: 0xffe8a3 });
        for (let wy = 7; wy < height - 2; wy += 4.2) {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.18, 1.1, s.d + 0.18), winMat);
          strip.position.set(x, wy, z);
          group.add(strip);
        }

        colliders.push({
          minX: x - s.w / 2,
          maxX: x + s.w / 2,
          minZ: z - s.d / 2,
          maxZ: z + s.d / 2,
          height,
        });

        bIdx++;
      }

      // Corner trees on sidewalk
      for (const tx of [-19, 19]) {
        for (const tz of [-19, 19]) {
          addTree(group, bx + tx, bz + tz);
        }
      }
    }
  }

  // Outer perimeter buildings & low boundary walls so players stay inside the arena
  const wallHeight = 2.4;
  const wallMat = new THREE.MeshLambertMaterial({ color: 0xe63946 });
  const outer = WORLD_HALF - 2;
  const wallSpecs: Array<[number, number, number, number]> = [
    [0, -outer, outer * 2 + 4, 2.5],
    [0, outer, outer * 2 + 4, 2.5],
    [-outer, 0, 2.5, outer * 2 + 4],
    [outer, 0, 2.5, outer * 2 + 4],
  ];
  for (const [wx, wz, ww, wd] of wallSpecs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, wallHeight, wd), wallMat);
    wall.position.set(wx, wallHeight / 2, wz);
    wall.receiveShadow = true;
    group.add(wall);
  }

  // Backdrop outer skyline blocks beyond the boundary walls
  for (let i = -80; i <= 80; i += 28) {
    const h1 = 16 + Math.abs((i * 3) % 24);
    const b1 = new THREE.Mesh(
      new THREE.BoxGeometry(20, h1, 16),
      new THREE.MeshLambertMaterial({ color: 0x4b5563 }),
    );
    b1.position.set(i, h1 / 2, -WORLD_HALF - 16);
    group.add(b1);

    const b2 = new THREE.Mesh(
      new THREE.BoxGeometry(20, h1 * 0.85, 16),
      new THREE.MeshLambertMaterial({ color: 0x525d6f }),
    );
    b2.position.set(i, h1 * 0.425, WORLD_HALF + 16);
    group.add(b2);

    const b3 = new THREE.Mesh(
      new THREE.BoxGeometry(16, h1 * 0.9, 20),
      new THREE.MeshLambertMaterial({ color: 0x485364 }),
    );
    b3.position.set(-WORLD_HALF - 16, h1 * 0.45, i);
    group.add(b3);

    const b4 = new THREE.Mesh(
      new THREE.BoxGeometry(16, h1 * 1.1, 20),
      new THREE.MeshLambertMaterial({ color: 0x566276 }),
    );
    b4.position.set(WORLD_HALF + 16, h1 * 0.55, i);
    group.add(b4);
  }

  // Street lamps along inner roads
  for (const ix of ROAD_LINES) {
    for (const iz of [-32, 32]) {
      addStreetLamp(group, ix + ROAD_HALF + 1.4, iz);
      addStreetLamp(group, ix - ROAD_HALF - 1.4, iz);
    }
  }

  return { group, colliders };
}

function addTree(parent: THREE.Group, x: number, z: number): void {
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.36, 2.2, 6),
    new THREE.MeshLambertMaterial({ color: 0x6f4e37 }),
  );
  trunk.position.set(x, 1.3, z);
  parent.add(trunk);

  const canopy = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.9, 0),
    new THREE.MeshLambertMaterial({ color: 0x2d9b4f }),
  );
  canopy.position.set(x, 3.4, z);
  canopy.castShadow = true;
  parent.add(canopy);
}

function addStreetLamp(parent: THREE.Group, x: number, z: number): void {
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.14, 5.2, 6),
    new THREE.MeshLambertMaterial({ color: 0x3b404c }),
  );
  pole.position.set(x, 2.6, z);
  parent.add(pole);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff3b0 }),
  );
  bulb.position.set(x, 5.3, z);
  parent.add(bulb);
}
