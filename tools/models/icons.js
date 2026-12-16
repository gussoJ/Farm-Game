// Draws the HUD icons from the game's own models and colors, so they match the world.
import * as THREE from "three";
import { farmerColor, PALETTE, SLUG_COLOR } from "../../client/src/art/palette";
import { loadModels, materialName, merge, skinnedIn } from "../../client/src/art/models";
import { paint, toonMaterial } from "../../client/src/art/toon";
import { shapes } from "./iconShapes.js";

const SIZE = 160;
const EDGE = 6;
const CREAM = "#fff0d2";

/** Draws a geometry or a whole object. */
function render(renderer, subject, { tilt, turn, roll }) {
  const scene = new THREE.Scene();
  const mesh = new THREE.Group().add(subject.isBufferGeometry ? new THREE.Mesh(subject, toonMaterial()) : subject);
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

const css = (hex) => `#${hex.toString(16).padStart(6, "0")}`;

function canvas2d(draw) {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  draw(canvas.getContext("2d"));
  return canvas;
}

/** A paper seed packet in the crop's color, with the crop pictured on the front. */
function packet(picture, color) {
  return canvas2d((context) => {
    context.translate(SIZE / 2, SIZE / 2);
    context.rotate(-0.1);
    context.fillStyle = css(color);
    context.beginPath();
    context.roundRect(-46, -66, 92, 132, 8);
    context.fill();
    // The folded top.
    context.fillStyle = "rgb(58 43 43 / 0.28)";
    context.beginPath();
    context.roundRect(-46, -66, 92, 24, [8, 8, 0, 0]);
    context.fill();
    context.fillStyle = CREAM;
    context.beginPath();
    context.ellipse(0, 12, 38, 42, 0, 0, Math.PI * 2);
    context.fill();
    context.drawImage(picture, -37, -25, 74, 74);
  });
}

/** A gold coin with a raised rim and a wheat ear. */
function coin() {
  return canvas2d((context) => {
    const disc = (radius, color, y = 0) => {
      context.fillStyle = css(color);
      context.beginPath();
      context.ellipse(0, y, radius, radius, 0, 0, Math.PI * 2);
      context.fill();
    };
    context.translate(SIZE / 2, SIZE / 2 - 3);
    disc(62, PALETTE.soil, 7);
    disc(62, PALETTE.gold);
    disc(50, PALETTE.soil);
    disc(50, PALETTE.gold, 4);
    context.fillStyle = css(PALETTE.soil);
    context.fillRect(-3, -22, 6, 60);
    for (const [row, side] of [0, 1, 2].flatMap((each) => [[each, -1], [each, 1]])) {
      context.beginPath();
      context.ellipse(side * 13, -14 + row * 16, 6.5, 12, side * 0.6, 0, Math.PI * 2);
      context.fill();
    }
    context.beginPath();
    context.ellipse(0, -30, 6.5, 12, 0, 0, Math.PI * 2);
    context.fill();
  });
}

function recolor(colors, tint) {
  const color = new THREE.Color();
  for (let index = 0; index < colors.count; index += 1) {
    const { s: strength, l: light } = color.fromBufferAttribute(colors, index).getHSL({ h: 0, s: 0, l: 0 });
    if (strength >= 0.2) color.copy(tint).multiplyScalar(light < 0.12 ? 0.45 : 1).toArray(colors.array, index * colors.itemSize);
  }
}

/** An animal in the middle of a step. `tint` recolors whatever is not gray. */
function monster({ root, clips }, name, tint) {
  for (const mesh of skinnedIn(root)) {
    mesh.material = toonMaterial();
    if (tint) recolor(mesh.geometry.getAttribute("color"), new THREE.Color(tint));
  }
  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(clips.find((clip) => clip.name === name)).play();
  mixer.update(0.1);
  root.updateMatrixWorld(true);
  return root;
}

/** Stretched like the slugs on the farm. */
function slug(models) {
  const body = new THREE.Group().add(monster(models.slug, "Walk", SLUG_COLOR));
  body.scale.set(0.42, 0.34, 0.72);
  return body;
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
    tomato: [models.prop("Tomato_Crop"), { tilt: 0.5, turn: 0.3, roll: -0.12 }],
    pumpkin: [models.prop("Pumpkin_Crop"), { tilt: 0.35, turn: 0.3, roll: -0.08 }],
    sauce: [models.prop("DishSauce"), { tilt: 0.75, turn: 0, roll: 0 }],
    shooter: [shooter, { tilt: -Math.PI / 2, turn: 0, roll: -0.35 }],
    slug: [slug(models), { tilt: 0.2, turn: 0.45, roll: 0 }],
    crow: [monster(models.crow, "Fast_Flying"), { tilt: 0.35, turn: 1.1, roll: -0.15 }],
    ...shapes(models),
  };
  const drawn = Object.fromEntries(
    Object.entries(icons).map(([name, [geometry, pose]]) => {
      render(renderer, geometry, pose);
      return [name, canvas2d((context) => context.drawImage(renderer.domElement, 0, 0))];
    }),
  );
  const flat = {
    "seeds-carrot": packet(drawn.carrot, PALETTE.leaf),
    "seeds-tomato": packet(drawn.tomato, PALETTE.blue),
    "seeds-pumpkin": packet(drawn.pumpkin, PALETTE.wood),
    coin: coin(),
  };
  return Object.fromEntries(Object.entries({ ...drawn, ...flat }).map(([name, canvas]) => [name, sticker(canvas)]));
};
