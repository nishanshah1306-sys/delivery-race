import * as THREE from 'three';
import { SoundEngine } from './audio';
import { buildCity } from './city';
import {
  ScooterRig,
  TrafficKind,
  createBeacon,
  createParcelPickupMesh,
  createPowerupMesh,
  createScooterMesh,
  createTrafficMesh,
} from './entities';
import {
  BoxCollider,
  DEATHMATCH_DURATION,
  GameMode,
  HudSnapshot,
  LANE_OFFSET,
  MatchResult,
  PARCEL_SPOTS,
  POWERUP_META,
  PowerupType,
  RACE_TARGET_DELIVERIES,
  RIDER_BRANDS,
  ROAD_LINES,
  WORLD_HALF,
} from './types';

interface Rider {
  id: string;
  name: string;
  color: string;
  isPlayer: boolean;
  rig: ScooterRig;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  vx: number;
  vz: number;
  boost: number;
  boostTimer: number;
  stunTimer: number;
  shieldTimer: number;
  pickupCooldown: number;
  powerup: PowerupType | null;
  deliveries: number;
  holdTime: number;
  aiTurnBias: number;
  aiTimer: number;
}

interface TrafficCar {
  mesh: THREE.Group;
  axis: 'x' | 'z';
  dir: 1 | -1;
  laneCoord: number;
  pos: number;
  speed: number;
  halfW: number;
  halfL: number;
}

interface PowerupPickup {
  type: PowerupType;
  mesh: THREE.Group;
  x: number;
  z: number;
  active: boolean;
  respawnTimer: number;
}

interface Projectile {
  kind: 'chappal' | 'bomb';
  ownerId: string;
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
}

export interface InputState {
  gas: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
  useItem: boolean;
  horn: boolean;
}

const POWERUP_COLORS: Record<PowerupType, number> = {
  chappal: 0xf472b6,
  bomb: 0xff595e,
  nitro: 0xff9f1c,
  shield: 0x38bdf8,
};

export class DeliveryKaleshGame {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private minimapCtx: CanvasRenderingContext2D;
  private sound = new SoundEngine();

  private colliders: BoxCollider[] = [];
  private riders: Rider[] = [];
  private traffic: TrafficCar[] = [];
  private powerups: PowerupPickup[] = [];
  private projectiles: Projectile[] = [];

  private parcelMesh: THREE.Group;
  private dropoffBeacon: THREE.Group;
  private parcelX = 0;
  private parcelZ = 0;
  private parcelHolderId: string | null = null;
  private dropoffX = 64;
  private dropoffZ = 64;

  private mode: GameMode = 'race';
  private running = false;
  private elapsedTime = 0;
  private shakeIntensity = 0;
  private lastFrameTime = 0;
  private rafId = 0;
  private animTime = 0;
  private lastHudPush = 0;

  private input: InputState = {
    gas: false,
    brake: false,
    left: false,
    right: false,
    boost: false,
    useItem: false,
    horn: false,
  };

  private onHud: (hud: HudSnapshot) => void;
  private onToast: (msg: string) => void;
  private onEnd: (result: MatchResult) => void;

