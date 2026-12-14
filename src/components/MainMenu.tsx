import { ArrowRight, Flame, Grid, Layers, Play, Pause, Sparkles, Sun, Zap } from 'lucide-react';
import { PresetId, QualityPreset } from '../sim/types';

export interface ScenarioInfo {
  id: PresetId;
  title: string;
  brief: string;
  meta: string;
}

export const SCENARIO_CATALOG: ScenarioInfo[] = [
  {
    id: 'solar',
    title: 'Solar System',
    brief: 'Sun, 8 planets, ISS, major moons, asteroid belt, Pluto & Halley.',
    meta: '22 bodies · Heliocentric',
  },
  {
    id: 'earth',
    title: 'Lonely Earth',
    brief: 'Close-up biosphere world with oceans, rivers, clouds & night cities.',
    meta: '1 body · Impact range',
  },
  {
    id: 'binary',
    title: 'Binary Collision',
    brief: 'Gaia Major and molten Theia on a converging oblique impact course.',
    meta: '4 bodies · Giant impact',
  },
  {
    id: 'rogue',
    title: 'Rogue Intruder',
    brief: 'High-mass ice rogue plunging across a sunlit three-planet system.',
    meta: '5 bodies · Hyperbolic',
  },
  {
    id: 'system',
    title: 'Solis System',
    brief: 'Balanced five-world exoplanet system with habitable ocean moon.',
    meta: '8 bodies · Stable orbits',
  },
  {
    id: 'shatter',
    title: 'Proto-Swarm',
    brief: 'Dense 24-body planetesimal disk undergoing cascade accretion.',
    meta: '25 bodies · High chaos',
  },
  {
    id: 'empty',
    title: 'Deep Void',
    brief: 'Open gravitational sandbox for custom stars, worlds, and black holes.',
    meta: '0 bodies · Freeform',
  },
];

