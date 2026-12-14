import {
  BODY_TYPE_META,
  BodyType,
  CRUST_BINS,
  CelestialBody,
  PresetId,
  QualityPreset,
  ShockwaveRing,
  SimulationState,
  VisualParticle,
} from './types';

export const GRAVITY_G = 180;
const SOFTENING_SQ = 64; // px^2 softening to prevent singularities

function getMaxBodies(quality: QualityPreset): number {
  return quality === 'high' ? 88 : 44;
}
function getMaxParticles(quality: QualityPreset): number {
  return quality === 'high' ? 1200 : 360;
}
function getMaxShockwaves(quality: QualityPreset): number {
  return quality === 'high' ? 96 : 48;
}
function getTrailMaxPoints(quality: QualityPreset): number {
  return quality === 'high' ? 220 : 140;
}

let maxTidalBuf = new Float64Array(64);
let tidalAngleBuf = new Float64Array(64);
const removedIdBuf = new Set<number>();
const spawnedBodyBuf: CelestialBody[] = [];
const activePairKeyBuf = new Set<number>();
const rocheSpawnedBuf: CelestialBody[] = [];
const heavyBodiesBuf: CelestialBody[] = [];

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

  const defaultHeat =
    type === BodyType.Molten
      ? 0.52
      : isStarLike(type)
        ? 1.5
        : type === BodyType.Antimatter
          ? 0.82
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
                : (id % 2 === 0 ? 1 : -1) * 0.28;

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
    // Ultra-accurate Solar System: Sun + 8 planets + major moons + ISS + Asteroid Belt + Pluto + Halley's Comet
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
      seed: 0.05, // grey cratered silicate
      angularVelocity: 0.06,
    });
    const venus = makeCircularOrbitBody(nextId++, 'Venus', BodyType.Rocky, sun, 196, 2.28, 9.2, 1, false, {
      massOverride: 520,
      seed: 1.1,
      angularVelocity: -0.04, // real retrograde spin
      mixType: BodyType.Gas,
      mixAmount: 0.68, // thick sulfuric CO2 greenhouse clouds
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
      seed: 1.6, // iron-oxide rusty red
      angularVelocity: 0.43,
      mixType: BodyType.Ice,
      mixAmount: 0.12, // polar ice caps
    });

    // Main Asteroid Belt (between Mars and Jupiter)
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
      seed: 1.0, // amber bands + Great Red Spot
      angularVelocity: 0.95,
    });
    const io = makeCircularOrbitBody(nextId++, 'Io', BodyType.Molten, jupiter, 44, 0.4, 3.0, 1, false, {
      massOverride: 12,
      heat: 0.36,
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
      mixAmount: 0.55, // dense orange nitrogen-methane haze
    });

    const uranus = makeCircularOrbitBody(nextId++, 'Uranus', BodyType.Ice, sun, 1350, 4.1, 15.2, 1, false, {
      massOverride: 950,
      angularVelocity: -0.58, // real retrograde axial tilt spin
      mixType: BodyType.Gas,
      mixAmount: 0.42,
    });

    const neptune = makeCircularOrbitBody(nextId++, 'Neptune', BodyType.Gas, sun, 1630, -0.35, 14.8, 1, false, {
      massOverride: 1050,
      seed: 2.0, // deep cobalt azure + Great Dark Spot
      angularVelocity: 0.62,
    });
    const triton = makeCircularOrbitBody(nextId++, 'Triton', BodyType.Ice, neptune, 33, 1.4, 2.7, 1, true, {
      massOverride: 8, // real retrograde orbit around Neptune
    });

    const pluto = makeCircularOrbitBody(nextId++, 'Pluto', BodyType.Ice, sun, 1880, 2.55, 2.5, 1, false, {
      massOverride: 4,
      eccentricBoost: 0.92, // slightly eccentric Kuiper orbit
    });

    // Halley's Comet on an exact inbound Keplerian elliptical orbit (rp=175, ra=1750)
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
      vx: uxC * vrComet + uyC * vtComet, // retrograde Halley-type orbit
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

    // Zero total barycentric momentum so the Sun stays anchored cleanly at center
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
        type: BodyType.Rocky,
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
    // Two large planets converging in a dramatic oblique soft-body collision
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
      vx: 64,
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
      vx: -72,
      vy: 14,
      radius: 31,
      massScale: 1.15,
    });
    const moon = createBody({
      id: nextId++,
      name: 'Phobos',
      type: BodyType.Rocky,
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
      vx: -235,
      vy: 145,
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
    // Calibrated so a Sun-like star at ~310 px yields flux ≈ 1.0 (Earth-like equilibrium)
    totalFlux += lum * Math.pow(310 / dist, 1.35);
  }

  let equilibriumK = meta.baseTempK;
  if (hasStar) {
    if (isCraftBody(body.type) || body.type === BodyType.DysonSphere) {
      // Active thermal control moderates orbital extremes unless plunging into a star
      equilibriumK = meta.baseTempK + (Math.min(3.5, totalFlux) - 1.0) * 38;
    } else {
      const clampedFlux = Math.min(8.0, totalFlux);
      const scale = Math.pow(Math.max(0.06, clampedFlux), 0.28);
      equilibriumK = Math.max(38, meta.baseTempK * scale);
      if (body.type === BodyType.Rocky && body.mixType === BodyType.Gas && body.mixAmount >= 0.45) {
        // Dense runaway CO2/gas greenhouse warming (e.g. Venus)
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

  // Crewed orbital habitats & Dyson megastructures rely on hull integrity & thermal regulation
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

  // Natural worlds & moons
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

  // Mixing ocean water onto a rocky or moon world boosts biosphere potential
  if (body.mixAmount > 0.05) {
    if (body.mixType === BodyType.Ocean) {
      basePot = Math.min(0.88, basePot + body.mixAmount * 0.58);
    } else if (body.mixType === BodyType.Ice && tempK >= 250 && tempK <= 325) {
      basePot = Math.min(0.75, basePot + body.mixAmount * 0.42);
    } else if (body.mixType === BodyType.Molten) {
      basePot *= Math.max(0.15, 1 - body.mixAmount * 0.75);
    }
  }

  // Liquid water & biochemical thermal envelope
  let thermalSuitability = 0;
  if (tempK >= 258 && tempK <= 322) {
    const distFromOpt = Math.abs(tempK - 288) / 34;
    thermalSuitability = 1.0 - distFromOpt * 0.16;
  } else if (tempK > 322 && tempK < 425) {
    thermalSuitability = Math.max(0, 1 - (tempK - 322) / 103);
  } else if (tempK >= 110 && tempK < 258) {
    const coldFrac = (tempK - 110) / 148;
    // Subsurface tidal/cryogenic niches still allow microbial pockets on icy/ocean worlds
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
      Math.cos(2 * a + p1) * 0.10 +
      Math.sin(3 * a + p2) * 0.08 +
      Math.cos(lobes * a + p3) * 0.05;
    chunk.crustPlastic[k] = Math.max(-0.24, Math.min(0.10, poly * jaggedness));
    chunk.crustScar[k] = 0.25 + Math.random() * 0.35;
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
        ? [0.18, 0.56, 0.32] // verdant continent chunk
        : variation > 0.25
          ? [0.58, 0.48, 0.32] // coastal / highland rock
          : [0.14, 0.48, 0.84]; // ocean crust / spray
    case BodyType.Rocky:
      return variation > 0.55
        ? [0.58, 0.46, 0.35]
        : [0.36, 0.31, 0.28];
    case BodyType.Ice:
      return variation > 0.5
        ? [0.76, 0.93, 1.0]
        : [0.42, 0.72, 0.92];
    case BodyType.Gas:
      return variation > 0.5
        ? [0.88, 0.64, 0.34]
        : [0.72, 0.46, 0.28];
    case BodyType.Molten:
      return variation > 0.45
        ? [0.96, 0.38, 0.09]
        : [0.24, 0.16, 0.14];
    case BodyType.Ringed:
      return variation > 0.5
        ? [0.88, 0.76, 0.54]
        : [0.62, 0.48, 0.32];
    case BodyType.Moon:
      return variation > 0.5
        ? [0.70, 0.71, 0.74]
        : [0.36, 0.37, 0.40];
    case BodyType.Asteroid:
      return variation > 0.5
        ? [0.46, 0.40, 0.34]
        : [0.26, 0.23, 0.21];
    case BodyType.Comet:
      return variation > 0.45
        ? [0.76, 0.96, 1.0]
        : [0.24, 0.78, 0.94];
    case BodyType.IronCore:
      return variation > 0.5
        ? [0.64, 0.68, 0.74]
        : [0.34, 0.37, 0.42];
    case BodyType.Crystal:
      return variation > 0.5
        ? [0.62, 0.28, 0.88]
        : [0.18, 0.78, 0.72];
    case BodyType.DysonSphere:
      return variation > 0.45
        ? [0.78, 0.58, 0.24]
        : [0.24, 0.28, 0.34];
    case BodyType.Antimatter:
      return variation > 0.45
        ? [0.96, 0.24, 0.82]
        : [0.28, 0.10, 0.38];
    case BodyType.BlueGiant:
    case BodyType.WhiteDwarf:
    case BodyType.WhiteHole:
      return [0.74, 0.92, 1.0];
    case BodyType.NeutronStar:
      return [0.24, 0.92, 0.88];
    case BodyType.Satellite:
    case BodyType.SpaceStation:
    case BodyType.KineticImpactor:
      return variation > 0.45
        ? [0.82, 0.86, 0.92]
        : [0.16, 0.45, 0.78];
    case BodyType.RingColony:
      return variation > 0.45
        ? [0.76, 0.82, 0.88]
        : [0.24, 0.72, 0.54];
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
    const tangSpread = (Math.random() * 0.8 + 0.2) * side;
    const normalPush = 0.25 + Math.random() * 0.65;
    const ejectSpd = 24 + relSpeed * 0.42 + Math.random() * 38;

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
      size: 2.0 + Math.random() * 2.5,
      life: 0,
      maxLife: 2.4 + Math.random() * 2.0,
      heat: Math.min(1.3, host.heat * 0.4 + heatBoost),
      kind: 2,
      colorMode: Math.random() * 60,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 4.5,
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
  // Non-obscuring localized smoke and ejecta blast: keep colliding bodies and deformation clearly visible
  const isHigh = state.quality === 'high';
  const plumeStyle = getBiomePlumeStyle(impactor.type === BodyType.Ocean || impactor.type === BodyType.Ice ? impactor.type : host.type);
  const sparkCount = isHigh
    ? Math.min(36, Math.max(10, Math.round(8 + intensity * 10)))
    : Math.min(16, Math.max(4, Math.round(4 + intensity * 5)));
  for (let i = 0; i < sparkCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const fan = (Math.random() - 0.5) * (isHigh ? 1.85 : 1.4);
    const dirX = Math.cos(fan) * (nx * 0.45 + tx * side * 0.85) - Math.sin(fan) * (ny * 0.45 + ty * side * 0.85);
    const dirY = Math.sin(fan) * (nx * 0.45 + tx * side * 0.85) + Math.cos(fan) * (ny * 0.45 + ty * side * 0.85);
    const spd = (isHigh ? 48 : 38) + relSpeed * (0.35 + Math.random() * 0.55) + Math.random() * (isHigh ? 65 : 45);
    spawnParticle(state, {
      x: x + (Math.random() - 0.5) * 3,
      y: y + (Math.random() - 0.5) * 3,
      vx: baseVx + dirX * spd,
      vy: baseVy + dirY * spd,
      size: (isHigh ? 1.6 : 1.8) + Math.random() * 2.0,
      life: 0,
      maxLife: 0.45 + Math.random() * (isHigh ? 0.85 : 0.65),
      heat: Math.min(1.4, 0.65 + intensity * 0.38),
      kind: 0,
      colorMode: plumeStyle.mode === 3 ? 3 : 0,
      rot: 0,
      vRot: 0,
      r: 1.0,
      g: 0.65,
      b: 0.25,
      aspect: isHigh ? 2.4 : 2.0,
    });
  }

  // Directional billowing smoke and vapor plumes emerging from the contact tangent
  const plumeCount = isHigh
    ? Math.min(16, Math.max(4, Math.round(4 + intensity * 3.2)))
    : Math.min(8, Math.max(2, Math.round(2 + intensity * 2.0)));
  for (let i = 0; i < plumeCount; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const fan = (Math.random() - 0.5) * 1.6;
    const dirX = Math.cos(fan) * (nx * 0.2 + tx * side * 0.8) - Math.sin(fan) * (ny * 0.2 + ty * side * 0.8);
    const dirY = Math.sin(fan) * (nx * 0.2 + tx * side * 0.8) + Math.cos(fan) * (ny * 0.2 + ty * side * 0.8);
    const spd = 14 + relSpeed * 0.12 + Math.random() * (isHigh ? 36 : 24);
    spawnParticle(state, {
      x: x + (Math.random() - 0.5) * 4,
      y: y + (Math.random() - 0.5) * 4,
      vx: baseVx + dirX * spd,
      vy: baseVy + dirY * spd,
      size: Math.max(6, Math.min(26, impactor.radius * 0.55 + 4 + intensity * 3.2)),
      life: 0,
      maxLife: 1.25 + Math.random() * (isHigh ? 1.6 : 1.2),
      heat: Math.min(1.2, 0.25 + intensity * 0.35),
      kind: 1,
      colorMode: plumeStyle.mode,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.8,
      r: plumeStyle.rgb[0],
      g: plumeStyle.rgb[1],
      b: plumeStyle.rgb[2],
      aspect: 0.6 + Math.random() * 0.4,
    });
  }

  // Tumbling 3D biome crust chunks spalled out into space
  const chunkCount = isHigh
    ? Math.min(18, Math.max(4, Math.round(4 + intensity * 4.0)))
    : Math.min(8, Math.max(2, Math.round(2 + intensity * 2.0)));
  for (let i = 0; i < chunkCount; i++) {
    const ang = Math.atan2(ny, nx) + (Math.random() - 0.5) * 2.4;
    const spd = 28 + relSpeed * 0.32 + Math.random() * (isHigh ? 72 : 48);
    spawnParticle(state, {
      x: x + Math.cos(ang) * 2,
      y: y + Math.sin(ang) * 2,
      vx: baseVx + Math.cos(ang) * spd,
      vy: baseVy + Math.sin(ang) * spd,
      size: 1.6 + Math.random() * (isHigh ? 3.0 : 2.2),
      life: 0,
      maxLife: 1.6 + Math.random() * 1.8,
      heat: Math.min(1.3, 0.55 + intensity * 0.35),
      kind: 2,
      colorMode: Math.random() * 60,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 6.5,
      r: plumeStyle.mode === 1 ? 0.48 : plumeStyle.mode === 3 ? 0.85 : 0.88,
      g: plumeStyle.mode === 1 ? 0.82 : plumeStyle.mode === 3 ? 0.32 : 0.48,
      b: plumeStyle.mode === 1 ? 0.98 : plumeStyle.mode === 3 ? 0.92 : 0.22,
      aspect: 0.35 + Math.random() * 0.65,
    });
  }

  // Gentle, non-obscuring thin refraction shock ring (never blinding)
  const maxRad = Math.min(isHigh ? 95 : 70, Math.max(18, (impactor.radius * 1.4 + host.radius * 0.35) * (0.82 + intensity * 0.24)));
  spawnShockwave(state, {
    x,
    y,
    vx: baseVx,
    vy: baseVy,
    radius: Math.max(3, impactor.radius * 0.3),
    maxRadius: maxRad,
    life: 0,
    maxLife: 0.45 + Math.min(0.45, intensity * 0.16),
    intensity: Math.min(0.55, 0.18 + intensity * 0.16),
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

    // Contact flattening overrides gentle distant tidal stretch during active squishing
    if (b.contactSquishAmp > 0.002) {
      const target = -b.contactSquishAmp; // Negative amplitude flattens contact face & bulges flanks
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
    0.16,
    Math.min(0.84, Math.atan2(rEff, Math.max(R * 0.58, dist)) * 1.1 + 0.08)
  );
  const outerAngle = Math.min(Math.PI * 0.72, halfAngle * 1.58);

  const plasticity =
    host.type === BodyType.Gas || host.type === BodyType.Ringed
      ? 0.28
      : host.type === BodyType.IronCore
        ? 0.22
        : host.type === BodyType.DysonSphere
          ? 0.32
          : host.type === BodyType.Crystal
            ? 0.44
            : host.type === BodyType.Molten
              ? 0.86
              : host.type === BodyType.Ice || host.type === BodyType.Comet
                ? 0.84
                : 0.78;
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
      const bowl = t * t; // C1-smooth: value=0 & slope=0 at u=1

      const perp = Math.abs(dist * Math.sin(phi));
      const hitDist =
        perp < r ? dist * Math.cos(phi) - Math.sqrt(Math.max(0, r * r - perp * perp)) : R;
      const geomPen = Math.max(0, R - hitDist) / Math.max(1, R);
      const overlapPen = (overlap / Math.max(1, R)) * 0.52;
      const penNorm = Math.min(0.28, Math.max(geomPen * 0.78, overlapPen) * bowl);

      if (penNorm > 0.0008) {
        const curH = host.crustPlastic[k] + host.crustElastic[k];
        const targetH = -penNorm;
        if (curH > targetH) {
          const push = (curH - targetH) * Math.min(1, 36 * h);
          host.crustPlastic[k] = Math.max(-0.30, host.crustPlastic[k] - push * plasticity);
          host.crustVel[k] = Math.max(
            -1.6,
            Math.min(1.6, host.crustVel[k] - push * (1 - plasticity * 0.55) * 28)
          );
          displacedVol += push * plasticity;
        }

        const targetScar = Math.min(1.0, (0.28 + penNorm * 5.2 + impactIntensity * 0.24) * bowl);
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

    if (u >= 0.72 && u < 1.56) {
      const rimT = (u - 1.10) / 0.28;
      const weight = Math.exp(-rimT * rimT);
      if (weight > 0.02) {
        shoulderBinIndices.push(k);
        shoulderBinWeights.push(weight);
        shoulderWeightSum += weight;
      }
    }
  }

  if (displacedVol > 0.0001 && shoulderWeightSum > 0.01) {
    // Displaced crust pushes up a natural crater rim around the basin
    const rimScale = host.type === BodyType.Gas ? 0.16 : 0.42;
    for (let s = 0; s < shoulderBinIndices.length; s++) {
      const k = shoulderBinIndices[s];
      const share = shoulderBinWeights[s] / shoulderWeightSum;
      const bulge = displacedVol * rimScale * share;
      host.crustPlastic[k] = Math.min(0.11, host.crustPlastic[k] + bulge);
      host.crustVel[k] = Math.min(1.4, host.crustVel[k] + bulge * 18);
      const rimScar = Math.min(0.65, bulge * 5.5);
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
  const kSpring = b.type === BodyType.Gas || b.type === BodyType.Ringed ? 28.0 : 58.0;
  const kCouple = b.type === BodyType.Gas || b.type === BodyType.Ringed ? 44.0 : 94.0;
  const kDamp = b.type === BodyType.Gas || b.type === BodyType.Ringed ? 3.0 : 5.2;
  const isFluid =
    b.type === BodyType.Gas || b.type === BodyType.Ringed || b.type === BodyType.Molten || b.heat > 0.65;
  const plasticRelax = isFluid ? Math.exp(-(b.type === BodyType.Gas ? 0.34 : 0.14) * dt) : 1.0;
  const scarRelax = isFluid ? Math.exp(-0.18 * dt) : 1.0;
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
      return 0.72;
    case BodyType.Ice:
      return 0.85;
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
      return 1.55;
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

function resolveSoftBodyContacts(
  state: SimulationState,
  h: number,
  onEvent?: (msg: string) => void
) {
  const bodies = state.bodies;
  const removed = removedIdBuf;
  const spawned = spawnedBodyBuf;
  removed.clear();
  spawned.length = 0;
  activePairKeyBuf.clear();

  for (let i = 0; i < bodies.length; i++) {
    bodies[i].contactSquishAmp = 0;
  }

  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (removed.has(a.id)) continue;

    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (removed.has(b.id)) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = a.radius + b.radius;

      if (dist >= minDist) continue;

      const lo = a.id < b.id ? a.id : b.id;
      const hi = a.id < b.id ? b.id : a.id;
      activePairKeyBuf.add(lo * 65536 + hi);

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

      const reducedMass = (big.mass * small.mass) / (big.mass + small.mass);
      const p = Math.min(2.0, overlap / Math.max(3.5, small.radius));
      const worldAngleBigToSmall = Math.atan2(ny, nx);
      const localAngleBig = wrapAngle(worldAngleBigToSmall - big.rotation);
      const localAngleSmall = wrapAngle(worldAngleBigToSmall + Math.PI - small.rotation);

      // ------------------------------------------------------------------
      // CASE 0A: Black Hole Event Horizon — spaghettification & consumption
      // ------------------------------------------------------------------
      if (big.type === BodyType.BlackHole) {
        if (small.type === BodyType.BlackHole) {
          big.vx = (big.vx * big.mass + small.vx * small.mass) / (big.mass + small.mass);
          big.vy = (big.vy * big.mass + small.vy * small.mass) / (big.mass + small.mass);
          big.mass += small.mass;
          big.radius = Math.min(96, radiusFromMass(big.mass, BodyType.BlackHole));
          removed.add(small.id);
          onEvent?.(`${big.name} devoured ${small.name}`);
          continue;
        }

        const wasFresh = big.activeContactId !== small.id;
        big.activeContactId = small.id;
        small.activeContactId = big.id;

        const pullDrag = Math.exp(-4.2 * p * h);
        small.vx = big.vx + (small.vx - big.vx) * pullDrag - nx * 42 * h;
        small.vy = big.vy + (small.vy - big.vy) * pullDrag - ny * 42 * h;
        small.heatTarget = Math.min(2.4, small.heatTarget + 2.5 * h);

        const swallowFrac = Math.min(0.95, (2.2 + 4.8 * p) * h);
        const dm = Math.min(small.mass, small.mass * swallowFrac + 25 * h);
        small.mass -= dm;
        big.mass += dm * 0.9;
        small.radius = small.mass > 0 ? radiusFromMass(small.mass, small.type) : 0;
        big.radius = Math.min(96, radiusFromMass(big.mass, BodyType.BlackHole));

        if (wasFresh && big.eventCooldown <= 0) {
          big.eventCooldown = 1.6;
          onEvent?.(`${small.name} falling into ${big.name}`);
        }
        if (small.radius <= 2.4 || small.mass <= 2.5 || dist < big.radius * 0.44) {
          removed.add(small.id);
        }
        continue;
      }

      // ------------------------------------------------------------------
      // CASE 0B: White Hole Anti-Gravity Repulsor Blast
      // ------------------------------------------------------------------
      if (big.type === BodyType.WhiteHole) {
        const blastSpeed = Math.max(85, relSpeed * 0.85 + 65);
        small.vx = big.vx + nx * blastSpeed;
        small.vy = big.vy + ny * blastSpeed;
        const sep = overlap + 4;
        small.x += nx * sep;
        small.y += ny * sep;
        small.shockAngle = localAngleSmall;
        small.shockProgress = 0.02;
        small.shockIntensity = 1.1;
        updateHotSpotDuringContact(small, localAngleSmall, 0.45, 0.75, true, h);
        continue;
      }

      // ------------------------------------------------------------------
      // CASE 0C: Antimatter Annihilation Detonation on Impact
      // ------------------------------------------------------------------
      if (big.type === BodyType.Antimatter || small.type === BodyType.Antimatter) {
        const am = big.type === BodyType.Antimatter ? big : small;
        const other = am === big ? small : big;
        removed.add(am.id);
        if (other.type === BodyType.Antimatter) {
          removed.add(other.id);
        } else {
          const dirX = am === big ? nx : -nx;
          const dirY = am === big ? ny : -ny;
          const kick = (130 + relSpeed * 0.75) * Math.min(1.5, am.mass / Math.max(10, other.mass) + 0.35);
          other.vx += dirX * kick;
          other.vy += dirY * kick;
          const hitAng = am === big ? localAngleSmall : localAngleBig;
          other.shockAngle = hitAng;
          other.shockProgress = 0.02;
          other.shockIntensity = 1.4;
          updateHotSpotDuringContact(other, hitAng, 1.5, 0.95, true, h);
          applyImpactDentToCrust(other, am, dist, hitAng, 2.2, Math.max(0.04, h));
        }

        // Radial shockwave pushes all nearby worlds
        for (let k = 0; k < bodies.length; k++) {
          const nb = bodies[k];
          if (nb.id === am.id || removed.has(nb.id)) continue;
          const rx = nb.x - am.x;
          const ry = nb.y - am.y;
          const rDist = Math.hypot(rx, ry);
          if (rDist > 1 && rDist < 360) {
            const falloff = 1 - rDist / 360;
            const push = (160 * falloff) / Math.max(1, Math.sqrt(nb.mass * 0.05));
            nb.vx += (rx / rDist) * push;
            nb.vy += (ry / rDist) * push;
          }
        }

        spawnRippedPixelShards(state, am, worldAngleBigToSmall, tx, ty, 22, relSpeed + 110, 1.2);
        spawnImpactBlastVfx(state, contactX, contactY, am.vx, am.vy, nx, ny, tx, ty, big, small, relSpeed + 120, 2.8);
        spawnShockwave(state, {
          x: am.x,
          y: am.y,
          vx: am.vx * 0.3,
          vy: am.vy * 0.3,
          radius: am.radius * 0.6,
          maxRadius: Math.max(180, am.radius * 7.5),
          life: 0,
          maxLife: 0.95,
          intensity: 1.9,
          r: 1.35,
          g: 0.38,
          b: 1.45,
          kind: 1,
        });
        onEvent?.(`${am.name} antimatter annihilation!`);
        continue;
      }

      // ------------------------------------------------------------------
      // CASE 1: Stellar Immersion — continuous vaporization & solar flare
      // ------------------------------------------------------------------
      if (isStarLike(big.type)) {
        const wasFreshContact = big.activeContactId !== small.id;
        big.activeContactId = small.id;
        small.activeContactId = big.id;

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
        updateHotSpotDuringContact(small, localAngleSmall, 2.0 * h, 1.1, wasFreshContact, h);
        updateHotSpotDuringContact(big, localAngleBig, 2.2 * h, 0.55, wasFreshContact, h);

        const ablateFrac = Math.min(0.95, (0.95 + 2.8 * p) * h);
        const dm = small.mass * ablateFrac;
        small.mass -= dm;
        big.mass += dm * 0.75;
        small.radius = radiusFromMass(small.mass, small.type);
        big.radius = Math.min(105, radiusFromMass(big.mass, big.type));

        if (wasFreshContact && !small.isDebris && small.radius >= 8 && big.eventCooldown <= 0) {
          big.eventCooldown = 1.6;
          onEvent?.(`${small.name} plunging into ${big.name}`);
        }
        if (wasFreshContact) {
          spawnImpactBlastVfx(state, contactX, contactY, big.vx, big.vy, nx, ny, tx, ty, big, small, relSpeed, 1.4);
        }

        if (small.radius <= 2.4 || small.mass <= 2.5 || dist < big.radius * 0.3) {
          removed.add(small.id);
        }
        continue;
      }

      // ------------------------------------------------------------------
      // CASE 2: Soft-Body Crust Yield + Solid Mantle Barrier + Clean Coalescence
      // ------------------------------------------------------------------
      const wasFreshHit =
        big.activeContactId !== small.id || small.activeContactId !== big.id;
      big.activeContactId = small.id;
      small.activeContactId = big.id;

      const massRatio = small.mass / Math.max(1, big.mass);
      const radiusRatio = small.radius / Math.max(1, big.radius);
      const pairStiffness = 38 * Math.min(getStiffnessFactor(big.type), getStiffnessFactor(small.type));

      // Compute translational tangential speed separately from surface spin so spinning planets don't trap bodies
      const vtTrans = rvx * tx + rvy * ty;
      const isEmbeddedDeep =
        massRatio < 0.35 && (dist < big.radius * 0.72 || overlap > small.radius * 1.45);

      // Ensure surface crust & mantle spring can always support against host surface gravity
      const hostSurfGrav = (GRAVITY_G * big.mass) / (minDist * minDist + SOFTENING_SQ);
      const minSupportForce = hostSurfGrav * small.mass * 1.45;
      const crustYield = massRatio < 0.25 ? 0.75 : 0.96;
      const fCrustSpring = Math.max(
        minSupportForce * Math.min(1.5, p * 1.1),
        pairStiffness *
          crustYield *
          reducedMass *
          Math.pow(p, 1.15) *
          Math.min(big.radius, small.radius)
      );

      // Solid planets have a firm mantle barrier at ~0.78*minDist; gas giants yield deeper (~0.56)
      const coreFactor =
        big.type === BodyType.Gas ||
        big.type === BodyType.Ringed ||
        small.type === BodyType.Gas ||
        small.type === BodyType.Ringed
          ? 0.56
          : 0.78;
      const coreDist = minDist * coreFactor;
      let fCore = 0;
      if (dist < coreDist && !isEmbeddedDeep) {
        const corePen = (coreDist - dist) / Math.max(3, Math.min(big.radius, small.radius));
        fCore =
          Math.max(minSupportForce * 1.8, 220 * reducedMass * Math.min(big.radius, small.radius)) *
          Math.pow(corePen, 1.2);

        // Positional anti-tunneling projection keeps cores solid unless calmly merging
        const lowSpeedCoalesce = vn > -26 && Math.abs(vtTrans) < 48 && overlap > small.radius * 0.5;
        if (!lowSpeedCoalesce) {
          const totalM = big.mass + small.mass;
          const sep = (coreDist - dist) * 0.55;
          small.x += nx * sep * (big.mass / totalM);
          small.y += ny * sep * (big.mass / totalM);
          big.x -= nx * sep * (small.mass / totalM);
          big.y -= ny * sep * (small.mass / totalM);
        }
      }

      const dampBase =
        big.type === BodyType.Gas || small.type === BodyType.Gas ? 11.5 : 8.8;
      const coreDampBoost = dist < coreDist ? 2.4 : 1.0;
      const fDamp =
        vn < 0
          ? dampBase * coreDampBoost * reducedMass * (-vn) * Math.min(1.0, p * 4.2 + 0.12)
          : 1.4 * reducedMass * (-vn) * Math.min(1.0, p * 2.0);

      const fNormal = Math.max(0, fCrustSpring + fCore + fDamp);

      // Tangential Coulomb/viscous shear friction (damped when deeply embedded to prevent inner-core orbiting)
      const muFriction = isEmbeddedDeep ? 0.15 : 0.42;
      const maxFriction = fNormal * muFriction;
      const fTang = Math.max(
        -maxFriction,
        Math.min(maxFriction, -(isEmbeddedDeep ? vtTrans : vt) * reducedMass * 3.8)
      );

      const fx = fNormal * nx + fTang * tx;
      const fy = fNormal * ny + fTang * ty;

      small.vx += (fx / small.mass) * h;
      small.vy += (fy / small.mass) * h;
      big.vx -= (fx / big.mass) * h;
      big.vy -= (fy / big.mass) * h;

      // Friction torque spins both planets realistically on grazing contact
      const torqueBig = -fTang * big.radius;
      const torqueSmall = -fTang * small.radius;
      const inertiaBig = 0.5 * big.mass * big.radius * big.radius + 1;
      const inertiaSmall = 0.5 * small.mass * small.radius * small.radius + 1;
      big.angularVelocity = Math.max(
        -5.0,
        Math.min(5.0, big.angularVelocity + (torqueBig / inertiaBig) * h)
      );
      small.angularVelocity = Math.max(
        -5.5,
        Math.min(5.5, small.angularVelocity + (torqueSmall / inertiaSmall) * h)
      );

      // Plastic energy dissipated into craters, ringing & thermal heat
      const plasticPower =
        Math.max(0, fDamp * Math.max(0, -vn)) + Math.abs(fTang * vt) * 0.72;
      const isKineticHit =
        big.type === BodyType.KineticImpactor || small.type === BodyType.KineticImpactor;
      const impactIntensity = Math.min(
        3.2,
        (relSpeed / 88) * (0.5 + p) * (isKineticHit ? 1.65 : 1.0)
      );

      // Real-time viscoelastic geometric crust denting & material excavation (skip continuous draining when already embedded inside)
      const carvedBig = isEmbeddedDeep
        ? 0
        : applyImpactDentToCrust(big, small, dist, localAngleBig, impactIntensity, h);
      const carvedSmall = isEmbeddedDeep
        ? 0
        : applyImpactDentToCrust(small, big, dist, localAngleSmall, impactIntensity, h);

      // Deduct excavated crust mass only on active surface impacts & cap proportionally to impactor mass
      if (
        (carvedBig > 0.002 || (wasFreshHit && isKineticHit && relSpeed > 42)) &&
        big.mass > 18 &&
        dist > big.radius * 0.78
      ) {
        const excavCap = Math.min(small.mass * 0.35, big.mass * 0.012);
        const excavMass = Math.min(excavCap, big.mass * carvedBig * 0.08);
        big.mass -= excavMass;
        big.radius = radiusFromMass(big.mass, big.type);
        big.emitAccum += carvedBig * 110 + (wasFreshHit ? (isKineticHit ? 5.5 : 2.5) : 0);
        if (big.emitAccum >= 1.0) {
          const burst = Math.min(8, Math.floor(big.emitAccum));
          big.emitAccum -= burst;
          spawnRippedPixelShards(
            state,
            big,
            worldAngleBigToSmall,
            tx,
            ty,
            burst,
            relSpeed,
            impactIntensity * (isKineticHit ? 0.55 : 0.3)
          );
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
          spawnRippedPixelShards(
            state,
            small,
            worldAngleBigToSmall + Math.PI,
            -tx,
            -ty,
            burst,
            relSpeed,
            impactIntensity * 0.35
          );
        }
      }

      // Continuous viscoelastic contact squish (flattens contact face, bulges sides moderately)
      big.contactSquishAmp = Math.max(
        big.contactSquishAmp,
        Math.min(0.15, p * 0.30 * Math.min(1.0, massRatio * 2.4))
      );
      big.contactSquishAngle = worldAngleBigToSmall;

      small.contactSquishAmp = Math.max(
        small.contactSquishAmp,
        Math.min(0.18, p * 0.35)
      );
      small.contactSquishAngle = worldAngleBigToSmall + Math.PI;

      // Excite 2nd & 3rd order soft-body harmonic ringing continuously on approach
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

      // Gradual bulk warming (never snap the entire planet to red magma on small/medium hits)
      const bulkHeatBig = (plasticPower / Math.max(160, big.mass * 1450)) * h;
      const bulkHeatSmall = (plasticPower / Math.max(120, small.mass * 920)) * h;
      big.heatTarget = Math.min(1.65, big.heatTarget + Math.min(0.16 * h, bulkHeatBig));
      small.heatTarget = Math.min(1.95, small.heatTarget + Math.min(0.35 * h, bulkHeatSmall));

      // Higher fragility: crustal fracture accumulates rapidly on energetic impacts
      big.fracture = Math.min(1.0, big.fracture + (p * 0.55 + impactIntensity * 0.24) * Math.min(1.0, massRatio * 2.8) * h);
      small.fracture = Math.min(1.0, small.fracture + (p * 0.75 + impactIntensity * 0.38) * h);

      // Mix environments & surface biomes on contact
      mixBiomeOnContact(
        big,
        small.type,
        localAngleBig,
        Math.min(0.35, (0.45 + p) * Math.min(0.85, massRatio * 1.4) * 1.5 * h),
        Math.min(2.4, 0.55 + radiusRatio * 1.35)
      );
      mixBiomeOnContact(
        small,
        big.type,
        localAngleSmall,
        Math.min(0.42, (0.45 + p) * 1.8 * h),
        1.15
      );

      // Localized hit-zone thermal bloom scaled by impact strength & size ratio
      const spotHeatBig =
        (plasticPower / Math.max(60, big.mass * 195)) * h +
        (wasFreshHit ? Math.min(0.85, (0.28 + impactIntensity * 0.58) * Math.min(1.0, massRatio * 2.4)) : 0);
      const spotHeatSmall =
        (plasticPower / Math.max(50, small.mass * 145)) * h +
        (wasFreshHit ? Math.min(1.15, 0.38 + impactIntensity * 0.65) : 0);

      const spotWidthBig = Math.min(
        1.05,
        Math.max(0.11, 0.08 + radiusRatio * 0.44 + impactIntensity * 0.16)
      );
      const spotWidthSmall = Math.min(
        1.12,
        Math.max(0.18, 0.14 + Math.min(0.45, 0.24 / Math.max(0.25, radiusRatio)) + impactIntensity * 0.22)
      );

      updateHotSpotDuringContact(big, localAngleBig, spotHeatBig, spotWidthBig, wasFreshHit, h);
      updateHotSpotDuringContact(small, localAngleSmall, spotHeatSmall, spotWidthSmall, wasFreshHit, h);

      // Initial seismic surface shockwave ripple on the planet mesh + space blast VFX
      if (wasFreshHit && relSpeed > 22) {
        big.shockAngle = localAngleBig;
        big.shockProgress = 0.02;
        big.shockIntensity = Math.min(1.4, 0.35 + impactIntensity * 0.55 * Math.min(1.0, massRatio * 3.0));

        small.shockAngle = localAngleSmall;
        small.shockProgress = 0.02;
        small.shockIntensity = Math.min(1.4, 0.45 + impactIntensity * 0.65);

        const comVx = (big.vx * big.mass + small.vx * small.mass) / (big.mass + small.mass);
        const comVy = (big.vy * big.mass + small.vy * small.mass) / (big.mass + small.mass);
        spawnImpactBlastVfx(
          state,
          contactX,
          contactY,
          comVx,
          comVy,
          nx,
          ny,
          tx,
          ty,
          big,
          small,
          relSpeed,
          impactIntensity
        );

        if (!small.isDebris && small.radius >= 8 && big.eventCooldown <= 0) {
          big.eventCooldown = 2.0;
          onEvent?.(
            massRatio > 0.35
              ? `${big.name} & ${small.name} colliding`
              : `${small.name} impacting ${big.name}`
          );
        }
      }

      const maxBodies = getMaxBodies(state.quality);
      const isHighQ = state.quality === 'high';
      // Grazing chunk spalling on high-speed shear (expanded capacity in High mode)
      const canSpall =
        bodies.length + spawned.length < maxBodies - 4 &&
        !small.isDebris &&
        relSpeed > (isHighQ ? 64 : 82) &&
        p > (isHighQ ? 0.14 : 0.20);

      if (canSpall) {
        small.spallAccum += (relSpeed / (isHighQ ? 78 : 95)) * p * (isHighQ ? 9.5 : 7.5) * h;
        if (small.spallAccum >= 1.0) {
          small.spallAccum -= 1.0;
          const donor =
            massRatio > 0.42 && Math.random() < 0.45 && big.mass > 80
              ? big
              : small;
          if (donor.mass > 48 && donor.radius > 10) {
            const sliceRatio = Math.min(0.09, 0.045 + impactIntensity * 0.02);
            const fragMass = Math.min(donor.mass * sliceRatio, Math.max(6.0, donor.mass * 0.055));
            const fragType =
              donor.heat > 0.55 && Math.random() < 0.45
                ? BodyType.Molten
                : donor.mixAmount > 0.25 && Math.random() < 0.35
                  ? donor.mixType
                  : donor.type;
            const fragRadius = Math.max(4.0, Math.min(12.0, radiusFromMass(fragMass, fragType)));

            donor.mass -= fragMass;
            donor.radius = radiusFromMass(donor.mass, donor.type);

            const tangentSign = vt >= 0 ? 1 : -1;
            const ejectAngle =
              Math.atan2(ty * tangentSign, tx * tangentSign) + (Math.random() - 0.5) * 1.05;
            const ejectDist = Math.min(big.radius, small.radius) * 0.78 + fragRadius + 5;
            const ejectSpd = 60 + relSpeed * 0.48 + Math.random() * 50;
            const comVx = (big.vx * big.mass + small.vx * small.mass) / (big.mass + small.mass);
            const comVy = (big.vy * big.mass + small.vy * small.mass) / (big.mass + small.mass);

            const chunk = createBody({
              id: state.nextId++,
              type: fragType,
              x: contactX + Math.cos(ejectAngle) * ejectDist,
              y: contactY + Math.sin(ejectAngle) * ejectDist,
              vx: comVx + Math.cos(ejectAngle) * ejectSpd,
              vy: comVy + Math.sin(ejectAngle) * ejectSpd,
              radius: fragRadius,
              massOverride: fragMass,
              heat: Math.min(1.2, donor.heat + 0.45 + Math.random() * 0.35),
              angularVelocity: (Math.random() - 0.5) * 6.5,
              isDebris: true,
            });
            seedRippedChunkShape(chunk, 1.0);
            spawned.push(chunk);
          }
        }
      }

      // Major slab cleavage when a planet is heavily fractured by an energetic collision
      const bigCleaves =
        !big.isDebris &&
        big.radius >= 20 &&
        massRatio > 0.42 &&
        big.fracture > (isHighQ ? 0.78 : 0.88) &&
        relSpeed > (isHighQ ? 115 : 135) &&
        p > 0.32 &&
        bodies.length + spawned.length < maxBodies - 4;

      if (bigCleaves) {
        const cleaveCount = isHighQ ? 3 : 2;
        const shedTotal = big.mass * 0.22;
        const slabMass = shedTotal / cleaveCount;
        big.mass -= shedTotal;
        big.radius = radiusFromMass(big.mass, big.type);
        big.fracture *= 0.55;

        for (let c = 0; c < cleaveCount; c++) {
          const ang = localAngleBig + big.rotation + (c === 0 ? -0.65 : 0.65) + (Math.random() - 0.5) * 0.3;
          const slabType = c === 1 && big.heat > 0.45 ? BodyType.Molten : big.type;
          const slabRad = Math.max(4.8, Math.min(big.radius * 0.44, radiusFromMass(slabMass, slabType)));
          const slabSpd = 65 + relSpeed * 0.45 + Math.random() * 50;
          const slab = createBody({
            id: state.nextId++,
            type: slabType,
            x: big.x + Math.cos(ang) * (big.radius * 0.72 + slabRad),
            y: big.y + Math.sin(ang) * (big.radius * 0.72 + slabRad),
            vx: big.vx + Math.cos(ang) * slabSpd,
            vy: big.vy + Math.sin(ang) * slabSpd,
            radius: slabRad,
            massOverride: slabMass,
            heat: Math.min(1.2, big.heat + 0.4),
            angularVelocity: (Math.random() - 0.5) * 6.0,
            isDebris: true,
          });
          seedRippedChunkShape(slab, 1.1);
          spawned.push(slab);
        }
      }

      // Realistic Swallowing & Coalescence on calm contact or when embedded deep inside the host
      const smallSwallowing =
        isEmbeddedDeep ||
        (massRatio < 0.38 && p > 0.20 && vn > -30 && vn < 24 && Math.abs(vtTrans) < 68);
      const comparableCoalescing =
        massRatio >= 0.38 &&
        p > 0.26 &&
        vn > -18 &&
        vn < 14 &&
        Math.abs(vtTrans) < 48;

      if (smallSwallowing || comparableCoalescing) {
        const pull = isEmbeddedDeep ? 9.5 : comparableCoalescing ? 4.2 : 6.0;
        small.x -= nx * overlap * pull * h * 0.5;
        small.y -= ny * overlap * pull * h * 0.5;

        const transferRate = isEmbeddedDeep
          ? 9.5
          : smallSwallowing
            ? 4.8 * (0.45 + p)
            : 2.3 * (0.35 + p);
        const dm = Math.min(small.mass, small.mass * transferRate * h + (isEmbeddedDeep ? 65 : 28) * h);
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

        if (
          small.radius <= 1.35 ||
          small.mass <= 0.25 ||
          (isEmbeddedDeep && dist < big.radius * 0.55)
        ) {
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

  // Clear activeContactId for pairs that have physically separated
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.activeContactId !== null) {
      const lo = b.id < b.activeContactId ? b.id : b.activeContactId;
      const hi = b.id < b.activeContactId ? b.activeContactId : b.id;
      if (!activePairKeyBuf.has(lo * 65536 + hi)) {
        b.activeContactId = null;
        b.spallAccum = 0;
      }
    }
  }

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
    }

    computeAccelerationsAndTides(state.bodies);
    for (let i = 0; i < state.bodies.length; i++) {
      const b = state.bodies[i];
      b.vx += b.ax * 0.5 * h;
      b.vy += b.ay * 0.5 * h;
    }

    resolveSoftBodyContacts(state, h, onEvent);
  }

  // Update harmonic ringing, seismic shockwaves, Roche tidal shredding, & cooling
  rocheSpawnedBuf.length = 0;
  const rocheSpawned = rocheSpawnedBuf;
  for (const b of state.bodies) {
    if (b.eventCooldown > 0) {
      b.eventCooldown = Math.max(0, b.eventCooldown - dt);
    }

    if (b.shockProgress > 0) {
      b.shockProgress += dt * 1.35;
      if (b.shockProgress > 1.5) {
        b.shockProgress = 0;
        b.shockIntensity = 0;
      }
    }

    if (!isNoCrustBody(b.type)) {
      const stiffness = b.type === BodyType.Gas || b.type === BodyType.Molten ? 18.0 : 34.0;
      const damping = b.type === BodyType.Gas ? 1.35 : 2.0;

      const acc2 = -stiffness * b.amp2 - damping * b.velAmp2;
      b.velAmp2 += acc2 * dt;
      b.amp2 = Math.max(-0.24, Math.min(0.24, b.amp2 + b.velAmp2 * dt));

      const acc3 = -(stiffness * 1.45) * b.amp3 - damping * 1.2 * b.velAmp3;
      b.velAmp3 += acc3 * dt;
      b.amp3 = Math.max(-0.15, Math.min(0.15, b.amp3 + b.velAmp3 * dt));

      // Smoothly animate localized thermal bloom expansion & gradual cooling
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

      // Step 96-bin viscoelastic wave propagation, plastic relaxation & thermal diffusion
      stepBodyCrust(b, dt);

      // Gradual bulk thermal diffusion & cooling
      const ambientHeat = b.type === BodyType.Molten ? 0.48 : 0.0;
      b.heat += (b.heatTarget - b.heat) * Math.min(1, 1.35 * dt);
      if (b.heatTarget > ambientHeat) {
        const coolRate = 0.055 * (1 + b.heatTarget * 0.35);
        b.heatTarget = Math.max(ambientHeat, b.heatTarget - (b.heatTarget - ambientHeat) * coolRate * dt);
      }

      // Roche-limit tidal shredding into planetary rings when stretched past structural limit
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
          const distOut = b.radius + fragRadius + 4;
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

  // Find top 3 heaviest bodies for ultra-fast mini-planet fragment gravity & reabsorption (zero allocations)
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

  // Compact particles in-place to eliminate per-slice array allocations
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

  // Advance & compact expanding shockwave rings in-place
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

  const isHigh = state.quality === 'high';
  const fragCount = isHigh
    ? target.radius > 26 ? 12 : target.radius > 14 ? 9 : 6
    : target.radius > 26 ? 8 : target.radius > 14 ? 6 : 4;
  const totalMass = target.mass;
  const fragMass = totalMass / fragCount;

  for (let i = 0; i < fragCount; i++) {
    const ang = (i / fragCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const fragType =
      i % 3 === 0
        ? target.type === BodyType.Antimatter
          ? BodyType.Antimatter
          : target.type === BodyType.WhiteHole
            ? BodyType.Ice
            : BodyType.Molten
        : target.mixAmount > 0.25 && i % 2 === 0
          ? target.mixType
          : isCraftBody(target.type)
            ? BodyType.IronCore
            : isNoCrustBody(target.type)
              ? target.type === BodyType.WhiteHole || target.type === BodyType.BlueGiant
                ? BodyType.Crystal
                : target.type === BodyType.BlackHole
                  ? BodyType.IronCore
                  : BodyType.Molten
              : target.type;
    const fRadius = Math.max(3.6, Math.min(target.radius * 0.52, radiusFromMass(fragMass, fragType)));
    const ejectDist = target.radius * 0.45 + fRadius + 4;
    const ejectSpeed = 85 + Math.random() * 125;

    const frag = createBody({
      id: state.nextId++,
      type: fragType,
      x: target.x + Math.cos(ang) * ejectDist,
      y: target.y + Math.sin(ang) * ejectDist,
      vx: target.vx + Math.cos(ang) * ejectSpeed,
      vy: target.vy + Math.sin(ang) * ejectSpeed,
      radius: fRadius,
      massOverride: fragMass,
      heat: 0.95 + Math.random() * 0.75,
      angularVelocity: (Math.random() - 0.5) * 5.5,
      isDebris: target.radius < 18,
    });
    frag.fracture = 0.75;
    seedRippedChunkShape(frag, isHigh ? 1.3 : 1.15);
    state.bodies.push(frag);
  }

  // Emit miniature planet fragment spray on detonation
  const shardCount = isHigh ? 52 : 20;
  for (let i = 0; i < shardCount; i++) {
    const ang = Math.random() * Math.PI * 2;
    const [r, g, b] = sampleSurfaceBiomeColor(target, ang - target.rotation);
    const spd = 75 + Math.random() * (isHigh ? 180 : 135);
    spawnParticle(state, {
      x: target.x + Math.cos(ang) * (target.radius * 0.55),
      y: target.y + Math.sin(ang) * (target.radius * 0.55),
      vx: target.vx + Math.cos(ang) * spd,
      vy: target.vy + Math.sin(ang) * spd,
      size: 2.0 + Math.random() * (isHigh ? 3.2 : 2.6),
      life: 0,
      maxLife: 2.4 + Math.random() * (isHigh ? 2.4 : 1.8),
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

  // Emit non-obscuring refraction ripple & volumetric blast plumes on shatter
  const pStyle = getBiomePlumeStyle(target.type);
  spawnShockwave(state, {
    x: target.x,
    y: target.y,
    vx: target.vx,
    vy: target.vy,
    radius: target.radius * 0.4,
    maxRadius: Math.max(60, target.radius * (isHigh ? 2.6 : 2.0)),
    life: 0,
    maxLife: isHigh ? 0.65 : 0.55,
    intensity: isHigh ? 0.55 : 0.42,
    r: pStyle.mode === 1 ? 0.55 : pStyle.mode === 3 ? 1.05 : 1.25,
    g: pStyle.mode === 1 ? 0.92 : pStyle.mode === 3 ? 0.35 : 0.72,
    b: pStyle.mode === 1 ? 1.30 : pStyle.mode === 3 ? 1.30 : 0.30,
    kind: pStyle.mode === 1 ? 1 : 0,
  });

  if (isHigh) {

    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 24 + Math.random() * 58;
      spawnParticle(state, {
        x: target.x + Math.cos(ang) * (target.radius * 0.35),
        y: target.y + Math.sin(ang) * (target.radius * 0.35),
        vx: target.vx + Math.cos(ang) * spd,
        vy: target.vy + Math.sin(ang) * spd,
        size: Math.max(10, target.radius * 0.55),
        life: 0,
        maxLife: 1.4 + Math.random() * 1.1,
        heat: 1.15,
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
  }

  const sparkBurst = isHigh ? 34 : 12;
  for (let i = 0; i < sparkBurst; i++) {
    const ang = (i / sparkBurst) * Math.PI * 2 + Math.random() * 0.3;
    const spd = 65 + Math.random() * (isHigh ? 155 : 110);
    spawnParticle(state, {
      x: target.x,
      y: target.y,
      vx: target.vx + Math.cos(ang) * spd,
      vy: target.vy + Math.sin(ang) * spd,
      size: 2.2 + Math.random() * 2.2,
      life: 0,
      maxLife: 0.75 + Math.random() * 0.75,
      heat: 1.3,
      kind: 0,
      colorMode: pStyle.mode === 3 ? 3 : 0,
      rot: 0,
      vRot: 0,
      r: 1.0,
      g: 0.7,
      b: 0.3,
      aspect: isHigh ? 2.6 : 2.2,
    });
  }

  return `Shattered ${target.name} into ${fragCount} chunks`;
}

export function predictTrajectory(
  bodies: CelestialBody[],
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  testRadius: number,
  steps = 85,
  stepDt = 0.045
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

  for (let s = 0; s < steps; s++) {
    let ax = 0;
    let ay = 0;
    for (const b of bodies) {
      const dx = b.x - x;
      const dy = b.y - y;
      const distSq = dx * dx + dy * dy + SOFTENING_SQ;
      const dist = Math.sqrt(distSq);

      if (s > 1 && dist < b.radius + testRadius) {
        impactPoint = { x, y, bodyId: b.id };
        break;
      }

      const f = (GRAVITY_G * b.mass) / (distSq * dist);
      ax += dx * f;
      ay += dy * f;
    }

    if (impactPoint) {
      path.push({ x: impactPoint.x, y: impactPoint.y });
      break;
    }

    vx += ax * stepDt;
    vy += ay * stepDt;
    x += vx * stepDt;
    y += vy * stepDt;
    path.push({ x, y });
  }

  return { path, impactPoint };
}
