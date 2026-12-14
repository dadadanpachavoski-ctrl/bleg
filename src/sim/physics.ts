import {
  BODY_TYPE_META,
  BodyType,
  CRUST_BINS,
  CelestialBody,
  MAX_CRATERS,
  PresetId,
  QualityPreset,
  ShockwaveRing,
  SimulationState,
  VisualParticle,
} from './types';

export const GRAVITY_G = 180;
const SOFTENING_SQ = 64; // px^2 softening to prevent singularities

function getMaxBodies(quality: QualityPreset): number {
  return quality === 'high' ? 112 : 48;
}
function getMaxParticles(quality: QualityPreset): number {
  return quality === 'high' ? 1800 : 420;
}
function getMaxShockwaves(quality: QualityPreset): number {
  return quality === 'high' ? 128 : 48;
}
function getTrailMaxPoints(quality: QualityPreset): number {
  return quality === 'high' ? 240 : 140;
}

let maxTidalBuf = new Float64Array(128);
let tidalAngleBuf = new Float64Array(128);
const removedIdBuf = new Set<number>();
const spawnedBodyBuf: CelestialBody[] = [];
const nextActiveContactsBuf = new Set<number>();
const rocheSpawnedBuf: CelestialBody[] = [];
const heavyBodiesBuf: CelestialBody[] = [];

function pairKey(idA: number, idB: number): number {
  const lo = idA < idB ? idA : idB;
  const hi = idA < idB ? idB : idA;
  return lo * 1048576 + hi;
}

const PLANET_NAME_PREFIXES = [
  'Kepler',
  'Vela',
  'Krios',
  'Hyperion',
  'Nereid',
  'Tethys',
  'Ceres',
  'Vesta',
  'Eris',
  'Oberon',
  'Callisto',
  'Thalassa',
  'Ixion',
  'Sedna',
  'Haumea',
  'Triton',
  'Phobos',
  'Enceladus',
  'Borea',
  'Pyros',
];

export function computeBodyMass(radius: number, type: BodyType, massScale = 1): number {
  const density = BODY_TYPE_META[type].baseDensity;
  const base = Math.pow(radius, 3) * density * 0.088;
  return Math.max(0.15, base * massScale);
}

export function radiusFromMass(mass: number, type: BodyType): number {
  const density = BODY_TYPE_META[type].baseDensity;
  return Math.max(1.2, Math.cbrt(Math.max(0.1, mass) / (density * 0.088)));
}

export function isStarLike(type: BodyType): boolean {
  return (
    type === BodyType.Star ||
    type === BodyType.RedGiant ||
    type === BodyType.BlueGiant ||
    type === BodyType.WhiteDwarf ||
    type === BodyType.NeutronStar
  );
}

export function isCraftBody(type: BodyType): boolean {
  return (
    type === BodyType.Satellite ||
    type === BodyType.SpaceStation ||
    type === BodyType.RingColony ||
    type === BodyType.KineticImpactor
  );
}

function isNoCrustBody(type: BodyType): boolean {
  return (
    isStarLike(type) ||
    type === BodyType.BlackHole ||
    type === BodyType.WhiteHole ||
    isCraftBody(type)
  );
}

function isGasGiant(type: BodyType): boolean {
  return type === BodyType.Gas || type === BodyType.Ringed;
}

export function createBody(params: {
  id: number;
  name?: string;
  type: BodyType;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  radius: number;
  massScale?: number;
  massOverride?: number;
  angularVelocity?: number;
  heat?: number;
  seed?: number;
  mixType?: BodyType;
  mixAmount?: number;
  isDebris?: boolean;
}): CelestialBody {
  const {
    id,
    type,
    x,
    y,
    vx = 0,
    vy = 0,
    radius,
    massScale = 1,
    massOverride,
    angularVelocity,
    heat,
    seed,
    mixType,
    mixAmount = 0,
    isDebris = false,
  } = params;

  const prefix = PLANET_NAME_PREFIXES[id % PLANET_NAME_PREFIXES.length];
  const defaultName =
    type === BodyType.BlackHole
      ? `Singularity-${id}`
      : type === BodyType.WhiteHole
        ? `Repulsor-${id}`
        : type === BodyType.NeutronStar
          ? `Pulsar-${id}`
          : type === BodyType.DysonSphere
            ? `Dyson-${id}`
            : type === BodyType.Antimatter
              ? `VoidCore-${id}`
              : type === BodyType.Satellite
                ? `Voyager-${id}`
                : type === BodyType.SpaceStation
                  ? `Orbital-${id}`
                  : type === BodyType.RingColony
                    ? `Elysium-${id}`
                    : type === BodyType.KineticImpactor
                      ? `Dart-${id}`
                      : type === BodyType.Comet
                        ? `Comet-${id}`
                        : type === BodyType.Asteroid
                          ? `Rock-${id}`
                          : isStarLike(type)
                            ? `Helios-${id}`
                            : isDebris
                              ? `Frag-${id}`
                              : `${prefix}-${id}`;

  // Note: Molten already starts at baseTempK = 1350K; heat=0 avoids double-counting ambient temp
  const defaultHeat =
    isStarLike(type)
      ? 1.5
      : type === BodyType.Antimatter
        ? 0.65
        : type === BodyType.WhiteHole
          ? 1.15
          : 0.0;

  const defaultSpin =
    type === BodyType.NeutronStar
      ? 11.5
      : type === BodyType.RingColony
        ? 0.95
        : type === BodyType.SpaceStation || type === BodyType.Satellite
          ? 0.14
          : type === BodyType.KineticImpactor
            ? 0.0
            : isStarLike(type)
              ? 0.12
              : type === BodyType.BlackHole
                ? 0.65
                : (id % 2 === 0 ? 1 : -1) * 0.24;

  const body: CelestialBody = {
    id,
    name: params.name ?? defaultName,
    type,
    x,
    y,
    vx,
    vy,
    ax: 0,
    ay: 0,
    radius,
    mass: massOverride ?? computeBodyMass(radius, type, massScale),
    rotation: ((id * 1.618) % 1) * Math.PI * 2,
    angularVelocity: angularVelocity ?? defaultSpin,
    seed: seed ?? ((id * 13.37 + 4.21) % 97.5) + 1.0,
    isDebris,
    heat: heat ?? defaultHeat,
    heatTarget: heat ?? defaultHeat,
    hotSpotDirX: 1,
    hotSpotDirY: 0,
    hotSpotIntensity: 0,
    hotSpotTargetIntensity: 0,
    hotSpotWidth: 0.14,
    hotSpotTargetWidth: 0.14,
    hotSpotWave: 0,
    amp2: 0,
    velAmp2: 0,
    phase2: 0,
    amp3: 0,
    velAmp3: 0,
    phase3: 0,
    crustPlastic: new Float32Array(CRUST_BINS),
    crustElastic: new Float32Array(CRUST_BINS),
    crustVel: new Float32Array(CRUST_BINS),
    crustScar: new Float32Array(CRUST_BINS),
    crustHeat: new Float32Array(CRUST_BINS),
    crustHeatTarget: new Float32Array(CRUST_BINS),
    crustDamage: 0,
    flatteningAmp: 0,
    flatteningAngle: 0,
    contactSquishAmp: 0,
    contactSquishAngle: 0,
    mixType: mixType ?? type,
    mixAmount,
    mixAngle: 0,
    mixSpread: mixAmount > 0 ? 3.2 : 0.9,
    fracture: 0,
    shockAngle: 0,
    shockProgress: 0,
    shockIntensity: 0,
    activeContactId: null,
    craters: [],
    fragCooldown: 0,
    antipodalArmed: false,
    emitAccum: 0,
    spallAccum: 0,
    rocheAccum: 0,
    eventCooldown: 0,
    lifeScore:
      type === BodyType.Ocean
        ? 0.96
        : type === BodyType.RingColony
          ? 0.95
          : type === BodyType.SpaceStation
            ? 0.91
            : type === BodyType.DysonSphere
              ? 0.78
              : type === BodyType.Rocky
                ? 0.34
                : 0,
    trail: [],
  };

  if (type === BodyType.Asteroid && !isDebris) {
    seedRippedChunkShape(body, 0.78);
  }

  return body;
}

function makeCircularOrbitBody(
  id: number,
  name: string,
  type: BodyType,
  star: CelestialBody,
  orbitRadius: number,
  angle: number,
  radius: number,
  massScale = 1,
  retrograde = false,
  extras?: {
    massOverride?: number;
    angularVelocity?: number;
    heat?: number;
    seed?: number;
    mixType?: BodyType;
    mixAmount?: number;
    eccentricBoost?: number;
  }
): CelestialBody {
  const x = star.x + Math.cos(angle) * orbitRadius;
  const y = star.y + Math.sin(angle) * orbitRadius;
  const speed = Math.sqrt((GRAVITY_G * star.mass) / orbitRadius) * (extras?.eccentricBoost ?? 1);
  const dir = retrograde ? -1 : 1;
  const vx = star.vx - Math.sin(angle) * speed * dir;
  const vy = star.vy + Math.cos(angle) * speed * dir;

  return createBody({
    id,
    name,
    type,
    x,
    y,
    vx,
    vy,
    radius,
    massScale,
    massOverride: extras?.massOverride,
    angularVelocity: extras?.angularVelocity,
    heat: extras?.heat,
    seed: extras?.seed,
    mixType: extras?.mixType,
    mixAmount: extras?.mixAmount,
  });
}

export function createPreset(preset: PresetId, quality: QualityPreset = 'high'): SimulationState {
  let nextId = 1;
  const bodies: CelestialBody[] = [];

  if (preset === 'earth') {
    bodies.push(
      createBody({
        id: nextId++,
        name: 'Earth',
        type: BodyType.Ocean,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 42,
        massScale: 1.0,
        angularVelocity: 0.065,
      })
    );
  } else if (preset === 'solar') {
    const sun = createBody({
      id: nextId++,
      name: 'Sun',
      type: BodyType.Star,
      x: 0,
      y: 0,
      radius: 44,
      massOverride: 480000,
      angularVelocity: 0.1,
    });
    bodies.push(sun);

    const mercury = makeCircularOrbitBody(nextId++, 'Mercury', BodyType.Rocky, sun, 118, 0.42, 3.8, 1, false, {
      massOverride: 10,
      seed: 0.05,
      angularVelocity: 0.06,
    });
    const venus = makeCircularOrbitBody(nextId++, 'Venus', BodyType.Rocky, sun, 196, 2.28, 9.2, 1, false, {
      massOverride: 520,
      seed: 1.1,
      angularVelocity: -0.04,
      mixType: BodyType.Gas,
      mixAmount: 0.68,
    });
    const earth = makeCircularOrbitBody(nextId++, 'Earth', BodyType.Ocean, sun, 310, -0.82, 9.8, 1, false, {
      massOverride: 1150,
      seed: 1.0,
      angularVelocity: 0.45,
    });
    const luna = makeCircularOrbitBody(nextId++, 'Moon', BodyType.Moon, earth, 20.5, 0.6, 2.8, 1, false, {
      massOverride: 11,
      angularVelocity: 0.14,
    });
    const iss = makeCircularOrbitBody(nextId++, 'ISS', BodyType.SpaceStation, earth, 13.4, -1.7, 2.0, 1, false, {
      massOverride: 0.15,
      angularVelocity: 0.18,
    });
    const mars = makeCircularOrbitBody(nextId++, 'Mars', BodyType.Rocky, sun, 438, 1.15, 5.4, 1, false, {
      massOverride: 95,
      seed: 1.6,
      angularVelocity: 0.43,
      mixType: BodyType.Ice,
      mixAmount: 0.12,
    });

    const ceres = makeCircularOrbitBody(nextId++, 'Ceres', BodyType.Asteroid, sun, 558, 3.4, 2.8, 1, false, {
      massOverride: 4,
    });
    const vesta = makeCircularOrbitBody(nextId++, 'Vesta', BodyType.Asteroid, sun, 536, -2.6, 2.1, 1, false, {
      massOverride: 1.8,
    });
    const pallas = makeCircularOrbitBody(nextId++, 'Pallas', BodyType.Asteroid, sun, 574, 0.25, 2.2, 1, false, {
      massOverride: 2.0,
    });
    const hygiea = makeCircularOrbitBody(nextId++, 'Hygiea', BodyType.Asteroid, sun, 590, 5.05, 2.0, 1, false, {
      massOverride: 1.6,
    });

    const jupiter = makeCircularOrbitBody(nextId++, 'Jupiter', BodyType.Gas, sun, 760, -2.05, 29.0, 1, false, {
      massOverride: 6500,
      seed: 1.0,
      angularVelocity: 0.95,
    });
    const io = makeCircularOrbitBody(nextId++, 'Io', BodyType.Molten, jupiter, 44, 0.4, 3.0, 1, false, {
      massOverride: 12,
    });
    const europa = makeCircularOrbitBody(nextId++, 'Europa', BodyType.Ice, jupiter, 58, 2.5, 2.8, 1, false, {
      massOverride: 9,
    });
    const ganymede = makeCircularOrbitBody(nextId++, 'Ganymede', BodyType.Moon, jupiter, 75, -1.2, 4.2, 1, false, {
      massOverride: 22,
    });

    const saturn = makeCircularOrbitBody(nextId++, 'Saturn', BodyType.Ringed, sun, 1050, 0.72, 24.5, 1, false, {
      massOverride: 2800,
      seed: 3.2,
      angularVelocity: 0.88,
    });
    const titan = makeCircularOrbitBody(nextId++, 'Titan', BodyType.Rocky, saturn, 68, 1.9, 4.0, 1, false, {
      massOverride: 18,
      seed: 1.1,
      mixType: BodyType.Gas,
      mixAmount: 0.55,
    });

    const uranus = makeCircularOrbitBody(nextId++, 'Uranus', BodyType.Ice, sun, 1350, 4.1, 15.2, 1, false, {
      massOverride: 950,
      angularVelocity: -0.58,
      mixType: BodyType.Gas,
      mixAmount: 0.42,
    });

    const neptune = makeCircularOrbitBody(nextId++, 'Neptune', BodyType.Gas, sun, 1630, -0.35, 14.8, 1, false, {
      massOverride: 1050,
      seed: 2.0,
      angularVelocity: 0.62,
    });
    const triton = makeCircularOrbitBody(nextId++, 'Triton', BodyType.Ice, neptune, 33, 1.4, 2.7, 1, true, {
      massOverride: 8,
    });

    const pluto = makeCircularOrbitBody(nextId++, 'Pluto', BodyType.Ice, sun, 1880, 2.55, 2.5, 1, false, {
      massOverride: 4,
      eccentricBoost: 0.92,
    });

    const rp = 175;
    const ra = 1750;
    const aComet = (rp + ra) * 0.5;
    const eComet = (ra - rp) / (ra + rp);
    const rNow = 510;
    const angComet = -2.45;
    const mu = GRAVITY_G * sun.mass;
    const vComet = Math.sqrt(mu * (2 / rNow - 1 / aComet));
    const hComet = Math.sqrt(mu * aComet * (1 - eComet * eComet));
    const vtComet = hComet / rNow;
    const vrComet = -Math.sqrt(Math.max(0, vComet * vComet - vtComet * vtComet));
    const uxC = Math.cos(angComet);
    const uyC = Math.sin(angComet);
    const halley = createBody({
      id: nextId++,
      name: 'Halley',
      type: BodyType.Comet,
      x: uxC * rNow,
      y: uyC * rNow,
      vx: uxC * vrComet + uyC * vtComet,
      vy: uyC * vrComet - uxC * vtComet,
      radius: 2.6,
      massOverride: 1.2,
    });

    bodies.push(
      mercury,
      venus,
      earth,
      luna,
      iss,
      mars,
      ceres,
      vesta,
      pallas,
      hygiea,
      jupiter,
      io,
      europa,
      ganymede,
      saturn,
      titan,
      uranus,
      neptune,
      triton,
      pluto,
      halley
    );

    let sumPx = 0;
    let sumPy = 0;
    for (let i = 1; i < bodies.length; i++) {
      sumPx += bodies[i].mass * bodies[i].vx;
      sumPy += bodies[i].mass * bodies[i].vy;
    }
    sun.vx = -sumPx / sun.mass;
    sun.vy = -sumPy / sun.mass;
  } else if (preset === 'empty') {
    // Empty space sandbox ready for custom launches
  } else if (preset === 'system') {
    const star = createBody({
      id: nextId++,
      name: 'Solis Prime',
      type: BodyType.Star,
      x: 0,
      y: 0,
      radius: 56,
      massScale: 1.05,
    });
    bodies.push(star);

    bodies.push(
      makeCircularOrbitBody(nextId++, 'Pyros I', BodyType.Molten, star, 145, 0.4, 15, 1.0),
      makeCircularOrbitBody(nextId++, 'Vesta II', BodyType.Rocky, star, 225, 2.1, 19, 1.05),
      makeCircularOrbitBody(nextId++, 'Thalassa III', BodyType.Ocean, star, 325, -1.1, 24, 1.0),
      makeCircularOrbitBody(nextId++, 'Aether IV', BodyType.Gas, star, 470, 0.95, 38, 1.15),
      makeCircularOrbitBody(nextId++, 'Borea V', BodyType.Ice, star, 620, 3.6, 26, 0.95)
    );

    const ocean = bodies[3];
    const moonDist = 52;
    const moonSpeed = Math.sqrt((GRAVITY_G * ocean.mass) / moonDist);
    bodies.push(
      createBody({
        id: nextId++,
        name: 'Selene-3a',
        type: BodyType.Moon,
        x: ocean.x + moonDist,
        y: ocean.y,
        vx: ocean.vx,
        vy: ocean.vy + moonSpeed,
        radius: 7.5,
        massScale: 0.7,
      })
    );

    const gas = bodies[4];
    const gMoonDist = 78;
    const gMoonSpeed = Math.sqrt((GRAVITY_G * gas.mass) / gMoonDist);
    bodies.push(
      createBody({
        id: nextId++,
        name: 'Cryo-4b',
        type: BodyType.Ice,
        x: gas.x,
        y: gas.y - gMoonDist,
        vx: gas.vx + gMoonSpeed,
        vy: gas.vy,
        radius: 9,
        massScale: 0.8,
      })
    );
  } else if (preset === 'binary') {
    const star = createBody({
      id: nextId++,
      name: 'Krios Beacon',
      type: BodyType.Star,
      x: 0,
      y: -380,
      radius: 44,
      massScale: 0.85,
    });
    bodies.push(star);

    const p1 = createBody({
      id: nextId++,
      name: 'Gaia Major',
      type: BodyType.Ocean,
      x: -145,
      y: 26,
      vx: 68,
      vy: -12,
      radius: 38,
      massScale: 1.15,
    });
    const p2 = createBody({
      id: nextId++,
      name: 'Theia',
      type: BodyType.Molten,
      x: 155,
      y: -12,
      vx: -76,
      vy: 14,
      radius: 31,
      massScale: 1.15,
    });
    const moon = createBody({
      id: nextId++,
      name: 'Phobos',
      type: BodyType.Moon,
      x: -145,
      y: 112,
      vx: 112,
      vy: -12,
      radius: 10,
      massScale: 0.9,
    });
    bodies.push(p1, p2, moon);
  } else if (preset === 'rogue') {
    const star = createBody({
      id: nextId++,
      name: 'Helios Core',
      type: BodyType.Star,
      x: 0,
      y: 0,
      radius: 54,
      massScale: 1.0,
    });
    bodies.push(star);

    const inner = makeCircularOrbitBody(nextId++, 'Cinder', BodyType.Rocky, star, 165, 1.3, 17, 1.0);
    const target = makeCircularOrbitBody(nextId++, 'Terra Nova', BodyType.Ocean, star, 275, -0.35, 30, 1.05);
    const outer = makeCircularOrbitBody(nextId++, 'Zephyr', BodyType.Gas, star, 440, 2.6, 36, 1.1);

    const rogue = createBody({
      id: nextId++,
      name: 'Nemesis Rogue',
      type: BodyType.Ice,
      x: 540,
      y: -335,
      vx: -245,
      vy: 152,
      radius: 21,
      massScale: 1.9,
      heat: 0.14,
    });

    bodies.push(inner, target, outer, rogue);
  } else {
    const star = createBody({
      id: nextId++,
      name: 'Proto-Sol',
      type: BodyType.Star,
      x: 0,
      y: 0,
      radius: 48,
      massScale: 0.95,
    });
    bodies.push(star);

    const archetypes = [
      BodyType.Rocky,
      BodyType.Molten,
      BodyType.Ice,
      BodyType.Ocean,
      BodyType.Rocky,
    ];
    const count = 24;
    for (let i = 0; i < count; i++) {
      const ring = 140 + (i / count) * 340 + ((i * 37) % 45);
      const angle = (i * 2.39996) % (Math.PI * 2);
      const type = archetypes[i % archetypes.length];
      const rad = 10 + ((i * 7) % 16);
      const body = makeCircularOrbitBody(
        nextId++,
        `Proto-${i + 1}`,
        type,
        star,
        ring,
        angle,
        rad,
        0.95
      );
      const jitter = ((i % 5) - 2) * 0.14;
      body.vx *= 1 + jitter;
      body.vy *= 1 - jitter * 0.7;
      bodies.push(body);
    }
  }

  return {
    bodies,
    particles: [],
    shockwaves: [],
    activeContacts: new Set<number>(),
    nextId,
    simTime: 0,
    starPos: findPrimaryStarPos(bodies),
    quality,
  };
}

