export const FULLSCREEN_VERT_SHADER = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner;

out vec2 vClip;
out vec2 vUv;

void main() {
  vClip = aCorner;
  vUv = aCorner * 0.5 + 0.5;
  gl_Position = vec4(aCorner, 0.0, 1.0);
}
`;

export const STARFIELD_FRAG_SHADER = /* glsl */ `#version 300 es
precision highp float;

in vec2 vClip;
in vec2 vUv;

uniform vec2 uResolution;
uniform vec2 uCameraPos;
uniform float uZoom;
uniform float uTime;
uniform sampler2D uNoiseTex;
uniform vec4 uLenses[4]; // xy = worldPos, z = worldRadius, w = lensStrength (+ BH/Neutron, - WH)
uniform int uLensCount;
uniform float uQuality;

out vec4 fragColor;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 starPlanckColor(float tempRnd) {
  if (tempRnd < 0.16) return vec3(0.62, 0.78, 1.00); // O/B blue-white
  if (tempRnd < 0.42) return vec3(0.94, 0.97, 1.00); // A/F crisp white
  if (tempRnd < 0.74) return vec3(1.00, 0.93, 0.80); // G yellow-white
  if (tempRnd < 0.90) return vec3(1.00, 0.76, 0.50); // K amber
  return vec3(1.00, 0.52, 0.36);                     // M red-orange
}

vec3 starLayer(vec2 uv, float scale, float density, float parallax, bool allowSpikes, float boost) {
  vec2 p = (uv + uCameraPos * parallax * 0.00038) * scale;
  vec2 id = floor(p);
  vec2 gv = fract(p) - 0.5;

  float rnd = hash21(id);
  if (rnd < density) return vec3(0.0);

  vec2 jitter = (vec2(rnd, fract(rnd * 17.31)) - 0.5) * 0.76;
  vec2 delta = gv - jitter;
  float d2 = dot(delta, delta);
  if (d2 > 0.22) return vec3(0.0);
  float d = sqrt(d2);

  float mag = fract(rnd * 93.7);
  mag = mag * mag * mag;
  float twinkle = 0.88 + 0.12 * sin(uTime * (1.2 + rnd * 2.4) + rnd * 62.83);
  bool crispMode = uQuality > 0.5;
  float size = mix(crispMode ? 0.009 : 0.014, crispMode ? 0.044 : 0.058, mag);
  float core = smoothstep(size, 0.0, d);
  float glow = exp(-d * ((crispMode ? 44.0 : 32.0) - mag * 18.0)) * (0.24 + mag * 0.62);

  vec3 sCol = starPlanckColor(fract(rnd * 41.9));
  vec3 spikeCol = vec3(0.0);
  if (allowSpikes && mag > (crispMode ? 0.44 : 0.55)) {
    float strength = (mag - (crispMode ? 0.40 : 0.50)) * (crispMode ? 1.35 : 1.15);
    float sx = exp(-abs(delta.y) * (crispMode ? 88.0 : 58.0)) * exp(-abs(delta.x) * 7.5);
    float sy = exp(-abs(delta.x) * (crispMode ? 88.0 : 58.0)) * exp(-abs(delta.y) * 7.5);
    vec2 diag = vec2(delta.x + delta.y, delta.x - delta.y) * 0.7071;
    float d1 = exp(-abs(diag.y) * (crispMode ? 96.0 : 72.0)) * exp(-abs(diag.x) * 14.0);
    float d2s = exp(-abs(diag.x) * (crispMode ? 96.0 : 72.0)) * exp(-abs(diag.y) * 14.0);
    float spk = (sx + sy) * strength * 0.88 + (d1 + d2s) * strength * 0.32;
    if (crispMode) {
      float chrom = 0.85 + 0.35 * sin(d * 55.0);
      spikeCol = sCol * spk * vec3(chrom, 1.0, 1.85 - chrom);
    } else {
      spikeCol = sCol * spk;
    }
  }

  return (sCol * (core * (crispMode ? 1.95 : 1.65) + glow) + spikeCol) * (twinkle * boost);
}

vec3 distantGalaxyLayer(vec2 uv) {
  vec2 p = (uv + uCameraPos * 0.000028) * 3.4;
  vec2 id = floor(p);
  vec2 gv = fract(p) - 0.5;
  float rnd = hash21(id + 71.3);
  if (rnd < (uQuality > 0.5 ? 0.80 : 0.84)) return vec3(0.0);

  vec2 off = (vec2(fract(rnd * 13.7), fract(rnd * 29.1)) - 0.5) * 0.45;
  vec2 d = gv - off;
  float ang = rnd * 6.283;
  float ca = cos(ang);
  float sa = sin(ang);
  vec2 q = mat2(ca, -sa, sa, ca) * d;
  float tilt = mix(0.32, 0.72, fract(rnd * 53.9));
  q.y /= tilt;
  float r = length(q);
  if (r > 0.16) return vec3(0.0);

  float theta = atan(q.y, q.x);
  float spinSign = rnd > 0.92 ? -1.0 : 1.0;
  float arms = 0.65 + 0.35 * sin(theta * 2.0 + r * 36.0 * spinSign);
  if (uQuality > 0.5) {
    float dustLane = texture(uNoiseTex, q * 6.0 + rnd).b;
    arms *= 0.78 + 0.44 * dustLane;
  }
  float bulge = exp(-r * 38.0);
  float disk = exp(-r * 17.0) * arms;
  vec3 coreCol = vec3(1.0, 0.86, 0.68);
  vec3 armCol = mix(vec3(0.45, 0.68, 1.0), vec3(0.85, 0.62, 0.92), fract(rnd * 19.3));
  return (coreCol * bulge * 0.52 + armCol * disk * 0.22) * smoothstep(0.16, 0.03, r);
}

float texFbm(vec2 p) {
  float a = texture(uNoiseTex, p).b;
  float b = texture(uNoiseTex, p * 2.07 + vec2(0.37, 0.71)).a;
  if (uQuality > 0.5) {
    float c = texture(uNoiseTex, p * 4.31 + vec2(0.19, 0.83)).b;
    return a * 0.55 + b * 0.29 + c * 0.16;
  }
  return a * 0.64 + b * 0.36;
}

void main() {
  vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
  vec2 uv = vClip * 0.5 * aspect;

  // Gravitational lensing deflection from Black Holes / Neutron Stars / White Holes
  vec2 lensedUv = uv;
  float einsteinGlow = 0.0;
  vec3 lensTint = vec3(1.0, 0.78, 0.52);

  if (uLensCount > 0) {
    vec2 worldPos = (vClip * 0.5 * uResolution) / max(0.05, uZoom) + uCameraPos;
    for (int i = 0; i < 4; i++) {
      if (i >= uLensCount) break;
      vec4 lens = uLenses[i];
      vec2 toLens = worldPos - lens.xy;
      float dWorld = length(toLens);
      float rRef = max(4.0, lens.z);
      float u = dWorld / rRef;
      if (u > 0.45 && u < 9.5) {
        vec2 dirScreen = (toLens / max(1e-3, dWorld)) * (rRef * uZoom / max(1.0, uResolution.y));
        float falloff = abs(lens.w) / (u * u + 0.18);
        float signDir = lens.w >= 0.0 ? -1.0 : 0.8;
        lensedUv += dirScreen * signDir * falloff * 0.24 * smoothstep(9.5, 1.8, u);
        einsteinGlow += exp(-abs(u - 1.35) * 3.8) * min(1.0, abs(lens.w)) * 0.18;
        if (lens.w < 0.0) lensTint = vec3(0.55, 0.92, 1.0);
      }
    }
  }

  vec3 col = vec3(0.005, 0.008, 0.016);

  // Tilted Galactic Milky Way Band with multi-layer dust & ionization rifts
  mat2 bandRot = mat2(0.887, -0.462, 0.462, 0.887);
  vec2 mwUv = bandRot * (lensedUv + uCameraPos * 0.000018);
  float planeProfile = exp(-mwUv.y * mwUv.y * 12.5);

  vec2 warp = vec2(
    texture(uNoiseTex, mwUv * 0.35 + vec2(0.11, 0.24)).b,
    texture(uNoiseTex, mwUv * 0.35 + vec2(0.63, 0.48)).a
  ) - 0.5;
  vec2 mwWarped = mwUv + warp * 0.16;

  float dustCloud = texFbm(mwWarped * 0.52 + vec2(0.12, 0.29));
  float fineFilaments = texture(uNoiseTex, mwWarped * 2.15 + warp * 0.34).b;
  float darkRift = texFbm(mwWarped * 1.12 + vec2(0.46, 0.11));
  float absorption = smoothstep(0.40, 0.76, darkRift) * exp(-mwUv.y * mwUv.y * 36.0);
  float rimIon = smoothstep(0.36, 0.48, darkRift) * (1.0 - smoothstep(0.48, 0.64, darkRift)) * planeProfile;

  vec3 galacticCore = mix(
    vec3(0.028, 0.048, 0.098),
    vec3(0.155, 0.098, 0.068),
    smoothstep(-0.35, 0.40, mwUv.x)
  );
  float mwGlow = planeProfile * (0.42 + 0.85 * dustCloud + 0.28 * fineFilaments) * (1.0 - absorption * 0.84);
  col += galacticCore * mwGlow * 0.86;
  col += vec3(0.26, 0.12, 0.07) * rimIon * (uQuality > 0.5 ? 0.54 : 0.42);

  // Volumetric-style Carina/Orion Emission & Reflection Nebulae
  vec2 nebUv = lensedUv * 0.42 + uCameraPos * 0.000012;
  float nebA = texFbm(nebUv + warp * 0.18 + 0.35);
  float nebB = texFbm(nebUv * 1.45 - warp * 0.22 + vec2(0.72, 0.19));
  vec3 oiiiBlue = vec3(0.022, 0.068, 0.135) * smoothstep(0.44, 0.88, nebA);
  vec3 hAlphaWarm = vec3(0.145, 0.045, 0.055) * smoothstep(0.54, 0.90, nebB) * (0.4 + 0.6 * planeProfile);
  if (uQuality > 0.5) {
    float pillarRidge = 1.0 - abs(texture(uNoiseTex, nebUv * 3.1 + warp * 0.32).b * 2.0 - 1.0);
    float pillarEdge = pow(pillarRidge, 3.0) * smoothstep(0.42, 0.82, nebA);
    col += vec3(0.12, 0.22, 0.34) * pillarEdge * 0.36;
  }
  col += oiiiBlue * 0.78 + hAlphaWarm * 0.62;

  // Distant spiral galaxies in deep field
  col += distantGalaxyLayer(lensedUv);

  // Parallax Starfield Layers (dense pinpoint dust-lane stars, mid-field, bright foreground with diffraction spikes)
  if (uQuality > 0.5) {
    col += starLayer(lensedUv + vec2(9.4, 2.1), 195.0, 0.835, 0.012, false, 0.24 + 0.58 * planeProfile);
  }
  col += starLayer(lensedUv + vec2(3.1, 7.4), 118.0, 0.855, 0.02, false, 0.28 + 0.52 * planeProfile);
  col += starLayer(lensedUv + 11.7, 58.0, 0.880, 0.05, false, 0.56 + 0.32 * planeProfile);
  col += starLayer(lensedUv, 24.0, 0.912, 0.12, true, 1.18);

  if (einsteinGlow > 0.002) {
    col += lensTint * einsteinGlow;
  }

  fragColor = vec4(max(col, vec3(0.0)), 1.0);
}
`;

export const BODY_VERT_SHADER = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner;

layout(location = 1) in vec2 iCenterWorld;
layout(location = 2) in float iRadiusWorld;
layout(location = 3) in float iRotation;
layout(location = 4) in float iSeed;
layout(location = 5) in float iType;
layout(location = 6) in float iHeat;
layout(location = 7) in vec4 iHotSpot;
layout(location = 8) in vec4 iHarmonics;
layout(location = 9) in vec2 iFlattening;
layout(location = 10) in vec4 iMixBiome;     // x: mixType, y: mixAmount, z: mixAngle, w: mixSpread
layout(location = 11) in vec4 iDestruction;  // x: fracture, y: shockAngle, z: shockProgress, w: shockIntensity
layout(location = 12) in vec4 iThermalAnim;  // x: hotSpotWave, y: hotSpotTargetWidth, z: bodyRowIndex, w: lifeScore

uniform vec2 uResolution;
uniform vec2 uCameraPos;
uniform float uZoom;
uniform float uTime;

out vec2 vLocalPos;
out vec2 vWorldPos;
out float vRadiusWorld;
out float vRotation;
out float vSeed;
out float vType;
out float vHeat;
out vec4 vHotSpot;
out vec4 vHarmonics;
out vec2 vFlattening;
out vec4 vMixBiome;
out vec4 vDestruction;
out vec4 vThermalAnim;

void main() {
  bool isWideHalo =
    (iType > 5.5 && iType < 6.5) ||   // Ringed
    (iType > 8.5 && iType < 9.5) ||   // Comet
    (iType > 14.5 && iType < 17.5);   // NeutronStar, BlackHole, WhiteHole
  bool isHumanCraft = (iType > 19.5); // Satellite, SpaceStation, RingColony, KineticImpactor
  bool isStarGlow =
    (iType > 4.5 && iType < 5.5) ||   // Star
    (iType > 11.5 && iType < 14.5);   // RedGiant, BlueGiant, WhiteDwarf
  float pad = isStarGlow ? 3.35 : isWideHalo ? 2.65 : isHumanCraft ? 2.05 : 1.52;
  vec2 worldOffset = aCorner * iRadiusWorld * pad;
  vec2 worldPos = iCenterWorld + worldOffset;

  vec2 screenPos = (worldPos - uCameraPos) * uZoom + uResolution * 0.5;
  vec2 clipPos = (screenPos / uResolution) * 2.0 - 1.0;
  clipPos.y *= -1.0;

  gl_Position = vec4(clipPos, 0.0, 1.0);

  vLocalPos = aCorner * pad;
  vWorldPos = worldPos;
  vRadiusWorld = iRadiusWorld;
  vRotation = iRotation;
  vSeed = iSeed;
  vType = iType;
  vHeat = iHeat;
  vHotSpot = iHotSpot;
  vHarmonics = iHarmonics;
  vFlattening = iFlattening;
  vMixBiome = iMixBiome;
  vDestruction = iDestruction;
  vThermalAnim = iThermalAnim;
}
`;

