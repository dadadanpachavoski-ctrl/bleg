export const enum BodyType {
  Rocky = 0,
  Ocean = 1,
  Gas = 2,
  Ice = 3,
  Molten = 4,
  Star = 5,
  Ringed = 6,
  Moon = 7,
  Asteroid = 8,
  Comet = 9,
  IronCore = 10,
  Crystal = 11,
  RedGiant = 12,
  BlueGiant = 13,
  WhiteDwarf = 14,
  NeutronStar = 15,
  BlackHole = 16,
  WhiteHole = 17,
  DysonSphere = 18,
  Antimatter = 19,
  Satellite = 20,
  SpaceStation = 21,
  RingColony = 22,
  KineticImpactor = 23,
}

export type BodyCategory = 'Worlds' | 'Small' | 'Stars' | 'Human' | 'Exotic';

export const BODY_TYPE_META: Record<
  BodyType,
  {
    label: string;
    color: string;
    baseDensity: number;
    baseTempK: number;
    category: BodyCategory;
  }
> = {
  [BodyType.Rocky]: {
    label: 'Rocky',
    color: '#d97706',
    baseDensity: 1.15,
    baseTempK: 285,
    category: 'Worlds',
  },
  [BodyType.Ocean]: {
    label: 'Ocean',
    color: '#38bdf8',
    baseDensity: 1.0,
    baseTempK: 292,
    category: 'Worlds',
  },
  [BodyType.Gas]: {
    label: 'Gas',
    color: '#f59e0b',
    baseDensity: 0.48,
    baseTempK: 165,
    category: 'Worlds',
  },
  [BodyType.Ice]: {
    label: 'Ice',
    color: '#67e8f9',
    baseDensity: 0.72,
    baseTempK: 110,
    category: 'Worlds',
  },
  [BodyType.Molten]: {
    label: 'Molten',
    color: '#fb7185',
    baseDensity: 1.25,
    baseTempK: 1350,
    category: 'Worlds',
  },
  [BodyType.Ringed]: {
    label: 'Ringed',
    color: '#eab308',
    baseDensity: 0.56,
    baseTempK: 145,
    category: 'Worlds',
  },
  [BodyType.Moon]: {
    label: 'Moon',
    color: '#cbd5e1',
    baseDensity: 0.92,
    baseTempK: 210,
    category: 'Small',
  },
  [BodyType.Asteroid]: {
    label: 'Asteroid',
    color: '#a8a29e',
    baseDensity: 1.45,
    baseTempK: 180,
    category: 'Small',
  },
  [BodyType.Comet]: {
    label: 'Comet',
    color: '#22d3ee',
    baseDensity: 0.52,
    baseTempK: 95,
    category: 'Small',
  },
  [BodyType.IronCore]: {
    label: 'Iron Core',
    color: '#94a3b8',
    baseDensity: 4.5,
    baseTempK: 620,
    category: 'Small',
  },
  [BodyType.Crystal]: {
    label: 'Crystal',
    color: '#c084fc',
    baseDensity: 1.65,
    baseTempK: 240,
    category: 'Worlds',
  },
  [BodyType.Star]: {
    label: 'Sun Star',
    color: '#fde047',
    baseDensity: 2.8,
    baseTempK: 5778,
    category: 'Stars',
  },
  [BodyType.RedGiant]: {
    label: 'Red Giant',
    color: '#f97316',
    baseDensity: 0.95,
    baseTempK: 3400,
    category: 'Stars',
  },
  [BodyType.BlueGiant]: {
    label: 'Blue Giant',
    color: '#60a5fa',
    baseDensity: 4.2,
    baseTempK: 28000,
    category: 'Stars',
  },
  [BodyType.WhiteDwarf]: {
    label: 'White Dwarf',
    color: '#e0f2fe',
    baseDensity: 14.0,
    baseTempK: 19500,
    category: 'Stars',
  },
  [BodyType.NeutronStar]: {
    label: 'Neutron',
    color: '#2dd4bf',
    baseDensity: 36.0,
    baseTempK: 650000,
    category: 'Exotic',
  },
  [BodyType.BlackHole]: {
    label: 'Black Hole',
    color: '#fb923c',
    baseDensity: 52.0,
    baseTempK: 0,
    category: 'Exotic',
  },
  [BodyType.WhiteHole]: {
    label: 'White Hole',
    color: '#f8fafc',
    baseDensity: 38.0,
    baseTempK: 99000,
    category: 'Exotic',
  },
  [BodyType.DysonSphere]: {
    label: 'Dyson Shell',
    color: '#fbbf24',
    baseDensity: 2.1,
    baseTempK: 340,
    category: 'Human',
  },
  [BodyType.Antimatter]: {
    label: 'Antimatter',
    color: '#f472b6',
    baseDensity: 1.3,
    baseTempK: 3200,
    category: 'Exotic',
  },
  [BodyType.Satellite]: {
    label: 'Satellite',
    color: '#38bdf8',
    baseDensity: 0.95,
    baseTempK: 265,
    category: 'Human',
  },
  [BodyType.SpaceStation]: {
    label: 'Space Station',
    color: '#e2e8f0',
    baseDensity: 0.72,
    baseTempK: 294,
    category: 'Human',
  },
  [BodyType.RingColony]: {
    label: 'Ring Colony',
    color: '#34d399',
    baseDensity: 0.85,
    baseTempK: 291,
    category: 'Human',
  },
  [BodyType.KineticImpactor]: {
    label: 'Impactor',
    color: '#f97316',
    baseDensity: 6.8,
    baseTempK: 390,
    category: 'Human',
  },
};

