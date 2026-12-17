import {
  ACESFilmicToneMapping,
  Color,
  DepthStencilFormat,
  DepthTexture,
  DirectionalLight,
  Fog,
  HalfFloatType,
  HemisphereLight,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PointLight,
  Raycaster,
  Scene,
  UnsignedInt248Type,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import type { Phase, Point } from "../../../shared/state";
import { type Mood, MOODS, PALETTE } from "../art/palette";
import type { Quality } from "../settings";
import { drawNudged, type Offset } from "./effects/feel";
import { OutlinePass } from "./outlinePass";
import { ladderFor, newScaler, samplesFor, scalerStep } from "./resolution";
import { SoftBloomPass } from "./softBloom";

/** Camera position relative to what it looks at: down at about 50 degrees. */
const CAMERA_OFFSET = new Vector3(0, 10.7, 9);
const NIGHT_ZOOM = 1.12;
const CAMERA_RATE = 7;
const MOOD_RATE = 0.8;
/** How far the view leans toward the aim, as a share of the distance to the pointer. */
const LOOK_AHEAD = 0.12;
const SUN_OFFSET = new Vector3(-9, 16, 8);
/** Half the width of the area that gets shadows, in meters. Follows the camera. */
const SHADOW_REACH = 17;
/** Only things brighter than plain sunlit white glow. */
const BLOOM = { strength: 0.35, radius: 0.5, threshold: 1.3 } as const;
/** What each graphics setting draws. No shadow pixels means no shadows at all. */
const QUALITY: Readonly<Record<Quality, { readonly outlines: boolean; readonly bloom: boolean; readonly shadowPixels: number }>> = {
  low: { outlines: false, bloom: false, shadowPixels: 0 },
  medium: { outlines: true, bloom: false, shadowPixels: 1024 },
  high: { outlines: true, bloom: true, shadowPixels: 2048 },
};
const STILL: Offset = { x: 0, y: 0 };
/** Warm pools of light at night: where, and how strong. */
const LAMPS = [
  // Inside the barn, so it shines out over the gate.
  { x: 5.8, y: 1.8, z: -14.4, strength: 26 },
  // Just in front of the torch at the well.
  { x: -6.3, y: 2.1, z: -2.7, strength: 13 },
  // In front of the workbench, beside its torch.
  { x: -7.7, y: 4.6, z: 5.2, strength: 27 },
  // Between the two torches of the gateway.
  { x: 11.9, y: 2.3, z: -7.6, strength: 18 },
  // In front of the counter, between its two torches, and high enough not to dazzle whoever cooks there.
  { x: 5.2, y: 4.8, z: -7.2, strength: 40 },
] as const;

export interface Pixel {
  readonly x: number;
  readonly y: number;
}

/** The renderer, camera and light. Knows nothing about farming. */
export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, powerPreference: "high-performance" });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const start = MOODS.morning;
  const sky = new Color(start.sky);
  scene.background = sky;
  scene.fog = new Fog(sky, 20, 52);
  const sun = new DirectionalLight(start.sun, start.sunStrength);
  Object.assign(sun.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 50 });
  sun.shadow.normalBias = 0.04;
  // Soft purple-gray shadows, never black.
  sun.shadow.intensity = 0.75;
  const fill = new HemisphereLight(start.fill, start.bounce, start.fillStrength);
  const lamps = LAMPS.map(({ x, y, z, strength }) => {
    const light = new PointLight(PALETTE.gold, 0, 9, 1.6);
    light.position.set(x, y, z);
    return { light, strength };
  });
  scene.add(sun, sun.target, fill, ...lamps.map(({ light }) => light));

  const camera = new PerspectiveCamera(45, 1, 1, 90);
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4, depthTexture: new DepthTexture(1, 1, UnsignedInt248Type), stencilBuffer: true });
  // The line around things in reach needs to know where they are, which takes a stencil next to the depth.
  if (target.depthTexture) target.depthTexture.format = DepthStencilFormat;
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const outlines = new OutlinePass(camera);
  const bloom = new SoftBloomPass(new Vector2(1, 1), BLOOM.strength, BLOOM.radius, BLOOM.threshold);
  composer.addPass(outlines);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const focus = new Vector3();
  let zoom = 1;
  let lampLevel = 0;
  let onTitle = true;
  let scaler = newScaler();
  let ladder = ladderFor(window.devicePixelRatio, window.innerHeight);
  let ratio = 0;
  let quality: Quality = "high";
  /** Edge smoothing is part of the render targets, so changing it rebuilds them. */
  const setSamples = (samples: number): void => {
    for (const buffer of [composer.renderTarget1, composer.renderTarget2]) {
      if (buffer.samples === samples) continue;
      buffer.samples = samples;
      buffer.dispose();
    }
  };
  const resize = () => {
    ladder = ladderFor(window.devicePixelRatio, window.innerHeight);
    const wanted = ladder[Math.min(scaler.rung, ladder.length - 1)] ?? 1;
    if (wanted !== ratio) {
      ratio = wanted;
      renderer.setPixelRatio(ratio);
      composer.setPixelRatio(ratio);
    }
    setSamples(samplesFor(quality, ratio));
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    // On wide screens the title sits on the left, so the farm moves over to the right.
    const { innerWidth: width, innerHeight: height } = window;
    if (onTitle && width > height) camera.setViewOffset(width, height, -width * 0.17, 0, width, height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", resize);
  resize();

  const wanted = new Vector3();
  const color = new Color();
  const raycaster = new Raycaster();
  const screen = new Vector2();
  const hit = new Vector3();
  const level = new Plane(new Vector3(0, 1, 0), 0);

  function blendMood(mood: Mood, seconds: number): void {
    const ease = 1 - Math.exp(-MOOD_RATE * seconds);
    sky.lerp(color.setHex(mood.sky), ease);
    scene.fog?.color.copy(sky);
    sun.color.lerp(color.setHex(mood.sun), ease);
    sun.intensity += (mood.sunStrength - sun.intensity) * ease;
    fill.color.lerp(color.setHex(mood.fill), ease);
    fill.groundColor.lerp(color.setHex(mood.bounce), ease);
    fill.intensity += (mood.fillStrength - fill.intensity) * ease;
    lampLevel += (mood.lamps - lampLevel) * ease;
    for (const { light, strength } of lamps) light.intensity = strength * lampLevel;
  }

  function setQuality(name: Quality): void {
    const wanted = QUALITY[name];
    quality = name;
    scaler = newScaler();
    outlines.enabled = wanted.outlines;
    bloom.enabled = wanted.bloom;
    sun.castShadow = wanted.shadowPixels > 0;
    if (sun.castShadow) sun.shadow.mapSize.setScalar(wanted.shadowPixels);
    // The next frame that needs a shadow map makes one of the new size.
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    resize();
  }

  let lastDraw = 0;
  /** Lowers the resolution when frames come slowly, and raises it again when there is room. */
  function tune(): void {
    const now = performance.now();
    const gap = (now - lastDraw) / 1000;
    lastDraw = now;
    const before = scaler.rung;
    scaler = scalerStep(scaler, gap, ladder.length);
    if (scaler.rung !== before) resize();
  }

  function draw(phase: Phase, seconds: number, shake: Offset): void {
    tune();
    blendMood(MOODS[phase], seconds);
    // Moving the shadow area in whole steps stops shadow edges from shimmering as the camera moves.
    const step = (SHADOW_REACH * 2) / sun.shadow.mapSize.x;
    sun.target.position.set(Math.round(focus.x / step) * step, 0, Math.round(focus.z / step) * step);
    sun.position.copy(sun.target.position).add(SUN_OFFSET);
    drawNudged(camera, shake, () => {
      composer.render(seconds);
    });
  }

  return {
    setQuality,
    enterTitle: (): void => {
      onTitle = true;
      resize();
    },
    leaveTitle: (): void => {
      onTitle = false;
      resize();
    },
    add: (...objects: Object3D[]) => scene.add(...objects),
    /** Builds the shaders of everything in the scene, hidden or not, so nothing stutters when it first shows. */
    prepare(): void {
      // Shaders depend on what they draw into.
      renderer.setRenderTarget(composer.readBuffer);
      renderer.compile(scene, camera);
      renderer.setRenderTarget(null);
    },

    /** Where a spot on the screen touches the ground, or is at some height above it. */
    groundAt: (clientX: number, clientY: number, height = 0): Point | null => {
      screen.set((clientX / window.innerWidth) * 2 - 1, 1 - (clientY / window.innerHeight) * 2);
      raycaster.setFromCamera(screen, camera);
      level.constant = -height;
      return raycaster.ray.intersectPlane(level, hit) ? { x: hit.x, z: hit.z } : null;
    },

    /** Where a spot on the ground appears on the screen, in pixels. Off-screen spots land outside the window. */
    screenAt: ({ x, z }: Point): Pixel => {
      hit.set(x, 1, z).project(camera);
      return { x: ((hit.x + 1) / 2) * window.innerWidth, y: ((1 - hit.y) / 2) * window.innerHeight };
    },

    /** How bright lanterns are right now, from 0 to 1. */
    lamps: () => lampLevel,

    render: (target: Point, aim: Point | null, phase: Phase, seconds: number, shake: Offset): void => {
      const ease = 1 - Math.exp(-CAMERA_RATE * seconds);
      wanted.set(target.x, 0, target.z);
      if (aim) wanted.lerp(hit.set(aim.x, 0, aim.z), LOOK_AHEAD);
      focus.lerp(wanted, ease);
      zoom += ((phase === "night" ? NIGHT_ZOOM : 1) - zoom) * ease;
      camera.position.copy(CAMERA_OFFSET).multiplyScalar(zoom).add(focus);
      camera.lookAt(focus);
      draw(phase, seconds, shake);
    },

    /** A slow circle around the farm, for the title screen. */
    renderOrbit: (now: number, seconds: number): void => {
      const turn = now / 24_000;
      focus.set(0, 0, -1);
      camera.position.set(Math.sin(turn) * 5, 8.5, 15).add(focus);
      camera.lookAt(focus.x, 0.5, focus.z - 2);
      draw("morning", seconds, STILL);
    },
  };
}
