import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Crosshair,
  Eye,
  Flame,
  Grid,
  Hand,
  Home,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { BodyGlyph } from './components/BodyGlyph';
import { CrustRingTelemetry } from './components/CrustRingTelemetry';
import { MainMenu } from './components/MainMenu';
import { renderOverlay } from './sim/overlayRenderer';
import {
  computeBodyHabitability,
  computeBodyMass,
  computeBodyTempK,
  computeCircularOrbit,
  createBody,
  createPreset,
  detonateBody,
  predictTrajectory,
  stepSimulation,
} from './sim/physics';
import {
  BODY_TYPE_META,
  BodyCategory,
  BodyType,
  CameraState,
  CelestialBody,
  InspectorTelemetry,
  LaunchMode,
  PresetId,
  QualityPreset,
  SimulationState,
  SlingshotState,
} from './sim/types';
import { PlanetaryWebGLRenderer } from './sim/webglRenderer';

const PRESETS: Array<{ id: PresetId; label: string }> = [
  { id: 'earth', label: 'Lonely Earth' },
  { id: 'solar', label: 'Solar System' },
  { id: 'empty', label: 'Empty' },
  { id: 'binary', label: 'Binary' },
  { id: 'rogue', label: 'Rogue' },
  { id: 'system', label: 'System' },
  { id: 'shatter', label: 'Swarm' },
];

const MIN_SIM_SPEED = 0.01;
const MAX_SIM_SPEED = 25;

function sliderToSpeed(val: number): number {
  const clamped = Math.max(0, Math.min(1000, val));
  if (Math.abs(clamped - 500) <= 12) return 1;
  if (clamped < 500) {
    return MIN_SIM_SPEED * Math.pow(1 / MIN_SIM_SPEED, clamped / 500);
  }
  return Math.pow(MAX_SIM_SPEED, (clamped - 500) / 500);
}

function speedToSlider(speed: number): number {
  const s = Math.max(MIN_SIM_SPEED, Math.min(MAX_SIM_SPEED, speed));
  if (s <= 1) {
    return Math.round((500 * Math.log(s / MIN_SIM_SPEED)) / Math.log(1 / MIN_SIM_SPEED));
  }
  return Math.round(500 + (500 * Math.log(s)) / Math.log(MAX_SIM_SPEED));
}

function formatSpeed(speed: number): string {
  if (speed < 1) return `${speed.toFixed(2)}x`;
  if (speed < 10) return `${speed.toFixed(1)}x`;
  return `${Math.round(speed)}x`;
}

const LAUNCH_CATEGORIES: Array<'All' | BodyCategory> = [
  'All',
  'Worlds',
  'Small',
  'Stars',
  'Human',
  'Exotic',
];

const ARCHETYPES: Array<{
  type: BodyType;
  label: string;
  category: BodyCategory;
}> = [
  { type: BodyType.Rocky, label: BODY_TYPE_META[BodyType.Rocky].label, category: BODY_TYPE_META[BodyType.Rocky].category },
  { type: BodyType.Ocean, label: BODY_TYPE_META[BodyType.Ocean].label, category: BODY_TYPE_META[BodyType.Ocean].category },
  { type: BodyType.Gas, label: BODY_TYPE_META[BodyType.Gas].label, category: BODY_TYPE_META[BodyType.Gas].category },
  { type: BodyType.Ice, label: BODY_TYPE_META[BodyType.Ice].label, category: BODY_TYPE_META[BodyType.Ice].category },
  { type: BodyType.Molten, label: BODY_TYPE_META[BodyType.Molten].label, category: BODY_TYPE_META[BodyType.Molten].category },
  { type: BodyType.Ringed, label: BODY_TYPE_META[BodyType.Ringed].label, category: BODY_TYPE_META[BodyType.Ringed].category },
  { type: BodyType.Crystal, label: BODY_TYPE_META[BodyType.Crystal].label, category: BODY_TYPE_META[BodyType.Crystal].category },
  { type: BodyType.Moon, label: BODY_TYPE_META[BodyType.Moon].label, category: BODY_TYPE_META[BodyType.Moon].category },
  { type: BodyType.Asteroid, label: BODY_TYPE_META[BodyType.Asteroid].label, category: BODY_TYPE_META[BodyType.Asteroid].category },
  { type: BodyType.Comet, label: BODY_TYPE_META[BodyType.Comet].label, category: BODY_TYPE_META[BodyType.Comet].category },
  { type: BodyType.IronCore, label: BODY_TYPE_META[BodyType.IronCore].label, category: BODY_TYPE_META[BodyType.IronCore].category },
  { type: BodyType.Star, label: BODY_TYPE_META[BodyType.Star].label, category: BODY_TYPE_META[BodyType.Star].category },
  { type: BodyType.RedGiant, label: BODY_TYPE_META[BodyType.RedGiant].label, category: BODY_TYPE_META[BodyType.RedGiant].category },
  { type: BodyType.BlueGiant, label: BODY_TYPE_META[BodyType.BlueGiant].label, category: BODY_TYPE_META[BodyType.BlueGiant].category },
  { type: BodyType.WhiteDwarf, label: BODY_TYPE_META[BodyType.WhiteDwarf].label, category: BODY_TYPE_META[BodyType.WhiteDwarf].category },
  { type: BodyType.NeutronStar, label: BODY_TYPE_META[BodyType.NeutronStar].label, category: BODY_TYPE_META[BodyType.NeutronStar].category },
  { type: BodyType.BlackHole, label: BODY_TYPE_META[BodyType.BlackHole].label, category: BODY_TYPE_META[BodyType.BlackHole].category },
  { type: BodyType.WhiteHole, label: BODY_TYPE_META[BodyType.WhiteHole].label, category: BODY_TYPE_META[BodyType.WhiteHole].category },
  { type: BodyType.DysonSphere, label: BODY_TYPE_META[BodyType.DysonSphere].label, category: BODY_TYPE_META[BodyType.DysonSphere].category },
  { type: BodyType.Antimatter, label: BODY_TYPE_META[BodyType.Antimatter].label, category: BODY_TYPE_META[BodyType.Antimatter].category },
  { type: BodyType.Satellite, label: BODY_TYPE_META[BodyType.Satellite].label, category: BODY_TYPE_META[BodyType.Satellite].category },
  { type: BodyType.SpaceStation, label: BODY_TYPE_META[BodyType.SpaceStation].label, category: BODY_TYPE_META[BodyType.SpaceStation].category },
  { type: BodyType.RingColony, label: BODY_TYPE_META[BodyType.RingColony].label, category: BODY_TYPE_META[BodyType.RingColony].category },
  { type: BodyType.KineticImpactor, label: BODY_TYPE_META[BodyType.KineticImpactor].label, category: BODY_TYPE_META[BodyType.KineticImpactor].category },
];

function computeTelemetry(
  body: CelestialBody,
  bodies: CelestialBody[]
): InspectorTelemetry {
  const meta = BODY_TYPE_META[body.type];
  const speed = Math.hypot(body.vx, body.vy);
  const tempK = computeBodyTempK(body, bodies);
  const hab = computeBodyHabitability(body, bodies);

  const strain =
    Math.abs(body.amp2) +
    Math.abs(body.amp3) +
    Math.abs(body.flatteningAmp) +
    body.crustDamage * 0.85;
  const deformationPct = Math.min(100, strain * 165);

  const mixLabel =
    body.mixAmount >= 0.05
      ? `${BODY_TYPE_META[body.mixType].label} (${Math.round(body.mixAmount * 100)}%)`
      : null;

  return {
    id: body.id,
    name: body.name,
    type: body.type,
    classLabel: body.isDebris ? `${meta.label} Fragment` : meta.label,
    mixLabel,
    mass: body.mass,
    radius: body.radius,
    speed,
    tempK,
    heatScalar: Math.min(1, (body.heat + body.hotSpotIntensity * 0.45) / 1.5),
    deformationPct,
    fracturePct: Math.round(body.fracture * 100),
    cratersCount: body.craters.length,
    lifePct: hab.pct,
    lifeStatus: hab.status,
    color: meta.color,
  };
}

function getInitialQuality(): QualityPreset {
  if (typeof window === 'undefined') return 'high';
  try {
    const saved = window.localStorage.getItem('sandbox_quality_preset');
    if (saved === 'low' || saved === 'high') return saved;
  } catch {
    // ignore storage errors
  }
  return window.innerWidth >= 768 ? 'high' : 'low';
}