export const BODY_FRAG_SHADER = /* glsl */ `#version 300 es
precision highp float;

in vec2 vLocalPos;
in vec2 vWorldPos;
in float vRadiusWorld;
in float vRotation;
in float vSeed;
in float vType;
in float vHeat;
in vec4 vHotSpot;
in vec4 vHarmonics;
in vec2 vFlattening;
in vec4 vMixBiome;
in vec4 vDestruction;
in vec4 vThermalAnim;

uniform float uTime;
uniform float uZoom;
uniform vec2 uStarPos;
uniform sampler2D uCrustTex;
uniform sampler2D uNoiseTex;
uniform float uToneMapInShader;
uniform float uQuality;

out vec4 fragColor;

float noise3D(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  vec2 uv = (i.xy + vec2(37.0, 17.0) * i.z) + f.xy;
  vec2 rg = textureLod(uNoiseTex, (uv + 0.5) / 256.0, 0.0).rg;
  return mix(rg.x, rg.y, f.z);
}

float fbm3D(vec3 p) {
  float val = 0.52 * noise3D(p);
  p = p * 2.04 + vec3(13.7, 7.3, 19.1);
  val += 0.30 * noise3D(p);
  p = p * 2.06 + vec3(7.1, 15.3, 5.9);
  val += 0.18 * noise3D(p);
  return val;
}

float fbm3D_high(vec3 p) {
  float val = 0.0;
  float amp = 0.50;
  for (int i = 0; i < 5; i++) {
    val += amp * noise3D(p);
    p = p * 2.13 + vec3(11.3, 7.9, 17.7);
    amp *= 0.49;
  }
  return val;
}

float fbm3D_2(vec3 p) {
  return 0.65 * noise3D(p) + 0.35 * noise3D(p * 2.08 + vec3(9.2, 15.1, 4.7));
}

float ridged3D(vec3 p) {
  float val = 0.0;
  float amp = 0.54;
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(noise3D(p) * 2.0 - 1.0);
    val += amp * n * n;
    p = p * 2.12 + vec3(5.2, 11.1, 8.3);
    amp *= 0.48;
  }
  return val;
}

float ridged3D_high(vec3 p) {
  float val = 0.0;
  float amp = 0.52;
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(noise3D(p) * 2.0 - 1.0);
    val += amp * n * n;
    p = p * 2.18 + vec3(5.2, 11.1, 8.3);
    amp *= 0.48;
  }
  return val;
}

// Fast 3D procedural Voronoi crater field (bowl depression + raised rim + ejecta)
vec2 craterField3D(vec3 p) {
  vec3 ip = floor(p);
  vec3 fp = fract(p);
  float minD2 = 8.0;
  float secondD2 = 8.0;
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 g = vec3(float(x), float(y), float(z));
        vec3 cell = ip + g;
        vec2 rnd = textureLod(uNoiseTex, (cell.xy + vec2(19.0, 43.0) * cell.z + 0.5) / 256.0, 0.0).rg;
        vec3 jitter = vec3(rnd.x, rnd.y, fract(rnd.x * 13.7 + rnd.y * 7.3)) * 0.72 + 0.14;
        vec3 diff = g + jitter - fp;
        float d2 = dot(diff, diff);
        if (d2 < minD2) {
          secondD2 = minD2;
          minD2 = d2;
        } else if (d2 < secondD2) {
          secondD2 = d2;
        }
      }
    }
  }
  float d = sqrt(minD2);
  // Bowl inside d < 0.40, raised rim crest at d ~ 0.42..0.54
  float bowl = smoothstep(0.0, 0.42, d);
  float rim = exp(-pow((d - 0.45) / 0.085, 2.0));
  float ridgeLine = exp(-pow((sqrt(secondD2) - d) * 6.5, 2.0));
  return vec2(bowl * 0.75 + rim * 0.35 - 0.35, ridgeLine);
}

// Sharp SDO-grade solar convection granule cells (bright centers + dark intergranular lanes)
vec2 solarGranule3D(vec3 p) {
  vec3 ip = floor(p);
  vec3 fp = fract(p);
  float minD2 = 8.0;
  float secondD2 = 8.0;
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 g = vec3(float(x), float(y), float(z));
        vec3 cell = ip + g;
        vec2 rnd = textureLod(uNoiseTex, (cell.xy + vec2(31.0, 19.0) * cell.z + 0.5) / 256.0, 0.0).rg;
        vec3 jitter = vec3(rnd.x, rnd.y, fract(rnd.x * 11.3 + rnd.y * 17.7)) * 0.68 + 0.16;
        vec3 diff = g + jitter - fp;
        float d2 = dot(diff, diff);
        if (d2 < minD2) {
          secondD2 = minD2;
          minD2 = d2;
        } else if (d2 < secondD2) {
          secondD2 = d2;
        }
      }
    }
  }
  float d1 = sqrt(minD2);
  float d2 = sqrt(secondD2);
  float edge = smoothstep(0.0, 0.14, d2 - d1);
  float dome = smoothstep(0.65, 0.05, d1);
  return vec2(edge * (0.45 + 0.55 * dome), 1.0 - edge);
}

float angleDiff(float a, float b) {
  return mod(a - b + 3.14159265, 6.2831853) - 3.14159265;
}

float sdBox(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(1e-5, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h);
}

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec4 sampleCrust(float theta, float rowV) {
  bool isNoCrust = (vType > 4.5 && vType < 5.5) || (vType > 11.5 && vType < 17.5) || (vType > 19.5);
  if (isNoCrust) return vec4(0.0);
  float uNorm = fract(theta / 6.28318530718);
  float x = uNorm * 96.0;
  float i = floor(x);
  float f = fract(x);
  float sf = f * f * (3.0 - 2.0 * f);
  float u = (i + sf + 0.5) / 96.0;
  vec4 raw = texture(uCrustTex, vec2(u, rowV));
  float disp = (raw.r - 128.0 / 255.0) * 0.85;
  float scar = raw.g;
  float heat = raw.b * 2.0;
  float rim = raw.a;
  return vec4(disp, scar, heat, rim);
}

float evalRadialDisplacement(float theta, float worldTheta, float crustDisp) {
  float disp = crustDisp;
  disp += vHarmonics.x * cos(2.0 * (theta - vHarmonics.y));
  disp += vHarmonics.z * cos(3.0 * (theta - vHarmonics.w));
  if (abs(vFlattening.x) > 0.0001) {
    disp += vFlattening.x * cos(2.0 * (worldTheta - vFlattening.y));
  }
  return clamp(disp, -0.28, 0.22);
}

vec3 blackbodyColor(float t) {
  t = clamp(t, 0.0, 3.2);
  vec3 c0 = vec3(0.0, 0.0, 0.0);
  vec3 c1 = vec3(0.65, 0.04, 0.0);
  vec3 c2 = vec3(1.45, 0.34, 0.02);
  vec3 c3 = vec3(1.85, 1.05, 0.28);
  vec3 c4 = vec3(2.40, 2.15, 1.70);
  if (t < 0.25) return mix(c0, c1, t / 0.25);
  if (t < 0.65) return mix(c1, c2, (t - 0.25) / 0.40);
  if (t < 1.15) return mix(c2, c3, (t - 0.65) / 0.50);
  return mix(c3, c4, clamp((t - 1.15) / 1.4, 0.0, 1.0));
}

void evalBiome(
  float bType,
  vec3 sph3D,
  float seed,
  float boilFactor,
  vec3 lightDirObj,
  float lifeVal,
  bool highDetail,
  out float heightVal,
  out vec3 albedo,
  out vec3 emissive,
  out float roughness,
  out float specPower,
  out float cloudAlphaOut
) {
  heightVal = 0.0;
  albedo = vec3(0.5);
  emissive = vec3(0.0);
  roughness = 0.85;
  specPower = 18.0;
  cloudAlphaOut = 0.0;

  vec3 seedOff = vec3(seed * 3.7, seed * 7.1, seed * 5.3);
  vec3 p3 = sph3D * 2.4 + seedOff;
  bool isUltra = highDetail && uQuality > 0.5;

  if (bType < 0.5) {
    // 0: ROCKY — Tectonic plateaus, canyon ridges, and authentic multi-scale Voronoi crater basins
    float cont = isUltra ? fbm3D_high(p3 * 1.02) : (highDetail ? fbm3D(p3 * 0.95) : noise3D(p3 * 0.95));
    float ridges = isUltra ? ridged3D_high(p3 * 2.15 + 4.3) : (highDetail ? ridged3D(p3 * 1.9 + 4.3) : noise3D(p3 * 2.4 + 4.3));
    vec2 cr1 = highDetail ? craterField3D(p3 * 1.45 + 2.1) : vec2(0.0);
    vec2 cr2 = highDetail ? craterField3D(p3 * 3.8 + 7.9) : vec2(0.0);
    vec2 cr3 = isUltra ? craterField3D(p3 * 8.2 + 13.4) : vec2(0.0);
    heightVal = cont * 0.46 + ridges * 0.34 + (cr1.x * 0.28 + cr2.x * 0.15 + cr3.x * 0.08);

    float seedTint = fract(seed * 0.618);
    vec3 darkBasalt = mix(vec3(0.13, 0.12, 0.12), vec3(0.22, 0.11, 0.09), seedTint);
    vec3 regolith = mix(vec3(0.50, 0.41, 0.33), vec3(0.64, 0.38, 0.24), seedTint);
    vec3 dustyHigh = mix(vec3(0.76, 0.70, 0.62), vec3(0.82, 0.56, 0.40), seedTint * 0.7);

    albedo = mix(darkBasalt, regolith, smoothstep(0.22, 0.66, heightVal));
    albedo = mix(albedo, dustyHigh, smoothstep(0.66, 0.92, ridges + max(0.0, cr1.x) * 0.45));
    if (isUltra) {
      float strata = 0.90 + 0.14 * sin(heightVal * 26.0 + noise3D(p3 * 7.5) * 4.0);
      float canyonCut = smoothstep(0.84, 0.96, ridged3D_high(p3 * 2.9 + 1.1));
      albedo *= strata * (1.0 - canyonCut * 0.36);
      heightVal -= canyonCut * 0.18;
    }
    albedo *= 0.86 + 0.24 * clamp(cr1.x + cr2.x * 0.35 + 0.4, 0.0, 1.1);
    roughness = 0.92;
  } else if (bType < 1.5) {
    // 1: OCEAN — Google Earth-level bathymetry, barrier reefs, river deltas, biomes, crisp clouds & drop shadows
    vec3 warpCont = isUltra ? vec3(fbm3D_2(p3 * 0.85), fbm3D_2(p3 * 0.85 + 5.1), fbm3D_2(p3 * 0.85 + 9.7)) - 0.5 : vec3(0.0);
    float cont = isUltra
      ? fbm3D_high(p3 * 1.12 + warpCont * 0.34)
      : (highDetail ? fbm3D(p3 * 1.05) : noise3D(p3 * 1.15));
    float detail = isUltra
      ? fbm3D_high(p3 * 5.2 + 9.1)
      : (highDetail ? fbm3D_2(p3 * 3.8 + 9.1) : 0.5);
    float mtnRidge = isUltra
      ? ridged3D_high(p3 * 4.4 + 2.4)
      : (highDetail ? ridged3D(p3 * 3.2 + 2.4) : 0.4);
    float seaLevel = max(0.16, 0.50 - boilFactor * 0.28);

    float isLand = 0.0;
    if (cont < seaLevel) {
      float depth = smoothstep(0.06, seaLevel, cont);
      float oceanTrench = isUltra ? smoothstep(0.76, 0.95, ridged3D(p3 * 2.5 + 7.2)) : 0.0;
      vec3 abyss = vec3(0.008, 0.044, 0.16);
      vec3 midSea = vec3(0.016, 0.18, 0.44);
      vec3 shelf = vec3(0.035, 0.44, 0.68);
      vec3 reef = vec3(0.09, 0.76, 0.78);
      albedo = mix(abyss, midSea, smoothstep(0.0, 0.68, depth));
      albedo = mix(albedo, shelf, smoothstep(0.65, 0.96, depth));
      albedo *= 1.0 - oceanTrench * 0.38;
      float atollReef = isUltra ? smoothstep(0.54, 0.84, detail) * smoothstep(seaLevel - 0.065, seaLevel, cont) : smoothstep(seaLevel - 0.028, seaLevel, cont);
      albedo = mix(albedo, reef, atollReef * 0.68);
      float surfLine = smoothstep(seaLevel - (isUltra ? 0.0045 : 0.008), seaLevel, cont);
      albedo = mix(albedo, vec3(0.88, 0.96, 1.0), surfLine * (isUltra ? 0.62 : 0.45));
      heightVal = seaLevel * 0.40;
      roughness = isUltra ? mix(0.09, 0.22, atollReef) : 0.11;
      specPower = isUltra ? 132.0 : 110.0;
    } else {
      isLand = 1.0;
      float rawElev = smoothstep(seaLevel, 0.86, cont + detail * 0.11 + mtnRidge * 0.16);
      // Carved river valleys & delta networks in High mode
      float riverMask = 0.0;
      if (isUltra) {
        float riverNet = 1.0 - abs(noise3D(p3 * 6.4 + warpCont * 1.8) * 2.0 - 1.0);
        riverMask = pow(riverNet, 10.0) * smoothstep(0.75, 0.06, rawElev) * smoothstep(seaLevel, seaLevel + 0.04, cont);
      }
      float elev = max(0.01, rawElev - riverMask * 0.22);
      float lat = abs(sph3D.y);
      float aridity = smoothstep(0.24, 0.66, detail) * (1.0 - smoothstep(0.32, 0.74, lat));
      vec3 rainforest = vec3(0.055, 0.27, 0.11);
      vec3 temperate = vec3(0.14, 0.34, 0.15);
      vec3 savanna = vec3(0.38, 0.36, 0.16);
      vec3 desert = vec3(0.68, 0.50, 0.29);
      if (isUltra) {
        float dunes = sin(sph3D.x * 90.0 + detail * 12.0) * 0.04;
        desert += vec3(dunes, dunes * 0.7, dunes * 0.3);
      }
      vec3 veg = mix(mix(rainforest, temperate, smoothstep(0.20, 0.55, lat)), mix(savanna, desert, smoothstep(0.42, 0.85, aridity)), aridity);
      vec3 green = mix(veg, vec3(0.34, 0.22, 0.14), boilFactor);
      vec3 coastalSand = vec3(0.76, 0.68, 0.50);
      green = mix(coastalSand, green, smoothstep(seaLevel, seaLevel + 0.018, cont));
      vec3 rock = vec3(0.38, 0.35, 0.32);
      vec3 snow = vec3(0.95, 0.98, 1.0);
      vec3 alpine = mix(rock, snow, smoothstep(0.58, 0.84, elev + lat * 0.24 + (detail - 0.5) * 0.12));
      albedo = mix(green, alpine, smoothstep(0.34, 0.78, elev));
      if (isUltra && riverMask > 0.05) {
        albedo = mix(albedo, vec3(0.035, 0.30, 0.52), clamp(riverMask * 1.4, 0.0, 0.92));
      }
      heightVal = seaLevel * 0.40 + elev * 0.62;
      roughness = mix(0.86, 0.42, smoothstep(0.66, 0.90, elev));
      roughness = mix(roughness, 0.14, riverMask);
      specPower = riverMask > 0.2 ? 96.0 : 16.0;
    }

    float lat = abs(sph3D.y);
    float iceMask = smoothstep(0.73, 0.91, lat + (detail - 0.5) * 0.14) * (1.0 - boilFactor);
    albedo = mix(albedo, vec3(0.94, 0.97, 1.0), iceMask);
    roughness = mix(roughness, 0.30, iceMask);
    heightVal = max(heightVal, seaLevel * 0.44 * iceMask);

    // Night-side city grids + highway arteries + polar aurora ovals
    float sunDot = dot(sph3D, lightDirObj);
    float nightMask = smoothstep(0.08, -0.24, sunDot);
    if (highDetail && nightMask > 0.01) {
      if (isLand > 0.5 && lifeVal > 0.20 && iceMask < 0.35) {
        float coastProximity = 1.0 - smoothstep(seaLevel, seaLevel + 0.16, cont);
        float cityHubs = isUltra
          ? smoothstep(0.60, 0.84, noise3D(p3 * 24.0)) * smoothstep(0.46, 0.78, noise3D(p3 * 8.5 + 4.1))
          : smoothstep(0.64, 0.86, noise3D(p3 * 16.5)) * smoothstep(0.48, 0.80, noise3D(p3 * 6.5 + 4.1));
        float highways = smoothstep(0.84, 0.95, ridged3D(p3 * (isUltra ? 13.0 : 9.0) + 1.3)) * 0.38;
        float pop = (0.35 + 0.65 * coastProximity) * (cityHubs + highways * coastProximity) * smoothstep(0.20, 0.85, lifeVal);
        emissive += vec3(1.18, 0.80, 0.34) * pop * nightMask * (isUltra ? 1.35 : 1.15);
      }
      // Polar aurora borealis / australis ribbons
      if (lifeVal > 0.15) {
        float auroraRing = exp(-pow((lat - 0.80) / 0.075, 2.0));
        float curtain = smoothstep(0.35, 0.85, noise3D(vec3(sph3D.x * 9.0 + uTime * 0.22, sph3D.y * 5.0, sph3D.z * 9.0 - uTime * 0.18)));
        vec3 aurCol = mix(vec3(0.14, 1.15, 0.58), vec3(0.55, 0.35, 1.25), curtain * 0.45);
        emissive += aurCol * auroraRing * curtain * (0.35 + 0.65 * nightMask) * 0.85;
      }
    }

    if (highDetail) {
      vec3 cloudSpin = vec3(cos(uTime * 0.03), 0.0, sin(uTime * 0.03)) * 0.12;
      vec3 cloudP = (sph3D + cloudSpin) * (isUltra ? 3.25 : 2.85) + seedOff * 0.5;
      float swirl = (isUltra ? fbm3D_high(cloudP * 1.4) : fbm3D_2(cloudP * 1.55)) - 0.5;
      float zonal = sin(sph3D.y * 12.0 + swirl * 4.0) * 0.07;
      vec3 cSampleP = cloudP + vec3(swirl * 0.72, zonal, -swirl * 0.52);
      float cBase = isUltra ? fbm3D_high(cSampleP) : fbm3D_2(cSampleP);
      float cWisps = isUltra ? smoothstep(0.52, 0.86, fbm3D_2(cSampleP * 2.6 + vec3(swirl * 1.1, 0.0, 0.0))) * 0.48 : 0.0;
      float cAlpha = clamp(smoothstep(0.47 - boilFactor * 0.09, 0.75, cBase) * 0.86 + cWisps * 0.32, 0.0, 0.92);

      vec3 shadowP = cloudP + lightDirObj * (isUltra ? 0.14 : 0.10) + vec3(swirl * 0.55, zonal * 0.5, -swirl * 0.35);
      float cShadowBase = isUltra ? fbm3D(shadowP) : noise3D(shadowP);
      float cShadow = smoothstep(0.49, 0.76, cShadowBase);
      albedo *= 1.0 - cShadow * (isUltra ? 0.46 : 0.38) * (1.0 - cAlpha * 0.75);

      // Warm twilight sunset tint on high-altitude cloud tops at the terminator
      float termCloud = exp(-pow(sunDot * 3.8, 2.0));
      vec3 cloudCol = mix(vec3(0.98, 0.99, 1.0), vec3(1.06, 0.76, 0.54), termCloud * (isUltra ? 0.65 : 0.35));
      albedo = mix(albedo, cloudCol, cAlpha);
      roughness = mix(roughness, 0.78, cAlpha);
      cloudAlphaOut = cAlpha;
    }
  } else if (bType < 2.5) {
    // 2: GAS GIANT — Multi-directional sheared jet streams + Kelvin-Helmholtz eddies + Great Spot vortex
    float shear = sin(sph3D.y * 9.0) * 0.045 * uTime;
    vec3 flowP = vec3(p3.x + shear, p3.y * 1.25, p3.z - shear * 0.7);
    float eddy = isUltra ? (fbm3D_high(flowP * 1.65) - 0.5) : (highDetail ? (fbm3D_2(flowP * 1.35) - 0.5) : 0.0);
    float latCoord = sph3D.y * 7.2 + eddy * (isUltra ? 2.8 : 2.2);
    float bands = sin(latCoord * 3.14159) * 0.5 + 0.5;
    float fineBands = sin(latCoord * (isUltra ? 13.5 : 9.42) + eddy * 4.5) * 0.5 + 0.5;
    float festoons = isUltra
      ? fbm3D_high(vec3(flowP.x * 3.8, latCoord * 2.1, flowP.z * 3.8))
      : (highDetail ? fbm3D_2(vec3(flowP.x * 3.2, latCoord * 1.8, flowP.z * 3.2)) : bands);

    vec3 stormCenter = normalize(vec3(0.32 * sin(seed * 3.1), -0.24, 0.92));
    vec3 relStorm = sph3D - stormCenter;
    float dStorm = length(relStorm * vec3(1.0, 1.85, 1.0));
    float stormSpiral = sin(atan(relStorm.y * 1.8, relStorm.x) * (isUltra ? 4.0 : 3.0) + dStorm * 28.0 - uTime * 0.35) * 0.5 + 0.5;
    float stormMask = exp(-dStorm * dStorm * 22.0);

    float seedTint = fract(seed * 0.371);
    vec3 beltA = mix(vec3(0.88, 0.72, 0.52), vec3(0.42, 0.64, 0.88), step(0.65, seedTint));
    vec3 beltB = mix(vec3(0.50, 0.25, 0.14), vec3(0.16, 0.28, 0.56), step(0.65, seedTint));
    vec3 beltC = mix(vec3(0.95, 0.88, 0.74), vec3(0.72, 0.86, 0.98), step(0.65, seedTint));

    albedo = mix(beltB, beltA, smoothstep(0.16, 0.84, bands));
    albedo = mix(albedo, beltC, smoothstep(0.56, 0.90, festoons) * 0.48 + fineBands * 0.14);
    if (isUltra) {
      float ovals = smoothstep(0.78, 0.93, noise3D(vec3(flowP.x * 6.5, sph3D.y * 12.0, flowP.z * 6.5)));
      albedo = mix(albedo, vec3(0.96, 0.94, 0.90), ovals * 0.52);
    }
    vec3 stormCol = mix(vec3(0.90, 0.36, 0.18), vec3(0.08, 0.18, 0.48), step(0.65, seedTint));
    stormCol = mix(stormCol, beltC, stormSpiral * 0.34);
    albedo = mix(albedo, stormCol, stormMask * 0.88);
    heightVal = bands * 0.16 + festoons * 0.16 + stormMask * 0.08;
    roughness = 0.62;
  } else if (bType < 3.5) {
    // 3: ICE — Europa-style tholin double-ridges + subsurface glacial scattering + cryovolcanic glowing cracks
    float frost = isUltra ? fbm3D_high(p3 * 1.45) : (highDetail ? fbm3D_2(p3 * 1.35) : noise3D(p3 * 1.35));
    float fissures = isUltra ? ridged3D_high(p3 * 3.4 + 2.7) : (highDetail ? ridged3D(p3 * 3.1 + 2.7) : noise3D(p3 * 3.2));
    float crack = smoothstep(0.76, 0.96, fissures);
    float tholin = smoothstep(0.62, 0.82, fissures) * (1.0 - crack);

    vec3 subOcean = vec3(0.06, 0.34, 0.62);
    vec3 icePlain = mix(vec3(0.64, 0.83, 0.95), vec3(0.95, 0.98, 1.0), frost);
    if (isUltra) {
      icePlain = mix(subOcean, icePlain, smoothstep(0.18, 0.68, frost));
    }
    albedo = mix(icePlain, vec3(0.54, 0.36, 0.28), tholin * 0.68);
    albedo = mix(albedo, vec3(0.10, 0.56, 0.84), crack * 0.72);
    emissive += vec3(0.16, 0.84, 1.12) * smoothstep(0.86, 0.98, fissures) * (isUltra ? 0.78 : 0.62);
    heightVal = frost * 0.28 + tholin * 0.14 - crack * 0.32;
    roughness = mix(0.18, 0.48, tholin);
    specPower = 78.0;
  } else if (bType < 4.5) {
    // 4: MOLTEN — Basalt crust plates floating on convecting incandescent magma
    float crust = isUltra ? fbm3D_high(p3 * 1.65) : (highDetail ? fbm3D_2(p3 * 1.45) : noise3D(p3 * 1.45));
    float magmaLines = isUltra
      ? ridged3D_high(p3 * 2.55 + vec3(uTime * 0.018, -uTime * 0.012, 0.0))
      : (highDetail ? ridged3D(p3 * 2.25 + vec3(uTime * 0.018, -uTime * 0.012, 0.0)) : noise3D(p3 * 2.4));
    float lavaMask = smoothstep(0.55, 0.93, magmaLines);
    float pulse = 0.88 + 0.14 * sin(uTime * 2.5 + magmaLines * 9.0);

    albedo = mix(vec3(0.05, 0.04, 0.045), vec3(0.22, 0.14, 0.12), crust);
    emissive += blackbodyColor(lavaMask * (isUltra ? 1.88 : 1.72) * pulse);
    heightVal = crust * 0.40 - lavaMask * 0.30;
    roughness = 0.86;
  } else if (bType < 6.5) {
    // 6: RINGED GIANT — Creamy golden-ochre bands + polar hexagon/storms
    float flow = isUltra ? fbm3D_high(p3 * 1.05 + vec3(uTime * 0.018, 0.0, 0.0)) : (highDetail ? fbm3D_2(p3 * 0.95 + vec3(uTime * 0.018, 0.0, 0.0)) : 0.5);
    float latCoord = sph3D.y * (isUltra ? 9.4 : 7.8) + (flow - 0.5) * 1.25;
    float bands = sin(latCoord * 3.14159) * 0.5 + 0.5;
    float polarTint = smoothstep(0.72, 0.96, abs(sph3D.y));
    albedo = mix(vec3(0.58, 0.46, 0.29), vec3(0.95, 0.87, 0.70), smoothstep(0.16, 0.85, bands));
    albedo = mix(albedo, vec3(0.46, 0.56, 0.62), polarTint * 0.45);
    heightVal = bands * 0.16;
    roughness = 0.60;
  } else if (bType < 7.5) {
    // 7: MOON — Maria lowlands + nested Voronoi craters with bright ray ejecta
    float maria = isUltra ? fbm3D_high(p3 * 0.98) : (highDetail ? fbm3D_2(p3 * 0.92) : noise3D(p3 * 0.92));
    vec2 cr1 = highDetail ? craterField3D(p3 * 1.85 + 1.1) : vec2(0.0);
    vec2 cr2 = highDetail ? craterField3D(p3 * 4.2 + 5.7) : vec2(0.0);
    vec2 cr3 = isUltra ? craterField3D(p3 * 9.5 + 11.3) : vec2(0.0);
    float regolith = mix(0.20, 0.74, smoothstep(0.30, 0.65, maria));
    albedo = vec3(regolith * 0.96, regolith * 0.97, regolith * 1.0);
    albedo *= 0.84 + 0.28 * clamp(cr1.x + cr2.x * 0.5 + cr3.x * 0.25 + 0.35, 0.0, 1.3);
    albedo += vec3(0.18) * smoothstep(0.18, 0.42, cr1.x); // bright highland crater rims
    heightVal = maria * 0.32 + cr1.x * 0.34 + cr2.x * 0.16 + cr3.x * 0.08;
    roughness = 0.95;
  } else if (bType < 8.5) {
    // 8: ASTEROID — Pockmarked carbon/silicate boulder
    float rock = isUltra ? fbm3D_high(p3 * 1.75) : noise3D(p3 * 1.6);
    vec2 cr = highDetail ? craterField3D(p3 * 2.1 + 3.4) : vec2(0.0);
    vec2 crFine = isUltra ? craterField3D(p3 * 5.2 + 8.1) : vec2(0.0);
    albedo = mix(vec3(0.15, 0.13, 0.12), vec3(0.48, 0.41, 0.35), smoothstep(0.24, 0.76, rock));
    albedo *= 0.85 + 0.25 * (cr.x + crFine.x * 0.35 + 0.35);
    heightVal = rock * 0.45 + cr.x * 0.35 + crFine.x * 0.14;
    roughness = 0.96;
  } else if (bType < 9.5) {
    // 9: COMET — Sublimating volatile ice jets
    float frost = isUltra ? fbm3D_high(p3 * 1.65) : noise3D(p3 * 1.5);
    float jets = isUltra ? ridged3D_high(p3 * 3.4 + vec3(uTime * 0.04, 0.0, 0.0)) : (highDetail ? ridged3D(p3 * 3.1 + vec3(uTime * 0.04, 0.0, 0.0)) : frost);
    albedo = mix(vec3(0.18, 0.34, 0.48), vec3(0.88, 0.97, 1.0), frost);
    emissive += vec3(0.28, 0.96, 1.15) * smoothstep(0.62, 0.94, jets) * 1.25;
    heightVal = frost * 0.38 - jets * 0.28;
    roughness = 0.30;
    specPower = 58.0;
  } else if (bType < 10.5) {
    // 10: IRON CORE — Widmanstatten nickel-iron crystal sheen & superheated mantle seams
    float metal = isUltra ? fbm3D_high(p3 * 2.4) : noise3D(p3 * 2.2);
    float seams = isUltra ? ridged3D_high(p3 * 3.4 + 2.4) : (highDetail ? ridged3D(p3 * 3.0 + 2.4) : metal);
    float widman = abs(sin(sph3D.x * 18.0 + sph3D.y * 14.0 + metal * 4.5)) * 0.5
                 + abs(sin(sph3D.z * 16.0 - sph3D.x * 12.0)) * 0.5;
    albedo = mix(vec3(0.22, 0.26, 0.32), vec3(0.78, 0.83, 0.90), metal * 0.65 + widman * 0.35);
    emissive += vec3(1.28, 0.44, 0.08) * smoothstep(0.83, 0.97, seams) * 0.92;
    heightVal = metal * 0.22 + seams * 0.26;
    roughness = 0.14;
    specPower = 104.0;
  } else if (bType < 11.5) {
    // 11: CRYSTAL — Prismatic Voronoi facets with thin-film rainbow iridescence
    vec2 vor = craterField3D(p3 * 1.65);
    float crystal = isUltra ? ridged3D_high(p3 * 2.8 + vor.x) : (highDetail ? ridged3D(p3 * 2.5 + vor.x) : vor.y);
    float iridPhase = (vor.x * 6.0 + dot(sph3D, lightDirObj) * 3.5 + uTime * 0.15);
    vec3 prism = 0.5 + 0.5 * cos(iridPhase + vec3(0.0, 2.094, 4.188));
    albedo = mix(vec3(0.42, 0.14, 0.80), vec3(0.10, 0.78, 0.72), smoothstep(0.25, 0.78, noise3D(p3 * 1.2)));
    albedo = mix(albedo, prism * 0.95 + 0.15, isUltra ? 0.44 : 0.36);
    albedo = mix(albedo, vec3(0.96, 0.90, 1.0), smoothstep(0.68, 0.95, crystal) * 0.64);
    emissive += mix(vec3(0.62, 0.28, 1.15), vec3(0.22, 1.05, 0.92), crystal) * smoothstep(0.72, 0.97, crystal) * 0.86;
    heightVal = crystal * 0.70 + vor.y * 0.24;
    roughness = 0.08;
    specPower = 120.0;
  } else if (bType < 18.5) {
    // 18: DYSON SPHERE — Geodesic megastructure armor shell over a blazing captive star
    float gX = abs(fract(sph3D.x * 5.5) - 0.5);
    float gY = abs(fract(sph3D.y * 5.5) - 0.5);
    float gZ = abs(fract(sph3D.z * 5.5) - 0.5);
    float hexLattice = abs(fract((sph3D.x * 0.866 + sph3D.y * 0.5) * 6.0) - 0.5);
    float struts = max(smoothstep(0.42, 0.48, max(max(gX, gY), gZ)), smoothstep(0.43, 0.49, hexLattice) * 0.7);
    float vent = smoothstep(0.17, 0.03, length(vec2(gX, gY)));
    float panelNoise = noise3D(floor(sph3D * 5.5) + seedOff);
    vec3 armor = mix(vec3(0.11, 0.14, 0.19), vec3(0.28, 0.34, 0.42), panelNoise);
    albedo = mix(armor, vec3(0.88, 0.66, 0.24), struts * 0.85);
    emissive += vec3(1.55, 0.98, 0.32) * (vent * 1.65 + struts * 0.26);
    heightVal = struts * 0.34 - vent * 0.28;
    roughness = 0.20;
    specPower = 78.0;
  } else {
    // 19: ANTIMATTER — High-energy annihilation plasma arcs
    float base = noise3D(p3 * 1.6);
    float arcs = isUltra ? ridged3D_high(p3 * 3.6 + vec3(uTime * 0.28, -uTime * 0.22, 0.0)) : (highDetail ? ridged3D(p3 * 3.2 + vec3(uTime * 0.28, -uTime * 0.22, 0.0)) : base);
    float pulse = 0.84 + 0.18 * sin(uTime * 5.5 + arcs * 10.0);
    albedo = mix(vec3(0.05, 0.02, 0.09), vec3(0.18, 0.06, 0.28), base);
    float arcMask = smoothstep(0.66, 0.94, arcs);
    emissive += mix(vec3(1.15, 0.18, 0.92), vec3(1.55, 0.92, 1.35), arcMask) * arcMask * 1.75 * pulse;
    heightVal = base * 0.3;
    roughness = 0.40;
  }
}

void main() {
  float r = length(vLocalPos);
  float worldTheta = atan(vLocalPos.y, vLocalPos.x);

  float cRot = cos(vRotation);
  float sRot = sin(vRotation);
  vec2 pRot = mat2(cRot, -sRot, sRot, cRot) * vLocalPos;
  float bodyTheta = atan(pRot.y, pRot.x);

  vec2 starVec = uStarPos - vWorldPos;
  float starDist = length(starVec);
  vec2 toStar = starDist > 1.0 ? (starVec / starDist) : vec2(-0.7, -0.5);
  vec3 lightDir = normalize(vec3(toStar.x, toStar.y, 0.44));
  vec3 lightDirObj = normalize(vec3(mat2(cRot, -sRot, sRot, cRot) * toStar, 0.44));

  float pxRadius = vRadiusWorld * uZoom;
  bool highDetail = pxRadius >= 10.0;

  // -----------------------------------------------------------------------
  // HUMAN-MADE SPACECRAFT & ORBITAL HABITATS
  // -----------------------------------------------------------------------
  if (vType > 19.5) {
    float aaCraft = clamp(fwidth(r) * 1.15, 0.002, 0.06);
    vec3 craftCol = vec3(0.0);
    float craftAlpha = 0.0;
    float wingGlow = 0.0;
    vec3 wingGlowCol = vec3(0.25, 0.72, 1.0);

    vec3 metalN = normalize(vec3(pRot * 0.45, 0.88));
    float diff = smoothstep(-0.2, 0.95, dot(metalN, lightDirObj)) * 0.86 + 0.18;
    float spec = pow(max(0.0, dot(metalN, normalize(lightDirObj + vec3(0.0, 0.0, 1.0)))), 48.0);
    float scorch = clamp(vDestruction.x * 0.75 + vHeat * 0.45, 0.0, 1.0);

    if (vType < 20.5) {
      // SATELLITE
      float bus = sdBox(pRot, vec2(0.24, 0.28));
      float dish = length(pRot - vec2(0.0, -0.45)) - 0.23;
      float mast = sdSegment(pRot, vec2(0.0, -0.26), vec2(0.0, -0.45)) - 0.035;
      float boom = sdSegment(pRot, vec2(0.0, 0.26), vec2(0.0, 0.76)) - 0.024;
      float strut = sdBox(pRot, vec2(1.46, 0.04));
      float wingL = sdBox(pRot - vec2(-0.88, 0.0), vec2(0.52, 0.25));
      float wingR = sdBox(pRot - vec2(0.88, 0.0), vec2(0.52, 0.25));

      float metalD = min(min(bus, dish), min(min(mast, boom), strut));
      float solarD = min(wingL, wingR);
      float dAll = min(metalD, solarD);
      craftAlpha = 1.0 - smoothstep(-aaCraft, aaCraft, dAll);
      if (craftAlpha > 0.01) {
        float crinkle = 0.82 + 0.22 * sin(pRot.x * 52.0 + sin(pRot.y * 44.0) * 2.0);
        vec3 goldFoil = vec3(1.02, 0.72, 0.18) * crinkle;
        vec3 tiArmor = vec3(0.80, 0.84, 0.90);
        vec3 busCol = bus < min(dish, mast) ? goldFoil : tiArmor;

        float gridX = smoothstep(0.88, 0.98, abs(sin(pRot.x * 38.0)));
        float gridY = smoothstep(0.88, 0.98, abs(sin(pRot.y * 26.0)));
        float busBar = smoothstep(0.95, 0.99, abs(sin(pRot.y * 12.0)));
        vec3 solarCol = mix(vec3(0.06, 0.22, 0.58), vec3(0.32, 0.68, 0.98), max(gridX, gridY) * 0.42);
        solarCol = mix(solarCol, vec3(0.88, 0.76, 0.42), busBar * 0.55);
        craftCol = mix(busCol, solarCol, step(solarD, metalD));
        craftCol = craftCol * diff + vec3(1.0, 0.96, 0.88) * spec * 0.85;
        float beacon = exp(-length(pRot - vec2(0.0, 0.76)) * 22.0) * (0.5 + 0.5 * sin(uTime * 5.2));
        craftCol += vec3(0.32, 1.15, 1.35) * beacon * 1.65;
      }
      wingGlow = exp(-max(0.0, dAll) * 8.5) * 0.26;
    } else if (vType < 21.5) {
      // SPACE STATION
      float truss = sdBox(pRot, vec2(1.44, 0.055));
      float spine = sdBox(pRot, vec2(0.11, 0.78));
      float mod1 = sdBox(pRot - vec2(0.0, -0.34), vec2(0.32, 0.10));
      float mod2 = sdBox(pRot - vec2(0.0, 0.34), vec2(0.28, 0.09));
      float hub = length(pRot) - 0.16;

      float wing1 = sdBox(pRot - vec2(-1.12, -0.44), vec2(0.20, 0.42));
      float wing2 = sdBox(pRot - vec2(-1.12, 0.44), vec2(0.20, 0.42));
      float wing3 = sdBox(pRot - vec2(1.12, -0.44), vec2(0.20, 0.42));
      float wing4 = sdBox(pRot - vec2(1.12, 0.44), vec2(0.20, 0.42));
      float wing5 = sdBox(pRot - vec2(-0.62, -0.44), vec2(0.18, 0.40));
      float wing6 = sdBox(pRot - vec2(-0.62, 0.44), vec2(0.18, 0.40));
      float wing7 = sdBox(pRot - vec2(0.62, -0.44), vec2(0.18, 0.40));
      float wing8 = sdBox(pRot - vec2(0.62, 0.44), vec2(0.18, 0.40));

      float metalD = min(min(truss, spine), min(min(mod1, mod2), hub));
      float solarD = min(min(min(wing1, wing2), min(wing3, wing4)), min(min(wing5, wing6), min(wing7, wing8)));
      float dAll = min(metalD, solarD);
      craftAlpha = 1.0 - smoothstep(-aaCraft, aaCraft, dAll);
      if (craftAlpha > 0.01) {
        float seams = smoothstep(0.92, 0.98, abs(sin(pRot.y * 28.0)));
        vec3 hull = mix(vec3(0.76, 0.80, 0.86), vec3(0.96, 0.88, 0.64), step(truss, min(spine, hub)) * 0.35);
        hull *= 1.0 - seams * 0.25;
        float cell = smoothstep(0.85, 0.97, max(abs(sin(pRot.x * 42.0)), abs(sin(pRot.y * 28.0))));
        vec3 solarCol = mix(vec3(0.08, 0.22, 0.56), vec3(0.94, 0.66, 0.24), cell * 0.42);
        craftCol = mix(hull, solarCol, step(solarD, metalD));
        craftCol = craftCol * diff + vec3(1.0, 0.97, 0.92) * spec * 0.88;
        float dockLights = exp(-length(pRot - vec2(0.0, 0.78)) * 18.0) + exp(-length(pRot - vec2(0.0, -0.78)) * 18.0);
        craftCol += vec3(0.35, 1.15, 0.82) * dockLights * vThermalAnim.w * 1.45;
      }
      wingGlow = exp(-max(0.0, dAll) * 8.0) * 0.26;
    } else if (vType < 22.5) {
      // RING COLONY (Elysium / Stanford Torus)
      float ringOuter = abs(r - 0.86) - 0.16;
      float hub = r - 0.22;
      float s1 = sdBox(pRot, vec2(0.86, 0.04));
      float s2 = sdBox(pRot, vec2(0.04, 0.86));
      float dAll = min(min(ringOuter, hub), min(s1, s2));
      craftAlpha = 1.0 - smoothstep(-aaCraft, aaCraft, dAll);
      if (craftAlpha > 0.01) {
        vec3 armor = vec3(0.72, 0.77, 0.84);
        float innerWindow = exp(-pow((r - 0.80) / 0.052, 2.0));
        float bioStrip = exp(-pow((r - 0.86) / 0.035, 2.0));
        float cityBands = 0.55 + 0.45 * sin(bodyTheta * 22.0 + sin(bodyTheta * 6.0));
        craftCol = armor * diff + vec3(1.0, 0.96, 0.9) * spec * 0.82;
        craftCol = mix(craftCol, vec3(0.16, 0.52, 0.30) * diff, bioStrip * 0.48 * vThermalAnim.w);
        craftCol += vec3(1.10, 0.86, 0.38) * innerWindow * cityBands * (0.30 + 1.05 * vThermalAnim.w);
        craftCol += vec3(0.28, 0.96, 0.70) * exp(-hub * 6.0) * 0.42;
      }
      wingGlow = exp(-max(0.0, dAll) * 6.5) * 0.30;
      wingGlowCol = vec3(0.32, 0.90, 0.70);
    } else {
      // KINETIC IMPACTOR
      vec2 q = pRot;
      float spear = max(abs(q.y) - (0.58 - q.x * 0.55), abs(q.x) - 0.88);
      float fins = sdBox(q - vec2(-0.56, 0.0), vec2(0.22, 0.62));
      float bodyD = min(spear, fins);
      craftAlpha = 1.0 - smoothstep(-aaCraft, aaCraft, bodyD);

      float plumeAlong = max(0.0, -0.78 - q.x);
      float plume = exp(-abs(q.y) * 10.5) * exp(-plumeAlong * 2.1) * step(-1.92, q.x) * step(q.x, -0.72);
      if (craftAlpha > 0.01) {
        float bevel = 0.78 + 0.22 * sign(q.y);
        vec3 tungsten = vec3(0.38, 0.42, 0.48) * bevel;
        craftCol = tungsten * diff + vec3(1.0, 0.90, 0.80) * spec * 0.98;
        craftCol += vec3(1.25, 0.52, 0.14) * smoothstep(0.45, 0.88, q.x) * 0.75;
      }
      wingGlow = max(plume * 1.45, exp(-max(0.0, bodyD) * 8.0) * 0.28);
      wingGlowCol = mix(vec3(0.28, 0.82, 1.15), vec3(1.15, 0.62, 0.20), 0.35);
    }

    if (craftAlpha < 0.002 && wingGlow < 0.004) discard;
    if (scorch > 0.05) {
      craftCol = mix(craftCol, vec3(0.12, 0.09, 0.08), scorch * 0.5) + blackbodyColor(vHeat * 0.95) * scorch * 0.85;
    }
    vec3 outCol = mix(wingGlowCol * wingGlow, craftCol, craftAlpha) + wingGlowCol * wingGlow * (1.0 - craftAlpha) * 0.55;
    float outAlpha = clamp(max(craftAlpha, wingGlow), 0.0, 1.0);
    if (uToneMapInShader > 0.5) outCol = acesToneMap(outCol);
    fragColor = vec4(outCol * outAlpha, outAlpha);
    return;
  }

  float rowV = (vThermalAnim.z + 0.5) / 256.0;
  vec4 crustC = sampleCrust(bodyTheta, rowV);
  float crustDisp = crustC.x;
  float crustScar = crustC.y;
  float crustBinHeat = crustC.z;
  float crustRim = crustC.w;

  float disp = evalRadialDisplacement(bodyTheta, worldTheta, crustDisp);
  float dDisp = 0.0;
  if (highDetail) {
    float eps = 0.045;
    float dispP = evalRadialDisplacement(bodyTheta + eps, worldTheta + eps, sampleCrust(bodyTheta + eps, rowV).x);
    float dispM = evalRadialDisplacement(bodyTheta - eps, worldTheta - eps, sampleCrust(bodyTheta - eps, rowV).x);
    dDisp = clamp((dispP - dispM) / (2.0 * eps), -1.15, 1.15);
  }

  float surfR = 1.0 + disp;
  float rNorm = r / max(0.05, surfR);

  float aa = clamp(fwidth(r) * 1.15, 0.0005, 0.065);
  float bodyMask = 1.0 - smoothstep(surfR - aa, surfR + aa, r);

  bool isStellarCore =
    (vType > 4.5 && vType < 5.5) ||
    (vType > 11.5 && vType < 15.5);
  bool isBlackHole = (vType > 15.5 && vType < 16.5);
  bool isWhiteHole = (vType > 16.5 && vType < 17.5);
  bool isPlanetBody = !isStellarCore && !isBlackHole && !isWhiteHole;

  vec3 haloColor = vec3(0.0);
  float haloAlpha = 0.0;

  if (isStellarCore) {
    float distOut = max(0.0, r - surfR);
    bool starUltra = uQuality > 0.5 && highDetail;
    float flareNoise = highDetail ? fbm3D_2(vec3(cos(bodyTheta) * 3.2 + vSeed, sin(bodyTheta) * 3.2, r * 1.8 - uTime * 0.45)) : 0.5;

    // Chromospheric fine spicules at the limb (fine radial plasma fibrils)
    float spicules = exp(-distOut * 34.0) * (0.65 + 0.35 * sin(bodyTheta * (starUltra ? 140.0 : 88.0) + uTime * 0.5));

    // Magnetic prominence plasma loops arching out past the solar limb into space
    float promArc = 0.0;
    if (highDetail) {
      // Primary prominence loop anchored at active sunspot latitude
      float loop1 = sin(bodyTheta * (starUltra ? 5.0 : 3.0) + vSeed + uTime * 0.16);
      float arcH1 = (starUltra ? 0.36 : 0.22) * smoothstep(-0.2, 0.9, loop1);
      float arc1 = exp(-pow((distOut - arcH1) / 0.048, 2.0)) * smoothstep(0.46, 0.88, flareNoise);

      // Secondary twisting prominence loop
      float loop2 = cos(bodyTheta * (starUltra ? 7.0 : 4.0) - vSeed * 2.1 - uTime * 0.12);
      float arcH2 = (starUltra ? 0.26 : 0.16) * smoothstep(-0.1, 0.85, loop2);
      float arc2 = exp(-pow((distOut - arcH2) / 0.042, 2.0)) * smoothstep(0.50, 0.92, flareNoise);

      promArc = max(arc1, arc2 * 0.85);
    }

    // Dynamic coronal streamers and magnetic field arches
    float streamers = 0.72 + 0.35 * sin(bodyTheta * (starUltra ? 18.0 : 12.0) + flareNoise * 4.5) * cos(bodyTheta * 6.0 - uTime * 0.25);

    // Multi-tier exponential corona (fades seamlessly into deep space void)
    float innerCorona = exp(-distOut * 4.2) * (1.10 + 0.45 * flareNoise + spicules * 0.65) * streamers;
    float midCorona   = exp(-distOut * 1.85) * (0.62 + 0.28 * flareNoise);
    float outerCorona = exp(-distOut * 0.82) * 0.28;
    float totalCorona = innerCorona + midCorona + outerCorona + promArc * (starUltra ? 1.45 : 1.05);

    // Optical 4-point camera diffraction spikes in High mode
    if (uQuality > 0.5) {
      float spikeX = exp(-abs(vLocalPos.y) * 32.0) * exp(-abs(vLocalPos.x) * 0.95);
      float spikeY = exp(-abs(vLocalPos.x) * 32.0) * exp(-abs(vLocalPos.y) * 0.95);
      totalCorona += (spikeX + spikeY) * 0.38 * (1.0 - smoothstep(1.8, 3.2, r));
    }

    // Smooth boundary fade to 0.0 before quad edge (pad = 3.35) so NO hard clipping ever occurs!
    totalCorona *= smoothstep(3.30, 2.30, r);

    // NASA SDO 304Å / 171Å multi-spectral colors: golden-amber core, blazing orange flare, soft outer violet-amber corona
    vec3 cCore   = vec3(2.25, 1.85, 1.15); // incandescent gold
    vec3 cMid    = vec3(1.75, 0.85, 0.14); // fiery solar amber
    vec3 cEdge   = vec3(1.10, 0.35, 0.03); // deep coronal orange
    if (vType > 11.5 && vType < 12.5) {
      cCore = vec3(1.95, 0.85, 0.28);
      cMid  = vec3(1.45, 0.35, 0.08);
      cEdge = vec3(0.85, 0.12, 0.02);
    } else if (vType > 12.5 && vType < 13.5) {
      cCore = vec3(1.65, 1.85, 2.25);
      cMid  = vec3(0.55, 0.95, 1.85);
      cEdge = vec3(0.18, 0.45, 1.15);
    } else if (vType > 13.5 && vType < 14.5) {
      cCore = vec3(1.95, 2.05, 2.25);
      cMid  = vec3(1.15, 1.45, 1.85);
      cEdge = vec3(0.45, 0.75, 1.15);
    } else if (vType > 14.5 && vType < 15.5) {
      cCore = vec3(1.65, 1.95, 2.15);
      cMid  = vec3(0.35, 1.15, 1.35);
      cEdge = vec3(0.08, 0.75, 0.95);
      vec2 beamDir = vec2(cos(vRotation), sin(vRotation));
      float alongB = abs(dot(vLocalPos, beamDir));
      float perpB = abs(dot(vLocalPos, vec2(-beamDir.y, beamDir.x)));
      float jet = exp(-perpB * (18.0 - min(8.0, alongB * 2.2))) * exp(-alongB * 0.45) * smoothstep(0.42, 0.95, alongB);
      totalCorona += jet * 1.95;
    }

    haloColor = mix(cEdge, mix(cMid, cCore, exp(-distOut * 3.8)), exp(-distOut * 1.6));
    haloAlpha = clamp(totalCorona, 0.0, 1.0);
  } else if (isBlackHole) {
    float ehR = 0.55;
    float distEh = max(0.0, r - ehR);
    // Razor-sharp relativistic photon ring + secondary lensed Einstein halo + gravitational bending glow
    float photonRing = exp(-abs(r - ehR) * 38.0) * 2.15;
    float innerEdge = exp(-abs(r - (ehR + 0.04)) * 22.0) * 0.95;
    float lensHalo = exp(-distEh * 3.8) * 0.56;
    haloColor = mix(vec3(1.15, 0.44, 0.08), vec3(1.65, 1.32, 0.92), clamp((photonRing + innerEdge) * 0.65, 0.0, 1.0));
    haloAlpha = clamp(photonRing + innerEdge + lensHalo, 0.0, 1.0) * (1.0 - smoothstep(2.35, 2.65, r));
  } else if (isWhiteHole) {
    float distOut = max(0.0, r - 0.68);
    float wave = 0.5 + 0.5 * sin(r * 16.0 - uTime * 6.5);
    float shell = exp(-pow(abs(fract(r * 0.85 - uTime * 0.55) - 0.5) * 8.0, 2.0)) * 0.42;
    float repulsor = exp(-distOut * 2.8) * (0.85 + 0.35 * wave) + shell * exp(-distOut * 1.5);
    haloColor = mix(vec3(0.32, 0.94, 1.25), vec3(1.55, 1.62, 1.72), exp(-distOut * 4.5));
    haloAlpha = clamp(repulsor, 0.0, 1.0) * (1.0 - smoothstep(2.35, 2.65, r));
  } else {
    float distOut = max(0.0, r - surfR);
    float cosLight = dot(normalize(vLocalPos + 1e-4), toStar);
    float daySide = clamp(cosLight * 0.58 + 0.42, 0.06, 1.0);
    float twilight = exp(-pow(cosLight * 3.0, 2.0));

    vec3 atmoTint = vec3(0.25, 0.58, 0.95);
    float atmoStrength = 0.0;
    if (vType > 0.5 && vType < 1.5) {
      atmoTint = mix(vec3(0.20, 0.65, 1.15), vec3(1.15, 0.46, 0.16), twilight * 0.58);
      atmoStrength = 0.72;
    } else if (vType >= 1.5 && vType < 2.5) {
      atmoTint = vec3(0.96, 0.64, 0.34);
      atmoStrength = 0.68;
    } else if (vType >= 2.5 && vType < 3.5) {
      atmoTint = vec3(0.42, 0.90, 1.12);
      atmoStrength = 0.50;
    } else if (vType >= 3.5 && vType < 4.5) {
      atmoTint = vec3(1.18, 0.38, 0.08);
      atmoStrength = 0.64;
      daySide = 1.0;
    } else if (vType > 5.5 && vType < 6.5) {
      atmoTint = vec3(0.95, 0.80, 0.48);
      atmoStrength = 0.52;
    } else if (vType > 8.5 && vType < 9.5) {
      atmoTint = vec3(0.28, 0.98, 1.18);
      atmoStrength = 0.84;
      daySide = 1.0;
    } else if (vType > 10.5 && vType < 11.5) {
      atmoTint = vec3(0.72, 0.48, 1.12);
      atmoStrength = 0.48;
    } else if (vType > 17.5 && vType < 18.5) {
      atmoTint = vec3(1.15, 0.78, 0.24);
      atmoStrength = 0.48;
      daySide = 1.0;
    } else if (vType > 18.5) {
      atmoTint = vec3(1.15, 0.25, 0.88);
      atmoStrength = 0.86;
      daySide = 1.0;
    } else {
      atmoTint = vec3(0.65, 0.58, 0.50);
      atmoStrength = 0.12;
    }

    if (vMixBiome.y > 0.05) {
      vec3 mixAtmo = vMixBiome.x > 2.5 && vMixBiome.x < 3.5 ? vec3(0.45, 0.92, 1.0)
                   : vMixBiome.x >= 3.5 ? vec3(1.0, 0.38, 0.10)
                   : vMixBiome.x > 0.5 && vMixBiome.x < 1.5 ? vec3(0.24, 0.65, 1.0)
                   : vMixBiome.x >= 1.5 && vMixBiome.x < 2.5 ? vec3(0.92, 0.62, 0.32)
                   : vec3(0.65, 0.58, 0.50);
      atmoTint = mix(atmoTint, mixAtmo, clamp(vMixBiome.y * 0.75, 0.0, 0.75));
      atmoStrength = max(atmoStrength, vMixBiome.y * 0.48);
    }

    vec2 hsWorld = mat2(cRot, sRot, -sRot, cRot) * normalize(vHotSpot.xy + vec2(1e-5, 0.0));
    float haloAlign = clamp(dot(normalize(vLocalPos + 1e-4), hsWorld), 0.0, 1.0);
    float spotHalo = vHotSpot.z * pow(max(1e-4, haloAlign), 2.5) * 0.75;
    float crustHalo = crustBinHeat * 0.58;
    float globalThermalGlow = smoothstep(0.35, 1.35, vHeat) * 0.72;
    float thermalGlow = clamp(globalThermalGlow + max(spotHalo, crustHalo), 0.0, 1.6);
    vec3 heatHaloTint = mix(atmoTint, vec3(1.25, 0.45, 0.08), clamp(thermalGlow, 0.0, 1.0));
    float totalAtmo = max(atmoStrength * daySide, thermalGlow * 0.72);

    haloAlpha = exp(-distOut * 10.2) * totalAtmo * (1.0 - smoothstep(1.42, 1.52, r));
    haloColor = heatHaloTint;

    // Comet dual dust + ion tail pointing anti-sunward
    if (vType > 8.5 && vType < 9.5) {
      vec2 antiSun = -toStar;
      float alongT = dot(vLocalPos, antiSun);
      float perpT = abs(dot(vLocalPos, vec2(-antiSun.y, antiSun.x)));
      if (alongT > 0.1) {
        float tailWisp = 0.75 + 0.38 * noise3D(vec3(alongT * 2.5 - uTime * 1.5, perpT * 4.2 + vSeed, 1.0));
        float ionTail = exp(-perpT * (5.2 - min(2.0, alongT * 0.5))) * exp(-alongT * 0.65) * smoothstep(0.1, 0.65, alongT) * tailWisp;
        float dustCurved = exp(-abs(perpT - alongT * 0.14) * 3.8) * exp(-alongT * 0.82) * smoothstep(0.15, 0.7, alongT);
        float tailFade = 1.0 - smoothstep(2.25, 2.65, r);
        vec3 ionCol = mix(vec3(0.22, 0.88, 1.25), vec3(0.95, 1.05, 1.25), exp(-perpT * 5.0));
        vec3 dustCol = vec3(0.95, 0.84, 0.62);
        haloColor = mix(haloColor, ionCol, clamp(ionTail * 1.5, 0.0, 1.0));
        haloColor = mix(haloColor, dustCol, clamp(dustCurved * 0.65, 0.0, 0.65));
        haloAlpha = max(haloAlpha, clamp((ionTail * 0.96 + dustCurved * 0.48) * tailFade, 0.0, 0.98));
      }
    }
  }

  // -----------------------------------------------------------------------
  // PLANETARY RINGS & BLACK HOLE GRAVITATIONALLY-LENSED ACCRETION DISK
  // -----------------------------------------------------------------------
  vec3 ringColor = vec3(0.0);
  float ringAlpha = 0.0;
  float ringInFront = 0.0;
  float tilt = fract(vSeed * 0.431) * 0.78 - 0.39;
  float ct = cos(tilt);
  float st = sin(tilt);
  vec2 rp = mat2(ct, -st, st, ct) * vLocalPos;
  float flatY = isBlackHole ? 0.25 : 0.33;

  if (isBlackHole) {
    // 1. Equatorial accretion disk
    vec2 diskCoord = vec2(rp.x, rp.y / flatY);
    float rr = length(diskCoord);
    ringInFront = rp.y > 0.0 ? 1.0 : 0.0;

    if (rr > 0.66 && rr < 2.52) {
      float diskMask = smoothstep(0.66, 0.88, rr) * (1.0 - smoothstep(1.98, 2.52, rr));
      float swirlA = atan(diskCoord.y, diskCoord.x) + 7.2 / max(0.42, rr) - uTime * 3.1;
      float streak = 0.48 + 0.52 * sin(swirlA * 3.0 + noise3D(vec3(diskCoord * 2.8, 1.0)) * 5.0);
      float doppler = clamp(0.84 + 0.56 * (rp.x / max(0.32, rr)), 0.34, 1.72);
      vec3 hotInner = mix(vec3(1.65, 1.42, 1.05), vec3(1.15, 1.38, 1.65), smoothstep(1.0, 1.6, doppler));
      vec3 outerCool = vec3(0.95, 0.30, 0.04);
      ringColor = mix(hotInner, outerCool, smoothstep(0.78, 2.25, rr)) * streak * doppler;
      ringAlpha = clamp(diskMask * (0.52 + 0.48 * streak), 0.0, 0.98);
    }

    // 2. Gravitationally-lensed upper & lower Einstein arches (light bent from behind the event horizon!)
    if (r > 0.54 && r < 1.35) {
      float archProfile = exp(-pow((r - 0.68) / 0.13, 2.0));
      float backSideMask = smoothstep(0.05, 0.45, abs(rp.y) / max(0.15, r));
      float archSwirl = sin(atan(rp.y, rp.x) * 4.0 + r * 12.0 - uTime * 2.8) * 0.28 + 0.72;
      float archDoppler = clamp(0.82 + 0.48 * (rp.x / max(0.25, r)), 0.40, 1.55);
      vec3 archCol = mix(vec3(1.15, 0.44, 0.08), vec3(1.55, 1.28, 0.88), archProfile) * archSwirl * archDoppler;
      float archAlpha = archProfile * backSideMask * 0.72;
      if (archAlpha > 0.01 && ringInFront < 0.5) {
        ringColor = max(ringColor, archCol);
        ringAlpha = max(ringAlpha, archAlpha);
      }
    }
  } else if (vType > 5.5 && vType < 6.5) {
    vec2 diskCoord = vec2(rp.x, rp.y / flatY);
    float rr = length(diskCoord);
    ringInFront = rp.y > 0.0 ? 1.0 : 0.0;

    if (rr > 1.20 && rr < 2.42) {
      float bandMask = smoothstep(1.20, 1.28, rr) * (1.0 - smoothstep(2.26, 2.42, rr));
      float cassini = 1.0 - 0.92 * exp(-pow((rr - 1.76) / 0.036, 2.0));
      float encke = 1.0 - 0.72 * exp(-pow((rr - 2.08) / 0.018, 2.0));
      float kepler = uQuality > 0.5 ? (1.0 - 0.55 * exp(-pow((rr - 2.22) / 0.014, 2.0))) : 1.0;
      float crepeFade = smoothstep(1.20, 1.44, rr);
      float ringlets = uQuality > 0.5
        ? 0.56 + 0.44 * sin(rr * 92.0 + vSeed * 5.0) * (0.80 + 0.20 * cos(rr * 210.0))
        : 0.62 + 0.38 * sin(rr * 54.0 + vSeed * 5.0) * (0.85 + 0.15 * cos(rr * 118.0));

      // True 3D planetary umbra shadow cast onto the ring plane
      vec3 ringP3 = vec3(rp.x, rp.y * 0.25, -rp.y / flatY * 0.94);
      vec2 starRot = mat2(ct, -st, st, ct) * toStar;
      vec3 l3 = normalize(vec3(starRot.x, starRot.y * 0.25, 0.44));
      float proj = dot(ringP3, l3);
      float perpDist = length(ringP3 - l3 * proj);
      float planetShadow = proj < 0.0 ? smoothstep(0.88, 1.08, perpDist) : 1.0;

      float ringShade = (0.14 + 0.86 * planetShadow) * (0.72 + 0.28 * clamp(dot(normalize(vLocalPos + 1e-4), toStar) * 0.5 + 0.5, 0.0, 1.0));
      vec3 iceRing = mix(vec3(0.60, 0.48, 0.34), vec3(0.98, 0.93, 0.82), ringlets);
      iceRing = mix(vec3(0.45, 0.40, 0.35), iceRing, crepeFade);
      if (uQuality > 0.5) {
        float sparkle = smoothstep(0.84, 0.98, noise3D(vec3(diskCoord * 28.0, vSeed))) * 0.35 * planetShadow;
        iceRing += vec3(sparkle);
      }
      ringColor = iceRing * ringShade;
      ringAlpha = clamp(bandMask * cassini * encke * kepler * ringlets * (0.45 + 0.48 * crepeFade), 0.0, 0.94);
    }
  }

  if (bodyMask < 0.002 && haloAlpha < 0.002 && ringAlpha < 0.002) {
    discard;
  }

  vec3 surfaceCol = vec3(0.0);
  if (bodyMask > 0.001) {
    float rClamped = min(rNorm, 0.999);
    float nzDeformed = sqrt(max(0.0, 1.0 - rClamped * rClamped));
    float nzBody = sqrt(max(0.0, 1.0 - min(r, 0.999) * min(r, 0.999)));
    float nz = mix(nzDeformed, max(nzDeformed, nzBody * 0.85), clamp(-disp * 2.4, 0.0, 0.55));

    vec2 radialDir = r > 1e-4 ? (vLocalPos / r) : vec2(1.0, 0.0);
    vec2 tangentDir = vec2(-radialDir.y, radialDir.x);
    float bowlFade = smoothstep(0.40, 0.92, rNorm);
    vec3 sphNormal = normalize(vec3(
      radialDir * (rClamped - clamp(crustDisp, -0.24, 0.12) * 0.55 * bowlFade) - tangentDir * dDisp * 0.24 * rClamped,
      nz
    ));

    vec2 sphRot = pRot / max(0.05, surfR);
    float obliq = 0.24;
    float cOb = cos(obliq);
    float sOb = sin(obliq);
    vec3 sph3Raw = normalize(vec3(sphRot, nz));
    vec3 sph3 = vec3(sph3Raw.x, sph3Raw.y * cOb - sph3Raw.z * sOb, sph3Raw.y * sOb + sph3Raw.z * cOb);

    float heightVal = 0.0;
    vec3 albedo = vec3(0.5);
    vec3 emissive = vec3(0.0);
    float roughness = 0.85;
    float specPower = 16.0;
    float cloudAlpha = 0.0;

    if (isPlanetBody) {
      float veinDetail = highDetail ? smoothstep(0.42, 0.92, ridged3D(sph3 * 6.2 + vec3(vSeed * 1.9, uTime * 0.02, 0.0))) : 0.6;
      float domainWarp = (vHotSpot.z > 0.005 || crustBinHeat > 0.01) ? (noise3D(sph3 * 5.0 + 3.7) - 0.5) : 0.0;

      float localHeatGlow = 0.0;
      float localBoilMask = 0.0;
      float waveEmberMask = 0.0;

      float crustDepth = max(0.0, -crustDisp);
      float craterMask = smoothstep(
        max(0.36, 0.86 - crustDepth * 1.55 - crustScar * 0.26 - crustBinHeat * 0.14),
        0.96,
        rNorm + domainWarp * 0.08
      );

      if (vHotSpot.z > 0.005) {
        vec2 hsDir = normalize(vHotSpot.xy + vec2(1e-5, 0.0));
        vec3 epi3 = normalize(vec3(hsDir * 0.94, 0.34));
        float angDist = acos(clamp(dot(sph3Raw, epi3), -1.0, 1.0));
        float wSpot = max(0.06, vHotSpot.w);
        float wTarget = max(wSpot, vThermalAnim.y);
        float warpedDist = max(0.0, angDist + domainWarp * (0.10 + wSpot * 0.24));

        float spotMask = exp(-(warpedDist * warpedDist) / (wSpot * wSpot * 0.72));
        float flareTex = 0.56 + 0.72 * veinDetail;
        localHeatGlow += vHotSpot.z * spotMask * flareTex;
        localBoilMask = max(localBoilMask, spotMask * clamp(vHotSpot.z * 1.15, 0.0, 1.0));

        if (vThermalAnim.x > 0.01 && vThermalAnim.x < 1.34) {
          float wavePos = min(wTarget * 1.15, vThermalAnim.x * wTarget * 1.18);
          float wd = (warpedDist - wavePos) / max(0.055, wTarget * 0.18);
          float waveFade = smoothstep(0.01, 0.14, vThermalAnim.x) * (1.0 - smoothstep(0.75, 1.32, vThermalAnim.x));
          waveEmberMask = exp(-(wd * wd)) * waveFade * clamp(vHotSpot.z * 0.85, 0.0, 1.2);
        }
      }

      if (crustBinHeat > 0.01) {
        float cHeat = crustBinHeat * craterMask;
        localHeatGlow += cHeat * (0.48 + 0.78 * veinDetail);
        localBoilMask = max(localBoilMask, clamp(cHeat * 0.95, 0.0, 1.0));
      }

      float globalBoil = smoothstep(0.45, 1.35, vHeat);
      float boilFactor = clamp(globalBoil + localBoilMask, 0.0, 1.0);
      evalBiome(
        vType,
        sph3,
        vSeed,
        boilFactor,
        lightDirObj,
        vThermalAnim.w,
        highDetail,
        heightVal,
        albedo,
        emissive,
        roughness,
        specPower,
        cloudAlpha
      );

      if (vMixBiome.y > 0.04) {
        float h2 = 0.0;
        vec3 a2 = vec3(0.5);
        vec3 e2 = vec3(0.0);
        float rough2 = 0.85;
        float spec2 = 16.0;
        float ca2 = 0.0;
        evalBiome(
          vMixBiome.x,
          sph3,
          vSeed + 19.7,
          boilFactor * 0.5,
          lightDirObj,
          0.0,
          highDetail,
          h2,
          a2,
          e2,
          rough2,
          spec2,
          ca2
        );

        float dMix = abs(angleDiff(bodyTheta, vMixBiome.z));
        float swirl = noise3D(sph3 * 4.5 + vec3(4.2, 8.7, 1.9));
        float localized = exp(-(dMix * dMix) / max(0.18, vMixBiome.w * vMixBiome.w)) * smoothstep(0.18, 0.92, rNorm + swirl * 0.35);
        float blendMask = clamp(vMixBiome.y * (0.42 + 0.85 * localized) + (swirl - 0.45) * 0.35 * vMixBiome.y, 0.0, 0.92);
        blendMask = smoothstep(0.12, 0.82, blendMask);

        heightVal = mix(heightVal, h2, blendMask);
        albedo = mix(albedo, a2, blendMask);
        emissive = mix(emissive, e2, blendMask);
        roughness = mix(roughness, rough2, blendMask);
        specPower = mix(specPower, spec2, blendMask);
      }

      if (highDetail && crustScar > 0.01) {
        float rubble = noise3D(sph3 * 9.0 + vec3(vSeed * 2.3, 5.1, 0.0));
        heightVal += (rubble - 0.5) * 0.24 * crustScar * craterMask;
      }

      float fracLevel = vDestruction.x;
      float faultGlow = 0.0;
      if (fracLevel > 0.02) {
        float faultNoise = ridged3D(sph3 * 6.5 + vec3(vSeed * 3.1, 7.4, 2.1));
        float threshold = 0.89 - fracLevel * 0.25;
        float fault = smoothstep(threshold, threshold + 0.08, faultNoise) * smoothstep(0.02, 0.22, fracLevel);
        albedo *= 1.0 - fault * 0.72;
        heightVal -= fault * 0.28;
        faultGlow = fault * (smoothstep(0.25, 1.1, vHeat) * 1.10 + localHeatGlow * 0.95);
      }

      float shockWave = 0.0;
      if (vDestruction.z > 0.005 && vDestruction.z < 1.48) {
        vec2 epiDir = vec2(cos(vDestruction.y), sin(vDestruction.y));
        vec3 epi3Shock = normalize(vec3(epiDir * 0.92, 0.39));
        float gAngle = acos(clamp(dot(sph3Raw, epi3Shock), -1.0, 1.0));
        float waveAngle = vDestruction.z * 3.14159;
        float wDist = abs(gAngle - waveAngle);
        float fade = 1.0 - smoothstep(0.85, 1.45, vDestruction.z);
        shockWave = exp(-(wDist * wDist) / 0.010) * vDestruction.w * fade;
        heightVal += shockWave * 0.24;
      }

      // Analytical terrain normal + directional micro-relief shadow + cavity AO (5-tap crisp relief in High mode)
      vec3 N = sphNormal;
      float reliefShadow = 1.0;
      if (highDetail) {
        vec3 seedOff = vec3(vSeed * 3.7, vSeed * 7.1, vSeed * 5.3);
        bool ultraBump = uQuality > 0.5;
        float freq = ultraBump ? 8.2 : 4.6;
        float epsB = ultraBump ? 0.055 : 0.09;
        vec3 pScale = sph3 * freq + seedOff;
        float hRef = noise3D(pScale) * 0.60 + noise3D(pScale * 2.25) * 0.40;
        float hX = noise3D(pScale + vec3(epsB, 0.0, 0.0)) * 0.60 + noise3D(pScale * 2.25 + vec3(epsB * 2.0, 0.0, 0.0)) * 0.40;
        float hY = noise3D(pScale + vec3(0.0, epsB, 0.0)) * 0.60 + noise3D(pScale * 2.25 + vec3(0.0, epsB * 2.0, 0.0)) * 0.40;
        float hSun = noise3D(pScale + lightDirObj * 0.14);
        vec3 terrainGrad = vec3((hRef - hX), (hRef - hY), 0.0) * (ultraBump ? 5.2 : 3.6) * (1.0 - cloudAlpha * 0.82);
        N = normalize(sphNormal + terrainGrad * (0.48 + heightVal * 0.36));
        reliefShadow = clamp(1.0 - max(0.0, hSun - hRef) * (ultraBump ? 2.6 : 2.2) * (1.0 - cloudAlpha), 0.40, 1.0);
      }

      // Ring shadow cast onto Saturn-type cloud tops
      float ringShadeOnPlanet = 1.0;
      if (vType > 5.5 && vType < 6.5) {
        float rCast = length(vec2(rp.x, rp.y * 1.4));
        if (rp.y < 0.15 && rCast > 0.35 && rCast < 0.96) {
          float stripes = 0.5 + 0.5 * sin(abs(rp.y) * (uQuality > 0.5 ? 78.0 : 52.0));
          ringShadeOnPlanet = 1.0 - 0.36 * stripes * smoothstep(0.15, -0.25, rp.y);
        }
      }

      float cavityAO = clamp(0.76 + heightVal * 0.42, 0.52, 1.12);
      float NdotL = dot(N, lightDir);
      float diffuse = (smoothstep(-0.10, 0.86, NdotL) * 0.98 + 0.025) * reliefShadow * ringShadeOnPlanet * cavityAO;

      vec3 V = vec3(0.0, 0.0, 1.0);
      vec3 H = normalize(lightDir + V);
      float spec = pow(max(1e-4, dot(N, H)), specPower) * (1.0 - roughness) * max(0.0, NdotL) * 0.96 * reliefShadow;

      float fresnel = pow(max(1e-4, 1.0 - nz), 3.2);
      float sunTerm = clamp(dot(sphNormal, lightDir) * 0.85 + 0.35, 0.05, 1.0);
      float sunsetBand = exp(-pow((dot(sphNormal, lightDir) - 0.02) * 4.0, 2.0));
      vec3 rimCol = vType < 1.5 && vType > 0.5
        ? mix(vec3(0.24, 0.72, 1.18), vec3(1.15, 0.46, 0.16), sunsetBand * 0.68)
        : vType < 2.5 ? vec3(0.98, 0.68, 0.35)
        : vType < 3.5 ? vec3(0.52, 0.94, 1.12)
        : vec3(0.88, 0.58, 0.36);

      surfaceCol = albedo * diffuse + vec3(1.05, 0.98, 0.90) * spec + emissive;
      surfaceCol += rimCol * fresnel * sunTerm * (vType < 0.5 ? 0.14 : 0.54);

      if (localBoilMask > 0.02) {
        surfaceCol *= mix(1.0, 0.66, clamp(localBoilMask * 0.65, 0.0, 0.65));
      }

      if (faultGlow > 0.01) {
        surfaceCol += blackbodyColor(faultGlow * 1.15);
      }
      if (shockWave > 0.01) {
        surfaceCol += mix(vec3(1.15, 0.68, 0.32), vec3(1.45, 1.18, 0.85), clamp(shockWave, 0.0, 1.0)) * shockWave * 1.25;
      }

      if (vHeat > 0.34) {
        float bulkFactor = smoothstep(0.34, 1.35, vHeat);
        float crackNoise = highDetail ? ridged3D(sph3 * 5.2 + 11.4) : noise3D(sph3 * 5.2 + 11.4);
        float heatGlow = bulkFactor * (0.28 + 1.05 * smoothstep(0.52, 0.94, crackNoise));
        surfaceCol += blackbodyColor(heatGlow);
      }

      if (localHeatGlow > 0.01) {
        surfaceCol += blackbodyColor(localHeatGlow * 1.28);
      }
      if (waveEmberMask > 0.01) {
        vec3 waveCol = mix(vec3(1.15, 0.38, 0.06), vec3(1.35, 0.92, 0.46), clamp(waveEmberMask, 0.0, 1.0));
        surfaceCol += waveCol * waveEmberMask * 0.88 * (0.45 + 0.75 * veinDetail);
      }

      if (crustScar > 0.01) {
        float scarMask = crustScar * craterMask;
        surfaceCol *= mix(1.0, 0.50, clamp(scarMask * 0.84, 0.0, 0.84));
      }
      if (crustRim > 0.05) {
        surfaceCol += vec3(0.28, 0.23, 0.18) * crustRim * craterMask * max(0.0, NdotL) * 0.55;
      }

      surfaceCol *= mix(0.58, 1.0, smoothstep(0.0, 0.32, nz));
    } else if (isBlackHole) {
      float ehMask = 1.0 - smoothstep(0.53, 0.57, r);
      surfaceCol = vec3(0.0);
      bodyMask = ehMask;
    } else if (isWhiteHole) {
      float whMask = 1.0 - smoothstep(0.65, 0.72, r);
      float coreSwirl = noise3D(sph3 * 4.5 - uTime * 0.65);
      surfaceCol = mix(vec3(0.82, 1.15, 1.35), vec3(1.95, 2.0, 2.1), coreSwirl);
      bodyMask = whMask;
    } else {
      // NASA SDO STELLAR PHOTOSPHERE & CHROMOSPHERE
      bool starUltra = uQuality > 0.5 && highDetail;
      vec3 starP = sph3 * 7.2 + vec3(uTime * 0.14, -uTime * 0.09, uTime * 0.05);
      float gran1 = fbm3D_2(starP);
      float cells = 0.0;
      float interLane = 0.0;
      if (starUltra) {
        vec2 sGran = solarGranule3D(sph3 * 10.5 + vec3(uTime * 0.12, -uTime * 0.08, uTime * 0.05));
        cells = sGran.x;
        interLane = sGran.y;
      } else if (highDetail) {
        cells = craterField3D(sph3 * 5.2 + vec3(uTime * 0.08, 0.0, -uTime * 0.06)).y;
      }

      // Active magnetic sunspot groups with fibrous penumbra and dark umbra
      float sunspotNoise = highDetail ? noise3D(sph3 * 2.6 + vec3(vSeed * 4.1, uTime * 0.012, 0.0)) : 0.5;
      float umbra = smoothstep(0.83, 0.94, sunspotNoise);
      float penumbra = smoothstep(0.74, 0.86, sunspotNoise) * (1.0 - umbra);

      // Blazing magnetic faculae bordering active regions
      float faculae = starUltra ? smoothstep(0.68, 0.78, sunspotNoise) * (1.0 - penumbra) * 0.65 : 0.0;

      // Limb optical properties: limb darkening with chromosphere edge brightening
      float limbDark = pow(max(1e-4, nz), 0.42);
      float chromoRim = pow(max(0.0, 1.0 - nz), 3.2) * 0.85;

      // NASA SDO 304Å / 171Å multi-spectral color grading
      vec3 cDark   = vec3(1.15, 0.38, 0.03); // deep convective lane
      vec3 cMid    = vec3(1.85, 0.95, 0.16); // boiling granule crest
      vec3 cBright = vec3(2.45, 2.10, 1.45); // searing magnetic faculae
      if (vType > 11.5 && vType < 12.5) {
        cDark   = vec3(0.85, 0.14, 0.02);
        cMid    = vec3(1.65, 0.48, 0.12);
        cBright = vec3(2.15, 1.25, 0.65);
      } else if (vType > 12.5 && vType < 13.5) {
        cDark   = vec3(0.25, 0.55, 1.25);
        cMid    = vec3(0.85, 1.35, 2.05);
        cBright = vec3(1.95, 2.15, 2.35);
      } else if (vType > 13.5 && vType < 14.5) {
        cDark   = vec3(0.75, 0.95, 1.25);
        cMid    = vec3(1.35, 1.65, 2.05);
        cBright = vec3(2.15, 2.25, 2.35);
      } else if (vType > 14.5) {
        cDark   = vec3(0.12, 0.85, 1.05);
        cMid    = vec3(0.65, 1.55, 1.95);
        cBright = vec3(1.85, 2.25, 2.35);
      }

      float plasmaMix = starUltra
        ? smoothstep(0.16, 0.86, gran1 * 0.38 + cells * 0.68 - interLane * 0.32 + faculae)
        : smoothstep(0.24, 0.78, gran1 + cells * 0.30);
      vec3 coreCol = mix(cDark, mix(cMid, cBright, faculae * 0.8), plasmaMix);
      coreCol *= 1.0 - umbra * 0.75 - penumbra * 0.35;
      surfaceCol = coreCol * (0.48 + 0.78 * limbDark) + cMid * chromoRim;
    }
  }

  vec3 finalRgb = isStellarCore
    ? mix(haloColor * haloAlpha, surfaceCol + haloColor * 0.25, bodyMask) + haloColor * haloAlpha * (1.0 - bodyMask)
    : mix(haloColor * haloAlpha, surfaceCol, bodyMask) + haloColor * haloAlpha * (1.0 - bodyMask) * 0.62;
  float finalAlpha = isStellarCore
    ? clamp(bodyMask + haloAlpha * (1.0 - bodyMask * 0.3), 0.0, 1.0)
    : clamp(max(bodyMask, haloAlpha), 0.0, 1.0);

  if (ringAlpha > 0.002) {
    float rVis = ringInFront > 0.5 ? ringAlpha : ringAlpha * (1.0 - bodyMask);
    finalRgb = mix(finalRgb, ringColor, rVis);
    finalAlpha = max(finalAlpha, rVis);
  }

  if (uToneMapInShader > 0.5) finalRgb = acesToneMap(finalRgb);
  fragColor = vec4(finalRgb, finalAlpha);
}
`;