export function findPrimaryStarPos(bodies: CelestialBody[]): { x: number; y: number } {
  let bestStar: CelestialBody | null = null;
  let bestMass = -1;
  for (const b of bodies) {
    if (isStarLike(b.type) && b.mass > bestMass) {
      bestMass = b.mass;
      bestStar = b;
    }
  }
  if (bestStar) return { x: bestStar.x, y: bestStar.y };

  let hottest: CelestialBody | null = null;
  let maxHeat = 0.4;
  for (const b of bodies) {
    if (b.heat > maxHeat) {
      maxHeat = b.heat;
      hottest = b;
    }
  }
  return hottest ? { x: hottest.x, y: hottest.y } : { x: -950, y: -580 };
}

function getStarLuminosity(type: BodyType): number {
  switch (type) {
    case BodyType.BlueGiant:
      return 2.6;
    case BodyType.RedGiant:
      return 1.65;
    case BodyType.Star:
      return 1.0;
    case BodyType.WhiteDwarf:
      return 0.42;
    case BodyType.NeutronStar:
      return 0.28;
    default:
      return 0;
  }
}

export function computeBodyTempK(body: CelestialBody, bodies: CelestialBody[]): number {
  const meta = BODY_TYPE_META[body.type];
  if (body.type === BodyType.BlackHole) {
    return Math.round(body.hotSpotIntensity * 400);
  }
  if (isStarLike(body.type) || body.type === BodyType.WhiteHole) {
    return Math.round(meta.baseTempK + body.hotSpotIntensity * 1400);
  }

  let totalFlux = 0;
  let hasStar = false;
  for (let i = 0; i < bodies.length; i++) {
    const s = bodies[i];
    if (s.id === body.id) continue;
    const lum = getStarLuminosity(s.type);
    if (lum <= 0) continue;
    hasStar = true;
    const dist = Math.max(40, Math.hypot(s.x - body.x, s.y - body.y));
    totalFlux += lum * Math.pow(310 / dist, 1.35);
  }

  let equilibriumK = meta.baseTempK;
  if (hasStar) {
    if (isCraftBody(body.type) || body.type === BodyType.DysonSphere) {
      equilibriumK = meta.baseTempK + (Math.min(3.5, totalFlux) - 1.0) * 38;
    } else {
      const clampedFlux = Math.min(8.0, totalFlux);
      const scale = Math.pow(Math.max(0.06, clampedFlux), 0.28);
      equilibriumK = Math.max(38, meta.baseTempK * scale);
      if (body.type === BodyType.Rocky && body.mixType === BodyType.Gas && body.mixAmount >= 0.45) {
        equilibriumK *= 1 + body.mixAmount * 1.65;
      }
    }
  }

  return Math.round(
    equilibriumK + body.heat * 1750 + body.hotSpotIntensity * 620
  );
}

export function computeBodyHabitability(
  body: CelestialBody,
  bodies: CelestialBody[]
): { pct: number; status: string } {
  const t = body.type;
  if (
    isStarLike(t) ||
    t === BodyType.BlackHole ||
    t === BodyType.WhiteHole ||
    t === BodyType.Antimatter ||
    t === BodyType.IronCore
  ) {
    return { pct: 0, status: 'Sterile' };
  }
  if (t === BodyType.Satellite || t === BodyType.KineticImpactor) {
    return { pct: 0, status: 'Uncrewed' };
  }

  const tempK = computeBodyTempK(body, bodies);

  if (t === BodyType.SpaceStation || t === BodyType.RingColony || t === BodyType.DysonSphere) {
    const baseCap = t === BodyType.RingColony ? 0.96 : t === BodyType.SpaceStation ? 0.92 : 0.78;
    const thermalStress =
      tempK > 345
        ? Math.max(0, 1 - (tempK - 345) / 260)
        : tempK < 220
          ? Math.max(0.15, 1 - (220 - tempK) / 180)
          : 1.0;
    const hullIntegrity = Math.max(
      0,
      1 - body.fracture * 0.9 - body.hotSpotIntensity * 0.55 - body.heat * 0.45
    );
    const score = Math.max(0, Math.min(1, baseCap * thermalStress * hullIntegrity));
    const pct = Math.round(score * 1000) / 10;
    const status =
      pct >= 75
        ? 'Nominal'
        : pct >= 40
          ? 'Degraded'
          : pct > 0
            ? 'Critical'
            : 'Hull Breach';
    return { pct, status };
  }

  let basePot = 0;
  switch (t) {
    case BodyType.Ocean:
      basePot = 0.97;
      break;
    case BodyType.Rocky:
      basePot = 0.34;
      break;
    case BodyType.Ice:
      basePot = 0.16;
      break;
    case BodyType.Crystal:
      basePot = 0.11;
      break;
    case BodyType.Gas:
    case BodyType.Ringed:
      basePot = 0.08;
      break;
    case BodyType.Moon:
      basePot = 0.05;
      break;
    case BodyType.Comet:
      basePot = 0.04;
      break;
    case BodyType.Asteroid:
      basePot = 0.02;
      break;
    case BodyType.Molten:
      basePot = tempK < 360 ? 0.22 : 0.0;
      break;
    default:
      basePot = 0;
  }

  if (body.mixAmount > 0.05) {
    if (body.mixType === BodyType.Ocean) {
      basePot = Math.min(0.88, basePot + body.mixAmount * 0.58);
    } else if (body.mixType === BodyType.Ice && tempK >= 250 && tempK <= 325) {
      basePot = Math.min(0.75, basePot + body.mixAmount * 0.42);
    } else if (body.mixType === BodyType.Molten) {
      basePot *= Math.max(0.15, 1 - body.mixAmount * 0.75);
    }
  }

  let thermalSuitability = 0;
  if (tempK >= 258 && tempK <= 322) {
    const distFromOpt = Math.abs(tempK - 288) / 34;
    thermalSuitability = 1.0 - distFromOpt * 0.16;
  } else if (tempK > 322 && tempK < 425) {
    thermalSuitability = Math.max(0, 1 - (tempK - 322) / 103);
  } else if (tempK >= 110 && tempK < 258) {
    const coldFrac = (tempK - 110) / 148;
    thermalSuitability = (t === BodyType.Ice || t === BodyType.Ocean ? 0.24 : 0.08) + coldFrac * 0.58;
  } else if (tempK < 110 && tempK >= 40) {
    thermalSuitability = t === BodyType.Ice ? 0.12 : 0.02;
  }

  const damageFactor = Math.max(
    0,
    1 - body.fracture * 0.72 - body.crustDamage * 0.52 - body.hotSpotIntensity * 0.45
  );
  const sizeFactor = body.isDebris
    ? Math.min(0.45, Math.pow(body.radius / 12, 1.4))
    : body.radius < 7
      ? Math.pow(body.radius / 7, 1.3)
      : 1.0;

  const score = Math.max(0, Math.min(1, basePot * thermalSuitability * damageFactor * sizeFactor));
  const pct = Math.round(score * 1000) / 10;

  let status = 'Sterile';
  if (pct >= 80) status = 'Thriving';
  else if (pct >= 50) status = 'Habitable';
  else if (pct >= 20) status = 'Marginal';
  else if (pct >= 4) status = 'Microbial';
  else if (pct > 0) status = 'Extremophile';
  else if (tempK > 420) status = 'Scorched';
  else if (body.fracture > 0.7) status = 'Shattered';

  return { pct, status };
}

function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

function seedRippedChunkShape(chunk: CelestialBody, jaggedness = 1.0) {
  const lobes = 3 + Math.floor(Math.random() * 3);
  const p1 = Math.random() * Math.PI * 2;
  const p2 = Math.random() * Math.PI * 2;
  const p3 = Math.random() * Math.PI * 2;
  for (let k = 0; k < CRUST_BINS; k++) {
    const a = (k / CRUST_BINS) * Math.PI * 2;
    const poly =
      Math.cos(2 * a + p1) * 0.11 +
      Math.sin(3 * a + p2) * 0.08 +
      Math.cos(lobes * a + p3) * 0.06;
    chunk.crustPlastic[k] = Math.max(-0.24, Math.min(0.11, poly * jaggedness));
    chunk.crustScar[k] = 0.22 + Math.random() * 0.35;
  }
  chunk.crustDamage = 0.38 * jaggedness;
}

function spawnParticle(state: SimulationState, p: VisualParticle) {
  const cap = getMaxParticles(state.quality);
  while (state.particles.length >= cap) {
    state.particles.shift();
  }
  state.particles.push(p);
}

function spawnShockwave(state: SimulationState, sw: ShockwaveRing) {
  const cap = getMaxShockwaves(state.quality);
  while (state.shockwaves.length >= cap) {
    state.shockwaves.shift();
  }
  state.shockwaves.push(sw);
}

function getBiomePlumeStyle(type: BodyType): { mode: number; rgb: [number, number, number] } {
  switch (type) {
    case BodyType.Ocean:
    case BodyType.Ice:
    case BodyType.Comet:
      return { mode: 1, rgb: [0.62, 0.90, 1.0] };
    case BodyType.Gas:
    case BodyType.Ringed:
      return { mode: 2, rgb: [0.95, 0.72, 0.42] };
    case BodyType.Antimatter:
      return { mode: 3, rgb: [0.96, 0.30, 0.92] };
    case BodyType.Crystal:
      return { mode: 1, rgb: [0.78, 0.56, 1.0] };
    default:
      return { mode: 0, rgb: [0.85, 0.44, 0.24] };
  }
}