export const CRUST_BINS = 96;
export const MAX_CRATERS = 8;

export interface CraterStamp {
  lx: number; // local 3D unit sphere X
  ly: number; // local 3D unit sphere Y
  lz: number; // local 3D unit sphere Z
  radius: number; // angular radius on unit sphere [0.06..0.75]
  depth: number; // [0.05..0.55]
  heat: number; // [0..2.0] incandescent magma heat inside bowl
  age: number; // seconds since impact
}

export interface CelestialBody {
  id: number;
  name: string;
  type: BodyType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  radius: number;
  mass: number;
  rotation: number;
  angularVelocity: number;
  seed: number;
  isDebris?: boolean;

  // Thermal state
  heat: number; // bulk scalar [0..2.5]
  heatTarget: number; // gradual bulk thermal equilibrium target
  hotSpotDirX: number;
  hotSpotDirY: number;
  hotSpotIntensity: number;
  hotSpotTargetIntensity: number;
  hotSpotWidth: number;
  hotSpotTargetWidth: number;
  hotSpotWave: number; // 0..1 expanding wavefront animation progress

  // Harmonic tidal & impact oscillation state
  amp2: number;
  velAmp2: number;
  phase2: number;
  amp3: number;
  velAmp3: number;
  phase3: number;

  // Continuous 96-bin viscoelastic & thermal crust ring (supports unlimited persistent dents)
  crustPlastic: Float32Array;
  crustElastic: Float32Array;
  crustVel: Float32Array;
  crustScar: Float32Array;
  crustHeat: Float32Array;
  crustHeatTarget: Float32Array;
  crustDamage: number;

  // Instantaneous tidal / contact flattening
  flatteningAmp: number;
  flatteningAngle: number;
  contactSquishAmp: number;
  contactSquishAngle: number;

  // Biome & environment mixing state
  mixType: BodyType;
  mixAmount: number; // [0..0.9]
  mixAngle: number; // local angle where secondary biome concentrated
  mixSpread: number; // angular spread [0.45..3.2]

  // Tectonic fracture & seismic crust shockwave state
  fracture: number; // [0..1.0] cumulative fault-line scarring
  shockAngle: number; // local epicenter angle
  shockProgress: number; // 0 = inactive, >0..1.5 expanding across globe
  shockIntensity: number; // [0..1.5]

  // Continuous soft-body contact & Roche disruption state
  activeContactId: number | null;
  craters: CraterStamp[];
  fragCooldown: number; // brief grace window after shattering so siblings clear cleanly
  antipodalArmed: boolean;
  emitAccum: number;
  spallAccum: number;
  rocheAccum: number;
  eventCooldown: number;

  // Habitability / Life probability [0..1]
  lifeScore: number;

  // Orbital trail buffer (world coordinates)
  trail: Array<{ x: number; y: number }>;
}

export interface VisualParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  heat: number; // 0..1.5 color ramp
  kind: number; // 0 = velocity-streaked ember spark, 1 = soft volumetric plasma/steam/dust plume, 2 = ripped solid biome shard
  colorMode: number; // 0 = thermal fire/magma, 1 = cyan ice/steam vapor, 2 = amber gas plume, 3 = antimatter violet
  rot: number;
  vRot: number;
  r: number;
  g: number;
  b: number;
  aspect: number;
}

export interface ShockwaveRing {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  intensity: number;
  r: number;
  g: number;
  b: number;
  kind: number; // 0 = thermal impact blast, 1 = antimatter/repulsor pulse, 2 = stellar/shatter ring
}

export type PresetId = 'earth' | 'solar' | 'empty' | 'system' | 'binary' | 'rogue' | 'shatter';

export type QualityPreset = 'low' | 'high';

export type LaunchMode = 'single' | 'volley' | 'orbit';

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
}

export interface SlingshotState {
  active: boolean;
  startWorldX: number;
  startWorldY: number;
  currWorldX: number;
  currWorldY: number;
  predictedPath: Array<{ x: number; y: number }>;
  impactPoint: { x: number; y: number; bodyId: number } | null;
  orbitPreview: { cx: number; cy: number; r: number; targetName: string } | null;
}

export interface InspectorTelemetry {
  id: number;
  name: string;
  type: BodyType;
  classLabel: string;
  mixLabel: string | null;
  mass: number;
  radius: number;
  speed: number;
  tempK: number;
  heatScalar: number;
  deformationPct: number;
  fracturePct: number;
  cratersCount: number;
  lifePct: number;
  lifeStatus: string;
  color: string;
}

export interface SimulationState {
  bodies: CelestialBody[];
  particles: VisualParticle[];
  shockwaves: ShockwaveRing[];
  activeContacts: Set<number>;
  nextId: number;
  simTime: number;
  starPos: { x: number; y: number };
  quality: QualityPreset;
}