export const PARTICLE_VERT_SHADER = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec2 iPos;
layout(location = 2) in float iSize;
layout(location = 3) in float iAlpha;
layout(location = 4) in float iHeat;
layout(location = 5) in float iKind;
layout(location = 6) in float iColorMode;
layout(location = 7) in float iRot;
layout(location = 8) in vec3 iColor;
layout(location = 9) in float iAspect;

uniform vec2 uResolution;
uniform vec2 uCameraPos;
uniform float uZoom;

out vec2 vCorner;
out vec2 vWorldPos;
out float vAlpha;
out float vHeat;
out float vKind;
out float vColorMode;
out float vRot;
out vec3 vColor;
out float vAspect;
out float vScreenSize;

void main() {
  float screenPx = iKind > 1.5
    ? clamp(iSize * uZoom, 2.4, 28.0)
    : iKind > 0.5
      ? clamp(iSize * uZoom, 4.0, 96.0)
      : clamp(iSize * uZoom, 2.0, 12.0);
  float worldSize = screenPx / max(0.05, uZoom);

  vec2 localCorner = aCorner;
  if (iKind < 0.5) {
    // Stretch spark along velocity vector iRot
    float stretch = clamp(iAspect, 1.0, 5.5);
    float c = cos(iRot);
    float s = sin(iRot);
    vec2 stretched = vec2(aCorner.x * stretch, aCorner.y * 0.72);
    localCorner = mat2(c, -s, s, c) * stretched;
  }

  vec2 worldPos = iPos + localCorner * worldSize;
  vec2 screenPos = (worldPos - uCameraPos) * uZoom + uResolution * 0.5;
  vec2 clipPos = (screenPos / uResolution) * 2.0 - 1.0;
  clipPos.y *= -1.0;

  gl_Position = vec4(clipPos, 0.0, 1.0);
  vCorner = aCorner;
  vWorldPos = worldPos;
  vAlpha = iAlpha;
  vHeat = iHeat;
  vKind = iKind;
  vColorMode = iColorMode;
  vRot = iRot;
  vColor = iColor;
  vAspect = iAspect;
  vScreenSize = screenPx;
}
`;

export const PARTICLE_FRAG_SHADER = /* glsl */ `#version 300 es
precision highp float;

