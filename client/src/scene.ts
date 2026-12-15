import {
  ACESFilmicToneMapping,
  CapsuleGeometry,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import type { PlayerState, Slot } from "../../shared/protocol";
import { FARM_HALF_SIZE } from "../../shared/tuning";
import { PALETTE } from "./art/palette";

const BODY_RADIUS = 0.35;
const BODY_LENGTH = 0.9;
const BODY_CENTER_Y = BODY_RADIUS + BODY_LENGTH / 2;
/** Camera position relative to the player: looks down at about 50 degrees. */
const CAMERA_OFFSET = new Vector3(0, 10.7, 9);
const MAX_PIXEL_RATIO = 2;
/** How quickly things ease toward their latest server position, per second. */
const FOLLOW_RATE = 14;

export interface GameScene {
  readonly render: (players: ReadonlyMap<Slot, PlayerState>, self: Slot | null, seconds: number) => void;
}

// shortcut: placeholder capsules on a plain field. M1 swaps in the Quaternius art and real smoothing.
export function createScene(canvas: HTMLCanvasElement): GameScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));

  const scene = new Scene();
  scene.background = new Color(PALETTE.sky);
  const sun = new DirectionalLight(PALETTE.sunlight, 2.5);
  sun.position.set(6, 12, 4);
  scene.add(sun, new HemisphereLight(PALETTE.sky, PALETTE.groundBounce, 1.5));

  const ground = new Mesh(
    new PlaneGeometry(FARM_HALF_SIZE * 2 + 1, FARM_HALF_SIZE * 2 + 1),
    new MeshStandardMaterial({ color: PALETTE.grass }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const body = new CapsuleGeometry(BODY_RADIUS, BODY_LENGTH);
  const bodies = ([PALETTE.playerOne, PALETTE.playerTwo] as const).map((color) => {
    const mesh = new Mesh(body, new MeshStandardMaterial({ color }));
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });

  const camera = new PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.copy(CAMERA_OFFSET);
  camera.lookAt(0, 0, 0);

  const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", resize);
  resize();

  const target = new Vector3();
  return {
    render(players, self, seconds) {
      const ease = 1 - Math.exp(-FOLLOW_RATE * seconds);
      bodies.forEach((mesh, slot) => {
        const player = players.get(slot as Slot);
        if (player) {
          target.set(player.x, BODY_CENTER_Y, player.z);
          // Someone who just joined appears in place instead of sliding in.
          mesh.position.lerp(target, mesh.visible ? ease : 1);
        }
        mesh.visible = player !== undefined;
      });
      const own = self === null ? undefined : bodies[self];
      if (own?.visible) {
        camera.position.set(own.position.x, 0, own.position.z).add(CAMERA_OFFSET);
      }
      renderer.render(scene, camera);
    },
  };
}
