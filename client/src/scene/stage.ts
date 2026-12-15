import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  type Object3D,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import type { Phase, Point } from "../../../shared/state";
import { type Mood, MOODS, PALETTE } from "../art/palette";

const MAX_PIXEL_RATIO = 2;
/** Camera position relative to what it looks at: down at about 50 degrees. */
const CAMERA_OFFSET = new Vector3(0, 10.7, 9);
const NIGHT_ZOOM = 1.15;
const CAMERA_RATE = 7;
const MOOD_RATE = 0.8;
/** How far the view leans toward the aim, as a share of the distance to the pointer. */
const LOOK_AHEAD = 0.12;
const GROUND = new Plane(new Vector3(0, 1, 0), 0);

/** The renderer, camera and light. Knows nothing about farming. */
export function createStage(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));

  const scene = new Scene();
  const sky = new Color(MOODS.morning.sky);
  scene.background = sky;
  const sun = new DirectionalLight(MOODS.morning.sun, MOODS.morning.sunStrength);
  sun.position.set(6, 12, 4);
  const fill = new HemisphereLight(MOODS.morning.sky, PALETTE.grass, MOODS.morning.fillStrength);
  scene.add(sun, fill);

  const camera = new PerspectiveCamera(45, 1, 0.1, 100);
  const focus = new Vector3();
  let zoom = 1;
  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", resize);
  resize();

  const wanted = new Vector3();
  const color = new Color();
  const raycaster = new Raycaster();
  const screen = new Vector2();
  const hit = new Vector3();

  function blendMood(mood: Mood, seconds: number): void {
    const ease = 1 - Math.exp(-MOOD_RATE * seconds);
    sky.lerp(color.setHex(mood.sky), ease);
    fill.color.copy(sky);
    fill.intensity += (mood.fillStrength - fill.intensity) * ease;
    sun.color.lerp(color.setHex(mood.sun), ease);
    sun.intensity += (mood.sunStrength - sun.intensity) * ease;
  }

  return {
    add: (...objects: Object3D[]) => scene.add(...objects),

    /** Where a spot on the screen touches the ground. */
    groundAt(clientX: number, clientY: number): Point | null {
      screen.set((clientX / window.innerWidth) * 2 - 1, 1 - (clientY / window.innerHeight) * 2);
      raycaster.setFromCamera(screen, camera);
      return raycaster.ray.intersectPlane(GROUND, hit) ? { x: hit.x, z: hit.z } : null;
    },

    render(target: Point, aim: Point | null, phase: Phase, seconds: number): void {
      const ease = 1 - Math.exp(-CAMERA_RATE * seconds);
      wanted.set(target.x, 0, target.z);
      if (aim) wanted.lerp(hit.set(aim.x, 0, aim.z), LOOK_AHEAD);
      focus.lerp(wanted, ease);
      zoom += ((phase === "night" ? NIGHT_ZOOM : 1) - zoom) * ease;
      camera.position.copy(CAMERA_OFFSET).multiplyScalar(zoom).add(focus);
      camera.lookAt(focus);
      blendMood(MOODS[phase], seconds);
      renderer.render(scene, camera);
    },
  };
}