in vec2 vCorner;
in vec2 vWorldPos;
in float vAlpha;
in float vHeat;
in float vKind;
in float vColorMode;
in float vRot;
in vec3 vColor;
in float vAspect;
in float vScreenSize;

uniform vec2 uStarPos;
uniform sampler2D uNoiseTex;
uniform float uToneMapInShader;

out vec4 fragColor;

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 heatRamp(float h, float mode) {
  if (mode > 2.5) {
    return mix(vec3(0.85, 0.16, 0.88), vec3(1.45, 0.95, 1.55), clamp(h, 0.0, 1.0));
  }
  if (mode > 1.5) {
    return mix(vec3(0.88, 0.48, 0.16), vec3(1.25, 0.88, 0.52), clamp(h, 0.0, 1.0));
  }
  if (mode > 0.5) {
    return mix(vec3(0.32, 0.78, 1.08), vec3(1.05, 1.25, 1.40), clamp(h, 0.0, 1.0));
  }
  vec3 cool = vec3(0.55, 0.72, 0.95);
  vec3 warm = vec3(1.25, 0.42, 0.06);
  vec3 hot  = vec3(1.75, 1.25, 0.65);
  if (h < 0.4) return mix(cool, warm, h / 0.4);
  return mix(warm, hot, clamp((h - 0.4) / 0.8, 0.0, 1.0));
}

