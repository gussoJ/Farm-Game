// Draws the HUD icons from the game's own models and colors, so they match the world.
import * as THREE from "three";
import { farmerColor } from "../../client/src/art/palette";
import { loadModels, materialName, merge, skinnedIn } from "../../client/src/art/models";
import { paint, toonMaterial } from "../../client/src/art/toon";

const SIZE = 160;
const EDGE = 6;
const CREAM = "#fff0d2";

function render(renderer, geometry, { tilt, turn, roll }) {
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(geometry, toonMaterial());
  mesh.rotation.set(tilt, turn, roll, "ZXY");
  const sun = new THREE.DirectionalLight(0xfff0d8, 3);
  sun.position.set(-3, 6, 5);
  scene.add(mesh, sun, new THREE.HemisphereLight(0xffffff, 0xb0a080, 1.8));
  const box = new THREE.Box3().setFromObject(mesh, true);
  const size = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  const half = (Math.max(size.x, size.y) / 2) * 1.14;
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, 100);
  camera.position.set(middle.x, middle.y, middle.z + 50);
  renderer.render(scene, camera);
}

/** Adds a cream edge, like a sticker, so icons stand out on any background. */
function sticker(source) {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d");
  for (let step = 0; step < 24; step += 1) {
    const angle = (step / 24) * Math.PI * 2;
    context.drawImage(source, Math.cos(angle) * EDGE, Math.sin(angle) * EDGE);
  }
  context.globalCompositeOperation = "source-in";
  context.fillStyle = CREAM;
  context.fillRect(0, 0, SIZE, SIZE);
  context.globalCompositeOperation = "source-over";
  context.drawImage(source, 0, 0);
  return canvas.toDataURL("image/png").split(",")[1];
}

window.drawIcons = async (folder) => {
  const models = await loadModels(`/@fs${folder.split("/").map(encodeURIComponent).join("/")}/`);
  const shooter = merge(
    skinnedIn(models.farmer.root)
      .filter((mesh) => materialName(mesh).startsWith("Shooter_"))
      .map((mesh) => {
        const geometry = paint(mesh.geometry.clone(), farmerColor(materialName(mesh), 0));
        for (const key of ["skinIndex", "skinWeight"]) geometry.deleteAttribute(key);
        return geometry;
      }),
  );
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE);
  const icons = {
    carrot: [models.prop("Carrot_Crop"), { tilt: 0.2, turn: 0.5, roll: -0.7 }],
    seeds: [models.prop("Carrot_1"), { tilt: 0.35, turn: 0.2, roll: 0 }],
    shooter: [shooter, { tilt: -Math.PI / 2, turn: 0, roll: -0.35 }],
  };
  return Object.fromEntries(
    Object.entries(icons).map(([name, [geometry, pose]]) => {
      render(renderer, geometry, pose);
      return [name, sticker(renderer.domElement)];
    }),
  );
};
