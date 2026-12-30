import {
  ACESFilmicToneMapping,
  Color,
  DepthStencilFormat,
  DepthTexture,
  DirectionalLight,
  Fog,
  HalfFloatType,
  HemisphereLight,
  Matrix4,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PointLight,
  Quaternion,
  Raycaster,
  Scene,
  UnsignedInt248Type,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { FXAAPass } from "three/addons/postprocessing/FXAAPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import type { Phase, Point } from "../../../shared/state";
import { HOME_ONLY, type Owned } from "../../../shared/world";
import { type Mood, MOODS } from "../art/palette";
import type { Quality } from "../settings";
import { drawNudged, type Offset } from "./effects/feel";
import { OutlinePass } from "./outlinePass";
import { lampsFor, MOST_LAMPS } from "./layout";
import { ladderFor, newScaler, qualityFor, samplesFor, scalerStep } from "./resolution";
import { HOLE, seeThrough } from "./seeThrough";
import { CAMERA_OFFSET, cameraGoal } from "./view";
import { SoftBloomPass } from "./softBloom";

const CAMERA_RATE = 7;
/** Zooming is slower than following, so it never pumps. */
const ZOOM_RATE = 1.6;
const MOOD_RATE = 0.8;
const SUN_OFFSET = new Vector3(-9, 16, 8);
/** Half the width of the area that gets shadows, in meters. Follows the camera. */
const SHADOW_REACH = 23;
/** Fog, in meters from the camera at zoom 1: the land beyond the farm fades, the farm never does. */
const FOG = { near: 30, far: 82 } as const;
/** At night the haze closes in, so the woods and the edges of the view sink into the dark. */
const NIGHT_FOG = 0.45;
/** Lamp light, warmer than the gold of the palette. */
const LAMP_COLOR = 0xffa850;
/** Only things brighter than plain sunlit white glow. */
const BLOOM = { strength: 0.35, radius: 0.5, threshold: 1.3 } as const;
/** What each graphics setting draws. No shadow pixels means no shadows at all. */
const QUALITY: Readonly<Record<Quality, { readonly outlines: boolean; readonly bloom: boolean; readonly shadowPixels: number }>> = {
  low: { outlines: false, bloom: false, shadowPixels: 0 },
  medium: { outlines: true, bloom: false, shadowPixels: 1024 },
  high: { outlines: true, bloom: true, shadowPixels: 2048 },
};
/** The title shot: from the south-east corner over the plots, the kitchen and the barn to the windmill. */
const TITLE_VIEW = { from: { x: 9, y: 9.5, z: 13 }, at: { x: -6, y: 2.2, z: -10 }, drift: 1.2, haze: 1.8 } as const;
/** Height of a farmer's middle, in meters: what must stay visible behind trees. */
const PLAYER_MIDDLE = 0.9;
const STILL: Offset = { x: 0, y: 0 };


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
  const fog = new Fog(sky, FOG.near, FOG.far);
  scene.fog = fog;
  const sun = new DirectionalLight(start.sun, start.sunStrength);
  Object.assign(sun.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 50 });
  sun.shadow.normalBias = 0.04;
  // Soft purple-gray shadows, never black.
  sun.shadow.intensity = 0.75;
  const fill = new HemisphereLight(start.fill, start.bounce, start.fillStrength);
  // As many lights as any land has, always, so buying land never changes the shaders. Those not needed light nothing.
  const lamps = Array.from({ length: MOST_LAMPS }, () => ({ light: new PointLight(LAMP_COLOR, 0, 1, 1.6), strength: 0 }));
  let land: Owned = HOME_ONLY;
  function setLand(owned: Owned): void {
    land = owned;
    const lit = lampsFor(owned);
    lamps.forEach((lamp, index) => {
      const { x, y, z, strength, reach } = lit[index] ?? { x: 0, y: -50, z: 0, strength: 0, reach: 1 };
      lamp.light.position.set(x, y, z);
      lamp.light.distance = reach;
      lamp.strength = strength;
    });
  }
  setLand(HOME_ONLY);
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
  // Last, so the outlines drawn after the scene's own smoothing get smoothed too.
  const smoothing = new FXAAPass();
  composer.addPass(smoothing);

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
    smoothing.enabled = wanted.outlines;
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

  // The sun never turns, so its axes are fixed. Moving the shadow area in whole texels along them keeps shadow edges still.
  const sunTurn = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(SUN_OFFSET, new Vector3(), new Vector3(0, 1, 0)));
  const sunTurnBack = sunTurn.clone().invert();
  const inSunAxes = new Vector3();
  function snapShadows(): void {
    const step = (SHADOW_REACH * 2) / sun.shadow.mapSize.x;
    inSunAxes.set(focus.x, 0, focus.z).applyQuaternion(sunTurnBack);
    inSunAxes.set(Math.round(inSunAxes.x / step) * step, Math.round(inSunAxes.y / step) * step, inSunAxes.z);
    sun.target.position.copy(inSunAxes.applyQuaternion(sunTurn));
    sun.position.copy(sun.target.position).add(SUN_OFFSET);
  }

  const buffer = new Vector2();
  const onScreen = new Vector3();
  /** Puts the see-through hole over the player, in the drawing buffer's pixels. */
  function holeAround(player: Point): void {
    renderer.getDrawingBufferSize(buffer);
    onScreen.set(player.x, PLAYER_MIDDLE, player.z).project(camera);
    seeThrough.center.value.set(((onScreen.x + 1) / 2) * buffer.x, ((onScreen.y + 1) / 2) * buffer.y);
    seeThrough.depth.value = onScreen.z * 0.5 + 0.5;
    seeThrough.radius.value = HOLE.radius * buffer.y;
    seeThrough.soft.value = HOLE.soft * buffer.y;
  }

  function draw(phase: Phase, seconds: number, shake: Offset): void {
    tune();
    blendMood(MOODS[phase], seconds);
    // Moving the shadow area in whole steps stops shadow edges from shimmering as the camera moves.
    snapShadows();
    drawNudged(camera, shake, () => {
      composer.render(seconds);
    });
  }

  return {
    setQuality,
    /** A first graphics setting for this computer's graphics card, or null when high is fine. */
    suggestedQuality: (): Quality | null => {
      const context = renderer.getContext();
      const info = context.getExtension("WEBGL_debug_renderer_info");
      return qualityFor(String(context.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : context.RENDERER)));
    },
    enterTitle: (): void => {
      onTitle = true;
      resize();
    },
    leaveTitle: (): void => {
      onTitle = false;
      resize();
    },
    add: (...objects: Object3D[]) => scene.add(...objects),
    /** Lanterns at the ways in of this land, and the camera's limits at its fence. */
    setLand,
    /** Builds the shaders of everything in the scene, hidden or not, and of the small scene for `drawInto`, so nothing stutters when it first shows. */
    prepare(small: Scene, eye: PerspectiveCamera): void {
      // Shaders depend on what they draw into.
      renderer.setRenderTarget(composer.readBuffer);
      renderer.compile(scene, camera);
      renderer.setRenderTarget(null);
      renderer.compile(small, eye);
    },

    /**
     * Draws a small scene of its own into another canvas. It passes through a corner of the game's canvas, so call it before the
     * farm's own frame, which goes over that corner.
     */
    drawInto(into: HTMLCanvasElement, small: Scene, eye: PerspectiveCamera): void {
      const paper = into.getContext("2d");
      if (!paper || into.width === 0) return;
      const { domElement: whole } = renderer;
      // Twice as fine as it is shown, which smooths its edges.
      const finer = Math.min(2, whole.width / into.width, whole.height / into.height);
      const [width, height] = [Math.floor(into.width * finer), Math.floor(into.height * finer)];
      renderer.setRenderTarget(null);
      renderer.setViewport(0, 0, width / ratio, height / ratio);
      renderer.setScissor(0, 0, width / ratio, height / ratio);
      renderer.setScissorTest(true);
      renderer.render(small, eye);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
      paper.imageSmoothingQuality = "high";
      paper.drawImage(whole, 0, whole.height - height, width, height, 0, 0, into.width, into.height);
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

    render: (target: Point, aim: Point | null, partner: Point | null, phase: Phase, seconds: number, shake: Offset): void => {
      const goal = cameraGoal(phase, target, aim, partner, land);
      focus.lerp(wanted.set(goal.focus.x, 0, goal.focus.z), 1 - Math.exp(-CAMERA_RATE * seconds));
      zoom += (goal.zoom - zoom) * (1 - Math.exp(-ZOOM_RATE * seconds));
      camera.position.set(0, CAMERA_OFFSET.y, CAMERA_OFFSET.z).multiplyScalar(zoom).add(focus);
      camera.lookAt(focus);
      const closer = 1 - NIGHT_FOG * lampLevel;
      fog.near = FOG.near * zoom * closer;
      fog.far = FOG.far * zoom * closer;
      camera.updateMatrixWorld();
      holeAround(target);
      draw(phase, seconds, shake);
    },

    /** A slow circle around the farm, for the title screen. */
    renderOrbit: (now: number, seconds: number): void => {
      const drift = Math.sin(now / 9_000);
      focus.set(TITLE_VIEW.at.x, 0, TITLE_VIEW.at.z);
      camera.position.set(TITLE_VIEW.from.x + drift * TITLE_VIEW.drift, TITLE_VIEW.from.y, TITLE_VIEW.from.z - drift * TITLE_VIEW.drift * 0.5);
      camera.lookAt(focus.x, TITLE_VIEW.at.y, focus.z);
      seeThrough.center.value.set(-1e4, -1e4);
      // The title looks far over the land, so its haze starts further out than in play.
      fog.near = FOG.near * TITLE_VIEW.haze;
      fog.far = FOG.far * TITLE_VIEW.haze;
      draw("morning", seconds, STILL);
    },
  };
}