function PresetPreviewSvg({ id, active }: { id: PresetId; active: boolean }) {
  const strokeMuted = active ? 'rgba(125,211,252,0.45)' : 'rgba(148,163,184,0.24)';
  return (
    <svg
      viewBox="0 0 64 44"
      className="w-16 h-11 shrink-0 rounded-lg bg-[#04070f] border border-slate-800/90"
      aria-hidden="true"
    >
      {id === 'solar' && (
        <>
          <circle cx="32" cy="22" r="18" fill="none" stroke={strokeMuted} strokeWidth="0.7" />
          <circle cx="32" cy="22" r="12" fill="none" stroke={strokeMuted} strokeWidth="0.7" />
          <circle cx="32" cy="22" r="7" fill="none" stroke={strokeMuted} strokeWidth="0.7" />
          <circle cx="32" cy="22" r="3.2" fill="#fde047" />
          <circle cx="38.5" cy="19.5" r="1.3" fill="#38bdf8" />
          <circle cx="21" cy="26.5" r="2.1" fill="#fb923c" />
          <ellipse cx="48" cy="14" rx="4.2" ry="1.3" fill="none" stroke="#fcd34d" strokeWidth="0.9" transform="rotate(-22 48 14)" />
          <circle cx="48" cy="14" r="1.9" fill="#f59e0b" />
          <line x1="11" y1="9" x2="22" y2="15" stroke="#67e8f9" strokeWidth="0.8" strokeDasharray="1.5 1.5" />
          <circle cx="22" cy="15" r="1.1" fill="#a5f3fc" />
        </>
      )}
      {id === 'earth' && (
        <>
          <circle cx="32" cy="22" r="15" fill="none" stroke={strokeMuted} strokeWidth="0.7" strokeDasharray="2 2" />
          <circle cx="32" cy="22" r="9.5" fill="#0ea5e9" />
          <path d="M27 17c3-1 6 1 5 4-2 2-5 1-6-1z" fill="#34d399" />
          <path d="M35 22c3 0 4 3 2 5-3 1-5-1-3-4z" fill="#10b981" />
          <path d="M25 22c3-2 9-2 13 0" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" strokeLinecap="round" />
        </>
      )}
      {id === 'binary' && (
        <>
          <circle cx="32" cy="7" r="2.2" fill="#fde047" />
          <path d="M12 29 Q24 23 31 23" fill="none" stroke="#38bdf8" strokeWidth="1" strokeDasharray="2 1.5" />
          <path d="M52 19 Q40 23 33 23" fill="none" stroke="#fb923c" strokeWidth="1" strokeDasharray="2 1.5" />
          <circle cx="21" cy="25" r="5.5" fill="#0284c7" />
          <circle cx="43" cy="22" r="4.6" fill="#ea580c" />
          <circle cx="32" cy="23.5" r="2" fill="none" stroke="#f8fafc" strokeWidth="0.8" />
        </>
      )}
      {id === 'rogue' && (
        <>
          <circle cx="26" cy="22" r="14" fill="none" stroke={strokeMuted} strokeWidth="0.7" />
          <circle cx="26" cy="22" r="8.5" fill="none" stroke={strokeMuted} strokeWidth="0.7" />
          <circle cx="26" cy="22" r="3" fill="#fde047" />
          <circle cx="19" cy="17" r="2" fill="#38bdf8" />
          <line x1="53" y1="8" x2="23" y2="27" stroke="#67e8f9" strokeWidth="1.1" strokeDasharray="2 1.5" />
          <circle cx="46" cy="12.5" r="2.6" fill="#a5f3fc" />
        </>
      )}
      {id === 'system' && (
        <>
          <circle cx="32" cy="22" r="17" fill="none" stroke={strokeMuted} strokeWidth="0.7" />
          <circle cx="32" cy="22" r="12" fill="none" stroke={strokeMuted} strokeWidth="0.7" />
          <circle cx="32" cy="22" r="7" fill="none" stroke={strokeMuted} strokeWidth="0.7" />
          <circle cx="32" cy="22" r="3" fill="#facc15" />
          <circle cx="39" cy="22" r="1.4" fill="#ef4444" />
          <circle cx="23" cy="14" r="2" fill="#38bdf8" />
          <circle cx="46" cy="30" r="2.8" fill="#f59e0b" />
          <circle cx="16" cy="27" r="1.8" fill="#bae6fd" />
        </>
      )}
      {id === 'shatter' && (
        <>
          <circle cx="32" cy="22" r="14" fill="none" stroke={strokeMuted} strokeWidth="0.6" />
          <circle cx="32" cy="22" r="2.8" fill="#fde047" />
          <circle cx="20" cy="15" r="1.4" fill="#fb923c" />
          <circle cx="43" cy="13" r="1.3" fill="#94a3b8" />
          <circle cx="46" cy="26" r="1.6" fill="#38bdf8" />
          <circle cx="24" cy="31" r="1.5" fill="#d97706" />
          <circle cx="38" cy="33" r="1.2" fill="#bae6fd" />
          <circle cx="17" cy="23" r="1.3" fill="#a8a29e" />
          <circle cx="29" cy="10" r="1.2" fill="#f97316" />
          <circle cx="40" cy="21" r="1.1" fill="#64748b" />
        </>
      )}
      {id === 'empty' && (
        <>
          <line x1="32" y1="8" x2="32" y2="36" stroke={strokeMuted} strokeWidth="0.7" />
          <line x1="14" y1="22" x2="50" y2="22" stroke={strokeMuted} strokeWidth="0.7" />
          <circle cx="32" cy="22" r="10" fill="none" stroke={strokeMuted} strokeWidth="0.8" strokeDasharray="2.5 2" />
          <circle cx="32" cy="22" r="1.5" fill="#38bdf8" />
        </>
      )}
    </svg>
  );
}

interface MainMenuProps {
  activePreset: PresetId;
  quality: QualityPreset;
  startPaused: boolean;
  showTrails: boolean;
  showGrid: boolean;
  bloomEnabled: boolean;
  onSelectPreset: (preset: PresetId) => void;
  onChangeQuality: (quality: QualityPreset) => void;
  onToggleStartPaused: () => void;
  onToggleTrails: () => void;
  onToggleGrid: () => void;
  onToggleBloom: () => void;
  onLaunch: () => void;
}