function sampleSurfaceBiomeColor(
  body: CelestialBody,
  localAngle: number
): [number, number, number] {
  const norm = (((localAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2);
  const bin = Math.floor(norm * CRUST_BINS) % CRUST_BINS;
  const binHeat = body.crustHeat[bin] + body.heat * 0.45;
  if (binHeat > 0.72) {
    return [0.98, 0.42 + Math.random() * 0.18, 0.08];
  }

  let sampleType = body.type;
  if (body.mixAmount > 0.15) {
    const dMix = Math.abs(wrapAngle(localAngle - body.mixAngle));
    if (dMix < body.mixSpread * 0.75 && Math.random() < body.mixAmount * 1.15) {
      sampleType = body.mixType;
    }
  }

  const variation = (Math.sin(localAngle * 7.3 + body.seed) + 1) * 0.5;
  switch (sampleType) {
    case BodyType.Ocean:
      return variation > 0.46
        ? [0.18, 0.56, 0.32]
        : variation > 0.25
          ? [0.58, 0.48, 0.32]
          : [0.14, 0.48, 0.84];
    case BodyType.Rocky:
      return variation > 0.55 ? [0.58, 0.46, 0.35] : [0.36, 0.31, 0.28];
    case BodyType.Ice:
      return variation > 0.5 ? [0.76, 0.93, 1.0] : [0.42, 0.72, 0.92];
    case BodyType.Gas:
      return variation > 0.5 ? [0.88, 0.64, 0.34] : [0.72, 0.46, 0.28];
    case BodyType.Molten:
      return variation > 0.45 ? [0.96, 0.38, 0.09] : [0.24, 0.16, 0.14];
    case BodyType.Ringed:
      return variation > 0.5 ? [0.88, 0.76, 0.54] : [0.62, 0.48, 0.32];
    case BodyType.Moon:
      return variation > 0.5 ? [0.70, 0.71, 0.74] : [0.36, 0.37, 0.40];
    case BodyType.Asteroid:
      return variation > 0.5 ? [0.46, 0.40, 0.34] : [0.26, 0.23, 0.21];
    case BodyType.Comet:
      return variation > 0.45 ? [0.76, 0.96, 1.0] : [0.24, 0.78, 0.94];
    case BodyType.IronCore:
      return variation > 0.5 ? [0.64, 0.68, 0.74] : [0.34, 0.37, 0.42];
    case BodyType.Crystal:
      return variation > 0.5 ? [0.62, 0.28, 0.88] : [0.18, 0.78, 0.72];
    case BodyType.DysonSphere:
      return variation > 0.45 ? [0.78, 0.58, 0.24] : [0.24, 0.28, 0.34];
    case BodyType.Antimatter:
      return variation > 0.45 ? [0.96, 0.24, 0.82] : [0.28, 0.10, 0.38];
    case BodyType.BlueGiant:
    case BodyType.WhiteDwarf:
    case BodyType.WhiteHole:
      return [0.74, 0.92, 1.0];
    case BodyType.NeutronStar:
      return [0.24, 0.92, 0.88];
    case BodyType.Satellite:
    case BodyType.SpaceStation:
    case BodyType.KineticImpactor:
      return variation > 0.45 ? [0.82, 0.86, 0.92] : [0.16, 0.45, 0.78];
    case BodyType.RingColony:
      return variation > 0.45 ? [0.76, 0.82, 0.88] : [0.24, 0.72, 0.54];
    default:
      return [0.98, 0.84, 0.45];
  }
}

function spawnRippedPixelShards(
  state: SimulationState,
  host: CelestialBody,
  contactAngleWorld: number,
  tangentX: number,
  tangentY: number,
  count: number,
  relSpeed: number,
  heatBoost: number
) {
  const localAng = wrapAngle(contactAngleWorld - host.rotation);
  const cosA = Math.cos(contactAngleWorld);
  const sinA = Math.sin(contactAngleWorld);
  const surfaceR = Math.max(3, host.radius * 0.94);

  for (let i = 0; i < count; i++) {
    const jitterAng = (Math.random() - 0.5) * 0.55;
    const [r, g, b] = sampleSurfaceBiomeColor(host, localAng + jitterAng);
    const side = Math.random() > 0.5 ? 1 : -1;
    const tangSpread = (Math.random() * 0.85 + 0.15) * side;
    const normalPush = 0.25 + Math.random() * 0.65;
    const ejectSpd = 24 + relSpeed * 0.44 + Math.random() * 44;

    const px =
      host.x +
      cosA * (surfaceR + (Math.random() - 0.5) * 2.5) +
      tangentX * side * (Math.random() * host.radius * 0.22);
    const py =
      host.y +
      sinA * (surfaceR + (Math.random() - 0.5) * 2.5) +
      tangentY * side * (Math.random() * host.radius * 0.22);

    const vx = host.vx + (cosA * normalPush + tangentX * tangSpread) * ejectSpd;
    const vy = host.vy + (sinA * normalPush + tangentY * tangSpread) * ejectSpd;

    spawnParticle(state, {
      x: px,
      y: py,
      vx,
      vy,
      size: 2.0 + Math.random() * 2.6,
      life: 0,
      maxLife: 2.4 + Math.random() * 2.2,
      heat: Math.min(1.4, host.heat * 0.4 + heatBoost),
      kind: 2,
      colorMode: Math.random() * 60,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 5.2,
      r,
      g,
      b,
      aspect: 0.4 + Math.random() * 0.6,
    });
  }
}

function spawnImpactBlastVfx(
  state: SimulationState,
  x: number,
  y: number,
  baseVx: number,
  baseVy: number,
  nx: number,
  ny: number,
  tx: number,
  ty: number,
  host: CelestialBody,
  impactor: CelestialBody,
  relSpeed: number,
  intensity: number
) {
  const isHigh = state.quality === 'high';
  const plumeStyle = getBiomePlumeStyle(
    impactor.type === BodyType.Ocean || impactor.type === BodyType.Ice ? impactor.type : host.type
  );

  // 1. Velocity-streaked hypervelocity sparks / molten droplets
  const sparkCount = isHigh
    ? Math.min(48, Math.max(12, Math.round(10 + intensity * 14)))
    : Math.min(18, Math.max(4, Math.round(4 + intensity * 5)));
  for (let i = 0; i < sparkCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const fan = (Math.random() - 0.5) * (isHigh ? 1.95 : 1.45);
    const dirX = Math.cos(fan) * (nx * 0.42 + tx * side * 0.85) - Math.sin(fan) * (ny * 0.42 + ty * side * 0.85);
    const dirY = Math.sin(fan) * (nx * 0.42 + tx * side * 0.85) + Math.cos(fan) * (ny * 0.42 + ty * side * 0.85);
    const spd = (isHigh ? 52 : 40) + relSpeed * (0.38 + Math.random() * 0.58) + Math.random() * (isHigh ? 78 : 48);
    spawnParticle(state, {
      x: x + (Math.random() - 0.5) * 3,
      y: y + (Math.random() - 0.5) * 3,
      vx: baseVx + dirX * spd,
      vy: baseVy + dirY * spd,
      size: (isHigh ? 1.7 : 1.8) + Math.random() * 2.2,
      life: 0,
      maxLife: 0.50 + Math.random() * (isHigh ? 0.95 : 0.65),
      heat: Math.min(1.45, 0.72 + intensity * 0.40),
      kind: 0,
      colorMode: plumeStyle.mode === 3 ? 3 : 0,
      rot: 0,
      vRot: 0,
      r: 1.0,
      g: 0.65,
      b: 0.25,
      aspect: isHigh ? 2.8 : 2.1,
    });
  }

  // 2. Directional billowing fireball-to-smoke ejecta plumes (non-obscuring)
  const plumeCount = isHigh
    ? Math.min(20, Math.max(5, Math.round(5 + intensity * 4.5)))
    : Math.min(8, Math.max(2, Math.round(2 + intensity * 2.0)));
  for (let i = 0; i < plumeCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const fan = (Math.random() - 0.5) * 1.65;
    const dirX = Math.cos(fan) * (nx * 0.25 + tx * side * 0.8) - Math.sin(fan) * (ny * 0.25 + ty * side * 0.8);
    const dirY = Math.sin(fan) * (nx * 0.25 + tx * side * 0.8) + Math.cos(fan) * (ny * 0.25 + ty * side * 0.8);
    const spd = 16 + relSpeed * 0.14 + Math.random() * (isHigh ? 42 : 26);
    spawnParticle(state, {
      x: x + (Math.random() - 0.5) * 4,
      y: y + (Math.random() - 0.5) * 4,
      vx: baseVx + dirX * spd,
      vy: baseVy + dirY * spd,
      size: Math.max(6, Math.min(30, impactor.radius * 0.55 + 5 + intensity * 3.6)),
      life: 0,
      maxLife: 1.35 + Math.random() * (isHigh ? 1.75 : 1.2),
      heat: Math.min(1.3, 0.45 + intensity * 0.38),
      kind: 1,
      colorMode: plumeStyle.mode,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.9,
      r: plumeStyle.rgb[0],
      g: plumeStyle.rgb[1],
      b: plumeStyle.rgb[2],
      aspect: 0.6 + Math.random() * 0.4,
    });
  }

  // 3. Tumbling faceted 3D biome crust shards
  const chunkCount = isHigh
    ? Math.min(24, Math.max(5, Math.round(5 + intensity * 5.0)))
    : Math.min(9, Math.max(2, Math.round(2 + intensity * 2.2)));
  for (let i = 0; i < chunkCount; i++) {
    const ang = Math.atan2(ny, nx) + (Math.random() - 0.5) * 2.5;
    const spd = 30 + relSpeed * 0.35 + Math.random() * (isHigh ? 80 : 48);
    const [cr, cg, cb] = sampleSurfaceBiomeColor(host, wrapAngle(ang - host.rotation));
    spawnParticle(state, {
      x: x + Math.cos(ang) * 2,
      y: y + Math.sin(ang) * 2,
      vx: baseVx + Math.cos(ang) * spd,
      vy: baseVy + Math.sin(ang) * spd,
      size: 1.8 + Math.random() * (isHigh ? 3.4 : 2.3),
      life: 0,
      maxLife: 1.8 + Math.random() * 2.0,
      heat: Math.min(1.35, 0.55 + intensity * 0.36),
      kind: 2,
      colorMode: Math.random() * 60,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 6.8,
      r: cr,
      g: cg,
      b: cb,
      aspect: 0.35 + Math.random() * 0.65,
    });
  }

  // 4. Hollow non-obscuring chromatic refraction shockwave scaled to colliding bodies
  const maxRad = Math.min(
    isHigh ? 220 : 140,
    Math.max(24, (host.radius * 0.95 + impactor.radius * 1.45) * (0.95 + intensity * 0.38))
  );
  spawnShockwave(state, {
    x,
    y,
    vx: baseVx,
    vy: baseVy,
    radius: Math.max(4, Math.min(host.radius, impactor.radius) * 0.35),
    maxRadius: maxRad,
    life: 0,
    maxLife: 0.52 + Math.min(0.55, intensity * 0.18),
    intensity: Math.min(0.62, 0.22 + intensity * 0.18),
    r: plumeStyle.mode === 1 ? 0.55 : plumeStyle.mode === 3 ? 1.05 : 1.25,
    g: plumeStyle.mode === 1 ? 0.92 : plumeStyle.mode === 3 ? 0.35 : 0.70,
    b: plumeStyle.mode === 1 ? 1.25 : plumeStyle.mode === 3 ? 1.25 : 0.28,
    kind: plumeStyle.mode === 1 ? 1 : 0,
  });
}

function mixBiomeOnContact(
  host: CelestialBody,
  donorType: BodyType,
  localAngle: number,
  amountGain: number,
  spreadRadius: number
) {
  if (isNoCrustBody(host.type) || isNoCrustBody(donorType)) return;
  if (host.type === donorType && host.mixAmount < 0.05) return;

  const targetType = donorType === host.type ? host.mixType : donorType;
  if (targetType === host.type) return;

  if (host.mixAmount < 0.04) {
    host.mixType = targetType;
    host.mixAngle = localAngle;
    host.mixSpread = spreadRadius;
  } else if (host.mixType === targetType) {
    const dAng = wrapAngle(localAngle - host.mixAngle);
    host.mixAngle = wrapAngle(host.mixAngle + dAng * 0.25);
    host.mixSpread = Math.min(3.14, Math.max(host.mixSpread, spreadRadius) + amountGain * 0.6);
  } else if (amountGain > host.mixAmount * 0.45) {
    host.mixType = targetType;
    host.mixAngle = localAngle;
    host.mixSpread = Math.max(host.mixSpread, spreadRadius);
  }

  host.mixAmount = Math.min(0.88, host.mixAmount + amountGain);
}

function stampCrater3D(
  host: CelestialBody,
  localAngle: number,
  angRadius: number,
  depth: number,
  heatGain: number
) {
  if (isNoCrustBody(host.type) || isGasGiant(host.type)) return;

  // Center on front-limb visible hemisphere (lz slightly positive so crater bowl & rim are 3D-lit!)
  const lz = 0.08 + ((Math.sin(localAngle * 11.3 + host.seed) + 1) * 0.5) * 0.22;
  const xyScale = Math.sqrt(Math.max(0.1, 1 - lz * lz));
  const lx = Math.cos(localAngle) * xyScale;
  const ly = Math.sin(localAngle) * xyScale;

  const clampedR = Math.max(0.08, Math.min(0.72, angRadius));
  const clampedD = Math.max(0.05, Math.min(0.55, depth));

  // Merge into an overlapping recent crater if hit within 0.14 rad
  for (let i = 0; i < host.craters.length; i++) {
    const c = host.craters[i];
    const dot = lx * c.lx + ly * c.ly + lz * c.lz;
    if (dot > 0.985) {
      c.radius = Math.min(0.72, Math.max(c.radius, clampedR));
      c.depth = Math.min(0.55, Math.max(c.depth, clampedD));
      c.heat = Math.min(2.0, c.heat + heatGain * 0.65);
      c.age = 0;
      return;
    }
  }

  const stamp: CraterStamp = {
    lx,
    ly,
    lz,
    radius: clampedR,
    depth: clampedD,
    heat: Math.min(2.0, heatGain),
    age: 0,
  };

  if (host.craters.length < MAX_CRATERS) {
    host.craters.push(stamp);
  } else {
    // Replace smallest/oldest crater
    let replaceIdx = 0;
    let lowestScore = Infinity;
    for (let i = 0; i < host.craters.length; i++) {
      const c = host.craters[i];
      const score = c.radius * 2.0 + c.heat * 0.25 - c.age * 0.015;
      if (score < lowestScore) {
        lowestScore = score;
        replaceIdx = i;
      }
    }
    host.craters[replaceIdx] = stamp;
  }
}

function computeAccelerationsAndTides(bodies: CelestialBody[]) {
  const n = bodies.length;
  if (n > maxTidalBuf.length) {
    maxTidalBuf = new Float64Array(n * 2);
    tidalAngleBuf = new Float64Array(n * 2);
  }
  const maxTidal = maxTidalBuf;
  const tidalAngle = tidalAngleBuf;

  for (let i = 0; i < n; i++) {
    bodies[i].ax = 0;
    bodies[i].ay = 0;
    maxTidal[i] = 0;
    tidalAngle[i] = 0;
  }

  for (let i = 0; i < n; i++) {
    const a = bodies[i];
    for (let j = i + 1; j < n; j++) {
      const b = bodies[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy + SOFTENING_SQ;
      const dist = Math.sqrt(distSq);
      const invDist3 = 1 / (distSq * dist);

      const gravSign =
        a.type === BodyType.WhiteHole || b.type === BodyType.WhiteHole ? -1.4 : 1.0;
      const forceMag = GRAVITY_G * gravSign * invDist3;
      const fx = dx * forceMag;
      const fy = dy * forceMag;

      a.ax += fx * b.mass;
      a.ay += fy * b.mass;
      b.ax -= fx * a.mass;
      b.ay -= fy * a.mass;

      if (!isNoCrustBody(a.type)) {
        const tideA =
          (GRAVITY_G * b.mass * Math.pow(a.radius, 3)) /
          (distSq * dist * Math.max(1, a.mass));
        if (tideA > maxTidal[i]) {
          maxTidal[i] = tideA;
          tidalAngle[i] = Math.atan2(dy, dx);
        }
      }
      if (!isNoCrustBody(b.type)) {
        const tideB =
          (GRAVITY_G * a.mass * Math.pow(b.radius, 3)) /
          (distSq * dist * Math.max(1, b.mass));
        if (tideB > maxTidal[j]) {
          maxTidal[j] = tideB;
          tidalAngle[j] = Math.atan2(-dy, -dx);
        }
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    if (isNoCrustBody(b.type)) {
      b.flatteningAmp = 0;
      continue;
    }

    if (b.contactSquishAmp > 0.002) {
      const target = -b.contactSquishAmp;
      b.flatteningAmp += (target - b.flatteningAmp) * 0.35;
      b.flatteningAngle = b.contactSquishAngle;
    } else {
      const targetAmp = Math.min(0.18, maxTidal[i] * 0.0028);
      b.flatteningAmp += (targetAmp - b.flatteningAmp) * 0.22;
      if (targetAmp > 0.001) {
        b.flatteningAngle = tidalAngle[i];
      }
    }
  }
}

const tmpCrustElastic = new Float32Array(CRUST_BINS);
const tmpCrustPlastic = new Float32Array(CRUST_BINS);
const tmpCrustHeat = new Float32Array(CRUST_BINS);
const shoulderBinIndices: number[] = [];
const shoulderBinWeights: number[] = [];
const activeCrustBodies = new WeakSet<CelestialBody>();

function applyImpactDentToCrust(
  host: CelestialBody,
  impactor: CelestialBody,
  dist: number,
  localAngleHost: number,
  impactIntensity: number,
  h: number
): number {
  if (isNoCrustBody(host.type)) return 0;

  const R = host.radius;
  const r = impactor.radius;
  const overlap = Math.max(0, R + r - dist);
  if (overlap <= 0.01) return 0;

  activeCrustBodies.add(host);

  const rEff = Math.min(r, R * 0.84);
  const halfAngle = Math.max(
    0.15,
    Math.min(0.76, Math.atan2(rEff, Math.max(R * 0.58, dist)) * 1.05 + 0.06)
  );
  const outerAngle = Math.min(Math.PI * 0.68, halfAngle * 1.55);

  const plasticity =
    isGasGiant(host.type)
      ? 0.22
      : host.type === BodyType.IronCore
        ? 0.22
        : host.type === BodyType.DysonSphere
          ? 0.30
          : host.type === BodyType.Crystal
            ? 0.44
            : host.type === BodyType.Molten
              ? 0.84
              : host.type === BodyType.Ice || host.type === BodyType.Comet
                ? 0.82
                : 0.74;
  const massScale = Math.min(1.15, (impactor.mass / Math.max(1, host.mass)) * 2.4 + 0.32);

  let displacedVol = 0;
  shoulderBinIndices.length = 0;
  shoulderBinWeights.length = 0;
  let shoulderWeightSum = 0;

  for (let k = 0; k < CRUST_BINS; k++) {
    const binAng = (k / CRUST_BINS) * Math.PI * 2;
    const phi = Math.abs(wrapAngle(binAng - localAngleHost));
    if (phi >= outerAngle) continue;

    const u = phi / halfAngle;

    if (u < 1.0) {
      const t = 1 - u * u;
      const bowl = t * t;

      const perp = Math.abs(dist * Math.sin(phi));
      const hitDist =
        perp < r ? dist * Math.cos(phi) - Math.sqrt(Math.max(0, r * r - perp * perp)) : R;
      const geomPen = Math.max(0, R - hitDist) / Math.max(1, R);
      const overlapPen = (overlap / Math.max(1, R)) * 0.46;
      const penNorm = Math.min(0.24, Math.max(geomPen * 0.72, overlapPen) * bowl);

      if (penNorm > 0.0008) {
        const curH = host.crustPlastic[k] + host.crustElastic[k];
        const targetH = -penNorm;
        if (curH > targetH) {
          const push = (curH - targetH) * Math.min(1, 34 * h);
          host.crustPlastic[k] = Math.max(-0.26, host.crustPlastic[k] - push * plasticity);
          host.crustVel[k] = Math.max(
            -1.6,
            Math.min(1.6, host.crustVel[k] - push * (1 - plasticity * 0.55) * 28)
          );
          displacedVol += push * plasticity;
        }

        const targetScar = Math.min(0.95, (0.24 + penNorm * 4.5 + impactIntensity * 0.22) * bowl);
        if (targetScar > host.crustScar[k]) {
          host.crustScar[k] += (targetScar - host.crustScar[k]) * Math.min(1, 14 * h);
        }

        const targetBinHeat = Math.min(
          1.85,
          (0.12 + impactIntensity * 0.65 + penNorm * 2.8) * massScale * bowl
        );
        if (targetBinHeat > host.crustHeatTarget[k]) {
          host.crustHeatTarget[k] += (targetBinHeat - host.crustHeatTarget[k]) * Math.min(1, 10 * h);
        }
      }
    }

    if (u >= 0.72 && u < 1.54) {
      const rimT = (u - 1.08) / 0.26;
      const weight = Math.exp(-rimT * rimT);
      if (weight > 0.02) {
        shoulderBinIndices.push(k);
        shoulderBinWeights.push(weight);
        shoulderWeightSum += weight;
      }
    }
  }

  if (displacedVol > 0.0001 && shoulderWeightSum > 0.01) {
    const rimScale = isGasGiant(host.type) ? 0.14 : 0.42;
    for (let s = 0; s < shoulderBinIndices.length; s++) {
      const k = shoulderBinIndices[s];
      const share = shoulderBinWeights[s] / shoulderWeightSum;
      const bulge = displacedVol * rimScale * share;
      host.crustPlastic[k] = Math.min(0.11, host.crustPlastic[k] + bulge);
      host.crustVel[k] = Math.min(1.4, host.crustVel[k] + bulge * 18);
      const rimScar = Math.min(0.55, bulge * 4.5);
      if (rimScar > host.crustScar[k]) {
        host.crustScar[k] += (rimScar - host.crustScar[k]) * Math.min(1, 10 * h);
      }
      const rimHeat = Math.min(0.95, bulge * 4.0 * (0.4 + impactIntensity));
      if (rimHeat > host.crustHeatTarget[k]) {
        host.crustHeatTarget[k] += (rimHeat - host.crustHeatTarget[k]) * Math.min(1, 8 * h);
      }
    }
  }

  return displacedVol;
}

function stepBodyCrust(b: CelestialBody, dt: number) {
  if (isNoCrustBody(b.type) || !activeCrustBodies.has(b)) return;

  const steps = Math.min(6, Math.max(1, Math.ceil(dt / 0.016)));
  const subDt = Math.min(0.018, dt / steps);
  const kSpring = isGasGiant(b.type) ? 28.0 : 58.0;
  const kCouple = isGasGiant(b.type) ? 44.0 : 94.0;
  const kDamp = isGasGiant(b.type) ? 3.0 : 5.2;
  const isFluid = isGasGiant(b.type) || b.type === BodyType.Molten || b.heat > 0.65;
  const plasticRelax = isFluid ? Math.exp(-(b.type === BodyType.Gas ? 0.38 : 0.14) * dt) : 1.0;
  const scarRelax = isFluid ? Math.exp(-0.22 * dt) : 1.0;
  const heatCool = Math.exp(-0.15 * dt);

  for (let s = 0; s < steps; s++) {
    for (let k = 0; k < CRUST_BINS; k++) {
      const prev = k === 0 ? CRUST_BINS - 1 : k - 1;
      const next = k === CRUST_BINS - 1 ? 0 : k + 1;
      const e = b.crustElastic[k];
      const lap = b.crustElastic[prev] + b.crustElastic[next] - 2 * e;
      const acc = -kSpring * e + kCouple * lap - kDamp * b.crustVel[k];
      b.crustVel[k] = Math.max(-1.8, Math.min(1.8, b.crustVel[k] + acc * subDt));
      tmpCrustElastic[k] = Math.max(-0.18, Math.min(0.18, e + b.crustVel[k] * subDt));
    }
    b.crustElastic.set(tmpCrustElastic);
  }

  let maxAbs = 0;
  let sqSum = 0;
  let maxElastic = 0;
  let maxHeat = 0;
  const diffRate = Math.min(0.25, 1.8 * dt);
  const rampRate = Math.min(1, 2.6 * dt);

  for (let k = 0; k < CRUST_BINS; k++) {
    const prev = k === 0 ? CRUST_BINS - 1 : k - 1;
    const next = k === CRUST_BINS - 1 ? 0 : k + 1;

    const pVal = b.crustPlastic[k] * plasticRelax;
    const pLap = b.crustPlastic[prev] + b.crustPlastic[next] - 2 * b.crustPlastic[k];
    const smoothTerm = Math.abs(pLap) > 0.02 ? pLap * Math.min(0.18, 2.5 * dt) : 0;
    tmpCrustPlastic[k] = Math.max(-0.25, Math.min(0.10, pVal + smoothTerm));

    if (scarRelax < 1.0) {
      b.crustScar[k] *= scarRelax;
    }

    const h = b.crustHeat[k];
    const lapH = b.crustHeat[prev] + b.crustHeat[next] - 2 * h;
    const nextH = h + (b.crustHeatTarget[k] - h) * rampRate + lapH * diffRate;
    tmpCrustHeat[k] = Math.max(0, Math.min(2.0, nextH));
    b.crustHeatTarget[k] *= heatCool;
    if (b.crustHeatTarget[k] < 0.002 && tmpCrustHeat[k] < 0.002) {
      b.crustHeatTarget[k] = 0;
      tmpCrustHeat[k] = 0;
    }

    const absP = Math.abs(tmpCrustPlastic[k]);
    if (absP > maxAbs) maxAbs = absP;
    sqSum += absP * absP;
    const elMag = Math.abs(b.crustElastic[k]) + Math.abs(b.crustVel[k]);
    if (elMag > maxElastic) maxElastic = elMag;
    if (tmpCrustHeat[k] > maxHeat) maxHeat = tmpCrustHeat[k];
  }
  b.crustPlastic.set(tmpCrustPlastic);
  b.crustHeat.set(tmpCrustHeat);

  const rms = Math.sqrt(sqSum / CRUST_BINS);
  b.crustDamage = Math.min(1.0, maxAbs * 2.2 + rms * 3.6);

  if (maxElastic < 1e-4 && maxHeat < 1e-4 && (!isFluid || maxAbs < 1e-4)) {
    activeCrustBodies.delete(b);
  }
}

function updateHotSpotDuringContact(
  body: CelestialBody,
  localAngle: number,
  heatGain: number,
  targetWidth: number,
  isFreshHit: boolean,
  h: number
) {
  const tx = Math.cos(localAngle);
  const ty = Math.sin(localAngle);
  if (!isFreshHit && body.hotSpotTargetIntensity > 0.05) {
    const blend = Math.min(1, 10 * h);
    const bx = body.hotSpotDirX + (tx - body.hotSpotDirX) * blend;
    const by = body.hotSpotDirY + (ty - body.hotSpotDirY) * blend;
    const len = Math.hypot(bx, by) || 1;
    body.hotSpotDirX = bx / len;
    body.hotSpotDirY = by / len;
  } else {
    body.hotSpotDirX = tx;
    body.hotSpotDirY = ty;
    if (body.hotSpotIntensity < 0.12 || isFreshHit) {
      body.hotSpotWidth = Math.max(0.06, Math.min(0.13, targetWidth * 0.3));
      body.hotSpotTargetWidth = Math.max(0.11, Math.min(1.15, targetWidth));
      body.hotSpotWave = 0.02;
    }
  }

  body.hotSpotTargetIntensity = Math.min(2.35, body.hotSpotTargetIntensity + heatGain);
  body.hotSpotTargetWidth = Math.max(
    body.hotSpotTargetWidth,
    Math.min(1.15, targetWidth)
  );
}

function getStiffnessFactor(type: BodyType): number {
  switch (type) {
    case BodyType.Gas:
      return 0.42;
    case BodyType.Ringed:
      return 0.52;
    case BodyType.Molten:
      return 0.62;
    case BodyType.Comet:
      return 0.68;
    case BodyType.Ice:
      return 0.82;
    case BodyType.Ocean:
      return 0.92;
    case BodyType.Crystal:
      return 1.25;
    case BodyType.DysonSphere:
      return 1.45;
    case BodyType.IronCore:
      return 1.65;
    case BodyType.Satellite:
    case BodyType.SpaceStation:
    case BodyType.RingColony:
      return 0.55;
    case BodyType.KineticImpactor:
      return 1.85;
    default:
      return 1.05;
  }
}

function getBodyPriority(b: CelestialBody): number {
  if (b.type === BodyType.BlackHole) return 4;
  if (b.type === BodyType.WhiteHole) return 3;
  if (isStarLike(b.type)) return 2;
  return 1;
}

/**
 * Momentum-conserving, guaranteed non-overlapping Voronoi-style radial shattering.
 * Preserves a dense surviving core for large worlds and disperses angular crust/mantle slabs.
 */
function shatterBodyIntoFragments(
  state: SimulationState,
  target: CelestialBody,
  outSpawned: CelestialBody[],
  impulseDirX = 0,
  impulseDirY = 0,
  energyRatio = 1.0,
  existingCount = state.bodies.length
): number {
  const isHigh = state.quality === 'high';
  const maxBodies = getMaxBodies(state.quality);
  const availableSlots = Math.max(2, maxBodies - existingCount - outSpawned.length);

  // Special case: Dyson Sphere cracks open to release its captive Star!
  if (target.type === BodyType.DysonSphere && availableSlots >= 4) {
    const starMass = target.mass * 0.62;
    const starRad = Math.max(8, target.radius * 0.58);
    const star = createBody({
      id: state.nextId++,
      name: `${target.name} Core`,
      type: BodyType.Star,
      x: target.x,
      y: target.y,
      vx: target.vx,
      vy: target.vy,
      radius: starRad,
      massOverride: starMass,
      angularVelocity: 0.22,
    });
    star.fragCooldown = 0.25;
    outSpawned.push(star);

    const shellCount = Math.min(6, availableSlots - 1);
    const shellMass = (target.mass - starMass) / shellCount;
    const shellR = Math.max(3.2, Math.min(target.radius * 0.28, radiusFromMass(shellMass, BodyType.IronCore)));
    const ringR = starRad + shellR + 5.0;
    for (let i = 0; i < shellCount; i++) {
      const ang = (i / shellCount) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 75 + Math.random() * 65;
      const shard = createBody({
        id: state.nextId++,
        type: BodyType.IronCore,
        x: target.x + Math.cos(ang) * ringR,
        y: target.y + Math.sin(ang) * ringR,
        vx: target.vx + Math.cos(ang) * spd + impulseDirX * 35,
        vy: target.vy + Math.sin(ang) * spd + impulseDirY * 35,
        radius: shellR,
        massOverride: shellMass,
        heat: 0.85,
        angularVelocity: (Math.random() - 0.5) * 6.0,
        isDebris: true,
      });
      shard.fragCooldown = 0.25;
      seedRippedChunkShape(shard, 1.25);
      outSpawned.push(shard);
    }
    emitShatterVfx(state, target, energyRatio);
    return shellCount + 1;
  }

  const desiredRingFrags = isHigh
    ? target.radius > 28 ? 10 : target.radius > 16 ? 7 : 5
    : target.radius > 26 ? 7 : target.radius > 14 ? 5 : 4;
  const hasCore = !target.isDebris && target.radius >= 13 && !isGasGiant(target.type) && availableSlots >= 4;
  const ringCount = Math.max(2, Math.min(desiredRingFrags, availableSlots - (hasCore ? 1 : 0)));

  const coreMassFrac = hasCore ? (target.type === BodyType.IronCore ? 0.45 : 0.34) : 0;
  const coreType =
    target.type === BodyType.Crystal
      ? BodyType.Crystal
      : target.type === BodyType.Ice || target.type === BodyType.Comet
        ? BodyType.Ice
        : isNoCrustBody(target.type)
          ? target.type === BodyType.WhiteHole || target.type === BodyType.BlueGiant
            ? BodyType.Crystal
            : BodyType.IronCore
          : BodyType.IronCore;

  let coreBody: CelestialBody | null = null;
  let coreRad = 0;
  if (hasCore) {
    const coreMass = target.mass * coreMassFrac;
    coreRad = Math.max(4.5, Math.min(target.radius * 0.54, radiusFromMass(coreMass, coreType)));
    coreBody = createBody({
      id: state.nextId++,
      name: `${target.name} Core`,
      type: coreType,
      x: target.x,
      y: target.y,
      vx: target.vx + impulseDirX * 16,
      vy: target.vy + impulseDirY * 16,
      radius: coreRad,
      massOverride: coreMass,
      heat: Math.min(1.8, Math.max(target.heat, 0.72)),
      angularVelocity: target.angularVelocity * 1.15,
      isDebris: false,
    });
    coreBody.fracture = 0.65;
    coreBody.fragCooldown = 0.24;
    seedRippedChunkShape(coreBody, 0.75);
    outSpawned.push(coreBody);
  }

  const remMass = target.mass * (1 - coreMassFrac);
  const weights: number[] = [];
  let weightSum = 0;
  for (let i = 0; i < ringCount; i++) {
    const w = 0.55 + Math.random() * 0.9;
    weights.push(w);
    weightSum += w;
  }

  const fragSpecs: Array<{ type: BodyType; mass: number; radius: number }> = [];
  let totalDiameter = 0;
  let maxFragR = 0;
  for (let i = 0; i < ringCount; i++) {
    const fMass = remMass * (weights[i] / weightSum);
    const fType =
      i % 3 === 0
        ? target.type === BodyType.Antimatter
          ? BodyType.Antimatter
          : target.type === BodyType.Ice || target.type === BodyType.Comet
            ? BodyType.Ice
            : BodyType.Molten
        : target.mixAmount > 0.25 && i % 2 === 0
          ? target.mixType
          : isCraftBody(target.type)
            ? BodyType.IronCore
            : isNoCrustBody(target.type)
              ? BodyType.Molten
              : target.type;
    const fRad = Math.max(3.0, Math.min(target.radius * 0.44, radiusFromMass(fMass, fType)));
    fragSpecs.push({ type: fType, mass: fMass, radius: fRad });
    totalDiameter += fRad * 2.18;
    if (fRad > maxFragR) maxFragR = fRad;
  }

  // Guarantee zero overlap mathematically by sizing the expansion ring radius from sum of diameters
  const minClearRing = coreRad + maxFragR + 4.5;
  const minCircumferenceRing = totalDiameter / (Math.PI * 2);
  const ringRadius = Math.max(minClearRing, minCircumferenceRing, target.radius * 0.72);

  let angleCursor = Math.random() * Math.PI * 2;
  let sumMomX = coreBody ? coreBody.mass * coreBody.vx : 0;
  let sumMomY = coreBody ? coreBody.mass * coreBody.vy : 0;
  const ringBodies: CelestialBody[] = [];

  for (let i = 0; i < ringCount; i++) {
    const spec = fragSpecs[i];
    const arcShare = ((spec.radius * 2.18) / totalDiameter) * Math.PI * 2;
    const ang = angleCursor + arcShare * 0.5;
    angleCursor += arcShare;

    const baseSpeed = (55 + Math.min(130, energyRatio * 55)) * (0.78 + Math.random() * 0.48);
    // Add realistic tangential spin inertia from rotating planet
    const tangSpeed = target.angularVelocity * target.radius * 0.45;
    const vx =
      target.vx +
      Math.cos(ang) * baseSpeed -
      Math.sin(ang) * tangSpeed +
      impulseDirX * 32;
    const vy =
      target.vy +
      Math.sin(ang) * baseSpeed +
      Math.cos(ang) * tangSpeed +
      impulseDirY * 32;

    const frag = createBody({
      id: state.nextId++,
      type: spec.type,
      x: target.x + Math.cos(ang) * ringRadius,
      y: target.y + Math.sin(ang) * ringRadius,
      vx,
      vy,
      radius: spec.radius,
      massOverride: spec.mass,
      heat: Math.min(1.6, target.heat * 0.7 + 0.55 + Math.random() * 0.45),
      angularVelocity: target.angularVelocity + (Math.random() - 0.5) * 4.5,
      isDebris: true,
    });
    frag.fracture = 0.72;
    frag.fragCooldown = 0.24;
    seedRippedChunkShape(frag, isHigh ? 1.25 : 1.05);
    ringBodies.push(frag);
    sumMomX += frag.mass * frag.vx;
    sumMomY += frag.mass * frag.vy;
  }

  // Strictly restore parent center-of-mass momentum so shattering never injects phantom drift
  const dvx = (target.mass * target.vx - sumMomX) / target.mass;
  const dvy = (target.mass * target.vy - sumMomY) / target.mass;
  if (coreBody) {
    coreBody.vx += dvx;
    coreBody.vy += dvy;
  }
  for (let i = 0; i < ringBodies.length; i++) {
    ringBodies[i].vx += dvx;
    ringBodies[i].vy += dvy;
    outSpawned.push(ringBodies[i]);
  }

  emitShatterVfx(state, target, energyRatio);
  return outSpawned.length;
}

function emitShatterVfx(state: SimulationState, target: CelestialBody, energyRatio: number) {
  const isHigh = state.quality === 'high';
  const shardCount = isHigh ? 64 : 22;
  for (let i = 0; i < shardCount; i++) {
    const ang = Math.random() * Math.PI * 2;
    const [r, g, b] = sampleSurfaceBiomeColor(target, ang - target.rotation);
    const spd = 75 + Math.random() * (isHigh ? 195 : 135);
    spawnParticle(state, {
      x: target.x + Math.cos(ang) * (target.radius * 0.52),
      y: target.y + Math.sin(ang) * (target.radius * 0.52),
      vx: target.vx + Math.cos(ang) * spd,
      vy: target.vy + Math.sin(ang) * spd,
      size: 2.0 + Math.random() * (isHigh ? 3.5 : 2.5),
      life: 0,
      maxLife: 2.5 + Math.random() * (isHigh ? 2.6 : 1.8),
      heat: 0.95,
      kind: 2,
      colorMode: Math.random() * 60,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 6.5,
      r,
      g,
      b,
      aspect: 0.4 + Math.random() * 0.6,
    });
  }

  const pStyle = getBiomePlumeStyle(target.type);
  spawnShockwave(state, {
    x: target.x,
    y: target.y,
    vx: target.vx,
    vy: target.vy,
    radius: target.radius * 0.4,
    maxRadius: Math.max(85, target.radius * (isHigh ? 3.6 : 2.6) * Math.min(1.6, 0.8 + energyRatio * 0.3)),
    life: 0,
    maxLife: isHigh ? 0.78 : 0.60,
    intensity: isHigh ? 0.65 : 0.46,
    r: pStyle.mode === 1 ? 0.55 : pStyle.mode === 3 ? 1.05 : 1.25,
    g: pStyle.mode === 1 ? 0.92 : pStyle.mode === 3 ? 0.35 : 0.72,
    b: pStyle.mode === 1 ? 1.30 : pStyle.mode === 3 ? 1.30 : 0.30,
    kind: pStyle.mode === 1 ? 1 : 0,
  });

  const plumeTotal = isHigh ? 18 : 7;
  for (let i = 0; i < plumeTotal; i++) {
    const ang = (i / plumeTotal) * Math.PI * 2 + Math.random() * 0.4;
    const spd = 24 + Math.random() * 66;
    spawnParticle(state, {
      x: target.x + Math.cos(ang) * (target.radius * 0.38),
      y: target.y + Math.sin(ang) * (target.radius * 0.38),
      vx: target.vx + Math.cos(ang) * spd,
      vy: target.vy + Math.sin(ang) * spd,
      size: Math.max(10, target.radius * 0.62),
      life: 0,
      maxLife: 1.5 + Math.random() * 1.3,
      heat: 1.25,
      kind: 1,
      colorMode: pStyle.mode,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 1.2,
      r: pStyle.rgb[0],
      g: pStyle.rgb[1],
      b: pStyle.rgb[2],
      aspect: 0.5 + Math.random() * 0.5,
    });
  }

  const sparkBurst = isHigh ? 44 : 14;
  for (let i = 0; i < sparkBurst; i++) {
    const ang = (i / sparkBurst) * Math.PI * 2 + Math.random() * 0.3;
    const spd = 70 + Math.random() * (isHigh ? 175 : 115);
    spawnParticle(state, {
      x: target.x,
      y: target.y,
      vx: target.vx + Math.cos(ang) * spd,
      vy: target.vy + Math.sin(ang) * spd,
      size: 2.2 + Math.random() * 2.4,
      life: 0,
      maxLife: 0.75 + Math.random() * 0.85,
      heat: 1.35,
      kind: 0,
      colorMode: pStyle.mode === 3 ? 3 : 0,
      rot: 0,
      vRot: 0,
      r: 1.0,
      g: 0.7,
      b: 0.3,
      aspect: isHigh ? 3.0 : 2.2,
    });
  }
}

function triggerSupernova(
  state: SimulationState,
  starA: CelestialBody,
  starB: CelestialBody,
  removed: Set<number>,
  spawned: CelestialBody[],
  onEvent?: (msg: string) => void
) {
  removed.add(starA.id);
  removed.add(starB.id);

  const totalM = starA.mass + starB.mass;
  const cx = (starA.x * starA.mass + starB.x * starB.mass) / totalM;
  const cy = (starA.y * starA.mass + starB.y * starB.mass) / totalM;
  const cvx = (starA.vx * starA.mass + starB.vx * starB.mass) / totalM;
  const cvy = (starA.vy * starA.mass + starB.vy * starB.mass) / totalM;

  // Radial supernova shock pushes all nearby worlds
  for (let k = 0; k < state.bodies.length; k++) {
    const nb = state.bodies[k];
    if (removed.has(nb.id)) continue;
    const rx = nb.x - cx;
    const ry = nb.y - cy;
    const rDist = Math.hypot(rx, ry);
    if (rDist > 1 && rDist < 680) {
      const falloff = 1 - rDist / 680;
      const push = (260 * falloff) / Math.max(1, Math.sqrt(nb.mass * 0.04));
      nb.vx += (rx / rDist) * push;
      nb.vy += (ry / rDist) * push;
      nb.heatTarget = Math.min(2.2, nb.heatTarget + 0.9 * falloff);
      nb.fracture = Math.min(1.0, nb.fracture + 0.35 * falloff);
    }
  }

  // Compact remnant (Neutron Star or Black Hole if extreme mass)
  const isBhRemnant = totalM > 650000 || starA.type === BodyType.NeutronStar || starB.type === BodyType.NeutronStar;
  const remType = isBhRemnant ? BodyType.BlackHole : BodyType.NeutronStar;
  const remMass = totalM * 0.35;
  const remnant = createBody({
    id: state.nextId++,
    type: remType,
    x: cx,
    y: cy,
    vx: cvx,
    vy: cvy,
    radius: Math.max(8, Math.min(34, radiusFromMass(remMass, remType))),
    massOverride: remMass,
    heat: 1.8,
  });
  remnant.fragCooldown = 0.35;
  spawned.push(remnant);

  const ejectaCount = state.quality === 'high' ? 8 : 5;
  const ejectaMass = (totalM * 0.12) / ejectaCount;
  const ringR = Math.max(starA.radius, starB.radius) + 18;
  for (let i = 0; i < ejectaCount; i++) {
    const ang = (i / ejectaCount) * Math.PI * 2 + Math.random() * 0.25;
    const t = i % 3 === 0 ? BodyType.Crystal : i % 2 === 0 ? BodyType.IronCore : BodyType.Molten;
    const rad = Math.max(4.5, Math.min(11, radiusFromMass(ejectaMass, t)));
    const spd = 165 + Math.random() * 90;
    const frag = createBody({
      id: state.nextId++,
      type: t,
      x: cx + Math.cos(ang) * ringR,
      y: cy + Math.sin(ang) * ringR,
      vx: cvx + Math.cos(ang) * spd,
      vy: cvy + Math.sin(ang) * spd,
      radius: rad,
      massOverride: ejectaMass,
      heat: 1.5,
      isDebris: true,
    });
    frag.fragCooldown = 0.35;
    spawned.push(frag);
  }

  spawnShockwave(state, {
    x: cx,
    y: cy,
    vx: cvx,
    vy: cvy,
    radius: 20,
    maxRadius: 560,
    life: 0,
    maxLife: 1.45,
    intensity: 1.35,
    r: 0.75,
    g: 1.18,
    b: 1.55,
    kind: 2,
  });

  const sparkN = state.quality === 'high' ? 90 : 35;
  for (let i = 0; i < sparkN; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 110 + Math.random() * 240;
    spawnParticle(state, {
      x: cx,
      y: cy,
      vx: cvx + Math.cos(ang) * spd,
      vy: cvy + Math.sin(ang) * spd,
      size: 2.5 + Math.random() * 3.0,
      life: 0,
      maxLife: 1.1 + Math.random() * 1.1,
      heat: 1.45,
      kind: 0,
      colorMode: 1,
      rot: 0,
      vRot: 0,
      r: 0.65,
      g: 0.92,
      b: 1.25,
      aspect: 3.4,
    });
  }

  onEvent?.(`SUPERNOVA! ${starA.name} & ${starB.name} collapsed into ${remnant.name}`);
}

function resolveSoftBodyContacts(
  state: SimulationState,
  h: number,
  onEvent?: (msg: string) => void
) {
  const bodies = state.bodies;
  const removed = removedIdBuf;
  const spawned = spawnedBodyBuf;
  const nextContacts = nextActiveContactsBuf;
  removed.clear();
  spawned.length = 0;
  nextContacts.clear();

  for (let i = 0; i < bodies.length; i++) {
    bodies[i].contactSquishAmp = 0;
  }

  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (removed.has(a.id)) continue;

    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (removed.has(b.id)) continue;

      if (a.fragCooldown > 0 && b.fragCooldown > 0) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;

      if (dist >= minDist) continue;

      const key = pairKey(a.id, b.id);
      const wasFreshHit = !state.activeContacts.has(key);
      nextContacts.add(key);

      const pA = getBodyPriority(a);
      const pB = getBodyPriority(b);
      const aPrimary = pA !== pB ? pA > pB : a.mass >= b.mass;

      const big = aPrimary ? a : b;
      const small = aPrimary ? b : a;

      const overlap = minDist - dist;
      let nx: number;
      let ny: number;
      if (dist > 1e-3) {
        nx = (small.x - big.x) / dist;
        ny = (small.y - big.y) / dist;
      } else {
        const rv = Math.hypot(big.vx - small.vx, big.vy - small.vy);
        nx = rv > 1e-3 ? (big.vx - small.vx) / rv : 1;
        ny = rv > 1e-3 ? (big.vy - small.vy) / rv : 0;
      }
      const tx = -ny;
      const ty = nx;

      const contactX = big.x + nx * Math.max(0, big.radius - overlap * 0.5);
      const contactY = big.y + ny * Math.max(0, big.radius - overlap * 0.5);

      const rvx = small.vx - big.vx;
      const rvy = small.vy - big.vy;
      const relSpeed = Math.hypot(rvx, rvy);
      const vn = rvx * nx + rvy * ny;
      const vt = rvx * tx + rvy * ty - (big.angularVelocity * big.radius + small.angularVelocity * small.radius);
      const vtTrans = rvx * tx + rvy * ty;

      const reducedMass = (big.mass * small.mass) / (big.mass + small.mass);
      const p = Math.min(2.0, overlap / Math.max(3.5, small.radius));
      const worldAngleBigToSmall = Math.atan2(ny, nx);
      const localAngleBig = wrapAngle(worldAngleBigToSmall - big.rotation);
      const localAngleSmall = wrapAngle(worldAngleBigToSmall + Math.PI - small.rotation);

      // ------------------------------------------------------------------
      // CASE 0A: Black Hole Event Horizon — spaghettification, accretion flare & consumption
      // ------------------------------------------------------------------
      if (big.type === BodyType.BlackHole) {
        if (small.type === BodyType.WhiteHole) {
          removed.add(big.id);
          removed.add(small.id);
          spawnShockwave(state, {
            x: (big.x + small.x) * 0.5,
            y: (big.y + small.y) * 0.5,
            vx: 0,
            vy: 0,
            radius: 12,
            maxRadius: 440,
            life: 0,
            maxLife: 1.15,
            intensity: 1.3,
            r: 1.25,
            g: 0.72,
            b: 1.45,
            kind: 1,
          });
          onEvent?.(`${big.name} & ${small.name} spacetime annihilation!`);
          continue;
        }
        if (small.type === BodyType.BlackHole) {
          big.vx = (big.vx * big.mass + small.vx * small.mass) / (big.mass + small.mass);
          big.vy = (big.vy * big.mass + small.vy * small.mass) / (big.mass + small.mass);
          big.mass += small.mass;
          big.radius = Math.min(96, radiusFromMass(big.mass, BodyType.BlackHole));
          removed.add(small.id);
          spawnShockwave(state, {
            x: big.x,
            y: big.y,
            vx: big.vx,
            vy: big.vy,
            radius: big.radius * 0.8,
            maxRadius: big.radius * 7.5,
            life: 0,
            maxLife: 1.1,
            intensity: 1.0,
            r: 1.35,
            g: 0.85,
            b: 0.45,
            kind: 1,
          });
          onEvent?.(`${big.name} merged with ${small.name}`);
          continue;
        }

        const pullDrag = Math.exp(-4.5 * p * h);
        small.vx = big.vx + (small.vx - big.vx) * pullDrag - nx * 48 * h;
        small.vy = big.vy + (small.vy - big.vy) * pullDrag - ny * 48 * h;
        small.heatTarget = Math.min(2.4, small.heatTarget + 2.6 * h);
        small.flatteningAmp = Math.min(0.24, small.flatteningAmp + 0.45 * h);
        small.flatteningAngle = worldAngleBigToSmall + Math.PI;

        const swallowFrac = Math.min(0.95, (2.4 + 5.2 * p) * h);
        const dm = Math.min(small.mass, small.mass * swallowFrac + 28 * h);
        small.mass -= dm;
        big.mass += dm * 0.92;
        small.radius = small.mass > 0 ? radiusFromMass(small.mass, small.type) : 0;
        big.radius = Math.min(96, radiusFromMass(big.mass, BodyType.BlackHole));

        if (wasFreshHit) {
          spawnImpactBlastVfx(state, contactX, contactY, big.vx, big.vy, nx, ny, tx, ty, big, small, relSpeed, 1.5);
          if (big.eventCooldown <= 0) {
            big.eventCooldown = 1.6;
            onEvent?.(`${small.name} torn into ${big.name}'s horizon`);
          }
        }
        if (small.radius <= 2.4 || small.mass <= 2.5 || dist < big.radius * 0.46) {
          removed.add(small.id);
        }
        continue;
      }

      // ------------------------------------------------------------------
      // CASE 0B: White Hole Anti-Gravity Repulsor Blast
      // ------------------------------------------------------------------
      if (big.type === BodyType.WhiteHole) {
        const blastSpeed = Math.max(95, relSpeed * 0.9 + 75);
        small.vx = big.vx + nx * blastSpeed;
        small.vy = big.vy + ny * blastSpeed;
        const sep = overlap + 4;
        small.x += nx * sep;
        small.y += ny * sep;
        small.shockAngle = localAngleSmall;
        small.shockProgress = 0.02;
        small.shockIntensity = 1.15;
        updateHotSpotDuringContact(small, localAngleSmall, 0.5, 0.78, true, h);
        if (wasFreshHit) {
          spawnImpactBlastVfx(state, contactX, contactY, big.vx, big.vy, nx, ny, tx, ty, big, small, relSpeed + 80, 1.4);
        }
        continue;
      }

      // ------------------------------------------------------------------
      // CASE 0C: Antimatter Annihilation Detonation on Impact
      // ------------------------------------------------------------------
      if (big.type === BodyType.Antimatter || small.type === BodyType.Antimatter) {
        const am = big.type === BodyType.Antimatter ? big : small;
        const other = am === big ? small : big;
        removed.add(am.id);
        if (other.type === BodyType.Antimatter || other.mass <= am.mass * 1.8) {
          removed.add(other.id);
        } else {
          const dirX = am === big ? nx : -nx;
          const dirY = am === big ? ny : -ny;
          const kick = (145 + relSpeed * 0.75) * Math.min(1.6, am.mass / Math.max(10, other.mass) + 0.4);
          other.vx += dirX * kick;
          other.vy += dirY * kick;
          const hitAng = am === big ? localAngleSmall : localAngleBig;
          other.shockAngle = hitAng;
          other.shockProgress = 0.02;
          other.shockIntensity = 1.45;
          other.antipodalArmed = true;
          other.fracture = Math.min(1.0, other.fracture + 0.65);
          updateHotSpotDuringContact(other, hitAng, 1.65, 1.0, true, h);
          applyImpactDentToCrust(other, am, dist, hitAng, 2.4, Math.max(0.04, h));
          stampCrater3D(other, hitAng, Math.min(0.68, (am.radius / other.radius) * 0.85), 0.42, 1.8);
        }

        for (let k = 0; k < bodies.length; k++) {
          const nb = bodies[k];
          if (nb.id === am.id || removed.has(nb.id)) continue;
          const rx = nb.x - am.x;
          const ry = nb.y - am.y;
          const rDist = Math.hypot(rx, ry);
          if (rDist > 1 && rDist < 420) {
            const falloff = 1 - rDist / 420;
            const push = (190 * falloff) / Math.max(1, Math.sqrt(nb.mass * 0.05));
            nb.vx += (rx / rDist) * push;
            nb.vy += (ry / rDist) * push;
          }
        }

        spawnRippedPixelShards(state, am, worldAngleBigToSmall, tx, ty, 24, relSpeed + 120, 1.3);
        spawnImpactBlastVfx(state, contactX, contactY, am.vx, am.vy, nx, ny, tx, ty, big, small, relSpeed + 130, 3.0);
        spawnShockwave(state, {
          x: am.x,
          y: am.y,
          vx: am.vx * 0.3,
          vy: am.vy * 0.3,
          radius: am.radius * 0.6,
          maxRadius: Math.max(220, am.radius * 8.0),
          life: 0,
          maxLife: 1.0,
          intensity: 1.45,
          r: 1.35,
          g: 0.38,
          b: 1.45,
          kind: 1,
        });
        onEvent?.(`${am.name} antimatter annihilation!`);
        continue;
      }

      // ------------------------------------------------------------------
      // CASE 1: Stellar Collisions (Supernova, Stellar Merger, Vaporization)
      // ------------------------------------------------------------------
      if (isStarLike(big.type)) {
        if (isStarLike(small.type)) {
          const isCompactTrigger =
            small.type === BodyType.WhiteDwarf ||
            small.type === BodyType.NeutronStar ||
            big.type === BodyType.WhiteDwarf ||
            big.type === BodyType.NeutronStar;
          if (isCompactTrigger || (relSpeed > 95 && small.mass > big.mass * 0.35)) {
            triggerSupernova(state, big, small, removed, spawned, onEvent);
            continue;
          }

          // Smooth stellar merger
          if (dist < big.radius * 0.85 || p > 0.35) {
            const totalM = big.mass + small.mass;
            big.vx = (big.vx * big.mass + small.vx * small.mass) / totalM;
            big.vy = (big.vy * big.mass + small.vy * small.mass) / totalM;
            big.mass = totalM;
            if (big.type === BodyType.Star && totalM > 820000) {
              big.type = BodyType.BlueGiant;
            }
            big.radius = Math.min(110, radiusFromMass(big.mass, big.type));
            removed.add(small.id);
            spawnImpactBlastVfx(state, contactX, contactY, big.vx, big.vy, nx, ny, tx, ty, big, small, relSpeed, 2.2);
            onEvent?.(`${small.name} merged into ${big.name}`);
            continue;
          }
        }

        const drag = Math.exp(-3.2 * p * h);
        const targetVx = big.vx + (small.vx - big.vx) * drag;
        const targetVy = big.vy + (small.vy - big.vy) * drag;
        const dvx = targetVx - small.vx;
        const dvy = targetVy - small.vy;
        small.vx = targetVx;
        small.vy = targetVy;
        big.vx -= dvx * (small.mass / big.mass);
        big.vy -= dvy * (small.mass / big.mass);

        small.heatTarget = Math.min(2.4, small.heatTarget + (1.8 + 2.8 * p) * h);
        updateHotSpotDuringContact(small, localAngleSmall, 2.0 * h, 1.1, wasFreshHit, h);
        updateHotSpotDuringContact(big, localAngleBig, 2.2 * h, 0.55, wasFreshHit, h);

        const ablateFrac = Math.min(0.95, (1.1 + 3.0 * p) * h);
        const dm = small.mass * ablateFrac;
        small.mass -= dm;
        big.mass += dm * 0.75;
        small.radius = radiusFromMass(small.mass, small.type);
        big.radius = Math.min(108, radiusFromMass(big.mass, big.type));

        if (wasFreshHit) {
          spawnImpactBlastVfx(state, contactX, contactY, big.vx, big.vy, nx, ny, tx, ty, big, small, relSpeed, 1.5);
          if (!small.isDebris && small.radius >= 7 && big.eventCooldown <= 0) {
            big.eventCooldown = 1.6;
            onEvent?.(`${small.name} plunging into ${big.name}`);
          }
        }

        if (small.radius <= 2.4 || small.mass <= 2.5 || dist < big.radius * 0.34) {
          removed.add(small.id);
        }
        continue;
      }

      // ------------------------------------------------------------------
      // CASE 2: Soft-Body Planetary & Craft Contact, Cratering & Shattering
      // ------------------------------------------------------------------
      const massRatio = small.mass / Math.max(1, big.mass);
      const radiusRatio = small.radius / Math.max(1, big.radius);
      const isKineticHit =
        big.type === BodyType.KineticImpactor || small.type === BodyType.KineticImpactor;
      const isFragileCraft =
        small.type === BodyType.Satellite ||
        small.type === BodyType.SpaceStation ||
        small.type === BodyType.RingColony;

      const cosImpact = Math.max(0.22, Math.abs(vn) / Math.max(1, relSpeed));
      const impactIntensity = Math.min(
        3.6,
        (relSpeed / 82) * (0.55 + p) * (isKineticHit ? 1.85 : 1.0)
      );

      // Specific impact energy vs gravitational/structural binding threshold
      const impactEnergy = 0.5 * reducedMass * relSpeed * relSpeed * cosImpact * (isKineticHit ? 2.4 : 1.0);
      const bindSmall =
        1650 *
        getStiffnessFactor(small.type) *
        small.mass *
        (0.35 + 0.65 * (1 - small.fracture));
      const bindBig =
        1850 *
        getStiffnessFactor(big.type) *
        big.mass *
        (0.35 + 0.65 * (1 - big.fracture));

      // Check fragile human craft breakup on impact
      if (isFragileCraft && (relSpeed > 32 || p > 0.28)) {
        removed.add(small.id);
        const crRadius = Math.max(0.10, Math.min(0.45, radiusRatio * 0.9));
        stampCrater3D(big, localAngleBig, crRadius, 0.22, 0.85);
        applyImpactDentToCrust(big, small, dist, localAngleBig, impactIntensity, Math.max(0.03, h));
        updateHotSpotDuringContact(big, localAngleBig, 0.45, 0.32, true, Math.max(0.03, h));
        spawnRippedPixelShards(state, small, worldAngleBigToSmall + Math.PI, -tx, -ty, 14, relSpeed + 30, 0.9);
        spawnImpactBlastVfx(state, contactX, contactY, big.vx, big.vy, nx, ny, tx, ty, big, small, relSpeed, Math.max(1.0, impactIntensity));
        onEvent?.(`${small.name} broke up impacting ${big.name}`);
        continue;
      }

      // Check Kinetic Impactor piercing detonation
      if (small.type === BodyType.KineticImpactor && relSpeed > 45 && p > 0.14) {
        removed.add(small.id);
        const crRadius = Math.max(0.18, Math.min(0.62, radiusRatio * 1.45 + 0.12));
        stampCrater3D(big, localAngleBig, crRadius, 0.46, 1.75);
        applyImpactDentToCrust(big, small, dist, localAngleBig, impactIntensity * 1.5, Math.max(0.04, h));
        big.shockAngle = localAngleBig;
        big.shockProgress = 0.02;
        big.shockIntensity = Math.min(1.5, 0.75 + impactIntensity * 0.45);
        big.antipodalArmed = true;
        big.fracture = Math.min(1.0, big.fracture + 0.48 * Math.min(1.2, massRatio * 3.5 + 0.25));
        big.vx -= nx * (small.mass / big.mass) * (-vn) * 1.35;
        big.vy -= ny * (small.mass / big.mass) * (-vn) * 1.35;
        updateHotSpotDuringContact(big, localAngleBig, 1.35, Math.min(0.85, 0.28 + radiusRatio), true, Math.max(0.04, h));
        spawnRippedPixelShards(state, big, worldAngleBigToSmall, tx, ty, 20, relSpeed + 50, 1.1);
        spawnImpactBlastVfx(state, contactX, contactY, big.vx, big.vy, nx, ny, tx, ty, big, small, relSpeed + 40, impactIntensity * 1.35);

        if (big.fracture >= 0.96 || impactEnergy > bindBig) {
          removed.add(big.id);
          shatterBodyIntoFragments(state, big, spawned, -nx, -ny, impactEnergy / Math.max(1, bindBig), bodies.length);
          onEvent?.(`${small.name} shattered ${big.name}!`);
        } else {
          onEvent?.(`${small.name} struck ${big.name}`);
        }
        continue;
      }

      // Check Catastrophic Disruption of big or small on hypervelocity impact
      const maxBodies = getMaxBodies(state.quality);
      const canSpawnMore = bodies.length + spawned.length < maxBodies - 4;
      const smallGas = isGasGiant(small.type);
      const bigGas = isGasGiant(big.type);

      if (
        !small.isDebris &&
        !smallGas &&
        !isNoCrustBody(small.type) &&
        small.radius >= 8 &&
        canSpawnMore &&
        (impactEnergy > bindSmall || (small.fracture >= 0.97 && relSpeed > 65)) &&
        p > 0.14
      ) {
        // Small world shatters into core + crust slabs while imparting momentum & crater to big!
        removed.add(small.id);
        const totalM = big.mass + small.mass;
        const shareToBig = Math.min(0.45, 0.18 + cosImpact * 0.25);
        big.vx += (small.vx - big.vx) * (small.mass / totalM) * shareToBig;
        big.vy += (small.vy - big.vy) * (small.mass / totalM) * shareToBig;
        stampCrater3D(big, localAngleBig, Math.min(0.65, radiusRatio * 1.15), 0.36, 1.35);
        applyImpactDentToCrust(big, small, dist, localAngleBig, impactIntensity, Math.max(0.03, h));
        big.fracture = Math.min(1.0, big.fracture + 0.35 * Math.min(1.0, massRatio * 2.2));
        big.shockAngle = localAngleBig;
        big.shockProgress = 0.02;
        big.shockIntensity = Math.min(1.4, 0.5 + impactIntensity * 0.35);
        big.antipodalArmed = impactIntensity > 1.25;
        updateHotSpotDuringContact(big, localAngleBig, 0.95, Math.min(0.9, 0.25 + radiusRatio * 0.5), true, Math.max(0.03, h));
        mixBiomeOnContact(big, small.type, localAngleBig, Math.min(0.35, massRatio * 0.8), Math.min(2.2, 0.6 + radiusRatio));

        shatterBodyIntoFragments(state, small, spawned, nx, ny, impactEnergy / Math.max(1, bindSmall), bodies.length);
        onEvent?.(`${small.name} shattered against ${big.name}!`);

        // If big ALSO exceeded disruption threshold, shatter big too!
        if (
          !big.isDebris &&
          !bigGas &&
          !isNoCrustBody(big.type) &&
          canSpawnMore &&
          (impactEnergy > bindBig || (big.fracture >= 0.97 && massRatio > 0.22 && relSpeed > 85))
        ) {
          removed.add(big.id);
          shatterBodyIntoFragments(state, big, spawned, -nx, -ny, impactEnergy / Math.max(1, bindBig), bodies.length);
          onEvent?.(`Catastrophic double-shatter: ${big.name} & ${small.name}!`);
        }
        continue;
      }

      // Small debris fragment pulverizes cleanly on hypervelocity hit instead of endless micro-bouncing
      if (small.isDebris && small.radius < 7.5 && (impactEnergy > bindSmall * 0.75 || relSpeed > 135)) {
        removed.add(small.id);
        big.vx += (small.vx - big.vx) * (small.mass / (big.mass + small.mass));
        big.vy += (small.vy - big.vy) * (small.mass / (big.mass + small.mass));
        stampCrater3D(big, localAngleBig, Math.max(0.09, radiusRatio * 1.15), 0.18, 0.85);
        applyImpactDentToCrust(big, small, dist, localAngleBig, impactIntensity, Math.max(0.03, h));
        updateHotSpotDuringContact(big, localAngleBig, 0.42, Math.max(0.14, radiusRatio * 0.6), true, Math.max(0.03, h));
        spawnRippedPixelShards(state, small, worldAngleBigToSmall + Math.PI, -tx, -ty, 10, relSpeed, 0.9);
        spawnImpactBlastVfx(state, contactX, contactY, big.vx, big.vy, nx, ny, tx, ty, big, small, relSpeed, impactIntensity * 0.85);
        continue;
      }

      // ------------------------------------------------------------------
      // Continuous Viscoelastic Contact + Mantle Barrier + Coalescence
      // ------------------------------------------------------------------
      const pairStiffness = 42 * Math.min(getStiffnessFactor(big.type), getStiffnessFactor(small.type));
      const hostSurfGrav = (GRAVITY_G * big.mass) / (minDist * minDist + SOFTENING_SQ);
      const minSupportForce = hostSurfGrav * small.mass * 1.45;
      const crustYield = massRatio < 0.25 ? 0.78 : 0.98;
      const fCrustSpring = Math.max(
        minSupportForce * Math.min(1.5, p * 1.1),
        pairStiffness *
          crustYield *
          reducedMass *
          Math.pow(p, 1.2) *
          Math.min(big.radius, small.radius)
      );

      // Core barrier prevents unrealistic tunneling through solid worlds; Gas giants allow deep atmospheric plunge
      const coreFactor = bigGas || smallGas ? 0.54 : 0.80;
      const coreDist = minDist * coreFactor;
      const lowSpeedCoalesce =
        (massRatio < 0.35 && vn > -34 && vn < 22 && Math.abs(vtTrans) < 58 && p > 0.22) ||
        (massRatio >= 0.35 && vn > -20 && vn < 14 && Math.abs(vtTrans) < 42 && p > 0.28);

      let fCore = 0;
      if (dist < coreDist && !lowSpeedCoalesce) {
        const corePen = (coreDist - dist) / Math.max(3, Math.min(big.radius, small.radius));
        fCore =
          Math.max(minSupportForce * 2.0, 240 * reducedMass * Math.min(big.radius, small.radius)) *
          Math.pow(corePen, 1.25);

        // Positional anti-tunneling keeps colliding spheres physically separated
        const totalM = big.mass + small.mass;
        const sep = (coreDist - dist) * 0.62;
        small.x += nx * sep * (big.mass / totalM);
        small.y += ny * sep * (big.mass / totalM);
        big.x -= nx * sep * (small.mass / totalM);
        big.y -= ny * sep * (small.mass / totalM);
      }

      const dampBase = bigGas || smallGas ? 12.5 : 8.5;
      const coreDampBoost = dist < coreDist ? 2.2 : 1.0;
      const fDamp =
        vn < 0
          ? dampBase * coreDampBoost * reducedMass * (-vn) * Math.min(1.0, p * 4.2 + 0.14)
          : 1.3 * reducedMass * (-vn) * Math.min(1.0, p * 2.0);

      const fNormal = Math.max(0, fCrustSpring + fCore + fDamp);

      const muFriction = lowSpeedCoalesce ? 0.18 : 0.44;
      const maxFriction = fNormal * muFriction;
      const fTang = Math.max(
        -maxFriction,
        Math.min(maxFriction, -vt * reducedMass * 3.6)
      );

      const fx = fNormal * nx + fTang * tx;
      const fy = fNormal * ny + fTang * ty;

      small.vx += (fx / small.mass) * h;
      small.vy += (fy / small.mass) * h;
      big.vx -= (fx / big.mass) * h;
      big.vy -= (fy / big.mass) * h;

      const torqueBig = -fTang * big.radius;
      const torqueSmall = -fTang * small.radius;
      const inertiaBig = 0.5 * big.mass * big.radius * big.radius + 1;
      const inertiaSmall = 0.5 * small.mass * small.radius * small.radius + 1;
      big.angularVelocity = Math.max(-5.0, Math.min(5.0, big.angularVelocity + (torqueBig / inertiaBig) * h));
      small.angularVelocity = Math.max(-5.5, Math.min(5.5, small.angularVelocity + (torqueSmall / inertiaSmall) * h));

      const plasticPower =
        Math.max(0, fDamp * Math.max(0, -vn)) + Math.abs(fTang * vt) * 0.72;

      // Apply 96-bin viscoelastic silhouette dent AND 3D spherical crater relief
      const carvedBig = applyImpactDentToCrust(big, small, dist, localAngleBig, impactIntensity, h);
      const carvedSmall = applyImpactDentToCrust(small, big, dist, localAngleSmall, impactIntensity, h);

      if (wasFreshHit && relSpeed > 22) {
        const crBigR = Math.max(0.09, Math.min(0.68, radiusRatio * 0.95 + 0.06));
        const crSmallR = Math.max(0.14, Math.min(0.72, 0.35 + impactIntensity * 0.12));
        stampCrater3D(big, localAngleBig, crBigR, Math.min(0.50, 0.14 + impactIntensity * 0.14 * Math.min(1, massRatio * 2.5 + 0.25)), impactIntensity * 0.75);
        stampCrater3D(small, localAngleSmall, crSmallR, Math.min(0.52, 0.18 + impactIntensity * 0.16), impactIntensity * 0.95);
      }

      if (carvedBig > 0.002 && big.mass > 18 && dist > big.radius * 0.78) {
        const excavCap = Math.min(small.mass * 0.35, big.mass * 0.012);
        const excavMass = Math.min(excavCap, big.mass * carvedBig * 0.08);
        big.mass -= excavMass;
        big.radius = radiusFromMass(big.mass, big.type);
        big.emitAccum += carvedBig * 110 + (wasFreshHit ? 2.5 : 0);
        if (big.emitAccum >= 1.0) {
          const burst = Math.min(8, Math.floor(big.emitAccum));
          big.emitAccum -= burst;
          spawnRippedPixelShards(state, big, worldAngleBigToSmall, tx, ty, burst, relSpeed, impactIntensity * 0.32);
        }
      }
      if (carvedSmall > 0.002 && small.mass > 4) {
        const excavMass = Math.min(small.mass * 0.04, small.mass * carvedSmall * 0.14);
        small.mass -= excavMass;
        small.radius = radiusFromMass(small.mass, small.type);
        small.emitAccum += carvedSmall * 110 + (wasFreshHit ? 2.5 : 0);
        if (small.emitAccum >= 1.0) {
          const burst = Math.min(5, Math.floor(small.emitAccum));
          small.emitAccum -= burst;
          spawnRippedPixelShards(state, small, worldAngleBigToSmall + Math.PI, -tx, -ty, burst, relSpeed, impactIntensity * 0.35);
        }
      }

      big.contactSquishAmp = Math.max(
        big.contactSquishAmp,
        Math.min(0.15, p * 0.30 * Math.min(1.0, massRatio * 2.4))
      );
      big.contactSquishAngle = worldAngleBigToSmall;

      small.contactSquishAmp = Math.max(small.contactSquishAmp, Math.min(0.18, p * 0.35));
      small.contactSquishAngle = worldAngleBigToSmall + Math.PI;

      if (vn < -4) {
        const ringDrive = Math.min(2.2, (-vn / 95) * (0.45 + p) * 20 * h);
        big.velAmp2 += ringDrive * Math.min(1.0, massRatio * 2.8);
        big.phase2 = localAngleBig;
        big.velAmp3 += ringDrive * 0.7 * Math.min(1.0, massRatio * 2.8);
        big.phase3 = localAngleBig;

        small.velAmp2 += ringDrive;
        small.phase2 = localAngleSmall;
        small.velAmp3 += ringDrive * 0.75;
        small.phase3 = localAngleSmall;
      }

      const bulkHeatBig = (plasticPower / Math.max(160, big.mass * 1450)) * h;
      const bulkHeatSmall = (plasticPower / Math.max(120, small.mass * 920)) * h;
      big.heatTarget = Math.min(1.75, big.heatTarget + Math.min(0.18 * h, bulkHeatBig));
      small.heatTarget = Math.min(2.0, small.heatTarget + Math.min(0.38 * h, bulkHeatSmall));

      big.fracture = Math.min(
        1.0,
        big.fracture + (p * 0.55 + impactIntensity * 0.26) * Math.min(1.0, massRatio * 2.8) * h
      );
      small.fracture = Math.min(1.0, small.fracture + (p * 0.75 + impactIntensity * 0.40) * h);

      mixBiomeOnContact(
        big,
        small.type,
        localAngleBig,
        Math.min(0.35, (0.45 + p) * Math.min(0.85, massRatio * 1.4) * 1.5 * h),
        Math.min(2.4, 0.55 + radiusRatio * 1.35)
      );
      mixBiomeOnContact(small, big.type, localAngleSmall, Math.min(0.42, (0.45 + p) * 1.8 * h), 1.15);

      const spotHeatBig =
        (plasticPower / Math.max(60, big.mass * 195)) * h +
        (wasFreshHit ? Math.min(0.85, (0.28 + impactIntensity * 0.58) * Math.min(1.0, massRatio * 2.4)) : 0);
      const spotHeatSmall =
        (plasticPower / Math.max(50, small.mass * 145)) * h +
        (wasFreshHit ? Math.min(1.15, 0.38 + impactIntensity * 0.65) : 0);

      const spotWidthBig = Math.min(1.05, Math.max(0.11, 0.08 + radiusRatio * 0.44 + impactIntensity * 0.16));
      const spotWidthSmall = Math.min(
        1.12,
        Math.max(0.18, 0.14 + Math.min(0.45, 0.24 / Math.max(0.25, radiusRatio)) + impactIntensity * 0.22)
      );

      updateHotSpotDuringContact(big, localAngleBig, spotHeatBig, spotWidthBig, wasFreshHit, h);
      updateHotSpotDuringContact(small, localAngleSmall, spotHeatSmall, spotWidthSmall, wasFreshHit, h);

      if (wasFreshHit && relSpeed > 22) {
        big.shockAngle = localAngleBig;
        big.shockProgress = 0.02;
        big.shockIntensity = Math.min(1.4, 0.35 + impactIntensity * 0.55 * Math.min(1.0, massRatio * 3.0));
        big.antipodalArmed = impactIntensity > 1.35 && massRatio > 0.15;

        small.shockAngle = localAngleSmall;
        small.shockProgress = 0.02;
        small.shockIntensity = Math.min(1.4, 0.45 + impactIntensity * 0.65);

        const comVx = (big.vx * big.mass + small.vx * small.mass) / (big.mass + small.mass);
        const comVy = (big.vy * big.mass + small.vy * small.mass) / (big.mass + small.mass);
        spawnImpactBlastVfx(state, contactX, contactY, comVx, comVy, nx, ny, tx, ty, big, small, relSpeed, impactIntensity);

        if (!small.isDebris && small.radius >= 8 && big.eventCooldown <= 0) {
          big.eventCooldown = 2.0;
          onEvent?.(
            massRatio > 0.35 ? `${big.name} & ${small.name} colliding` : `${small.name} impacting ${big.name}`
          );
        }
      }

      // Grazing mantle stripping (momentum-conserving, spawns strictly outside donor radius)
      const isHighQ = state.quality === 'high';
      const canSpall =
        bodies.length + spawned.length < maxBodies - 4 &&
        !small.isDebris &&
        cosImpact < 0.70 &&
        relSpeed > (isHighQ ? 68 : 88) &&
        p > (isHighQ ? 0.14 : 0.22);

      if (canSpall) {
        small.spallAccum += (relSpeed / (isHighQ ? 80 : 98)) * p * (isHighQ ? 8.5 : 6.5) * h;
        if (small.spallAccum >= 1.0) {
          small.spallAccum -= 1.0;
          const donor = massRatio > 0.42 && Math.random() < 0.45 && big.mass > 80 ? big : small;
          if (donor.mass > 48 && donor.radius > 10 && !isGasGiant(donor.type)) {
            const sliceRatio = Math.min(0.08, 0.04 + impactIntensity * 0.018);
            const fragMass = Math.min(donor.mass * sliceRatio, Math.max(6.0, donor.mass * 0.05));
            const fragType =
              donor.heat > 0.55 && Math.random() < 0.45
                ? BodyType.Molten
                : donor.mixAmount > 0.25 && Math.random() < 0.35
                  ? donor.mixType
                  : donor.type;
            const fragRadius = Math.max(3.6, Math.min(11.0, radiusFromMass(fragMass, fragType)));

            donor.mass -= fragMass;
            donor.radius = radiusFromMass(donor.mass, donor.type);

            const tangentSign = vtTrans >= 0 ? 1 : -1;
            const ejectAngle =
              Math.atan2(ty * tangentSign, tx * tangentSign) + (Math.random() - 0.5) * 0.65;
            // Place cleanly outside BOTH donor and other body
            const ejectDist = donor.radius + fragRadius + 4.5;
            const ejectSpd = 65 + relSpeed * 0.45 + Math.random() * 45;
            const ejectVx = donor.vx + Math.cos(ejectAngle) * ejectSpd;
            const ejectVy = donor.vy + Math.sin(ejectAngle) * ejectSpd;

            // Momentum recoil on donor
            donor.vx -= (fragMass / donor.mass) * Math.cos(ejectAngle) * ejectSpd;
            donor.vy -= (fragMass / donor.mass) * Math.sin(ejectAngle) * ejectSpd;

            const chunk = createBody({
              id: state.nextId++,
              type: fragType,
              x: donor.x + Math.cos(ejectAngle) * ejectDist,
              y: donor.y + Math.sin(ejectAngle) * ejectDist,
              vx: ejectVx,
              vy: ejectVy,
              radius: fragRadius,
              massOverride: fragMass,
              heat: Math.min(1.2, donor.heat + 0.45 + Math.random() * 0.35),
              angularVelocity: (Math.random() - 0.5) * 6.5,
              isDebris: true,
            });
            chunk.fragCooldown = 0.22;
            seedRippedChunkShape(chunk, 1.0);
            spawned.push(chunk);
          }
        }
      }

      // Smooth Coalescence & Gas Giant Atmospheric Plunge Absorption
      const gasSwallow = bigGas && massRatio < 0.25 && p > 0.32;
      if (lowSpeedCoalesce || gasSwallow) {
        const pull = gasSwallow ? 6.5 : 4.2;
        small.x -= nx * overlap * pull * h * 0.5;
        small.y -= ny * overlap * pull * h * 0.5;

        const transferRate = gasSwallow ? 5.2 * (0.4 + p) : massRatio < 0.35 ? 4.4 * (0.45 + p) : 2.1 * (0.35 + p);
        const dm = Math.min(small.mass, small.mass * transferRate * h + 24 * h);
        const totalM = big.mass + dm;
        big.vx = (big.vx * big.mass + small.vx * dm) / totalM;
        big.vy = (big.vy * big.mass + small.vy * dm) / totalM;
        big.mass = totalM;
        small.mass = Math.max(0, small.mass - dm);

        big.radius = Math.min(104, radiusFromMass(big.mass, big.type));
        small.radius = small.mass > 0 ? radiusFromMass(small.mass, small.type) : 0;

        big.velAmp2 += 0.85 * h;
        big.phase2 = localAngleBig;
        mixBiomeOnContact(
          big,
          small.type,
          localAngleBig,
          Math.min(0.45, (dm / Math.max(1, big.mass)) * 2.8),
          Math.min(2.8, 0.8 + radiusRatio * 1.5)
        );

        if (small.radius <= 2.1 || small.mass <= 1.2 || dist < big.radius * 0.48) {
          if (small.mass > 0) {
            const remTotal = big.mass + small.mass;
            big.vx = (big.vx * big.mass + small.vx * small.mass) / remTotal;
            big.vy = (big.vy * big.mass + small.vy * small.mass) / remTotal;
            big.mass = remTotal;
            big.radius = Math.min(104, radiusFromMass(big.mass, big.type));
          }
          removed.add(small.id);
          big.shockAngle = localAngleBig;
          big.shockProgress = 0.02;
          big.shockIntensity = Math.min(1.4, 0.55 + radiusRatio * 0.8);
          if (!small.isDebris && big.eventCooldown <= 0) {
            big.eventCooldown = 1.5;
            onEvent?.(`${small.name} absorbed into ${big.name}`);
          }
        }
      }
    }
  }

  // Update active contacts set cleanly
  state.activeContacts.clear();
  nextContacts.forEach((k) => state.activeContacts.add(k));

  if (removed.size > 0 || spawned.length > 0) {
    let write = 0;
    for (let i = 0; i < state.bodies.length; i++) {
      if (!removed.has(state.bodies[i].id)) {
        state.bodies[write++] = state.bodies[i];
      }
    }
    state.bodies.length = write;
    for (let i = 0; i < spawned.length; i++) {
      state.bodies.push(spawned[i]);
    }
  }
}

export function stepSimulation(
  state: SimulationState,
  dt: number,
  recordTrails: boolean,
  onEvent?: (msg: string) => void
) {
  if (dt <= 0) return;

  const slices = Math.min(8, Math.max(1, Math.ceil(dt / 0.045)));
  const sliceDt = dt / slices;
  for (let i = 0; i < slices; i++) {
    const isLast = i === slices - 1;
    stepSimulationSlice(state, sliceDt, recordTrails && isLast, isLast, onEvent);
  }
}

function stepSimulationSlice(
  state: SimulationState,
  dt: number,
  recordTrails: boolean,
  updateHabitability: boolean,
  onEvent?: (msg: string) => void
) {
  const substeps = dt > 0.025 ? 4 : 3;
  const h = dt / substeps;

  for (let s = 0; s < substeps; s++) {
    computeAccelerationsAndTides(state.bodies);
    for (let i = 0; i < state.bodies.length; i++) {
      const b = state.bodies[i];
      b.vx += b.ax * 0.5 * h;
      b.vy += b.ay * 0.5 * h;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.rotation = (b.rotation + b.angularVelocity * h) % (Math.PI * 2);
      if (b.fragCooldown > 0) b.fragCooldown = Math.max(0, b.fragCooldown - h);
    }

    computeAccelerationsAndTides(state.bodies);
    for (let i = 0; i < state.bodies.length; i++) {
      const b = state.bodies[i];
      b.vx += b.ax * 0.5 * h;
      b.vy += b.ay * 0.5 * h;
    }

    resolveSoftBodyContacts(state, h, onEvent);
  }

  rocheSpawnedBuf.length = 0;
  const rocheSpawned = rocheSpawnedBuf;
  for (const b of state.bodies) {
    if (b.eventCooldown > 0) {
      b.eventCooldown = Math.max(0, b.eventCooldown - dt);
    }

    if (b.shockProgress > 0) {
      b.shockProgress += dt * 1.35;
      if (b.antipodalArmed && b.shockProgress >= 0.96) {
        b.antipodalArmed = false;
        const antiLocal = wrapAngle(b.shockAngle + Math.PI);
        const antiWorld = antiLocal + b.rotation;
        const nxA = Math.cos(antiWorld);
        const nyA = Math.sin(antiWorld);
        stampCrater3D(b, antiLocal, 0.16, 0.16, 0.72);
        updateHotSpotDuringContact(b, antiLocal, 0.42, 0.24, false, dt);
        spawnRippedPixelShards(state, b, antiWorld, -nyA, nxA, 7, 55, 0.8);
      }
      if (b.shockProgress > 1.5) {
        b.shockProgress = 0;
        b.shockIntensity = 0;
        b.antipodalArmed = false;
      }
    }

    // Age & cool 3D craters
    for (let c = 0; c < b.craters.length; c++) {
      b.craters[c].age += dt;
      b.craters[c].heat *= Math.exp(-0.14 * dt);
    }

    if (!isNoCrustBody(b.type)) {
      const stiffness = isGasGiant(b.type) || b.type === BodyType.Molten ? 18.0 : 34.0;
      const damping = isGasGiant(b.type) ? 1.35 : 2.0;

      const acc2 = -stiffness * b.amp2 - damping * b.velAmp2;
      b.velAmp2 += acc2 * dt;
      b.amp2 = Math.max(-0.24, Math.min(0.24, b.amp2 + b.velAmp2 * dt));

      const acc3 = -(stiffness * 1.45) * b.amp3 - damping * 1.2 * b.velAmp3;
      b.velAmp3 += acc3 * dt;
      b.amp3 = Math.max(-0.15, Math.min(0.15, b.amp3 + b.velAmp3 * dt));

      if (b.hotSpotWave > 0) {
        b.hotSpotWave += dt * 0.85;
        if (b.hotSpotWave > 1.35) b.hotSpotWave = 0;
      }

      if (b.hotSpotTargetIntensity > 0.001 || b.hotSpotIntensity > 0.001) {
        const rampRate = b.hotSpotTargetIntensity > b.hotSpotIntensity ? 2.6 : 1.4;
        b.hotSpotIntensity += (b.hotSpotTargetIntensity - b.hotSpotIntensity) * Math.min(1, rampRate * dt);
        b.hotSpotWidth += (b.hotSpotTargetWidth - b.hotSpotWidth) * Math.min(1, 1.85 * dt);
        b.hotSpotTargetIntensity *= Math.exp(-0.18 * dt);
        if (b.hotSpotTargetIntensity < 0.002 && b.hotSpotIntensity < 0.002) {
          b.hotSpotTargetIntensity = 0;
          b.hotSpotIntensity = 0;
        }
      }

      stepBodyCrust(b, dt);

      const ambientHeat = 0.0;
      b.heat += (b.heatTarget - b.heat) * Math.min(1, 1.35 * dt);
      if (b.heatTarget > ambientHeat) {
        const coolRate = 0.055 * (1 + b.heatTarget * 0.35);
        b.heatTarget = Math.max(ambientHeat, b.heatTarget - (b.heatTarget - ambientHeat) * coolRate * dt);
      }

      if (
        b.flatteningAmp > 0.135 &&
        !b.isDebris &&
        b.radius > 8 &&
        state.bodies.length + rocheSpawned.length < getMaxBodies(state.quality) - 4
      ) {
        b.rocheAccum += (b.flatteningAmp - 0.12) * 18.0 * dt;
        b.fracture = Math.min(1.0, b.fracture + 0.25 * dt);
        if (b.rocheAccum >= 1.0) {
          b.rocheAccum -= 1.0;
          const fragMass = Math.min(b.mass * 0.055, Math.max(5, b.mass * 0.035));
          const fragType = b.type === BodyType.Ice ? BodyType.Ice : BodyType.Rocky;
          const fragRadius = Math.max(3.4, Math.min(8.5, radiusFromMass(fragMass, fragType)));
          b.mass -= fragMass;
          b.radius = radiusFromMass(b.mass, b.type);

          const tipSide = Math.random() > 0.5 ? 1 : -1;
          const tipAngle = b.flatteningAngle + (tipSide > 0 ? 0 : Math.PI);
          const distOut = b.radius + fragRadius + 4.5;
          const chunk = createBody({
            id: state.nextId++,
            type: fragType,
            x: b.x + Math.cos(tipAngle) * distOut,
            y: b.y + Math.sin(tipAngle) * distOut,
            vx: b.vx + Math.cos(tipAngle) * 18,
            vy: b.vy + Math.sin(tipAngle) * 18,
            radius: fragRadius,
            massOverride: fragMass,
            heat: b.heat + 0.35,
            isDebris: true,
          });
          chunk.fragCooldown = 0.22;
          seedRippedChunkShape(chunk, 0.9);
          rocheSpawned.push(chunk);
          if (b.eventCooldown <= 0) {
            b.eventCooldown = 2.6;
            onEvent?.(`${b.name} torn by Roche tidal forces`);
          }
        }
      }
    } else {
      if (b.hotSpotTargetIntensity > 0.001 || b.hotSpotIntensity > 0.001) {
        b.hotSpotIntensity += (b.hotSpotTargetIntensity - b.hotSpotIntensity) * Math.min(1, 3.0 * dt);
        b.hotSpotTargetIntensity *= Math.exp(-0.55 * dt);
      }
    }

    if (updateHabitability) {
      const hab = computeBodyHabitability(b, state.bodies);
      b.lifeScore += (hab.pct / 100 - b.lifeScore) * 0.18;
    }

    if (recordTrails) {
      const last = b.trail[b.trail.length - 1];
      const movedFar = !last || (b.x - last.x) * (b.x - last.x) + (b.y - last.y) * (b.y - last.y) > 30.25;
      if (movedFar) {
        b.trail.push({ x: b.x, y: b.y });
        const maxPts = b.isDebris ? (state.quality === 'high' ? 20 : 12) : getTrailMaxPoints(state.quality);
        if (b.trail.length > maxPts) {
          b.trail.shift();
        }
      }
    }
  }
  if (rocheSpawned.length > 0) {
    state.bodies.push(...rocheSpawned);
  }

  heavyBodiesBuf.length = 0;
  for (let i = 0; i < state.bodies.length; i++) {
    const b = state.bodies[i];
    if (heavyBodiesBuf.length < 3) {
      heavyBodiesBuf.push(b);
      heavyBodiesBuf.sort((u, v) => v.mass - u.mass);
    } else if (b.mass > heavyBodiesBuf[2].mass) {
      heavyBodiesBuf[2] = b;
      heavyBodiesBuf.sort((u, v) => v.mass - u.mass);
    }
  }

  let partWrite = 0;
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) continue;

    if (p.kind === 2) {
      p.rot += p.vRot * dt;
      let absorbed = false;
      for (let g = 0; g < heavyBodiesBuf.length; g++) {
        const gb = heavyBodiesBuf[g];
        const dx = gb.x - p.x;
        const dy = gb.y - p.y;
        const dSq = dx * dx + dy * dy + SOFTENING_SQ;
        const d = Math.sqrt(dSq);
        if (d < gb.radius * 0.96 && p.life > 0.14) {
          absorbed = true;
          break;
        }
        const f = (GRAVITY_G * gb.mass) / (dSq * d);
        p.vx += dx * f * dt;
        p.vy += dy * f * dt;
      }
      if (absorbed) continue;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.heat = Math.max(0.05, p.heat - 0.35 * dt);
    state.particles[partWrite++] = p;
  }
  state.particles.length = partWrite;

  let swWrite = 0;
  for (let i = 0; i < state.shockwaves.length; i++) {
    const sw = state.shockwaves[i];
    sw.life += dt;
    if (sw.life >= sw.maxLife) continue;
    const t = sw.life / sw.maxLife;
    const ease = 1 - (1 - t) * (1 - t);
    sw.radius = sw.maxRadius * (0.12 + 0.88 * ease);
    sw.x += sw.vx * dt;
    sw.y += sw.vy * dt;
    state.shockwaves[swWrite++] = sw;
  }
  state.shockwaves.length = swWrite;

  state.simTime += dt;
  state.starPos = findPrimaryStarPos(state.bodies);
}

export function detonateBody(state: SimulationState, bodyId: number): string | null {
  const idx = state.bodies.findIndex((b) => b.id === bodyId);
  if (idx === -1) return null;
  const target = state.bodies[idx];
  state.bodies.splice(idx, 1);

  const spawned: CelestialBody[] = [];
  const count = shatterBodyIntoFragments(state, target, spawned, 0, 0, 1.2, state.bodies.length);
  for (let i = 0; i < spawned.length; i++) {
    state.bodies.push(spawned[i]);
  }
  return `Shattered ${target.name} into ${count} fragments`;
}

export function computeCircularOrbit(
  bodies: CelestialBody[],
  x: number,
  y: number
): {
  vx: number;
  vy: number;
  target: CelestialBody;
  orbitRadius: number;
} | null {
  let best: CelestialBody | null = null;
  let bestScore = -1;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.type === BodyType.WhiteHole) continue;
    const d = Math.max(b.radius + 8, Math.hypot(x - b.x, y - b.y));
    const gravPull = (GRAVITY_G * b.mass) / (d * d);
    if (gravPull > bestScore) {
      bestScore = gravPull;
      best = b;
    }
  }
  if (!best) return null;

  const dx = x - best.x;
  const dy = y - best.y;
  const r = Math.max(best.radius + 6, Math.hypot(dx, dy));
  const speed = Math.sqrt((GRAVITY_G * best.mass) / r);
  const ux = dx / r;
  const uy = dy / r;
  // Counter-clockwise circular tangent
  return {
    vx: best.vx - uy * speed,
    vy: best.vy + ux * speed,
    target: best,
    orbitRadius: r,
  };
}

