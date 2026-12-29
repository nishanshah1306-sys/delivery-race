import * as THREE from 'three';

export interface ScooterRig {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  frontWheel: THREE.Mesh;
  rearWheel: THREE.Mesh;
  carriedParcel: THREE.Group;
  shieldBubble: THREE.Mesh;
  arrowIndicator: THREE.Mesh;
}

export function createScooterMesh(primaryHex: string, accentHex: string, isPlayer: boolean): ScooterRig {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const bodyMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(primaryHex) });
  const accentMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(accentHex) });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e212a });
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xc68642 });

  // Scooter deck / chassis
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 2.2), bodyMat);
  deck.position.set(0, 0.56, 0);
  deck.castShadow = true;
  bodyTilt.add(deck);

  // Front apron / shield
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.05, 0.45), bodyMat);
  apron.position.set(0, 1.02, -0.82);
  apron.rotation.x = -0.18;
  apron.castShadow = true;
  bodyTilt.add(apron);

  // Handlebar
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.16), darkMat);
  bar.position.set(0, 1.56, -0.78);
  bodyTilt.add(bar);

  // Headlight
  const headlight = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff8c2 }),
  );
  headlight.position.set(0, 1.32, -1.04);
  bodyTilt.add(headlight);

  // Delivery box on the back
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.9, 0.95), bodyMat);
  box.position.set(0, 1.15, 0.85);
  box.castShadow = true;
  bodyTilt.add(box);

  const boxLid = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.15, 0.98), accentMat);
  boxLid.position.set(0, 1.62, 0.85);
  bodyTilt.add(boxLid);

  // Rider torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.85, 0.48), accentMat);
  torso.position.set(0, 1.32, -0.02);
  torso.castShadow = true;
  bodyTilt.add(torso);

  // Rider head + helmet
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), skinMat);
  head.position.set(0, 1.98, -0.04);
  bodyTilt.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
    bodyMat,
  );
  helmet.position.set(0, 2.02, -0.04);
  helmet.castShadow = true;
  bodyTilt.add(helmet);

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12);
  wheelGeo.rotateZ(Math.PI / 2);

  const frontWheel = new THREE.Mesh(wheelGeo, darkMat);
  frontWheel.position.set(0, 0.36, -0.82);
  frontWheel.castShadow = true;
  bodyTilt.add(frontWheel);

  const rearWheel = new THREE.Mesh(wheelGeo, darkMat);
  rearWheel.position.set(0, 0.36, 0.82);
  rearWheel.castShadow = true;
  bodyTilt.add(rearWheel);

  // Carried parcel floating over the rider's box
  const carriedParcel = new THREE.Group();
  const parcelBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.68, 0.85),
    new THREE.MeshLambertMaterial({ color: 0xffd23f }),
  );
  const tape = new THREE.Mesh(
    new THREE.BoxGeometry(0.89, 0.14, 0.24),
    new THREE.MeshBasicMaterial({ color: 0xff3b5c }),
  );
  carriedParcel.add(parcelBox, tape);
  carriedParcel.position.set(0, 2.7, 0.25);
  carriedParcel.visible = false;
  bodyTilt.add(carriedParcel);

  // Shield bubble
  const shieldBubble = new THREE.Mesh(
    new THREE.SphereGeometry(1.75, 16, 12),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
    }),
  );
  shieldBubble.position.set(0, 1.25, 0);
  shieldBubble.visible = false;
  root.add(shieldBubble);

  // Player waypoint arrow floating ahead
  const arrowIndicator = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 1.25, 4),
    new THREE.MeshBasicMaterial({ color: 0xffd23f }),
  );
  arrowIndicator.rotation.x = -Math.PI / 2;
  arrowIndicator.position.set(0, 3.3, 0);
  arrowIndicator.visible = isPlayer;
  root.add(arrowIndicator);

  return {
    root,
    bodyTilt,
    frontWheel,
    rearWheel,
    carriedParcel,
    shieldBubble,
    arrowIndicator,
  };
}

export type TrafficKind = 'auto' | 'car' | 'bus';

export function createTrafficMesh(kind: TrafficKind): { mesh: THREE.Group; halfW: number; halfL: number } {
  const mesh = new THREE.Group();
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1d2028 });

  if (kind === 'auto') {
    // Classic Indian yellow/green auto-rickshaw
    const lower = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.9, 3.0),
      new THREE.MeshLambertMaterial({ color: 0x1c9c55 }),
    );
    lower.position.y = 0.72;
    lower.castShadow = true;
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 1.0, 2.5),
      new THREE.MeshLambertMaterial({ color: 0xffcf2d }),
    );
    roof.position.set(0, 1.62, 0.2);
    roof.castShadow = true;
    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.55, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xaad8ff }),
    );
    windshield.position.set(0, 1.55, -1.08);
    mesh.add(lower, roof, windshield);
    return { mesh, halfW: 1.05, halfL: 1.6 };
  }

  if (kind === 'bus') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 2.9, 8.6),
      new THREE.MeshLambertMaterial({ color: 0x2563eb }),
    );
    body.position.y = 1.75;
    body.castShadow = true;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.95, 0.45, 8.65),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    );
    stripe.position.y = 1.25;
    const win = new THREE.Mesh(
      new THREE.BoxGeometry(2.94, 0.85, 7.6),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd }),
    );
    win.position.y = 2.25;
    mesh.add(body, stripe, win);
    return { mesh, halfW: 1.55, halfL: 4.4 };
  }

  // Sedan car
  const carColors = [0xef4444, 0x3b82f6, 0x9ca3af, 0xf8fafc, 0x10b981, 0xf97316];
  const color = carColors[Math.floor(Math.random() * carColors.length)];
  const lower = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.85, 4.4),
    new THREE.MeshLambertMaterial({ color }),
  );
  lower.position.y = 0.72;
  lower.castShadow = true;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.75, 2.3),
    new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }),
  );
  cabin.position.set(0, 1.48, 0.2);
  cabin.castShadow = true;
  const wheels = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.4, 3.2), darkMat);
  wheels.position.y = 0.35;
  mesh.add(lower, cabin, wheels);
  return { mesh, halfW: 1.18, halfL: 2.3 };
}

export function createBeacon(colorHex: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.9, 28),
    new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  g.add(ring);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 1.25, height, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.22, side: THREE.DoubleSide }),
  );
  beam.position.y = height / 2;
  g.add(beam);

  return g;
}

export function createParcelPickupMesh(): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 1.15, 1.4),
    new THREE.MeshLambertMaterial({ color: 0xffd23f }),
  );
  box.castShadow = true;
  const ribbon1 = new THREE.Mesh(
    new THREE.BoxGeometry(1.46, 0.22, 0.32),
    new THREE.MeshBasicMaterial({ color: 0xff3b5c }),
  );
  const ribbon2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.22, 1.46),
    new THREE.MeshBasicMaterial({ color: 0xff3b5c }),
  );
  g.add(box, ribbon1, ribbon2);
  g.add(createBeacon(0xffd23f, 22));
  return g;
}

export function createPowerupMesh(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const orb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.85, 0),
    new THREE.MeshLambertMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.35 }),
  );
  orb.position.y = 1.4;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.1, 0.08, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.25;
  g.add(orb, ring);
  return g;
}