export function MainMenu({
  activePreset,
  quality,
  startPaused,
  showTrails,
  showGrid,
  bloomEnabled,
  onSelectPreset,
  onChangeQuality,
  onToggleStartPaused,
  onToggleTrails,
  onToggleGrid,
  onToggleBloom,
  onLaunch,
}: MainMenuProps) {
  const selectedScenario =
    SCENARIO_CATALOG.find((s) => s.id === activePreset) ?? SCENARIO_CATALOG[0];

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[#05070d]/68 backdrop-blur-[3px] flex items-start md:items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-[1120px] hud-panel rounded-2xl border border-slate-700/60 p-4 sm:p-6 lg:p-7 space-y-5 my-auto">
        {/* Title & Immediate Launch Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/90">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-50">
              Planetary Collision Sandbox
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Real-time 2D N-body gravitation, procedural surface biomes, and soft-body planetary destruction.
            </p>
          </div>

          <button
            type="button"
            onClick={onLaunch}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 active:bg-sky-600 text-slate-950 font-display font-semibold text-sm whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(56,189,248,0.35)] transition-colors cursor-pointer"
          >
            <span>Enter Sandbox</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </header>

        {/* Main 2-Column Configuration Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-start">
          {/* Left Column: Scenario Map Grid */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Select Map Scenario
              </h2>
              <span className="text-xs font-mono-tech text-slate-400">
                Live preview · Double-click to launch
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SCENARIO_CATALOG.map((item) => {
                const active = item.id === activePreset;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectPreset(item.id)}
                    onDoubleClick={() => {
                      onSelectPreset(item.id);
                      onLaunch();
                    }}
                    className={`group text-left p-3 rounded-xl border transition-colors flex items-start gap-3 cursor-pointer ${
                      active
                        ? 'bg-sky-500/14 border-sky-400/60 shadow-[inset_0_0_0_1px_rgba(56,189,248,0.2)]'
                        : 'bg-slate-900/55 border-slate-800/90 hover:border-slate-700 hover:bg-slate-900/80'
                    }`}
                  >
                    <PresetPreviewSvg id={item.id} active={active} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-display text-sm font-semibold truncate ${
                            active ? 'text-sky-100' : 'text-slate-100'
                          }`}
                        >
                          {item.title}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 line-clamp-2 leading-snug">
                        {item.brief}
                      </p>
                      <div
                        className={`text-[11px] font-mono-tech mt-1.5 ${
                          active ? 'text-sky-300' : 'text-slate-400'
                        }`}
                      >
                        {item.meta}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right Column: Quality Preset & Sandbox Options */}
          <aside className="space-y-4">
            {/* Quality Preset Selector */}
            <section className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-slate-100">
                  Graphics &amp; Destruction Preset
                </h2>
                <span className="text-xs font-mono-tech text-slate-400">
                  {quality === 'high' ? 'PC Ultra' : 'Lightweight'}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => onChangeQuality('high')}
                  className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    quality === 'high'
                      ? 'bg-sky-500/14 border-sky-400/65 shadow-[inset_0_0_0_1px_rgba(56,189,248,0.2)]'
                      : 'bg-slate-900/55 border-slate-800/90 hover:border-slate-700 hover:bg-slate-900/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-slate-50 inline-flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-sky-300" />
                      <span>High (Ultra PC)</span>
                    </span>
                    <span className="text-[11px] font-mono-tech text-sky-300">
                      {quality === 'high' ? 'Active' : 'Select'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                    CAS sharpening, 3D parallax clouds &amp; shadows, Rayleigh limb scattering, 3D crater relief, SDO solar granulation &amp; prominence arches, and catastrophic core-mantle shattering.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeQuality('low')}
                  className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    quality === 'low'
                      ? 'bg-amber-500/12 border-amber-400/55 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.16)]'
                      : 'bg-slate-900/55 border-slate-800/90 hover:border-slate-700 hover:bg-slate-900/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-slate-50 inline-flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-amber-300" />
                      <span>Low (Fast)</span>
                    </span>
                    <span className="text-[11px] font-mono-tech text-amber-300">
                      {quality === 'low' ? 'Active' : 'Select'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                    Lightweight 3-octave shaders, adaptive fill-rate scaling, and standard debris caps for mobile or battery mode.
                  </p>
                </button>
              </div>
            </section>

            {/* Initial Observatory Controls */}
            <section className="rounded-xl bg-slate-900/55 border border-slate-800/90 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Launch Settings
                </h2>
                <span className="text-[11px] font-mono-tech text-slate-400">
                  {selectedScenario.title}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onToggleStartPaused}
                  className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    !startPaused
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                      : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                  }`}
                >
                  {startPaused ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{startPaused ? 'Start Paused' : 'Start Running'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleTrails}
                  className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    showTrails
                      ? 'bg-sky-500/15 border-sky-400/40 text-sky-200'
                      : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Trails {showTrails ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleGrid}
                  className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    showGrid
                      ? 'bg-sky-500/15 border-sky-400/40 text-sky-200'
                      : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                  <span>Grid {showGrid ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleBloom}
                  className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                    bloomEnabled
                      ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                      : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Bloom {bloomEnabled ? 'On' : 'Off'}</span>
                </button>
              </div>
            </section>

            {/* Footer Controls Summary */}
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tech text-slate-400 px-0.5">
              <span className="inline-flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-orange-400" />
                <span>Drag to slingshot · Q / E or scroll zoom</span>
              </span>
              <span>Space pause</span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