export function predictTrajectory(
  bodies: CelestialBody[],
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  testRadius: number,
  steps = 110,
  stepDt = 0.042
): {
  path: Array<{ x: number; y: number }>;
  impactPoint: { x: number; y: number; bodyId: number } | null;
} {
  const path: Array<{ x: number; y: number }> = [{ x: x0, y: y0 }];
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  let impactPoint: { x: number; y: number; bodyId: number } | null = null;

  const evalAccel = (px: number, py: number, stepIdx: number) => {
    let ax = 0;
    let ay = 0;
    let hitId: number | null = null;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const dx = b.x - px;
      const dy = b.y - py;
      const distSq = dx * dx + dy * dy + SOFTENING_SQ;
      const dist = Math.sqrt(distSq);
      if (stepIdx > 1 && dist < b.radius + testRadius) {
        hitId = b.id;
        break;
      }
      const gravSign = b.type === BodyType.WhiteHole ? -1.4 : 1.0;
      const f = (GRAVITY_G * gravSign * b.mass) / (distSq * dist);
      ax += dx * f;
      ay += dy * f;
    }
    return { ax, ay, hitId };
  };

  let curAcc = evalAccel(x, y, 0);
  for (let s = 1; s <= steps; s++) {
    vx += curAcc.ax * 0.5 * stepDt;
    vy += curAcc.ay * 0.5 * stepDt;
    x += vx * stepDt;
    y += vy * stepDt;

    curAcc = evalAccel(x, y, s);
    if (curAcc.hitId !== null) {
      impactPoint = { x, y, bodyId: curAcc.hitId };
      path.push({ x, y });
      break;
    }

    vx += curAcc.ax * 0.5 * stepDt;
    vy += curAcc.ay * 0.5 * stepDt;
    path.push({ x, y });
  }

  return { path, impactPoint };
}
