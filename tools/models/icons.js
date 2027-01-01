// Draws the HUD icons from the game's own models and colors, so they match the world.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { DEFAULT_LOOKS } from "../../shared/looks";
import { SPECIAL } from "../../shared/tuning";
import { BLOATED_COLORS, PALETTE, SLUG_SHAPE } from "../../client/src/art/palette";
import { BALL, BLOATED_LOOK } from "../../client/src/scene/bloat";
import { loadModels, merge, meshesIn, skinnedIn } from "../../client/src/art/models";
import { paint, toonMaterial } from "../../client/src/art/toon";
import { TOY_PIECES } from "../../client/src/art/toy";
import { BACK, gilded } from "../../client/src/scene/thieves";
import { shapes } from "./iconShapes.js";
import { rareIcons } from "./rareIcons.js";
import { wholeToy } from "./toy.js";

const SIZE = 160;
const EDGE = 6;
const CREAM = "#fff0d2";

/** Draws a geometry or a whole object. `frame` is the middle and half the width of what shows, where all of it would be too much. */
function render(renderer, subject, { tilt, turn, roll, top = 1, bottom = 0, frame }) {
  const scene = new THREE.Scene();
  const mesh = new THREE.Group().add(subject.isBufferGeometry ? new THREE.Mesh(subject, toonMaterial()) : subject);
  mesh.rotation.set(tilt, turn, roll, "ZXY");
  const sun = new THREE.DirectionalLight(0xfff0d8, 3);
  sun.position.set(-3, 6, 5);
  scene.add(mesh, sun, new THREE.HemisphereLight(0xffffff, 0xb0a080, 1.8));
  const box = new THREE.Box3().setFromObject(mesh, true);
  // A skinned body is measured without its head, so a portrait reaches higher than its box.
  const height = box.max.y - box.min.y;
  box.max.y = box.min.y + height * top;
  box.min.y += height * bottom;
  const size = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  const [x, y, half] = frame ?? [middle.x, middle.y, (Math.max(size.x, size.y) / 2) * 1.14];
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, 100);
  camera.position.set(x, y, middle.z + 50);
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