void main() {
  if (vKind > 1.5) {
    // 2: Ripped solid 3D-lit planetary biome shard
    float c = cos(vRot);
    float s = sin(vRot);
    vec2 p = mat2(c, -s, s, c) * vCorner;
    vec2 q = vec2(p.x / mix(0.82, 1.15, vAspect), p.y / mix(1.10, 0.86, vAspect));

    float ang = atan(q.y, q.x);
    float seed = vColorMode;
    float contour =
      0.78 +
      0.11 * cos(2.0 * ang + seed * 3.1) +
      0.08 * sin(3.0 * ang + seed * 5.7);

    float d = length(q);
    float aa = clamp(fwidth(d) * 1.15, 0.02, 0.14);
    float mask = 1.0 - smoothstep(contour - aa, contour + aa, d);
    if (mask < 0.01) discard;

    float rNorm = min(d / max(0.25, contour), 0.996);
    float nz = sqrt(max(0.0, 1.0 - rNorm * rNorm));
    vec2 surfDir = d > 1e-4 ? (vCorner / max(0.01, length(vCorner))) * rNorm : vec2(0.0);

    vec3 N = normalize(vec3(surfDir, nz));
    float terrain = 0.55;
    if (vScreenSize > 5.0) {
      vec2 texUv = (q * 0.16 + vec2(seed * 0.07, seed * 0.13));
      terrain = texture(uNoiseTex, texUv).b;
      float tX = texture(uNoiseTex, texUv + vec2(0.012, 0.0)).b;
      N = normalize(vec3(surfDir.x + (terrain - tX) * 0.9, surfDir.y, nz));
    }

    vec2 starVec = uStarPos - vWorldPos;
    float starDist = length(starVec);
    vec2 toStar = starDist > 1.0 ? (starVec / starDist) : vec2(-0.7, -0.5);
    vec3 lightDir = normalize(vec3(toStar.x, toStar.y, 0.44));

    float NdotL = max(dot(N, lightDir), 0.0);
    float diffuse = smoothstep(-0.10, 0.88, dot(N, lightDir)) * 0.94 + 0.08;

    vec3 darkBasalt = vColor * 0.40 + vec3(0.04, 0.035, 0.035);
    vec3 albedo = mix(darkBasalt, vColor * 1.10, smoothstep(0.25, 0.72, terrain));
    vec3 litCol = albedo * diffuse;
    float rim = pow(max(0.0, 1.0 - nz), 2.6) * clamp(NdotL + 0.25, 0.0, 1.0);
    litCol += vColor * rim * 0.34;

    if (vHeat > 0.30) {
      float crack = smoothstep(0.52, 0.88, terrain) * smoothstep(0.30, 1.1, vHeat);
      litCol += mix(vec3(1.25, 0.36, 0.05), vec3(1.75, 1.15, 0.48), crack) * crack * 1.35;
    }

    float outAlpha = mask * vAlpha;
    if (uToneMapInShader > 0.5) litCol = acesToneMap(litCol);
    fragColor = vec4(litCol * outAlpha, outAlpha);
    return;
  }

  if (vKind > 0.5) {
    // 1: Volumetric billowing smoke & expanding fireball sprite texture
    float d = length(vCorner);
    if (d > 1.0) discard;
    float c = cos(vRot);
    float s = sin(vRot);
    vec2 p = mat2(c, -s, s, c) * vCorner;

    // Multi-octave curl noise texture sampling for cauliflower billowing smoke lobes
    vec2 uvSmoke1 = p * 0.42 + vec2(vAspect * 0.17, vColorMode * 0.08);
    vec2 uvSmoke2 = p * 0.85 - vec2(vAspect * 0.11, vColorMode * 0.14);
    vec2 uvSmoke3 = p * 1.55 + vec2(vColorMode * 0.19, -vAspect * 0.13);
    float n1 = texture(uNoiseTex, uvSmoke1).b;
    float n2 = texture(uNoiseTex, uvSmoke2).a;
    float n3 = texture(uNoiseTex, uvSmoke3).r;
    float wisp = n1 * 0.50 + n2 * 0.32 + n3 * 0.18;

    // Multi-lobed radial density falloff
    float rBillow = d + (wisp - 0.5) * 0.45;
    float puff = smoothstep(0.96, 0.12, rBillow);
    if (puff < 0.005) discard;

    // Directional light from primary star for realistic 3D volumetric smoke depth
    vec2 starVec = uStarPos - vWorldPos;
    float starDist = length(starVec);
    vec2 toStar = starDist > 1.0 ? (starVec / starDist) : vec2(-0.7, -0.5);
    float smokeNormalDir = dot(normalize(vCorner + vec2(1e-4)), toStar);
    float sunLit = smoothstep(-0.35, 0.75, smokeNormalDir) * 0.55 + 0.45;

    // Dark carbon soot, dusty ejecta, and thermal combustion fireball core
    vec3 sootCol = mix(vec3(0.08, 0.07, 0.07), vColor * 0.55, 0.35);
    vec3 dustCol = mix(sootCol, vColor * 1.05, 0.65) * sunLit;
    vec3 fireCol = heatRamp(vHeat, vColorMode);

    float heatCore = smoothstep(0.72, 0.05, d) * smoothstep(0.20, 0.95, vHeat);
    vec3 col = mix(dustCol, fireCol * (1.15 + heatCore * 0.8), clamp(heatCore * 1.4, 0.0, 1.0));

    // Semi-transparent alpha so planetary deformation and shattering remain clearly visible
    float alpha = puff * vAlpha * mix(0.40, 0.65, clamp(vHeat * 0.7, 0.0, 1.0));
    if (uToneMapInShader > 0.5) col = acesToneMap(col);
    fragColor = vec4(col * alpha, alpha);
    return;
  }

  // 0: Velocity-streaked blazing spark / meteoric ember
  float d = length(vCorner);
  if (d > 1.0) discard;

  vec3 col = heatRamp(vHeat, vColorMode);
  float core = smoothstep(0.58, 0.0, d);
  float glow = exp(-d * 4.4) * 0.68;
  float alpha = (core + glow) * vAlpha;

  if (alpha < 0.002) discard;
  vec3 outCol = col * (core * 1.65 + glow * 0.85) * vAlpha;
  if (uToneMapInShader > 0.5) outCol = acesToneMap(outCol);
  fragColor = vec4(outCol, alpha * 0.32);
}
`;

export const SHOCKWAVE_VERT_SHADER = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec2 iCenterWorld;
layout(location = 2) in float iRadiusWorld;
layout(location = 3) in float iProgress;
layout(location = 4) in float iIntensity;
layout(location = 5) in vec3 iColor;
layout(location = 6) in float iKind;

uniform vec2 uResolution;
uniform vec2 uCameraPos;
uniform float uZoom;

out vec2 vCorner;
out float vProgress;
out float vIntensity;
out vec3 vColor;
out float vKind;

void main() {
  vec2 worldPos = iCenterWorld + aCorner * iRadiusWorld * 1.15;
  vec2 screenPos = (worldPos - uCameraPos) * uZoom + uResolution * 0.5;
  vec2 clipPos = (screenPos / uResolution) * 2.0 - 1.0;
  clipPos.y *= -1.0;

  gl_Position = vec4(clipPos, 0.0, 1.0);
  vCorner = aCorner * 1.15;
  vProgress = iProgress;
  vIntensity = iIntensity;
  vColor = iColor;
  vKind = iKind;
}
`;