export default function App() {
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<PlanetaryWebGLRenderer | null>(null);
  const resizeFnRef = useRef<(() => void) | null>(null);

  const [quality, setQuality] = useState<QualityPreset>(getInitialQuality);
  const simRef = useRef<SimulationState>(createPreset('earth', quality));
  const cameraRef = useRef<CameraState>({ x: 0, y: 0, zoom: 3.8 });
  const slingshotRef = useRef<SlingshotState>({
    active: false,
    startWorldX: 0,
    startWorldY: 0,
    currWorldX: 0,
    currWorldY: 0,
    predictedPath: [],
    impactPoint: null,
    orbitPreview: null,
  });

  // React UI state
  const [showMainMenu, setShowMainMenu] = useState(true);
  const [startPaused, setStartPaused] = useState(false);
  const [activePreset, setActivePreset] = useState<PresetId>('earth');
  const [paused, setPaused] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [showTrails, setShowTrails] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [bloomEnabled, setBloomEnabled] = useState(true);
  const [launchType, setLaunchType] = useState<BodyType>(BodyType.Rocky);
  const [launchCategory, setLaunchCategory] = useState<'All' | BodyCategory>('All');
  const [launchMode, setLaunchMode] = useState<LaunchMode>('single');
  const [touchTool, setTouchTool] = useState<'slingshot' | 'pan'>('slingshot');
  const [mobileSheet, setMobileSheet] = useState<'launcher' | 'inspector' | 'presets' | null>(null);
  const [launcherCollapsed, setLauncherCollapsed] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [launchRadius, setLaunchRadius] = useState(16);
  const [massScale, setMassScale] = useState(1.0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [followSelected, setFollowSelected] = useState(false);
  const [fps, setFps] = useState(60);
  const [zoomLevel, setZoomLevel] = useState(3.8);
  const [bodyCount, setBodyCount] = useState(() => simRef.current.bodies.length);
  const [inspector, setInspector] = useState<InspectorTelemetry | null>(null);
  const [selectedBodyObj, setSelectedBodyObj] = useState<CelestialBody | null>(null);
  const [tempHistory, setTempHistory] = useState<number[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const tempHistRef = useRef<{ id: number | null; samples: number[] }>({ id: null, samples: [] });

  // Refs mirrored for animation loop without re-subscribing
  const pausedRef = useRef(paused);
  const speedRef = useRef(speedMultiplier);
  const trailsRef = useRef(showTrails);
  const gridRef = useRef(showGrid);
  const labelsRef = useRef(showLabels);
  const bloomRef = useRef(bloomEnabled);
  const launchTypeRef = useRef(launchType);
  const launchModeRef = useRef(launchMode);
  const touchToolRef = useRef(touchTool);
  const launchRadiusRef = useRef(launchRadius);
  const massScaleRef = useRef(massScale);
  const selectedIdRef = useRef(selectedId);
  const followRef = useRef(followSelected);
  const qualityRef = useRef(quality);
  const showMainMenuRef = useRef(showMainMenu);

  pausedRef.current = paused;
  speedRef.current = speedMultiplier;
  trailsRef.current = showTrails;
  gridRef.current = showGrid;
  labelsRef.current = showLabels;
  bloomRef.current = bloomEnabled;
  launchTypeRef.current = launchType;
  launchModeRef.current = launchMode;
  touchToolRef.current = touchTool;
  launchRadiusRef.current = launchRadius;
  massScaleRef.current = massScale;
  selectedIdRef.current = selectedId;
  followRef.current = followSelected;
  qualityRef.current = quality;
  showMainMenuRef.current = showMainMenu;

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2600);
  }, []);

  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);
  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearLongPress();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [clearLongPress]);

  const syncSelectionTelemetry = useCallback((body: CelestialBody | null) => {
    if (!body) {
      tempHistRef.current = { id: null, samples: [] };
      setInspector(null);
      setSelectedBodyObj(null);
      setTempHistory([]);
      return;
    }
    const tel = computeTelemetry(body, simRef.current.bodies);
    if (tempHistRef.current.id !== body.id) {
      tempHistRef.current = { id: body.id, samples: [tel.tempK] };
    } else {
      const arr = tempHistRef.current.samples;
      arr.push(tel.tempK);
      if (arr.length > 36) arr.shift();
    }
    setInspector(tel);
    setSelectedBodyObj(body);
    setTempHistory([...tempHistRef.current.samples]);
  }, []);

  const screenToWorld = useCallback((sx: number, sy: number) => {
    const cam = cameraRef.current;
    const w = window.innerWidth;
    const h = window.innerHeight;
    return {
      x: (sx - w * 0.5) / cam.zoom + cam.x,
      y: (sy - h * 0.5) / cam.zoom + cam.y,
    };
  }, []);

  const fitPresetView = useCallback((preset: PresetId) => {
    const isNarrow = window.innerWidth < 640;
    if (preset === 'earth') {
      cameraRef.current = { x: 0, y: 0, zoom: isNarrow ? 2.85 : 3.8 };
    } else if (preset === 'solar') {
      cameraRef.current = { x: 0, y: 0, zoom: isNarrow ? 0.22 : 0.42 };
    } else if (preset === 'empty') {
      cameraRef.current = { x: 0, y: 0, zoom: isNarrow ? 1.25 : 1.5 };
    } else if (preset === 'system') {
      cameraRef.current = { x: 0, y: 0, zoom: isNarrow ? 0.36 : 0.72 };
    } else if (preset === 'binary') {
      cameraRef.current = { x: 0, y: -30, zoom: isNarrow ? 0.65 : 1.05 };
    } else if (preset === 'rogue') {
      cameraRef.current = { x: 110, y: -60, zoom: isNarrow ? 0.42 : 0.72 };
    } else {
      cameraRef.current = { x: 0, y: 0, zoom: isNarrow ? 0.42 : 0.76 };
    }
    setZoomLevel(cameraRef.current.zoom);
  }, []);

  const handleLoadPreset = useCallback(
    (preset: PresetId, silent = false) => {
      simRef.current = createPreset(preset, qualityRef.current);
      setActivePreset(preset);
      setSelectedId(null);
      setFollowSelected(false);
      syncSelectionTelemetry(null);
      setMobileSheet(null);
      setBodyCount(simRef.current.bodies.length);
      fitPresetView(preset);
      if (!silent) {
        const label = PRESETS.find((p) => p.id === preset)?.label ?? preset;
        showToast(`Loaded ${label}`);
      }
    },
    [fitPresetView, showToast, syncSelectionTelemetry]
  );

  const handleChangeQuality = useCallback(
    (next: QualityPreset) => {
      setQuality(next);
      qualityRef.current = next;
      simRef.current.quality = next;
      try {
        window.localStorage.setItem('sandbox_quality_preset', next);
      } catch {
        // ignore storage errors
      }
      resizeFnRef.current?.();
      if (!showMainMenuRef.current) {
        showToast(next === 'high' ? 'Switched to High (Ultra PC)' : 'Switched to Low (Fast)');
      }
    },
    [showToast]
  );

  const handleLaunchFromMenu = useCallback(() => {
    setPaused(startPaused);
    setShowMainMenu(false);
    resizeFnRef.current?.();
  }, [startPaused]);

  const handleResetView = useCallback(() => {
    setFollowSelected(false);
    fitPresetView(activePreset);
    showToast('Camera reset');
  }, [activePreset, fitPresetView, showToast]);

  const handleZoomButton = useCallback((factor: number) => {
    const newZoom = Math.min(18.0, Math.max(0.08, cameraRef.current.zoom * factor));
    cameraRef.current.zoom = newZoom;
    setZoomLevel(newZoom);
  }, []);

  const handleClearDust = useCallback(() => {
    const before = simRef.current.bodies.length;
    simRef.current.bodies = simRef.current.bodies.filter((b) => !b.isDebris);
    simRef.current.particles = [];
    simRef.current.shockwaves = [];
    const removed = before - simRef.current.bodies.length;
    setBodyCount(simRef.current.bodies.length);
    if (selectedIdRef.current && !simRef.current.bodies.some((b) => b.id === selectedIdRef.current)) {
      setSelectedId(null);
      syncSelectionTelemetry(null);
      setFollowSelected(false);
    }
    showToast(removed > 0 ? `Cleared ${removed} debris fragments` : 'Cleared ejecta dust');
  }, [showToast, syncSelectionTelemetry]);

  const handleToggleTrails = useCallback(() => {
    setShowTrails((prev) => {
      const next = !prev;
      if (!next) {
        for (const b of simRef.current.bodies) b.trail = [];
      }
      return next;
    });
  }, []);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIdRef.current === null) return;
    const target = simRef.current.bodies.find((b) => b.id === selectedIdRef.current);
    simRef.current.bodies = simRef.current.bodies.filter((b) => b.id !== selectedIdRef.current);
    setSelectedId(null);
    setFollowSelected(false);
    syncSelectionTelemetry(null);
    setBodyCount(simRef.current.bodies.length);
    if (target) showToast(`Removed ${target.name}`);
  }, [showToast, syncSelectionTelemetry]);

  const handleShatterSelected = useCallback(() => {
    if (selectedIdRef.current === null) return;
    const msg = detonateBody(simRef.current, selectedIdRef.current);
    setSelectedId(null);
    setFollowSelected(false);
    syncSelectionTelemetry(null);
    setBodyCount(simRef.current.bodies.length);
    if (msg) showToast(msg);
  }, [showToast, syncSelectionTelemetry]);

  const keysHeldRef = useRef<Set<string>>(new Set());

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showMainMenuRef.current) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === 'e' || e.key === 'E') {
        e.preventDefault();
        if (!keysHeldRef.current.has('KeyE')) {
          keysHeldRef.current.add('KeyE');
          if (!e.repeat) handleZoomButton(1.12);
        }
      } else if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        if (!keysHeldRef.current.has('KeyQ')) {
          keysHeldRef.current.add('KeyQ');
          if (!e.repeat) handleZoomButton(1 / 1.12);
        }
      } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        keysHeldRef.current.add('PanUp');
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        keysHeldRef.current.add('PanDown');
      } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        keysHeldRef.current.add('PanLeft');
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        keysHeldRef.current.add('PanRight');
      } else if (e.key === 'Shift') {
        keysHeldRef.current.add('Shift');
      } else if (e.code === 'Space') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === 'f' || e.key === 'F') {
        if (selectedIdRef.current !== null) {
          setFollowSelected((prev) => !prev);
        }
      } else if (e.key === 'r' || e.key === 'R') {
        handleResetView();
      } else if (e.key === 'g' || e.key === 'G') {
        setShowGrid((g) => !g);
      } else if (e.key === 'l' || e.key === 'L') {
        setShowLabels((l) => !l);
      } else if (e.key === 't' || e.key === 'T') {
        handleToggleTrails();
      } else if (e.key === 'x' || e.key === 'X') {
        handleShatterSelected();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        handleDeleteSelected();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'e' || e.key === 'E') {
        keysHeldRef.current.delete('KeyE');
      } else if (e.key === 'q' || e.key === 'Q') {
        keysHeldRef.current.delete('KeyQ');
      } else if (e.code === 'KeyW' || e.code === 'ArrowUp') {
        keysHeldRef.current.delete('PanUp');
      } else if (e.code === 'KeyS' || e.code === 'ArrowDown') {
        keysHeldRef.current.delete('PanDown');
      } else if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        keysHeldRef.current.delete('PanLeft');
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        keysHeldRef.current.delete('PanRight');
      } else if (e.key === 'Shift') {
        keysHeldRef.current.delete('Shift');
      }
    };

    const onBlur = () => {
      keysHeldRef.current.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleDeleteSelected, handleResetView, handleShatterSelected, handleToggleTrails, handleZoomButton]);

  // Main WebGL2 + Simulation + 2D Overlay Loop
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    if (!glCanvas || !overlayCanvas) return;

    let renderer: PlanetaryWebGLRenderer;
    try {
      renderer = new PlanetaryWebGLRenderer(glCanvas);
      rendererRef.current = renderer;
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize WebGL2.');
      return;
    }

    const overlayCtx = overlayCanvas.getContext('2d');
    if (!overlayCtx) return;

    fitPresetView('earth');

    let renderScale = 1.0;
    let highFpsStreak = 0;

    const getBaseDpr = (w: number, q: QualityPreset) =>
      q === 'high'
        ? Math.min(window.devicePixelRatio || 1, 2.0)
        : w < 768
          ? 1.0
          : Math.min(window.devicePixelRatio || 1, 1.5);

    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const q = qualityRef.current;
      if (q === 'high') renderScale = 1.0;
      const baseDpr = getBaseDpr(w, q);
      renderer.resize(w, h, baseDpr * renderScale);
      overlayCanvas.width = Math.max(1, Math.floor(w * baseDpr));
      overlayCanvas.height = Math.max(1, Math.floor(h * baseDpr));
      overlayCtx.setTransform(baseDpr, 0, 0, baseDpr, 0, 0);
    };

    resizeFnRef.current = handleResize;
    handleResize();
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let lastTime = performance.now();
    let uiSyncAccum = 0;
    let frameCount = 0;
    let totalFrameTick = 0;
    let fpsAccum = 0;

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      frameCount++;
      totalFrameTick++;
      fpsAccum += rawDt;
      if (fpsAccum >= 0.45) {
        const measuredFps = Math.round(frameCount / fpsAccum);
        setFps(measuredFps);
        frameCount = 0;
        fpsAccum = 0;

        // Automatic 60 FPS GPU fill-rate governor (disabled in High mode to preserve ultra crispness)
        const q = qualityRef.current;
        if (q === 'high') {
          if (renderScale !== 1.0) {
            renderScale = 1.0;
            const w = window.innerWidth;
            renderer.resize(w, window.innerHeight, getBaseDpr(w, q));
          }
        } else if (measuredFps < 48 && renderScale > 0.65) {
          renderScale = Math.max(0.65, Math.round((renderScale - 0.1) * 100) / 100);
          highFpsStreak = 0;
          const w = window.innerWidth;
          renderer.resize(w, window.innerHeight, getBaseDpr(w, q) * renderScale);
        } else if (measuredFps >= 57 && renderScale < 1.0) {
          highFpsStreak++;
          if (highFpsStreak >= 3) {
            renderScale = Math.min(1.0, Math.round((renderScale + 0.05) * 100) / 100);
            highFpsStreak = 0;
            const w = window.innerWidth;
            renderer.resize(w, window.innerHeight, getBaseDpr(w, q) * renderScale);
          }
        } else {
          highFpsStreak = 0;
        }
      }

      const sim = simRef.current;
      if (!pausedRef.current) {
        stepSimulation(sim, rawDt * speedRef.current, trailsRef.current, showToast);
      }

      // Smooth continuous keyboard zoom (E/Q) & camera panning (WASD / Arrow keys)
      if (keysHeldRef.current.has('KeyE')) {
        const curZoom = cameraRef.current.zoom;
        const newZoom = Math.min(18.0, curZoom * (1 + 1.8 * rawDt));
        cameraRef.current.zoom = newZoom;
        setZoomLevel(newZoom);
      } else if (keysHeldRef.current.has('KeyQ')) {
        const curZoom = cameraRef.current.zoom;
        const newZoom = Math.max(0.08, curZoom * (1 - 1.8 * rawDt));
        cameraRef.current.zoom = newZoom;
        setZoomLevel(newZoom);
      }

      const panSpeed = (keysHeldRef.current.has('Shift') ? 680 : 340) / Math.max(0.08, cameraRef.current.zoom);
      let panDx = 0;
      let panDy = 0;
      if (keysHeldRef.current.has('PanLeft')) panDx -= 1;
      if (keysHeldRef.current.has('PanRight')) panDx += 1;
      if (keysHeldRef.current.has('PanUp')) panDy -= 1;
      if (keysHeldRef.current.has('PanDown')) panDy += 1;
      if (panDx !== 0 || panDy !== 0) {
        if (followRef.current) setFollowSelected(false);
        const len = Math.hypot(panDx, panDy);
        cameraRef.current.x += (panDx / len) * panSpeed * rawDt;
        cameraRef.current.y += (panDy / len) * panSpeed * rawDt;
      }

      // Smoothly track selected body if Follow is active
      if (followRef.current && selectedIdRef.current !== null) {
        const target = sim.bodies.find((b) => b.id === selectedIdRef.current);
        if (target) {
          cameraRef.current.x += (target.x - cameraRef.current.x) * 0.16;
          cameraRef.current.y += (target.y - cameraRef.current.y) * 0.16;
        }
      }

      // Refresh trajectory prediction or circular orbit preview
      if (
        slingshotRef.current.active &&
        (slingshotRef.current.predictedPath.length === 0 || (totalFrameTick & 1) === 0)
      ) {
        const sl = slingshotRef.current;
        const isOrbit = launchModeRef.current === 'orbit' || keysHeldRef.current.has('Shift');
        if (isOrbit) {
          const orb = computeCircularOrbit(sim.bodies, sl.startWorldX, sl.startWorldY);
          sl.orbitPreview = orb
            ? { cx: orb.target.x, cy: orb.target.y, r: orb.orbitRadius, targetName: orb.target.name }
            : null;
          sl.predictedPath = [];
          sl.impactPoint = null;
        } else {
          sl.orbitPreview = null;
          const dragScale = 1.35 * Math.max(1.0, Math.sqrt(cameraRef.current.zoom));
          const vx = (sl.startWorldX - sl.currWorldX) * dragScale;
          const vy = (sl.startWorldY - sl.currWorldY) * dragScale;
          const pred = predictTrajectory(
            sim.bodies,
            sl.startWorldX,
            sl.startWorldY,
            vx,
            vy,
            launchRadiusRef.current
          );
          sl.predictedPath = pred.path;
          sl.impactPoint = pred.impactPoint;
        }
      }

      const w = window.innerWidth;
      const h = window.innerHeight;
      const wallSec = now * 0.001;
      renderer.render(sim, cameraRef.current, w, h, wallSec, bloomRef.current);
      renderOverlay(
        overlayCtx,
        w,
        h,
        sim,
        cameraRef.current,
        trailsRef.current,
        gridRef.current,
        labelsRef.current,
        selectedIdRef.current,
        slingshotRef.current,
        launchTypeRef.current,
        launchRadiusRef.current,
        wallSec
      );

      // Sync React inspector & counter at ~12 Hz to avoid unnecessary DOM thrash
      uiSyncAccum += rawDt;
      if (uiSyncAccum >= 0.085) {
        uiSyncAccum = 0;
        setBodyCount(sim.bodies.length);
        if (selectedIdRef.current !== null) {
          const sel = sim.bodies.find((b) => b.id === selectedIdRef.current);
          if (sel) {
            syncSelectionTelemetry(sel);
          } else {
            setSelectedId(null);
            syncSelectionTelemetry(null);
            setFollowSelected(false);
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      resizeFnRef.current = null;
      renderer.dispose();
    };
  }, [fitPresetView, showToast, syncSelectionTelemetry]);

  // Pointer & multi-touch interaction state for Pinch-Zoom / Pan / Select / Slingshot
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);
  const interactionRef = useRef<{
    mode: 'none' | 'pan' | 'slingshot' | 'maybeSelect' | 'pinch';
    pointerId: number;
    startClientX: number;
    startClientY: number;
    lastClientX: number;
    lastClientY: number;
    hitBodyId: number | null;
  }>({
    mode: 'none',
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    lastClientX: 0,
    lastClientY: 0,
    hitBodyId: null,
  });

  const findBodyAtWorld = (wx: number, wy: number, isTouch = false): CelestialBody | null => {
    const pad = (isTouch ? 22 : 12) / cameraRef.current.zoom;
    let closest: CelestialBody | null = null;
    let minD = Infinity;
    for (const b of simRef.current.bodies) {
      const d = Math.hypot(b.x - wx, b.y - wy);
      if (d <= b.radius + pad && d < minD) {
        minD = d;
        closest = b;
      }
    }
    return closest;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = glCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    clearLongPress();
    longPressTriggeredRef.current = false;

    if (activePointersRef.current.size >= 2) {
      slingshotRef.current.active = false;
      slingshotRef.current.predictedPath = [];
      slingshotRef.current.impactPoint = null;
      const pts = Array.from(activePointersRef.current.values());
      const p0 = pts[0];
      const p1 = pts[1];
      pinchStateRef.current = {
        dist: Math.hypot(p1.x - p0.x, p1.y - p0.y),
        midX: (p0.x + p1.x) * 0.5,
        midY: (p0.y + p1.y) * 0.5,
      };
      interactionRef.current.mode = 'pinch';
      interactionRef.current.pointerId = -1;
      return;
    }

    setMobileSheet(null);

    const isExplicitPan = e.button === 1 || e.button === 2 || e.altKey;
    if (isExplicitPan) {
      setFollowSelected(false);
      interactionRef.current = {
        mode: 'pan',
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        lastClientX: e.clientX,
        lastClientY: e.clientY,
        hitBodyId: null,
      };
      return;
    }

    if (e.button === 0) {
      const isTouch = e.pointerType === 'touch';
      const world = screenToWorld(e.clientX, e.clientY);
      const hit = findBodyAtWorld(world.x, world.y, isTouch);
      if (hit) {
        const hitId = hit.id;
        const hitName = hit.name;
        interactionRef.current = {
          mode: 'maybeSelect',
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          lastClientX: e.clientX,
          lastClientY: e.clientY,
          hitBodyId: hitId,
        };
        longPressTimerRef.current = window.setTimeout(() => {
          longPressTimerRef.current = null;
          const cur = interactionRef.current;
          if (cur.mode === 'maybeSelect' && cur.hitBodyId === hitId) {
            const target = simRef.current.bodies.find((b) => b.id === hitId);
            if (target) {
              longPressTriggeredRef.current = true;
              setSelectedId(hitId);
              syncSelectionTelemetry(target);
              setFollowSelected(true);
              showToast(`Following ${hitName}`);
            }
          }
        }, 380);
      } else if (touchToolRef.current === 'pan') {
        setFollowSelected(false);
        interactionRef.current = {
          mode: 'pan',
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          lastClientX: e.clientX,
          lastClientY: e.clientY,
          hitBodyId: null,
        };
      } else {
        slingshotRef.current = {
          active: true,
          startWorldX: world.x,
          startWorldY: world.y,
          currWorldX: world.x,
          currWorldY: world.y,
          predictedPath: [],
          impactPoint: null,
          orbitPreview: null,
        };
        interactionRef.current = {
          mode: 'slingshot',
          pointerId: e.pointerId,
          startClientX: e.clientX,
          startClientY: e.clientY,
          lastClientX: e.clientX,
          lastClientY: e.clientY,
          hitBodyId: null,
        };
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size >= 2 && interactionRef.current.mode === 'pinch') {
      const pts = Array.from(activePointersRef.current.values());
      const p0 = pts[0];
      const p1 = pts[1];
      const newDist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const newMidX = (p0.x + p1.x) * 0.5;
      const newMidY = (p0.y + p1.y) * 0.5;
      const prev = pinchStateRef.current;

      if (prev && prev.dist > 8 && newDist > 8) {
        const oldZoom = cameraRef.current.zoom;
        const newZoom = Math.min(18.0, Math.max(0.08, oldZoom * (newDist / prev.dist)));
        if (!followRef.current) {
          const w = window.innerWidth;
          const h = window.innerHeight;
          const wxBefore = (prev.midX - w * 0.5) / oldZoom + cameraRef.current.x;
          const wyBefore = (prev.midY - h * 0.5) / oldZoom + cameraRef.current.y;
          cameraRef.current.zoom = newZoom;
          const wxAfter = (newMidX - w * 0.5) / newZoom + cameraRef.current.x;
          const wyAfter = (newMidY - h * 0.5) / newZoom + cameraRef.current.y;
          cameraRef.current.x += wxBefore - wxAfter;
          cameraRef.current.y += wyBefore - wyAfter;
        } else {
          cameraRef.current.zoom = newZoom;
        }
        setZoomLevel(newZoom);
      }
      pinchStateRef.current = { dist: newDist, midX: newMidX, midY: newMidY };
      return;
    }

    const inter = interactionRef.current;
    if (inter.mode === 'none' || inter.pointerId !== e.pointerId) return;

    if (inter.mode === 'maybeSelect') {
      const moved = Math.hypot(e.clientX - inter.startClientX, e.clientY - inter.startClientY);
      if (moved >= 8) {
        clearLongPress();
        if (touchToolRef.current === 'pan') {
          setFollowSelected(false);
          inter.mode = 'pan';
          inter.lastClientX = e.clientX;
          inter.lastClientY = e.clientY;
        }
      }
    } else if (inter.mode === 'pan') {
      const dx = e.clientX - inter.lastClientX;
      const dy = e.clientY - inter.lastClientY;
      cameraRef.current.x -= dx / cameraRef.current.zoom;
      cameraRef.current.y -= dy / cameraRef.current.zoom;
      inter.lastClientX = e.clientX;
      inter.lastClientY = e.clientY;
    } else if (inter.mode === 'slingshot') {
      const world = screenToWorld(e.clientX, e.clientY);
      slingshotRef.current.currWorldX = world.x;
      slingshotRef.current.currWorldY = world.y;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }
    clearLongPress();
    const inter = interactionRef.current;

    if (inter.mode === 'pinch') {
      if (activePointersRef.current.size === 0) {
        interactionRef.current.mode = 'none';
        interactionRef.current.pointerId = -1;
      }
      return;
    }

    if (inter.mode === 'none' || inter.pointerId !== e.pointerId) return;

    if (inter.mode === 'maybeSelect' && inter.hitBodyId !== null) {
      if (!longPressTriggeredRef.current) {
        const distMoved = Math.hypot(
          e.clientX - inter.startClientX,
          e.clientY - inter.startClientY
        );
        if (distMoved < 10) {
          setSelectedId(inter.hitBodyId);
          const found = simRef.current.bodies.find((b) => b.id === inter.hitBodyId);
          if (found) {
            syncSelectionTelemetry(found);
            if (window.innerWidth < 768) {
              setMobileSheet('inspector');
            }
          }
        }
      }
    } else if (inter.mode === 'slingshot') {
      const sl = slingshotRef.current;
      const dragDistPx = Math.hypot(
        e.clientX - inter.startClientX,
        e.clientY - inter.startClientY
      );
      const isOrbitMode = launchModeRef.current === 'orbit' || e.shiftKey;

      if (isOrbitMode) {
        const orb = computeCircularOrbit(simRef.current.bodies, sl.startWorldX, sl.startWorldY);
        const newBody = createBody({
          id: simRef.current.nextId++,
          type: launchTypeRef.current,
          x: sl.startWorldX,
          y: sl.startWorldY,
          vx: orb ? orb.vx : 0,
          vy: orb ? orb.vy : 0,
          radius: launchRadiusRef.current,
          massScale: massScaleRef.current,
        });
        simRef.current.bodies.push(newBody);
        setSelectedId(newBody.id);
        syncSelectionTelemetry(newBody);
        setBodyCount(simRef.current.bodies.length);
        showToast(orb ? `${newBody.name} placed in ${orb.target.name} orbit` : `Spawned ${newBody.name}`);
      } else if (dragDistPx < 4) {
        setSelectedId(null);
        syncSelectionTelemetry(null);
        setFollowSelected(false);
      } else {
        const dragScale = 1.35 * Math.max(1.0, Math.sqrt(cameraRef.current.zoom));
        const vx = (sl.startWorldX - sl.currWorldX) * dragScale;
        const vy = (sl.startWorldY - sl.currWorldY) * dragScale;

        if (launchModeRef.current === 'volley') {
          const count = 6;
          const r = Math.max(5, launchRadiusRef.current * 0.52);
          const spd = Math.hypot(vx, vy) || 1;
          const dirX = vx / spd;
          const dirY = vy / spd;
          const perpX = -dirY;
          const perpY = dirX;
          const spacing = r * 2.45;
          const spawned: CelestialBody[] = [];

          for (let i = 0; i < count; i++) {
            const offsetIdx = i - (count - 1) * 0.5;
            const stagger = (i % 2 === 0 ? -1 : 1) * r * 1.1;
            const angleFan = offsetIdx * 0.055;
            const cosA = Math.cos(angleFan);
            const sinA = Math.sin(angleFan);
            const fvx = vx * cosA - vy * sinA;
            const fvy = vx * sinA + vy * cosA;

            const body = createBody({
              id: simRef.current.nextId++,
              type: launchTypeRef.current,
              x: sl.startWorldX + perpX * offsetIdx * spacing + dirX * stagger,
              y: sl.startWorldY + perpY * offsetIdx * spacing + dirY * stagger,
              vx: fvx,
              vy: fvy,
              radius: r,
              massScale: massScaleRef.current,
              angularVelocity: (Math.random() - 0.5) * 2.5,
            });
            simRef.current.bodies.push(body);
            spawned.push(body);
          }

          const lead = spawned[2] ?? spawned[0];
          if (lead) {
            setSelectedId(lead.id);
            syncSelectionTelemetry(lead);
          }
          setBodyCount(simRef.current.bodies.length);
          showToast(`Launched ${BODY_TYPE_META[launchTypeRef.current].label} volley (6x)`);
        } else {
          const newBody = createBody({
            id: simRef.current.nextId++,
            type: launchTypeRef.current,
            x: sl.startWorldX,
            y: sl.startWorldY,
            vx,
            vy,
            radius: launchRadiusRef.current,
            massScale: massScaleRef.current,
          });
          simRef.current.bodies.push(newBody);
          setSelectedId(newBody.id);
          syncSelectionTelemetry(newBody);
          setBodyCount(simRef.current.bodies.length);
          showToast(`Launched ${newBody.name}`);
        }
      }
      slingshotRef.current.active = false;
      slingshotRef.current.predictedPath = [];
      slingshotRef.current.impactPoint = null;
      slingshotRef.current.orbitPreview = null;
    }

    longPressTriggeredRef.current = false;
    interactionRef.current.mode = 'none';
    interactionRef.current.pointerId = -1;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const zoomFactor = e.deltaY < 0 ? 1.13 : 1 / 1.13;
    const oldZoom = cameraRef.current.zoom;
    const newZoom = Math.min(18.0, Math.max(0.08, oldZoom * zoomFactor));

    if (!followRef.current) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const wxBefore = (e.clientX - w * 0.5) / oldZoom + cameraRef.current.x;
      const wyBefore = (e.clientY - h * 0.5) / oldZoom + cameraRef.current.y;
      cameraRef.current.zoom = newZoom;
      const wxAfter = (e.clientX - w * 0.5) / newZoom + cameraRef.current.x;
      const wyAfter = (e.clientY - h * 0.5) / newZoom + cameraRef.current.y;
      cameraRef.current.x += wxBefore - wxAfter;
      cameraRef.current.y += wyBefore - wyAfter;
    } else {
      cameraRef.current.zoom = newZoom;
    }
    setZoomLevel(newZoom);
  };

  const previewMass = computeBodyMass(launchRadius, launchType, massScale);
  const activePresetLabel = PRESETS.find((p) => p.id === activePreset)?.label ?? activePreset;
  const activeArch = ARCHETYPES.find((a) => a.type === launchType) ?? ARCHETYPES[0];
  const filteredArchetypes =
    launchCategory === 'All'
      ? ARCHETYPES
      : ARCHETYPES.filter((a) => a.category === launchCategory);

  const speedSliderValue = speedToSlider(speedMultiplier);
  const handleSpeedSliderChange = (rawVal: number) => {
    setSpeedMultiplier(sliderToSpeed(rawVal));
  };

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-[#05070d] text-slate-100 select-none">
      {/* Main WebGL2 HDR Planet, Lensing, Bloom & Shockwave Canvas */}
      <canvas
        ref={glCanvasRef}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className={`block w-full h-full touch-none ${
          touchTool === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
        }`}
      />

      {/* Crisp 2D Observatory Overlay Canvas */}
      <canvas
        ref={overlayCanvasRef}
        className="fixed inset-0 w-full h-full pointer-events-none z-10"
      />

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070d]/95 p-6">
          <div className="max-w-md rounded-xl border border-rose-500/40 bg-slate-950 p-6 text-center">
            <h1 className="font-display text-base font-semibold text-rose-300 mb-2">
              WebGL2 Context Unavailable
            </h1>
            <p className="text-sm text-slate-300">{webglError}</p>
          </div>
        </div>
      )}

      {showMainMenu && (
        <MainMenu
          activePreset={activePreset}
          quality={quality}
          startPaused={startPaused}
          showTrails={showTrails}
          showGrid={showGrid}
          bloomEnabled={bloomEnabled}
          onSelectPreset={(preset) => handleLoadPreset(preset, true)}
          onChangeQuality={handleChangeQuality}
          onToggleStartPaused={() => setStartPaused((p) => !p)}
          onToggleTrails={handleToggleTrails}
          onToggleGrid={() => setShowGrid((g) => !g)}
          onToggleBloom={() => setBloomEnabled((b) => !b)}
          onLaunch={handleLaunchFromMenu}
        />
      )}

      {!showMainMenu && (
        <>
          {/* Non-blocking Status Notification (Mobile only) */}
          <div
            className={`fixed top-[100px] left-1/2 -translate-x-1/2 z-30 md:hidden pointer-events-none transition-opacity duration-200 px-3.5 py-1.5 rounded-lg hud-panel border-sky-400/35 text-xs font-mono-tech text-sky-200 whitespace-nowrap max-w-[90vw] truncate ${
              toastMsg ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {toastMsg ?? ''}
          </div>

          {/* MOBILE TOP BAR (< 768px) */}
          <header className="fixed top-2.5 left-2.5 right-2.5 z-20 flex md:hidden items-center justify-between gap-1.5 pointer-events-none">
            <div className="pointer-events-auto flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setMobileSheet(null);
                  setShowMainMenu(true);
                }}
                aria-label="Main Menu"
                title="Main Menu"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hud-panel text-slate-300 hover:text-white shrink-0 cursor-pointer"
              >
                <Home className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setMobileSheet((s) => (s === 'presets' ? null : 'presets'))}
                className="min-h-[40px] px-3 rounded-xl hud-panel text-xs font-medium text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="font-display">{activePresetLabel}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    mobileSheet === 'presets' ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            <div className="pointer-events-auto flex items-center gap-1 hud-panel rounded-xl p-1 shrink-0">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Resume simulation' : 'Pause simulation'}
            className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1 ${
              paused
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                : 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
            }`}
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{paused ? 'Play' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetView}
            title="Reset camera view"
            aria-label="Reset camera view"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* MOBILE SPEED SLIDER STRIP (< 768px) */}
      <div className="fixed top-[54px] left-2.5 right-2.5 z-20 flex md:hidden items-center gap-2.5 hud-panel rounded-xl px-3 py-1.5">
        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 shrink-0">
          Slow
        </span>
        <input
          type="range"
          aria-label="Simulation speed"
          min={0}
          max={1000}
          step={1}
          value={speedSliderValue}
          onChange={(e) => handleSpeedSliderChange(Number(e.target.value))}
          className="sandbox-slider flex-1 min-w-0"
        />
        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 shrink-0">
          Fast
        </span>
        <button
          type="button"
          onClick={() => setSpeedMultiplier(1)}
          title="Reset speed to 1.0x"
          className="min-w-[46px] text-right text-xs font-mono-tech text-sky-200 active:text-white shrink-0 cursor-pointer"
        >
          {formatSpeed(speedMultiplier)}
        </button>
      </div>

      {/* MOBILE BOTTOM THUMB DOCK (< 768px) */}
      <nav
        aria-label="Mobile controls"
        className="fixed bottom-0 left-0 right-0 z-20 md:hidden px-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] pointer-events-none"
      >
        <div className="pointer-events-auto hud-panel rounded-2xl p-1.5 flex items-center gap-1.5">
          <div className="flex items-center bg-slate-900/85 rounded-xl p-0.5 border border-slate-800/80 shrink-0">
            <button
              type="button"
              onClick={() => setTouchTool('slingshot')}
              title="Drag to slingshot"
              className={`min-h-[42px] px-2.5 rounded-[10px] text-xs font-medium whitespace-nowrap inline-flex items-center gap-1 transition-colors cursor-pointer ${
                touchTool === 'slingshot'
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                  : 'text-slate-400 border border-transparent'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>Shoot</span>
            </button>
            <button
              type="button"
              onClick={() => setTouchTool('pan')}
              title="Drag to pan camera"
              className={`min-h-[42px] px-2.5 rounded-[10px] text-xs font-medium whitespace-nowrap inline-flex items-center gap-1 transition-colors cursor-pointer ${
                touchTool === 'pan'
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                  : 'text-slate-400 border border-transparent'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>Pan</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileSheet((s) => (s === 'launcher' ? null : 'launcher'))}
            className={`min-h-[44px] flex-1 min-w-0 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              mobileSheet === 'launcher'
                ? 'bg-sky-500/20 border-sky-400/45 text-sky-100'
                : 'bg-slate-900/75 border-slate-800 text-slate-200'
            }`}
          >
            <BodyGlyph type={activeArch.type} size={18} className="shrink-0" />
            <span className="truncate">
              {activeArch.label}
              {launchMode === 'volley' ? ' 6x' : launchMode === 'orbit' ? ' Orbit' : ''}
            </span>
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setMobileSheet((s) => (s === 'inspector' ? null : 'inspector'))}
            className={`min-h-[44px] max-w-[118px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              mobileSheet === 'inspector'
                ? 'bg-sky-500/20 border-sky-400/45 text-sky-100'
                : inspector
                  ? 'bg-slate-900/75 border-sky-500/35 text-sky-200'
                  : 'bg-slate-900/75 border-slate-800 text-slate-400'
            }`}
          >
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{inspector ? inspector.name : 'Inspect'}</span>
          </button>
        </div>
      </nav>

      {/* MOBILE BOTTOM SHEETS (< 768px) */}
      {mobileSheet === 'presets' && (
        <div className="fixed top-[102px] left-2.5 right-2.5 z-30 md:hidden max-h-[calc(100dvh-188px)] overflow-y-auto hud-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-100">Scenarios</h2>
            <button
              type="button"
              onClick={() => setMobileSheet(null)}
              aria-label="Close scenarios"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {PRESETS.map((p) => {
              const active = activePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleLoadPreset(p.id)}
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-medium border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-500/20 text-sky-100 border-sky-400/45'
                      : 'bg-slate-900/70 text-slate-300 border-slate-800'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-800/90">
            <button
              type="button"
              onClick={handleToggleTrails}
              className={`min-h-[38px] px-2 rounded-lg text-xs font-medium border cursor-pointer ${
                showTrails ? 'text-sky-200 bg-sky-500/15 border-sky-400/35' : 'text-slate-400 border-slate-800'
              }`}
            >
              Trails
            </button>
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              className={`min-h-[38px] px-2 rounded-lg text-xs font-medium border cursor-pointer ${
                showGrid ? 'text-sky-200 bg-sky-500/15 border-sky-400/35' : 'text-slate-400 border-slate-800'
              }`}
            >
              Grid
            </button>
            <button
              type="button"
              onClick={() => setShowLabels((l) => !l)}
              className={`min-h-[38px] px-2 rounded-lg text-xs font-medium border cursor-pointer ${
                showLabels ? 'text-sky-200 bg-sky-500/15 border-sky-400/35' : 'text-slate-400 border-slate-800'
              }`}
            >
              Labels
            </button>
            <button
              type="button"
              onClick={() => setBloomEnabled((b) => !b)}
              className={`min-h-[38px] px-2 rounded-lg text-xs font-medium border cursor-pointer ${
                bloomEnabled ? 'text-amber-200 bg-amber-500/15 border-amber-400/35' : 'text-slate-400 border-slate-800'
              }`}
            >
              Bloom
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/90">
            <span className="text-xs text-slate-400">Visual &amp; Destruction Preset</span>
            <div className="flex items-center gap-1 bg-slate-900/85 rounded-lg p-0.5 border border-slate-800/80">
              <button
                type="button"
                onClick={() => handleChangeQuality('low')}
                className={`min-h-[32px] px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  quality === 'low'
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                    : 'text-slate-400 border border-transparent'
                }`}
              >
                Low
              </button>
              <button
                type="button"
                onClick={() => handleChangeQuality('high')}
                className={`min-h-[32px] px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  quality === 'high'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                    : 'text-slate-400 border border-transparent'
                }`}
              >
                High
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800/90 text-xs font-mono-tech text-slate-300">
            <span>
              <span className="text-emerald-300">{fps}</span> FPS ·{' '}
              <span className="text-sky-300">{bodyCount}</span> bodies
            </span>
            <span>{zoomLevel.toFixed(2)}x zoom</span>
          </div>
        </div>
      )}

      {mobileSheet === 'launcher' && (
        <div className="fixed left-2.5 right-2.5 bottom-[74px] z-30 md:hidden max-h-[calc(100dvh-180px)] overflow-y-auto hud-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">Body Launcher</h2>
              <p className="text-[11px] text-slate-400">
                Pinch to zoom · Hold body to follow
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleClearDust}
                className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium bg-white/5 text-slate-300 border border-slate-700/80 whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-amber-300" />
                <span>Clear Dust</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileSheet(null)}
                aria-label="Close launcher"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {LAUNCH_CATEGORIES.map((cat) => {
              const active = launchCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setLaunchCategory(cat)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-500/20 border-sky-400/45 text-sky-100'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-4 gap-1.5 max-h-[168px] overflow-y-auto pr-0.5">
            {filteredArchetypes.map((arch) => {
              const active = launchType === arch.type;
              return (
                <button
                  key={arch.type}
                  type="button"
                  onClick={() => setLaunchType(arch.type)}
                  className={`min-h-[50px] flex flex-col items-center justify-center gap-1 px-1.5 py-1.5 rounded-xl border text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                      : 'bg-slate-900/70 border-slate-800 text-slate-300'
                  }`}
                >
                  <BodyGlyph type={arch.type} size={20} className="shrink-0" />
                  <span className="w-full truncate text-center leading-tight">{arch.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-400">Launch Mode</span>
            <div className="flex items-center gap-1 bg-slate-900/85 rounded-xl p-1 border border-slate-800/80">
              <button
                type="button"
                onClick={() => setLaunchMode('single')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  launchMode === 'single'
                    ? 'bg-sky-500/25 text-sky-200 border border-sky-400/35'
                    : 'text-slate-400 border border-transparent'
                }`}
              >
                Single
              </button>
              <button
                type="button"
                onClick={() => setLaunchMode('volley')}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  launchMode === 'volley'
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                    : 'text-slate-400 border border-transparent'
                }`}
              >
                Volley 6x
              </button>
              <button
                type="button"
                onClick={() => setLaunchMode('orbit')}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  launchMode === 'orbit'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                    : 'text-slate-400 border border-transparent'
                }`}
              >
                Orbit
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400">Radius</span>
                <span className="font-mono-tech text-slate-200">{launchRadius} px</span>
              </div>
              <input
                type="range"
                min={2}
                max={72}
                step={1}
                value={launchRadius}
                onChange={(e) => setLaunchRadius(Number(e.target.value))}
                className="sandbox-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400">Mass Scale</span>
                <span className="font-mono-tech text-slate-200">{massScale.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={5.0}
                step={0.1}
                value={massScale}
                onChange={(e) => setMassScale(Number(e.target.value))}
                className="sandbox-slider w-full"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800/90 text-xs">
            <div className="flex items-center gap-1 bg-slate-900/80 rounded-lg p-0.5 border border-slate-800/80">
              <button
                type="button"
                onClick={() => handleZoomButton(1 / 1.3)}
                aria-label="Zoom out"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md text-slate-300 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 font-mono-tech text-slate-200">{zoomLevel.toFixed(1)}x</span>
              <button
                type="button"
                onClick={() => handleZoomButton(1.3)}
                aria-label="Zoom in"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md text-slate-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <span className="font-mono-tech text-slate-300">
              {previewMass < 10 ? previewMass.toFixed(1) : Math.round(previewMass).toLocaleString()} M⊕
            </span>
          </div>
        </div>
      )}

      {mobileSheet === 'inspector' && (
        <div className="fixed left-2.5 right-2.5 bottom-[74px] z-30 md:hidden max-h-[calc(100dvh-180px)] overflow-y-auto hud-panel rounded-2xl p-4">
          <div className="flex items-center justify-between border-b border-slate-800/90 pb-2.5 mb-3 gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {inspector ? (
                <BodyGlyph type={inspector.type} size={20} className="shrink-0" />
              ) : (
                <Eye className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <h3 className="font-display text-sm font-semibold text-slate-100 truncate">
                {inspector ? inspector.name : 'Body Inspector'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setMobileSheet(null)}
              aria-label="Close inspector"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {inspector ? (
            <div className="space-y-2.5 text-xs">
              <div className="grid grid-cols-3 gap-2 pb-1">
                <button
                  type="button"
                  onClick={() => setFollowSelected((f) => !f)}
                  className={`min-h-[42px] px-2 rounded-xl text-xs font-medium border inline-flex items-center justify-center gap-1 cursor-pointer ${
                    followSelected
                      ? 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                      : 'bg-slate-900/75 text-slate-300 border-slate-700/80'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{followSelected ? 'Following' : 'Follow'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleShatterSelected();
                    setMobileSheet(null);
                  }}
                  className="min-h-[42px] px-2 rounded-xl text-xs font-medium border inline-flex items-center justify-center gap-1 bg-orange-500/15 text-orange-200 border-orange-400/35 cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>Shatter</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleDeleteSelected();
                    setMobileSheet(null);
                  }}
                  className="min-h-[42px] px-2 rounded-xl text-xs font-medium border inline-flex items-center justify-center gap-1 bg-rose-500/10 text-rose-300 border-rose-500/30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-400">Class</span>
                <span className="font-mono-tech text-slate-200">{inspector.classLabel}</span>
              </div>
              {inspector.mixLabel && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Mixed In</span>
                  <span className="font-mono-tech text-cyan-300">{inspector.mixLabel}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-400">Mass · Radius</span>
                <span className="font-mono-tech text-slate-200">
                  {inspector.mass < 10
                    ? inspector.mass.toFixed(1)
                    : Math.round(inspector.mass).toLocaleString()}{' '}
                  M⊕ · {inspector.radius.toFixed(1)} px
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Orbital Speed</span>
                <span className="font-mono-tech text-slate-200">{inspector.speed.toFixed(1)} u/s</span>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Life Likelihood</span>
                  <span
                    className={`font-mono-tech ${
                      inspector.lifePct >= 50
                        ? 'text-emerald-300'
                        : inspector.lifePct > 0
                          ? 'text-cyan-300'
                          : 'text-slate-400'
                    }`}
                  >
                    {inspector.lifePct.toFixed(1)}% · {inspector.lifeStatus}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 via-emerald-400 to-lime-300"
                    style={{ width: `${Math.max(inspector.lifePct > 0 ? 3 : 0, inspector.lifePct)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Surface Temp</span>
                  <span className="font-mono-tech text-amber-300">
                    {inspector.tempK.toLocaleString()} K
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 via-orange-500 to-yellow-200"
                    style={{ width: `${Math.max(4, inspector.heatScalar * 100)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Tidal &amp; Crater Strain</span>
                  <span className="font-mono-tech text-sky-300">
                    {inspector.deformationPct.toFixed(1)}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 to-indigo-400"
                    style={{ width: `${Math.min(100, inspector.deformationPct)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-400">Crust Fracture</span>
                  <span className="font-mono-tech text-rose-300">{inspector.fracturePct}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-rose-500"
                    style={{ width: `${Math.min(100, inspector.fracturePct)}%` }}
                  />
                </div>
              </div>

              {selectedBodyObj && (
                <CrustRingTelemetry body={selectedBodyObj} tempHistory={tempHistory} />
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400 leading-relaxed">
              Tap any planet, star, craft, or fragment in space to inspect its habitability,
              temperature, and structural strain, or press and hold to follow it.
            </p>
          )}
        </div>
      )}

      {/* DESKTOP ZERO-OVERLAP HUD SHELL (>= 768px) */}
      <div className="fixed inset-0 z-20 hidden md:flex flex-col justify-between p-3 pointer-events-none">
        {/* Row 1: Single-Line Top Telemetry & Preset Bar */}
        <header className="flex items-center justify-between gap-2 shrink-0 min-w-0">
          {/* Scenario Presets + Main Menu Button */}
          <div className="pointer-events-auto flex items-center gap-0.5 hud-panel rounded-xl p-1 overflow-x-auto max-w-[46vw]">
            <button
              type="button"
              onClick={() => setShowMainMenu(true)}
              title="Open Main Menu"
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 text-slate-200 hover:text-white bg-slate-800/70 hover:bg-slate-700/75 border border-slate-700/70 transition-colors inline-flex items-center gap-1.5 mr-0.5 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-sky-300" />
              <span>Menu</span>
            </button>
            {PRESETS.map((p) => {
              const active = activePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleLoadPreset(p.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                      : 'text-slate-300 hover:text-white hover:bg-white/5 border border-transparent'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Time Controls, Visual Layer Toggles & Live Telemetry */}
          <div className="pointer-events-auto flex items-center gap-1.5 hud-panel rounded-xl px-2 py-1 shrink-0">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                paused
                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35 hover:bg-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-200 border border-amber-400/35 hover:bg-amber-500/30'
              }`}
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{paused ? 'Resume' : 'Pause'}</span>
            </button>

            <div className="flex items-center gap-1.5 bg-slate-900/80 rounded-lg px-2 py-1 border border-slate-800/80">
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 hidden xl:inline select-none">
                Slow
              </span>
              <input
                type="range"
                aria-label="Simulation speed"
                min={0}
                max={1000}
                step={1}
                value={speedSliderValue}
                onChange={(e) => handleSpeedSliderChange(Number(e.target.value))}
                className="sandbox-slider w-16 lg:w-24"
              />
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 hidden xl:inline select-none">
                Fast
              </span>
              <button
                type="button"
                onClick={() => setSpeedMultiplier(1)}
                title="Reset speed to 1.0x"
                className="min-w-[40px] text-right text-xs font-mono-tech text-sky-200 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                {formatSpeed(speedMultiplier)}
              </button>
            </div>

            {/* Observatory Layer Toggles */}
            <div className="flex items-center gap-0.5 bg-slate-900/80 rounded-lg p-0.5 border border-slate-800/80">
              <button
                type="button"
                onClick={handleToggleTrails}
                title="Toggle orbital trails"
                className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  showTrails
                    ? 'text-sky-200 bg-sky-500/18 border border-sky-400/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                Trails
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                title="Toggle coordinate grid (G)"
                className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  showGrid
                    ? 'text-sky-200 bg-sky-500/18 border border-sky-400/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Grid className="w-3 h-3" />
                <span className="hidden lg:inline">Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLabels((l) => !l)}
                title="Toggle body labels (L)"
                className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  showLabels
                    ? 'text-sky-200 bg-sky-500/18 border border-sky-400/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Tag className="w-3 h-3" />
                <span className="hidden lg:inline">Labels</span>
              </button>
              <button
                type="button"
                onClick={() => setBloomEnabled((b) => !b)}
                title="Toggle HDR optical bloom"
                className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  bloomEnabled
                    ? 'text-amber-200 bg-amber-500/18 border border-amber-400/30'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Sun className="w-3 h-3" />
                <span className="hidden xl:inline">Bloom</span>
              </button>
              <button
                type="button"
                onClick={() => handleChangeQuality(quality === 'high' ? 'low' : 'high')}
                title={`Graphics Preset: ${quality === 'high' ? 'High (Ultra PC)' : 'Low (Fast)'}`}
                className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1 ${
                  quality === 'high'
                    ? 'text-sky-200 bg-sky-500/20 border border-sky-400/40'
                    : 'text-amber-200 bg-amber-500/15 border border-amber-400/35'
                }`}
              >
                {quality === 'high' ? <Sparkles className="w-3 h-3" /> : <Zap className="w-3 h-3" />}
                <span>{quality === 'high' ? 'High' : 'Low'}</span>
              </button>
            </div>

            <div className="flex items-center gap-0.5 bg-slate-900/80 rounded-lg p-0.5 border border-slate-800/80">
              <button
                type="button"
                onClick={() => handleZoomButton(1 / 1.3)}
                title="Zoom Out (Q)"
                className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-1 text-xs font-mono-tech text-slate-200 whitespace-nowrap">
                {zoomLevel.toFixed(1)}x
              </span>
              <button
                type="button"
                onClick={() => handleZoomButton(1.3)}
                title="Zoom In (E)"
                className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetView}
              title="Reset Camera View (R)"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Reset</span>
            </button>

            <div className="h-4 w-px bg-slate-800 hidden lg:block" />

            <div className="px-1 text-xs font-mono-tech text-slate-300 whitespace-nowrap shrink-0 hidden lg:block">
              <span className="text-emerald-300">{fps}</span> FPS
              <span className="text-slate-600 mx-1" aria-hidden="true">
                ·
              </span>
              <span className="text-sky-300">{bodyCount}</span> bodies
            </div>
          </div>
        </header>

        {/* Row 2: Flex Stage — Toast + Constrained Launcher & Inspector */}
        <div className="relative flex-1 min-h-0 flex items-end justify-between gap-3 pt-3">
          {/* Desktop Toast safely below Header */}
          <div
            className={`absolute top-0 left-1/2 -translate-x-1/2 pointer-events-none transition-opacity duration-200 px-3.5 py-1.5 rounded-lg hud-panel border-sky-400/35 text-xs font-mono-tech text-sky-200 whitespace-nowrap max-w-[42vw] truncate ${
              toastMsg ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {toastMsg ?? ''}
          </div>

          {/* Left: Collapsible Body Launcher */}
          <section className="pointer-events-auto w-[368px] max-h-full flex flex-col hud-panel rounded-xl p-3.5">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-sm font-semibold text-slate-100 whitespace-nowrap">
                    Body Launcher
                  </h2>
                  {launcherCollapsed && (
                    <span className="text-xs font-mono-tech text-sky-300 truncate">
                      · {activeArch.label} ({launchRadius}px)
                    </span>
                  )}
                </div>
                {!launcherCollapsed && (
                  <p className="text-[11px] text-slate-400 truncate">
                    Drag to slingshot · Click to inspect · Hold to follow
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!launcherCollapsed && (
                  <button
                    type="button"
                    onClick={handleClearDust}
                    className="px-2 py-1 rounded-lg text-[11px] font-medium bg-white/5 hover:bg-white/10 text-slate-300 border border-slate-700/80 whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    <span>Clear Dust</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLauncherCollapsed((c) => !c)}
                  aria-label={launcherCollapsed ? 'Expand launcher' : 'Collapse launcher'}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      launcherCollapsed ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            </div>

            {!launcherCollapsed && (
              <div className="mt-3 flex-1 min-h-0 flex flex-col space-y-2.5 overflow-y-auto pr-0.5">
                <div className="flex items-center gap-1 shrink-0">
                  {LAUNCH_CATEGORIES.map((cat) => {
                    const active = launchCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setLaunchCategory(cat)}
                        className={`flex-1 py-1 px-1 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-sky-500/20 border-sky-400/45 text-sky-100'
                            : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                {/* Bespoke SVG Archetype Selector Grid */}
                <div className="grid grid-cols-5 gap-1.5 max-h-[178px] overflow-y-auto pr-0.5 shrink-0">
                  {filteredArchetypes.map((arch) => {
                    const active = launchType === arch.type;
                    return (
                      <button
                        key={arch.type}
                        type="button"
                        onClick={() => setLaunchType(arch.type)}
                        title={`${arch.label} (${arch.category})`}
                        className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-lg border text-[10px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-500/20 border-sky-400/50 text-sky-100'
                            : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        }`}
                      >
                        <BodyGlyph type={arch.type} size={20} className="mb-1 shrink-0" />
                        <span className="w-full truncate text-center leading-tight">
                          {arch.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-3 shrink-0">
                  <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                    Launch Mode
                  </span>
                  <div className="flex items-center gap-1 bg-slate-900/80 rounded-lg p-0.5 border border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => setLaunchMode('single')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        launchMode === 'single'
                          ? 'bg-sky-500/25 text-sky-200 border border-sky-400/35'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      Single
                    </button>
                    <button
                      type="button"
                      onClick={() => setLaunchMode('volley')}
                      className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        launchMode === 'volley'
                          ? 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      Volley 6x
                    </button>
                    <button
                      type="button"
                      onClick={() => setLaunchMode('orbit')}
                      title="Click anywhere to place into circular orbit"
                      className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        launchMode === 'orbit'
                          ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                          : 'text-slate-400 hover:text-slate-200 border border-transparent'
                      }`}
                    >
                      Orbit
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5 pt-0.5 shrink-0">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-400">Radius</span>
                      <span className="font-mono-tech text-slate-200">{launchRadius} px</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={72}
                      step={1}
                      value={launchRadius}
                      onChange={(e) => setLaunchRadius(Number(e.target.value))}
                      className="sandbox-slider w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-400">Mass Scale</span>
                      <span className="font-mono-tech text-slate-200">
                        {massScale.toFixed(1)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={5.0}
                      step={0.1}
                      value={massScale}
                      onChange={(e) => setMassScale(Number(e.target.value))}
                      className="sandbox-slider w-full"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-800/90 shrink-0">
                  <span>Q/E zoom · WASD pan · Shift+Click orbit · X shatter</span>
                  <span className="font-mono-tech text-slate-300">
                    {previewMass < 10
                      ? previewMass.toFixed(1)
                      : Math.round(previewMass).toLocaleString()}{' '}
                    M⊕
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* Right: Collapsible Telemetry & Habitability Inspector */}
          <aside className="pointer-events-auto w-[312px] max-h-full flex flex-col hud-panel rounded-xl p-3.5">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {inspector ? (
                  <BodyGlyph type={inspector.type} size={18} className="shrink-0" />
                ) : (
                  <Eye className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <h3 className="font-display text-sm font-semibold text-slate-100 truncate">
                  {inspector ? inspector.name : 'Body Inspector'}
                </h3>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {inspector && !inspectorCollapsed && (
                  <>
                    <button
                      type="button"
                      onClick={() => setFollowSelected((f) => !f)}
                      className={`px-2 py-1 rounded-md text-xs font-medium border whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1 ${
                        followSelected
                          ? 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                          : 'bg-slate-900/70 text-slate-300 border-slate-700/80 hover:text-white'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>{followSelected ? 'Following' : 'Follow'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShatterSelected}
                      title="Shatter core into fragments"
                      className="px-2 py-1 rounded-md text-xs font-medium border whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1 bg-orange-500/15 text-orange-200 border-orange-400/35 hover:bg-orange-500/25"
                    >
                      <Flame className="w-3 h-3" />
                      <span>Shatter</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteSelected}
                      title="Remove body (Delete)"
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/30 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setInspectorCollapsed((c) => !c)}
                  aria-label={inspectorCollapsed ? 'Expand inspector' : 'Collapse inspector'}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${
                      inspectorCollapsed ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            </div>

            {!inspectorCollapsed && (
              <div className="mt-2.5 pt-2.5 border-t border-slate-800/90 flex-1 min-h-0 overflow-y-auto pr-0.5">
                {inspector ? (
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Class</span>
                      <span className="font-mono-tech text-slate-200">{inspector.classLabel}</span>
                    </div>
                    {inspector.mixLabel && (
                      <div className="flex justify-between">
                        <span className="text-slate-400">Mixed In</span>
                        <span className="font-mono-tech text-cyan-300">{inspector.mixLabel}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-400">Mass · Radius</span>
                      <span className="font-mono-tech text-slate-200">
                        {inspector.mass < 10
                          ? inspector.mass.toFixed(1)
                          : Math.round(inspector.mass).toLocaleString()}{' '}
                        <span className="text-slate-400">M⊕</span> · {inspector.radius.toFixed(1)}{' '}
                        <span className="text-slate-400">px</span>
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Orbital Speed</span>
                      <span className="font-mono-tech text-slate-200">
                        {inspector.speed.toFixed(1)} <span className="text-slate-400">u/s</span>
                      </span>
                    </div>

                    <div className="pt-1">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-400">Life Likelihood</span>
                        <span
                          className={`font-mono-tech ${
                            inspector.lifePct >= 50
                              ? 'text-emerald-300'
                              : inspector.lifePct > 0
                                ? 'text-cyan-300'
                                : 'text-slate-400'
                          }`}
                        >
                          {inspector.lifePct.toFixed(1)}% · {inspector.lifeStatus}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-cyan-500 via-emerald-400 to-lime-300 transition-all duration-150"
                          style={{
                            width: `${Math.max(inspector.lifePct > 0 ? 3 : 0, inspector.lifePct)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="pt-0.5">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-400">Surface Temp</span>
                        <span className="font-mono-tech text-amber-300">
                          {inspector.tempK.toLocaleString()}{' '}
                          <span className="text-amber-400/80">K</span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 via-orange-500 to-yellow-200 transition-all duration-150"
                          style={{ width: `${Math.max(4, inspector.heatScalar * 100)}%` }}
                        />
                      </div>
                    </div>

                    <div className="pt-0.5">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-400">Tidal &amp; Crater Strain</span>
                        <span className="font-mono-tech text-sky-300">
                          {inspector.deformationPct.toFixed(1)}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all duration-150"
                          style={{ width: `${Math.min(100, inspector.deformationPct)}%` }}
                        />
                      </div>
                    </div>

                    <div className="pt-0.5">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-400">Crust Fracture</span>
                        <span className="font-mono-tech text-rose-300">
                          {inspector.fracturePct}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all duration-150"
                          style={{ width: `${Math.min(100, inspector.fracturePct)}%` }}
                        />
                      </div>
                    </div>

                    {selectedBodyObj && (
                      <CrustRingTelemetry body={selectedBodyObj} tempHistory={tempHistory} />
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Click any planet, star, craft, or fragment to inspect its habitability,
                    temperature, and structural strain, or press and hold to follow it.
                  </p>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