/** A star for a crop's quality: cream with a gold edge for good, all gold with a glint for golden. */
function star(golden) {
  return canvas2d((context) => {
    const points = (outer, inner) => {
      context.beginPath();
      for (let step = 0; step < 10; step += 1) {
        const angle = (step / 10) * Math.PI * 2 - Math.PI / 2;
        const radius = step % 2 === 0 ? outer : inner;
        context.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      context.closePath();
      context.fill();
    };
    context.translate(SIZE / 2, SIZE / 2 + 6);
    context.fillStyle = css(golden ? PALETTE.carrot : PALETTE.gold);
    points(68, 30);
    context.fillStyle = golden ? css(PALETTE.gold) : CREAM;
    points(54, 23);
    if (!golden) return;
    context.fillStyle = CREAM;
    context.beginPath();
    context.ellipse(-14, -16, 7, 12, -0.6, 0, Math.PI * 2);
    context.fill();
  });
}

/** An animal in the middle of a step. */
function monster({ root, clips }, name) {
  for (const mesh of meshesIn(root)) mesh.material = toonMaterial();
  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(clips.find((clip) => clip.name === name)).play();
  mixer.update(0.1);
  root.updateMatrixWorld(true);
  return root;
}

/** The harvester pest that comes with a gold sack: the same body in gold, the sack on its back. */
function loaded(models) {
  const root = monster({ root: clone(models.harvester.root), clips: models.harvester.clips }, "Walk");
  for (const mesh of skinnedIn(root)) mesh.geometry = gilded(mesh.geometry);
  const ears = new THREE.Mesh(gilded(models.prop("ThiefEars")), toonMaterial());
  const sack = new THREE.Mesh(models.prop("GoldSack"), toonMaterial());
  sack.position.set(0, BACK.up, -BACK.behind);
  sack.rotation.x = BACK.lean;
  sack.scale.setScalar(BACK.size);
  return new THREE.Group().add(root, ears, sack);
}

/** A slug's shape drawn out to a ball but for its eyestalks, as the game's shader does it. */
function rounded(geometry, share) {
  const round = geometry.clone();
  const position = round.getAttribute("position");
  const middle = new THREE.Vector3(0, BALL.up, BALL.along);
  const at = new THREE.Vector3();
  for (let index = 0; index < position.count; index += 1) {
    at.fromBufferAttribute(position, index);
    const onBall = at.clone().sub(middle).setLength(BALL.radius).add(middle);
    at.lerp(onBall, share * (1 - THREE.MathUtils.smoothstep(at.y, ...BALL.stalks)));
    position.setXYZ(index, at.x, Math.max(0, at.y), at.z);
  }
  return round;
}

/** The slug as the game swells and tints it (client/src/scene/slugs.ts), lit from within. */
function bloated({ root, clips }) {
  const body = monster({ root: clone(root), clips }, "Walk");
  for (const mesh of skinnedIn(body)) {
    mesh.geometry = rounded(mesh.geometry, 0.75);
    mesh.material.color.setRGB(...BLOATED_COLORS.skin);
    mesh.material.emissive.set(BLOATED_COLORS.goo).multiplyScalar(0.25);
  }
  const holder = new THREE.Group().add(body);
  const { wide, tall, long } = BLOATED_LOOK;
  holder.scale.set(SLUG_SHAPE[0] * wide * 1.2, SLUG_SHAPE[1] * tall * 1.25, SLUG_SHAPE[2] * long);
  return holder;
}

/** A sheet of blueprint paper, a fitting drawn on it. */
function blueprint(picture) {
  return canvas2d((context) => {
    context.translate(SIZE / 2, SIZE / 2);
    context.rotate(0.06);
    context.fillStyle = css(PALETTE.blue);
    context.beginPath();
    context.roundRect(-62, -58, 124, 116, 6);
    context.fill();
    context.strokeStyle = "rgb(255 240 210 / 0.35)";
    context.lineWidth = 2;
    for (let line = -40; line <= 40; line += 20) {
      context.beginPath();
      context.moveTo(-62, line);
      context.lineTo(62, line);
      context.moveTo(line, -58);
      context.lineTo(line, 58);
      context.stroke();
    }
    context.fillStyle = CREAM;
    context.beginPath();
    context.roundRect(-62, 46, 124, 12, [0, 0, 6, 6]);
    context.fill();
    context.drawImage(picture, -50, -50, 100, 100);
  });
}

/** A rolled blueprint with a gold ribbon: what a customer leaves. */
/** A pocket watch a few minutes before noon, for a customer who wants the order by then. */
function clock() {
  return canvas2d((context) => {
    const disc = (radius, color, y = 0) => {
      context.fillStyle = css(color);
      context.beginPath();
      context.ellipse(0, y, radius, radius, 0, 0, Math.PI * 2);
      context.fill();
    };
    const hand = (angle, length, width) => {
      context.save();
      context.rotate(angle);
      context.fillRect(-width / 2, -length, width, length + width / 2);
      context.restore();
    };
    context.translate(SIZE / 2, SIZE / 2 + 8);
    context.fillStyle = css(PALETTE.gold);
    context.fillRect(-9, -72, 18, 14);
    context.fillRect(-4, -62, 8, 8);
    disc(58, PALETTE.soil, 6);
    disc(58, PALETTE.gold);
    context.fillStyle = CREAM;
    context.beginPath();
    context.ellipse(0, 0, 47, 47, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = css(PALETTE.soil);
    for (let step = 0; step < 12; step += 1) {
      const long = step % 3 === 0;
      context.save();
      context.rotate((step / 12) * Math.PI * 2);
      context.fillRect(long ? -3 : -1.5, -43, long ? 6 : 3, long ? 10 : 6);
      context.restore();
    }
    context.fillStyle = css(PALETTE.wood);
    hand(-Math.PI / 6, 24, 8);
    hand(-0.12, 38, 5);
    disc(6, PALETTE.red);
  });
}

function scroll() {
  return canvas2d((context) => {
    context.translate(SIZE / 2, SIZE / 2);
    context.rotate(-0.5);
    context.fillStyle = css(PALETTE.blue);
    context.fillRect(-56, -22, 112, 44);
    context.fillStyle = CREAM;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.ellipse(side * 56, 0, 9, 22, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = css(PALETTE.gold);
    context.fillRect(-7, -24, 14, 48);
    context.beginPath();
    context.ellipse(-12, 30, 12, 7, 0.6, 0, Math.PI * 2);
    context.ellipse(12, 30, 12, 7, -0.6, 0, Math.PI * 2);
    context.fill();
  });
}

/** The special order's customers, each the farmer in clothes of their own: hat, shirt, overalls and scarf. */
const CUSTOMER_CLOTHES = [
  { Hat: PALETTE.red, Top: PALETTE.cream, Trousers: PALETTE.blue, Band: PALETTE.gold },
  { Hat: PALETTE.cream, Top: PALETTE.cream, Trousers: PALETTE.soil, Band: PALETTE.wood },
  { Hat: PALETTE.wood, Top: PALETTE.slate, Trousers: PALETTE.mud, Band: PALETTE.leaf },
  { Hat: PALETTE.slate, Top: PALETTE.slate, Trousers: PALETTE.slate, Band: PALETTE.cream },
  { Hat: PALETTE.leaf, Top: PALETTE.pine, Trousers: PALETTE.wood, Band: PALETTE.gold },
  { Hat: PALETTE.blue, Top: PALETTE.cream, Trousers: PALETTE.red, Band: PALETTE.blue },
];
const customerFile = (name) => `customer-${name.toLowerCase().replace(/[^a-z]+/g, "-")}`;

function customer({ root, clips, shooter }) {
  shooter.removeFromParent();
  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(clips.find((clip) => clip.name === "Idle")).play();
  mixer.update(0.4);
  root.updateMatrixWorld(true);
  return root;
}

/** Two in a row, because a single one would look like the crop. */
function wall(models) {
  const row = new THREE.Group();
  for (const x of [-0.62, 0.62]) {
    const mesh = new THREE.Mesh(models.prop("WallWhole"), toonMaterial());
    mesh.position.x = x;
    row.add(mesh);
  }
  return row;
}

/** A make of turret on the base they share. It stands where the scarecrow's body does, this many meters up (BODY in client/src/scene/turret.ts). */
const onBase = (models, make) => merge([models.prop("TurretBase"), models.prop(make).clone().translate(0, 0.74, 0)]);

const BOOTS_AND_BELTS = [
  ...[["boots-light", "BootLight"], ["boots-grippy", "BootGrippy"], ["boots-muddy", "BootMuddy"]],
  ...[["belt-medic", "BeltMedic"], ["belt-ammo", "BeltAmmo"], ["belt-chef", "BeltChef"], ["belt-builder", "BeltBuilder"]],
];
/** Each blueprint, and what is drawn on its paper: the fitting, or the thing it changes. */
const FITTINGS = [
  ...[["twinBolts", "FitTwinBolts", -1.2], ["barbed", "FitBarbed", 0.4], ["sticky", "FitSticky", 0.3], ["triple", "FitTriple", 0.5], ["slugShot", "FitSlugShot", 0.4]],
  ...[["springStock", "FitSpringStock", 0.4], ["rapid", "FitRapid", 0.4], ["marker", "FitMarker", 0.3], ["watchman", "FitWatchman", 0.3], ["grumpy", "FitGrumpy", 0.5]],
  ...[["bigPot", "Pot", 0.5], ["slowCooker", "FitSlowCooker", 0.6], ["rainBarrel", "RainBarrel", 0.35], ["beehives", "Beehives", 0.35]],
];

window.drawIcons = async (folder) => {
  const from = `/@fs${folder.split("/").map(encodeURIComponent).join("/")}/`;
  const models = await loadModels(from);
  const { geometry: shooter } = models.farmerOf(DEFAULT_LOOKS[0]).shooter;
  for (const key of ["skinIndex", "skinWeight"]) shooter.deleteAttribute(key);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE);
  const icons = {
    carrot: [models.prop("Carrot_Crop"), { tilt: 0.2, turn: 0.5, roll: -0.7 }],
    tomato: [models.prop("Tomato_Crop"), { tilt: 0.5, turn: 0.3, roll: -0.12 }],
    pumpkin: [models.prop("Pumpkin_Crop"), { tilt: 0.35, turn: 0.3, roll: -0.08 }],
    sauce: [models.prop("DishSauce"), { tilt: 0.75, turn: 0, roll: 0 }],
    shooter: [shooter, { tilt: -Math.PI / 2, turn: 0, roll: -0.35 }],
    slug: [monster(models.slug, "Walk"), { tilt: 0.3, turn: 0.75, roll: 0 }],
    bloated: [bloated(models.slug), { tilt: 0.3, turn: 0.75, roll: 0 }],
    crow: [monster(models.crow, "Fast_Flying"), { tilt: 0.35, turn: 1.1, roll: -0.15 }],
    ...shapes(models),
    mortar: [models.prop("Mortar"), { tilt: 0.35, turn: 1.1, roll: 0.35 }],
    blunderbuss: [models.prop("Blunderbuss"), { tilt: 0.35, turn: 1.1, roll: 0.3 }],
    // Bent as if just waved, or it would be a plain rod.
    wobbler: [wholeToy(TOY_PIECES.map((name) => models.prop(name)), 0.7), { tilt: 0.25, turn: 1.15, roll: 0.75 }],
    beetle: [monster(models.beetle, "Walk"), { tilt: 0.45, turn: 0.7, roll: 0 }],
    ironback: [monster(models.ironback, "Walk"), { tilt: 0.45, turn: 0.7, roll: 0 }],
    spitter: [monster(models.spitter, "Idle"), { tilt: 0.25, turn: 0.5, roll: 0 }],
    mole: [monster(models.mole, "Idle"), { tilt: 0.35, turn: 0.45, roll: 0 }],
    magpie: [monster(models.magpie, "Fast_Flying"), { tilt: 0.35, turn: 1.1, roll: -0.15 }],
    loaded: [loaded(models), { tilt: 0.3, turn: 0.75, roll: 0 }],
    harvester: [new THREE.Group().add(monster(models.harvester, "Walk"), new THREE.Mesh(models.prop("ThiefEars"), toonMaterial())), { tilt: 0.3, turn: 0.75, roll: 0 }],
    wall: [wall(models), { tilt: 0.45, turn: 0.35, roll: 0 }],
    mortarTurret: [onBase(models, "TurretMortar"), { tilt: 0.3, turn: 0.7, roll: 0 }],
    boltThrower: [onBase(models, "TurretBolt"), { tilt: 0.5, turn: 0.75, roll: 0 }],
    crowRattle: [onBase(models, "TurretRattle"), { tilt: 0.4, turn: 0.9, roll: 0 }],
    bigCan: [models.prop("BigWateringCan"), { tilt: 0.35, turn: -0.9, roll: 0 }],
    // Brass parts for a plain stove, so it needs one underneath.
    quickStove: [merge([models.prop("Stove"), models.prop("QuickStove")]), { tilt: 0.4, turn: 0.35, roll: 0 }],
    // The kitchen and the field, for the blueprints each can hold.
    stove: [models.prop("Stove"), { tilt: 0.4, turn: 0.35, roll: 0 }],
    field: [models.prop("Pumpkin_3"), { tilt: 0.3, turn: 0.4, roll: 0 }],
    marigold: [models.prop("Marigold_3"), { tilt: 0.6, turn: 0.3, roll: 0 }],
    thornbush: [models.prop("Thornbush_3"), { tilt: 0.4, turn: 0.3, roll: 0 }],
    puffball: [models.prop("Puffball_3"), { tilt: 0.35, turn: 0.3, roll: 0 }],
    compost: [models.prop("CompostBasket"), { tilt: 0.6, turn: 0.3, roll: 0 }],
    branch: [models.prop("Branch"), { tilt: 0.7, turn: 0.4, roll: 0.2 }],
    mushrooms: [models.prop("Mushrooms"), { tilt: 0.35, turn: 0.3, roll: 0 }],
    crate: [models.prop("LostCrate"), { tilt: 0.5, turn: 0.5, roll: 0 }],
    // One as it grows, so its cap and stem show; the picked one reads as a sack this small.
    mushroom: [models.prop("Mushroom_3"), { tilt: 0.25, turn: 0.3, roll: 0 }],
    stew: [models.prop("DishStew"), { tilt: 0.75, turn: 0, roll: 0 }],
    skillet: [models.prop("DishSkillet"), { tilt: 0.75, turn: -0.4, roll: 0 }],
    feast: [models.prop("DishFeast"), { tilt: 0.6, turn: 0, roll: 0 }],
    slime: [models.prop("DropSlime"), { tilt: 0.4, turn: 0.3, roll: 0 }],
    feathers: [models.prop("DropFeathers"), { tilt: 0.9, turn: 0.3, roll: 0 }],
    shell: [models.prop("DropShell"), { tilt: 0.5, turn: 0.3, roll: 0 }],
    glueTrap: [merge([models.prop("GlueTray"), models.prop("GlueGoo")]), { tilt: 0.8, turn: 0.3, roll: 0 }],
    shellWall: [models.prop("ShellWall"), { tilt: 0.35, turn: 0.35, roll: 0 }],
    ...Object.fromEntries(BOOTS_AND_BELTS.map(([name, model]) => [name, [models.prop(model), { tilt: 0.5, turn: 0.6, roll: 0 }]])),
    ...Object.fromEntries(FITTINGS.map(([name, model, tilt]) => [`fit-${name}`, [models.prop(model), { tilt, turn: 1.1, roll: 0.2 }]])),
    ...Object.fromEntries(SPECIAL.customers.map((name, index) => [customerFile(name), [customer(models.farmerOf(DEFAULT_LOOKS[0], CUSTOMER_CLOTHES[index])),{ tilt: 0.15, turn: 0.4, roll: 0, top: 1.22, bottom: 0.5 }]])),
    ...(await rareIcons(from, models, customer)),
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
    "seeds-marigold": packet(drawn.marigold, PALETTE.red),
    "seeds-thornbush": packet(drawn.thornbush, PALETTE.slate),
    "seeds-puffball": packet(drawn.puffball, PALETTE.pine),
    "quality-good": star(false),
    "quality-golden": star(true),
    coin: coin(),
    "gift-blueprint": scroll(),
    clock: clock(),
    ...Object.fromEntries(FITTINGS.map(([name]) => [`blueprint-${name}`, blueprint(drawn[`fit-${name}`])])),
  };
  for (const [name] of FITTINGS) delete drawn[`fit-${name}`];
  return Object.fromEntries(Object.entries({ ...drawn, ...flat }).map(([name, canvas]) => [name, sticker(canvas)]));
};