export const SHOCKWAVE_FRAG_SHADER = /* glsl */ `#version 300 es
precision highp float;

in vec2 vCorner;
in float vProgress;
in float vIntensity;
in vec3 vColor;
in float vKind;

uniform sampler2D uNoiseTex;
uniform float uToneMapInShader;

out vec4 fragColor;

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  float r = length(vCorner);
  if (r > 1.15) discard;

  float ang = atan(vCorner.y, vCorner.x);
  float turb = texture(uNoiseTex, vec2(cos(ang) * 0.25 + 0.5, sin(ang) * 0.25 + vProgress * 0.4)).b;
  float waveR = 0.88 + (turb - 0.5) * 0.07;

  // Sharp, thin chromatic compression wave (completely hollow inside so planet collisions remain visible)
  float width = mix(0.065, 0.026, vProgress);
  float ring = exp(-pow((r - waveR) / width, 2.0));

  // Chromatic aberration dispersion: red inner edge, cyan outer edge
  float ringR = exp(-pow((r - (waveR - 0.018)) / (width * 0.9), 2.0));
  float ringB = exp(-pow((r - (waveR + 0.018)) / (width * 0.9), 2.0));

  float fade = pow(max(0.0, 1.0 - vProgress), 1.6) * vIntensity;
  if (fade < 0.001) discard;

  vec3 baseTone = vColor;
  vec3 rgb = vec3(
    ringR * baseTone.r * 1.15,
    ring * baseTone.g * 1.0,
    ringB * (baseTone.b * 0.85 + 0.35)
  ) * fade;

  // Soft edge clip
  rgb *= (1.0 - smoothstep(1.04, 1.15, r));

  float alpha = clamp(max(max(rgb.r, rgb.g), rgb.b), 0.0, 1.0);
  if (uToneMapInShader > 0.5) rgb = acesToneMap(rgb);
  fragColor = vec4(rgb, alpha * 0.42);
}
`;