  constructor(
    canvas: HTMLCanvasElement,
    minimapCanvas: HTMLCanvasElement,
    callbacks: {
      onHud: (hud: HudSnapshot) => void;
      onToast: (msg: string) => void;
      onEnd: (result: MatchResult) => void;
    },
  ) {
    this.onHud = callbacks.onHud;
    this.onToast = callbacks.onToast;
    this.onEnd = callbacks.onEnd;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8ecae6);
    this.scene.fog = new THREE.Fog(0x98d1ea, 75, 210);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 320);
    this.minimapCtx = minimapCanvas.getContext('2d')!;

    this.setupLights();
    const city = buildCity();
    this.scene.add(city.group);
    this.colliders = city.colliders;

    this.parcelMesh = createParcelPickupMesh();
    this.scene.add(this.parcelMesh);

    this.dropoffBeacon = createBeacon(0x2ee59d, 26);
    this.dropoffBeacon.visible = false;
    this.scene.add(this.dropoffBeacon);

    this.spawnTraffic();
    this.spawnPowerups();
    this.spawnRiders();
    this.resetRoundEntities();

    this.resize();
    window.addEventListener('resize', this.resize);
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xfffbe6, 0x6b7280, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5d6, 1.35);
    sun.position.set(60, 110, 45);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 260;
    const d = 115;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.scene.add(sun);
  }

  public setInput(partial: Partial<InputState>): void {
    Object.assign(this.input, partial);
  }

  public triggerHorn(): void {
    this.sound.unlock();
    this.sound.playHorn();
    this.onToast('BEEP BEEP! SIDE DE!');
  }

  public toggleMute(): boolean {
    this.sound.unlock();
    return this.sound.toggleMute();
  }

  public startMatch(mode: GameMode): void {
    this.sound.unlock();
    this.mode = mode;
    this.running = true;
    this.elapsedTime = 0;
    this.shakeIntensity = 0;

    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];

    this.resetRoundEntities();
    this.onToast(mode === 'race' ? 'GRAB THE PARCEL & DELIVER!' : 'HOLD THE PARCEL LONGEST!');
    this.pushHud();
  }

  public stopMatch(): void {
    this.running = false;
    this.sound.updateEngine(0, false);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
    this.sound.updateEngine(0, false);
    this.renderer.dispose();
  }

  private resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private spawnRiders(): void {
    for (let i = 0; i < RIDER_BRANDS.length; i++) {
      const b = RIDER_BRANDS[i];
      const rig = createScooterMesh(b.color, b.accent, b.id === 'player');
      this.scene.add(rig.root);
      this.riders.push({
        id: b.id,
        name: b.name,
        color: b.color,
        isPlayer: b.id === 'player',
        rig,
        x: 0,
        z: 0,
        yaw: 0,
        speed: 0,
        vx: 0,
        vz: 0,
        boost: 100,
        boostTimer: 0,
        stunTimer: 0,
        shieldTimer: 0,
        pickupCooldown: 0,
        powerup: null,
        deliveries: 0,
        holdTime: 0,
        aiTurnBias: 0,
        aiTimer: 0,
      });
    }
  }

  private resetRoundEntities(): void {
    const spawnPositions = [
      { x: -3.5, z: 46, yaw: 0 },
      { x: 3.5, z: 46, yaw: 0 },
      { x: -64, z: 24, yaw: 0 },
      { x: 64, z: 24, yaw: 0 },
      { x: 0, z: -46, yaw: Math.PI },
    ];

    this.riders.forEach((r, idx) => {
      const sp = spawnPositions[idx % spawnPositions.length];
      r.x = sp.x;
      r.z = sp.z;
      r.yaw = sp.yaw;
      r.speed = 0;
      r.vx = 0;
      r.vz = 0;
      r.boost = 100;
      r.boostTimer = 0;
      r.stunTimer = 0;
      r.shieldTimer = 0;
      r.pickupCooldown = 0;
      r.powerup = null;
      r.deliveries = 0;
      r.holdTime = 0;
      r.rig.root.position.set(r.x, 0, r.z);
      r.rig.root.rotation.y = r.yaw;
      r.rig.carriedParcel.visible = false;
      r.rig.shieldBubble.visible = false;
    });

    this.parcelHolderId = null;
    this.parcelX = 0;
    this.parcelZ = 0;
    this.parcelMesh.position.set(this.parcelX, 1.0, this.parcelZ);
    this.parcelMesh.visible = true;
    this.pickNewDropoff();
    this.dropoffBeacon.visible = false;

    for (const pu of this.powerups) {
      pu.active = true;
      pu.respawnTimer = 0;
      pu.mesh.visible = true;
    }
  }

  private spawnTraffic(): void {
    const kinds: TrafficKind[] = ['auto', 'car', 'auto', 'car', 'bus'];
    let idx = 0;
    for (const roadCoord of ROAD_LINES) {
      for (const dir of [1, -1] as const) {
        for (const axis of ['x', 'z'] as const) {
          const kind = kinds[idx % kinds.length];
          idx++;
          const { mesh, halfW, halfL } = createTrafficMesh(kind);
          const laneCoord = roadCoord + (axis === 'x' ? dir * LANE_OFFSET : -dir * LANE_OFFSET);
          const pos = -WORLD_HALF + ((idx * 37) % (WORLD_HALF * 2 - 20)) + 10;
          const speed = kind === 'bus' ? 11 : kind === 'auto' ? 14 : 17;

          if (axis === 'x') {
            mesh.position.set(pos, 0, laneCoord);
            mesh.rotation.y = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
          } else {
            mesh.position.set(laneCoord, 0, pos);
            mesh.rotation.y = dir === 1 ? Math.PI : 0;
          }

          this.scene.add(mesh);
          this.traffic.push({ mesh, axis, dir, laneCoord, pos, speed, halfW, halfL });
        }
      }
    }
  }

  private spawnPowerups(): void {
    const types: PowerupType[] = ['chappal', 'nitro', 'bomb', 'shield'];
    const coords = [
      { x: -32, z: 0 },
      { x: 32, z: 0 },
      { x: 0, z: -32 },
      { x: 0, z: 32 },
      { x: -64, z: -32 },
      { x: 64, z: 32 },
      { x: -32, z: 64 },
      { x: 32, z: -64 },
    ];
    coords.forEach((c, i) => {
      const type = types[i % types.length];
      const mesh = createPowerupMesh(POWERUP_COLORS[type]);
      mesh.position.set(c.x, 0, c.z);
      this.scene.add(mesh);
      this.powerups.push({ type, mesh, x: c.x, z: c.z, active: true, respawnTimer: 0 });
    });
  }

  private pickNewDropoff(): void {
    const candidates = PARCEL_SPOTS.filter(
      (p) => Math.hypot(p.x - this.parcelX, p.z - this.parcelZ) > 52,
    );
    const pick = candidates[Math.floor(Math.random() * candidates.length)] || PARCEL_SPOTS[0];
    this.dropoffX = pick.x;
    this.dropoffZ = pick.z;
    this.dropoffBeacon.position.set(this.dropoffX, 0, this.dropoffZ);
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.animTime += dt;

    this.updateTraffic(dt);

    if (this.running) {
      this.elapsedTime += dt;
      this.updateRiders(dt);
      this.updateProjectiles(dt);
      this.updatePowerups(dt);
      this.updateParcelLogic(dt);
      this.checkMatchEnd();

      if (now - this.lastHudPush > 70) {
        this.pushHud();
        this.lastHudPush = now;
      }
    } else {
      // Gentle cinematic idle camera orbit on start/end screen
      const angle = this.animTime * 0.16;
      this.camera.position.set(Math.sin(angle) * 68, 34, Math.cos(angle) * 68);
      this.camera.lookAt(0, 2, 0);
      this.parcelMesh.rotation.y += dt * 1.4;
      this.parcelMesh.position.y = 1.2 + Math.sin(this.animTime * 3) * 0.35;
    }

    if (this.running) {
      this.updateCamera(dt);
      this.drawMinimap();
    }

    this.renderer.render(this.scene, this.camera);
  };

  private updateTraffic(dt: number): void {
    const limit = WORLD_HALF - 4;
    for (const car of this.traffic) {
      car.pos += car.dir * car.speed * dt;
      if (car.pos > limit) car.pos = -limit;
      if (car.pos < -limit) car.pos = limit;
      if (car.axis === 'x') {
        car.mesh.position.set(car.pos, 0, car.laneCoord);
      } else {
        car.mesh.position.set(car.laneCoord, 0, car.pos);
      }
    }
  }

  private updateRiders(dt: number): void {
    for (const r of this.riders) {
      if (r.pickupCooldown > 0) r.pickupCooldown = Math.max(0, r.pickupCooldown - dt);
      if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - dt);
      if (r.stunTimer > 0) r.stunTimer = Math.max(0, r.stunTimer - dt);
      if (r.shieldTimer > 0) r.shieldTimer = Math.max(0, r.shieldTimer - dt);

      r.rig.shieldBubble.visible = r.shieldTimer > 0;
      r.rig.carriedParcel.visible = this.parcelHolderId === r.id;

      let throttle = 0;
      let steer = 0;
      let wantsBoost = false;
      let wantsItem = false;

      if (r.stunTimer > 0) {
        r.speed *= Math.pow(0.25, dt);
        r.rig.bodyTilt.rotation.z = Math.sin(this.animTime * 28) * 0.45;
      } else if (r.isPlayer) {
        throttle = (this.input.gas ? 1 : 0) - (this.input.brake ? 1 : 0);
        steer = (this.input.left ? 1 : 0) - (this.input.right ? 1 : 0);
        wantsBoost = this.input.boost;
        wantsItem = this.input.useItem;
        if (wantsItem) {
          this.input.useItem = false;
        }
        if (this.input.horn) {
          this.input.horn = false;
          this.triggerHorn();
        }
      } else {
        const ai = this.computeBotControl(r, dt);
        throttle = ai.throttle;
        steer = ai.steer;
        wantsBoost = ai.boost;
        wantsItem = ai.useItem;
      }

      if (wantsItem && r.powerup && r.stunTimer <= 0) {
        this.activatePowerup(r);
      }

      // Boost / ram dash
      if (wantsBoost && r.boost >= 28 && r.boostTimer <= 0 && r.stunTimer <= 0) {
        r.boost -= 35;
        r.boostTimer = 0.52;
        if (r.isPlayer) this.sound.playBoost();
      }
      r.boost = Math.min(100, r.boost + dt * 16);

      const maxSpeed = r.boostTimer > 0 ? 44 : this.parcelHolderId === r.id ? 26.5 : 29.5;
      const accel = r.boostTimer > 0 ? 70 : 38;

      if (throttle > 0) {
        r.speed += accel * dt;
      } else if (throttle < 0) {
        r.speed -= 42 * dt;
      } else {
        r.speed *= Math.pow(0.18, dt);
      }

      r.speed = Math.max(-12, Math.min(maxSpeed, r.speed));

      // Steering
      const turnRate = 2.75 * (Math.abs(r.speed) > 1.5 ? 1 : 0.45);
      const reverseFactor = r.speed < -0.5 ? -1 : 1;
      r.yaw += steer * turnRate * reverseFactor * dt;

      // Combine forward velocity + knockback impulse
      const forwardX = -Math.sin(r.yaw);
      const forwardZ = -Math.cos(r.yaw);
      r.vx *= Math.pow(0.06, dt);
      r.vz *= Math.pow(0.06, dt);

      r.x += (forwardX * r.speed + r.vx) * dt;
      r.z += (forwardZ * r.speed + r.vz) * dt;

      // Boundary collision
      const wallLimit = WORLD_HALF - 4.8;
      if (r.x < -wallLimit) { r.x = -wallLimit; r.speed *= 0.4; }
      if (r.x > wallLimit) { r.x = wallLimit; r.speed *= 0.4; }
      if (r.z < -wallLimit) { r.z = -wallLimit; r.speed *= 0.4; }
      if (r.z > wallLimit) { r.z = wallLimit; r.speed *= 0.4; }

      // Building collisions
      const radius = 1.15;
      for (const box of this.colliders) {
        const cx = Math.max(box.minX, Math.min(r.x, box.maxX));
        const cz = Math.max(box.minZ, Math.min(r.z, box.maxZ));
        const dx = r.x - cx;
        const dz = r.z - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq) || 0.001;
          const push = radius - dist;
          r.x += (dx / dist) * push;
          r.z += (dz / dist) * push;
          r.speed *= 0.45;
        }
      }

      // Traffic collisions
      for (const car of this.traffic) {
        const carX = car.axis === 'x' ? car.pos : car.laneCoord;
        const carZ = car.axis === 'x' ? car.laneCoord : car.pos;
        const hW = car.axis === 'x' ? car.halfL : car.halfW;
        const hL = car.axis === 'x' ? car.halfW : car.halfL;
        if (Math.abs(r.x - carX) < hW + 0.9 && Math.abs(r.z - carZ) < hL + 0.9) {
          const dx = r.x - carX || 0.5;
          const dz = r.z - carZ || 0.5;
          const d = Math.hypot(dx, dz) || 1;
          r.x += (dx / d) * 1.4;
          r.z += (dz / d) * 1.4;
          if (r.shieldTimer <= 0) {
            r.vx = (dx / d) * 20;
            r.vz = (dz / d) * 20;
            r.speed *= -0.25;
            r.stunTimer = Math.max(r.stunTimer, 0.6);
            if (this.parcelHolderId === r.id) {
              this.dropParcel(r, `${r.name} CRASHED! PARCEL DROPPED!`);
            }
            if (r.isPlayer) {
              this.sound.playCrash();
              this.shakeIntensity = 0.9;
            }
          }
        }
      }

      // Visual updates
      r.rig.root.position.set(r.x, 0, r.z);
      r.rig.root.rotation.y = r.yaw;
      if (r.stunTimer <= 0) {
        const targetTilt = steer * Math.min(1, Math.abs(r.speed) / 24) * 0.28;
        r.rig.bodyTilt.rotation.z += (targetTilt - r.rig.bodyTilt.rotation.z) * Math.min(1, dt * 10);
      }
      r.rig.frontWheel.rotation.x -= r.speed * dt * 2.5;
      r.rig.rearWheel.rotation.x -= r.speed * dt * 2.5;

      // Player floating waypoint arrow
      if (r.isPlayer) {
        const tx = this.parcelHolderId === r.id ? this.dropoffX : this.parcelX;
        const tz = this.parcelHolderId === r.id ? this.dropoffZ : this.parcelZ;
        const worldAngle = Math.atan2(-(tx - r.x), -(tz - r.z));
        r.rig.arrowIndicator.rotation.set(-Math.PI / 2, 0, worldAngle - r.yaw);
        const arrowMat = r.rig.arrowIndicator.material as THREE.MeshBasicMaterial;
        arrowMat.color.setHex(
          this.parcelHolderId === r.id
            ? 0x2ee59d
            : this.parcelHolderId
              ? 0xff3b5c
              : 0xffd23f,
        );
        this.sound.updateEngine(r.speed / 30, this.running);
      }
    }

    // Rider vs Rider ramming & stealing
    for (let i = 0; i < this.riders.length; i++) {
      for (let j = i + 1; j < this.riders.length; j++) {
        const a = this.riders[i];
        const b = this.riders[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2.2 && dist > 0.001) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = (2.2 - dist) * 0.55;
          a.x -= nx * overlap;
          a.z -= nz * overlap;
          b.x += nx * overlap;
          b.z += nz * overlap;

          const aRamming = a.boostTimer > 0;
          const bRamming = b.boostTimer > 0;

          if (aRamming && b.shieldTimer <= 0) {
            this.handleHit(a, b, nx, nz, 'RAMMED');
          } else if (bRamming && a.shieldTimer <= 0) {
            this.handleHit(b, a, -nx, -nz, 'RAMMED');
          } else {
            // Normal bump
            a.vx -= nx * 7;
            a.vz -= nz * 7;
            b.vx += nx * 7;
            b.vz += nz * 7;
            if (this.parcelHolderId === a.id && b.pickupCooldown <= 0 && a.shieldTimer <= 0) {
              this.stealParcel(b, a);
            } else if (this.parcelHolderId === b.id && a.pickupCooldown <= 0 && b.shieldTimer <= 0) {
              this.stealParcel(a, b);
            }
          }
        }
      }
    }
  }

  private handleHit(attacker: Rider, victim: Rider, nx: number, nz: number, verb: string): void {
    victim.vx = nx * 24;
    victim.vz = nz * 24;
    victim.stunTimer = 0.75;
    victim.pickupCooldown = 1.2;
    if (attacker.isPlayer || victim.isPlayer) {
      this.sound.playCrash();
      this.shakeIntensity = 0.85;
    }
    if (this.parcelHolderId === victim.id) {
      this.stealParcel(attacker, victim);
    } else if (attacker.isPlayer) {
      this.onToast(`${verb} ${victim.name.toUpperCase()}!`);
    }
  }

  private stealParcel(thief: Rider, victim: Rider): void {
    this.parcelHolderId = thief.id;
    victim.pickupCooldown = 1.4;
    thief.pickupCooldown = 0.25;
    if (thief.isPlayer || victim.isPlayer) {
      this.sound.playSteal();
      this.shakeIntensity = 0.65;
    }
    this.onToast(
      thief.isPlayer
        ? `STOLE PARCEL FROM ${victim.name.toUpperCase()}!`
        : `${thief.name.toUpperCase()} STOLE THE PARCEL!`,
    );
  }

  private dropParcel(rider: Rider, msg: string): void {
    this.parcelHolderId = null;
    rider.pickupCooldown = 1.5;
    this.parcelX = rider.x;
    this.parcelZ = rider.z;
    this.parcelMesh.position.set(this.parcelX, 1.0, this.parcelZ);
    this.parcelMesh.visible = true;
    this.dropoffBeacon.visible = false;
    this.onToast(msg);
  }

  private computeBotControl(r: Rider, dt: number): { throttle: number; steer: number; boost: boolean; useItem: boolean } {
    let tx = this.parcelX;
    let tz = this.parcelZ;

    if (this.parcelHolderId === r.id) {
      tx = this.dropoffX;
      tz = this.dropoffZ;
    } else if (this.parcelHolderId) {
      const holder = this.riders.find((x) => x.id === this.parcelHolderId);
      if (holder) {
        tx = holder.x;
        tz = holder.z;
      }
    }

    r.aiTimer -= dt;
    if (r.aiTimer <= 0) {
      r.aiTimer = 0.9 + Math.random() * 1.2;
      r.aiTurnBias = (Math.random() - 0.5) * 0.2;
    }

    // Wall/building avoidance whiskers
    const fx = -Math.sin(r.yaw);
    const fz = -Math.cos(r.yaw);
    const probeX = r.x + fx * 6;
    const probeZ = r.z + fz * 6;
    let avoidSteer = 0;
    for (const box of this.colliders) {
      if (probeX > box.minX - 1.5 && probeX < box.maxX + 1.5 && probeZ > box.minZ - 1.5 && probeZ < box.maxZ + 1.5) {
        const cx = (box.minX + box.maxX) * 0.5;
        const cz = (box.minZ + box.maxZ) * 0.5;
        const toCenter = Math.atan2(-(cx - r.x), -(cz - r.z));
        const diff = normalizeAngle(toCenter - r.yaw);
        avoidSteer = diff > 0 ? -1 : 1;
        break;
      }
    }

    const targetAngle = Math.atan2(-(tx - r.x), -(tz - r.z));
    const angleDiff = normalizeAngle(targetAngle - r.yaw);
    const steer = avoidSteer !== 0 ? avoidSteer : Math.max(-1, Math.min(1, angleDiff * 2.2 + r.aiTurnBias));

    const dist = Math.hypot(tx - r.x, tz - r.z);
    const boost = Math.abs(angleDiff) < 0.3 && dist > 16 && dist < 55 && Math.random() < 0.02;
    const useItem = r.powerup !== null && Math.random() < 0.015;

    return { throttle: 0.92, steer, boost, useItem };
  }

  private updatePowerups(dt: number): void {
    for (const pu of this.powerups) {
      if (!pu.active) {
        pu.respawnTimer -= dt;
        if (pu.respawnTimer <= 0) {
          pu.active = true;
          pu.mesh.visible = true;
        }
        continue;
      }
      pu.mesh.rotation.y += dt * 2.2;
      pu.mesh.position.y = Math.sin(this.animTime * 3 + pu.x) * 0.25;

      for (const r of this.riders) {
        if (r.powerup !== null) continue;
        if (Math.hypot(r.x - pu.x, r.z - pu.z) < 2.6) {
          r.powerup = pu.type;
          pu.active = false;
          pu.respawnTimer = 11;
          pu.mesh.visible = false;
          if (r.isPlayer) {
            this.sound.playPickup();
            this.onToast(`GOT ${POWERUP_META[pu.type].name}! [E]`);
          }
          break;
        }
      }
    }
  }

  private activatePowerup(r: Rider): void {
    const type = r.powerup;
    if (!type) return;
    r.powerup = null;

    if (type === 'nitro') {
      r.boost = 100;
      r.boostTimer = 1.6;
      if (r.isPlayer) {
        this.sound.playBoost();
        this.onToast('NITRO BOOST!');
      }
      return;
    }

    if (type === 'shield') {
      r.shieldTimer = 5.5;
      if (r.isPlayer) {
        this.sound.playPickup();
        this.onToast('SHIELD ON!');
      }
      return;
    }

    const dirX = -Math.sin(r.yaw);
    const dirZ = -Math.cos(r.yaw);
    const mesh = new THREE.Mesh(
      type === 'chappal'
        ? new THREE.BoxGeometry(0.65, 0.2, 1.1)
        : new THREE.SphereGeometry(0.55, 10, 10),
      new THREE.MeshBasicMaterial({ color: POWERUP_COLORS[type] }),
    );
    mesh.position.set(r.x + dirX * 2, 1.2, r.z + dirZ * 2);
    this.scene.add(mesh);

    const speed = type === 'chappal' ? 52 : 34;
    this.projectiles.push({
      kind: type,
      ownerId: r.id,
      mesh,
      x: r.x + dirX * 2,
      z: r.z + dirZ * 2,
      vx: dirX * speed,
      vz: dirZ * speed,
      life: type === 'chappal' ? 1.8 : 2.1,
    });
    if (r.isPlayer) this.sound.playThrow();
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, 1.2, p.z);
      p.mesh.rotation.y += dt * 14;

      let remove = p.life <= 0;

      for (const r of this.riders) {
        if (r.id === p.ownerId) continue;
        if (Math.hypot(r.x - p.x, r.z - p.z) < 2.2) {
          remove = true;
          if (r.shieldTimer <= 0) {
            const d = Math.hypot(p.vx, p.vz) || 1;
            r.vx = (p.vx / d) * (p.kind === 'bomb' ? 28 : 18);
            r.vz = (p.vz / d) * (p.kind === 'bomb' ? 28 : 18);
            r.stunTimer = p.kind === 'bomb' ? 1.2 : 0.95;
            if (this.parcelHolderId === r.id) {
              this.dropParcel(r, p.kind === 'chappal' ? 'CHAPPAL HIT! PARCEL DROPPED!' : 'BOOM! PARCEL DROPPED!');
            }
            if (r.isPlayer || p.ownerId === 'player') {
              if (p.kind === 'bomb') this.sound.playBomb();
              else this.sound.playCrash();
              this.shakeIntensity = 0.85;
            }
          }
          break;
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateParcelLogic(dt: number): void {
    if (this.parcelHolderId === null) {
      this.parcelMesh.visible = true;
      this.dropoffBeacon.visible = false;
      this.parcelMesh.rotation.y += dt * 2.1;
      this.parcelMesh.position.y = 1.0 + Math.sin(this.animTime * 4) * 0.25;

      for (const r of this.riders) {
        if (r.pickupCooldown > 0) continue;
        if (Math.hypot(r.x - this.parcelX, r.z - this.parcelZ) < 2.9) {
          this.parcelHolderId = r.id;
          this.parcelMesh.visible = false;
          if (this.mode === 'race') {
            this.pickNewDropoff();
            this.dropoffBeacon.visible = true;
          }
          if (r.isPlayer) this.sound.playPickup();
          this.onToast(
            r.isPlayer
              ? this.mode === 'race'
                ? 'GOT IT! FOLLOW THE GREEN BEACON!'
                : 'KEEP RUNNING! PROTECT IT!'
              : `${r.name.toUpperCase()} GRABBED THE PARCEL!`,
          );
          break;
        }
      }
      return;
    }

    const holder = this.riders.find((r) => r.id === this.parcelHolderId);
    if (!holder) {
      this.parcelHolderId = null;
      return;
    }

    this.parcelX = holder.x;
    this.parcelZ = holder.z;

    if (this.mode === 'deathmatch') {
      holder.holdTime += dt;
      this.dropoffBeacon.visible = false;
    } else {
      this.dropoffBeacon.visible = true;
      this.dropoffBeacon.rotation.y += dt * 1.4;
      if (Math.hypot(holder.x - this.dropoffX, holder.z - this.dropoffZ) < 4.5) {
        holder.deliveries += 1;
        this.sound.playDelivery();
        this.onToast(`${holder.name.toUpperCase()} DELIVERED!`);

        if (holder.deliveries >= RACE_TARGET_DELIVERIES) {
          this.finishMatch(holder, 'Completed all deliveries first!');
          return;
        }

        // Spawn next parcel
        this.parcelHolderId = null;
        const spot = PARCEL_SPOTS[Math.floor(Math.random() * PARCEL_SPOTS.length)];
        this.parcelX = spot.x;
        this.parcelZ = spot.z;
        this.parcelMesh.position.set(this.parcelX, 1.0, this.parcelZ);
        this.parcelMesh.visible = true;
        this.dropoffBeacon.visible = false;
      }
    }
  }

  private checkMatchEnd(): void {
    if (this.mode === 'deathmatch' && this.elapsedTime >= DEATHMATCH_DURATION) {
      const sorted = [...this.riders].sort((a, b) => b.holdTime - a.holdTime);
      this.finishMatch(sorted[0], 'Held the parcel the longest!');
    }
  }

  private finishMatch(winner: Rider, reason: string): void {
    this.running = false;
    this.sound.updateEngine(0, false);
    const sorted = [...this.riders].sort((a, b) =>
      this.mode === 'race' ? b.deliveries - a.deliveries : b.holdTime - a.holdTime,
    );
    this.onEnd({
      mode: this.mode,
      playerWon: winner.isPlayer,
      winnerName: winner.name,
      reason,
      standings: sorted.map((r) => ({
        name: r.name,
        color: r.color,
        score: this.mode === 'race' ? r.deliveries : r.holdTime,
        isPlayer: r.isPlayer,
        label: this.mode === 'race' ? `${r.deliveries}/${RACE_TARGET_DELIVERIES}` : `${r.holdTime.toFixed(1)}s`,
      })),
    });
  }

  private updateCamera(dt: number): void {
    const player = this.riders.find((r) => r.isPlayer);
    if (!player) return;

    const backX = Math.sin(player.yaw);
    const backZ = Math.cos(player.yaw);
    const desiredX = player.x + backX * 13.5;
    const desiredZ = player.z + backZ * 13.5;
    const desiredY = 8.4 + Math.min(2.2, Math.abs(player.speed) * 0.06);

    const smooth = 1 - Math.exp(-dt * 8);
    this.camera.position.x += (desiredX - this.camera.position.x) * smooth;
    this.camera.position.y += (desiredY - this.camera.position.y) * smooth;
    this.camera.position.z += (desiredZ - this.camera.position.z) * smooth;

    if (this.shakeIntensity > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * 1.4;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.8;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.8);
    }

    this.camera.lookAt(player.x - backX * 4, 2.0, player.z - backZ * 4);
  }

  private drawMinimap(): void {
    const ctx = this.minimapCtx;
    const size = ctx.canvas.width;
    const scale = size / (WORLD_HALF * 2);
    const toMap = (v: number) => (v + WORLD_HALF) * scale;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#1d2230';
    ctx.fillRect(0, 0, size, size);

    // Draw roads
    ctx.fillStyle = '#475063';
    for (const r of ROAD_LINES) {
      const m = toMap(r);
      ctx.fillRect(0, m - 5, size, 10);
      ctx.fillRect(m - 5, 0, 10, size);
    }

    // Draw drop-off beacon in race mode when parcel is held
    if (this.mode === 'race' && this.parcelHolderId !== null) {
      ctx.fillStyle = '#2ee59d';
      ctx.beginPath();
      ctx.arc(toMap(this.dropoffX), toMap(this.dropoffZ), 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw unclaimed parcel
    if (this.parcelHolderId === null) {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(toMap(this.parcelX), toMap(this.parcelZ), 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw riders
    for (const r of this.riders) {
      ctx.fillStyle = r.isPlayer ? '#ffffff' : r.color;
      ctx.beginPath();
      ctx.arc(toMap(r.x), toMap(r.z), r.isPlayer ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (this.parcelHolderId === r.id) {
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  private pushHud(): void {
    const player = this.riders.find((r) => r.isPlayer)!;
    const holder = this.riders.find((r) => r.id === this.parcelHolderId) || null;
    const hasParcel = holder?.isPlayer ?? false;

    let statusText = 'GRAB THE PARCEL!';
    let statusTone: 'yellow' | 'green' | 'red' = 'yellow';
    if (hasParcel) {
      statusText = this.mode === 'race' ? 'DELIVER TO GREEN ZONE!' : 'PROTECT THE PARCEL!';
      statusTone = 'green';
    } else if (holder) {
      statusText = `STEAL FROM ${holder.name.toUpperCase()}!`;
      statusTone = 'red';
    }

    const sorted = [...this.riders].sort((a, b) =>
      this.mode === 'race' ? b.deliveries - a.deliveries : b.holdTime - a.holdTime,
    );

    this.onHud({
      mode: this.mode,
      timeRemaining: Math.max(0, DEATHMATCH_DURATION - this.elapsedTime),
      elapsedTime: this.elapsedTime,
      speedKmh: Math.round(Math.abs(player.speed) * 3.1),
      boost: player.boost,
      hasParcel,
      parcelHolderName: holder?.name ?? null,
      parcelHolderIsPlayer: hasParcel,
      powerup: player.powerup,
      deliveries: sorted.map((r) => ({
        id: r.id,
        name: r.isPlayer ? 'YOU' : r.name.split(' ')[0],
        color: r.color,
        score: this.mode === 'race' ? r.deliveries : Math.round(r.holdTime * 10) / 10,
        isPlayer: r.isPlayer,
      })),
      statusText,
      statusTone,
    });
  }
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