export const BLOOM_EXTRACT_FRAG_SHADER = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uSceneTex;
uniform float uThreshold;

out vec4 fragColor;

void main() {
  vec3 col = texture(uSceneTex, vUv).rgb;
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float knee = 0.25;
  float soft = lum - uThreshold + knee;
  soft = clamp(soft, 0.0, 2.0 * knee);
  soft = (soft * soft) / (4.0 * knee + 1e-4);
  float contrib = max(soft, lum - uThreshold) / max(lum, 1e-4);
  fragColor = vec4(col * max(contrib, 0.0), 1.0);
}
`;

export const BLOOM_BLUR_FRAG_SHADER = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexelSize;
uniform float uOffset;

out vec4 fragColor;

void main() {
  vec2 d = uTexelSize * (0.5 + uOffset);
  vec3 sum = texture(uTex, vUv).rgb * 0.25;
  sum += texture(uTex, vUv + vec2(-d.x, -d.y)).rgb * 0.1875;
  sum += texture(uTex, vUv + vec2( d.x, -d.y)).rgb * 0.1875;
  sum += texture(uTex, vUv + vec2(-d.x,  d.y)).rgb * 0.1875;
  sum += texture(uTex, vUv + vec2( d.x,  d.y)).rgb * 0.1875;
  fragColor = vec4(sum, 1.0);
}
`;

export const COMPOSITE_FRAG_SHADER = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex1;
uniform sampler2D uBloomTex2;
uniform float uBloomStrength;
uniform vec2 uTexelSize;
uniform float uSharpen;

out vec4 fragColor;

vec3 acesToneMap(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 scene = texture(uSceneTex, vUv).rgb;

  // Contrast-Adaptive Sharpening (CAS) in High mode for razor-sharp continents, clouds & stars
  if (uSharpen > 0.01) {
    vec3 n = texture(uSceneTex, vUv + vec2(0.0, uTexelSize.y)).rgb;
    vec3 s = texture(uSceneTex, vUv - vec2(0.0, uTexelSize.y)).rgb;
    vec3 e = texture(uSceneTex, vUv + vec2(uTexelSize.x, 0.0)).rgb;
    vec3 w = texture(uSceneTex, vUv - vec2(uTexelSize.x, 0.0)).rgb;
    vec3 avg = (n + s + e + w) * 0.25;
    vec3 detail = scene - avg;
    float edgeClamp = clamp(length(detail) * 1.4, 0.0, 0.45);
    scene = max(vec3(0.0), scene + detail * uSharpen * (1.0 - edgeClamp * 0.4));
  }

  vec3 b1 = texture(uBloomTex1, vUv).rgb;
  vec3 b2 = texture(uBloomTex2, vUv).rgb;
  vec3 bloom = uSharpen > 0.01 ? (b1 * 0.64 + b2 * 0.36) : (b1 * 0.55 + b2 * 0.45);

  vec3 hdr = scene + bloom * uBloomStrength;

  // Subtle observatory optical vignette (keeps HUD corners crisp)
  vec2 q = vUv - 0.5;
  float vig = 1.0 - dot(q, q) * 0.16;
  hdr *= vig;

  vec3 ldr = acesToneMap(hdr);
  fragColor = vec4(ldr, 1.0);
}
`;
