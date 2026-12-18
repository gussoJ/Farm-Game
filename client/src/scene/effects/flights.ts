import { type BufferGeometry, type InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import { tileCenter } from "../../../../shared/field";
import type { CropId, Quality, Slot } from "../../../../shared/state";
import type { Models } from "../../art/models";
import { cropMaterial, QUALITY_LOOK, QUALITY_SIZE, withLooks } from "../cropLook";
import { popScale } from "./feel";

const CAPACITY = 12;
const FLIGHT_SECONDS = 0.5;
/** Share of the flight spent popping out of the soil before it heads for the hands. */
const POP_SHARE = 0.3;
const ARC_HEIGHT = 1.1;
/** Same size as a ripe plant on the field, then small enough to pocket. */
const START_SIZE = 1.5;
const END_SIZE = 0.45;

/** Each crop flies as itself. `size` evens out the models, so a tomato is a handful and a pumpkin an armful. */
const PICKED: Readonly<Record<CropId, { readonly model: string; readonly size: number }>> = {
  carrot: { model: "Carrot_Crop", size: 1 },
  tomato: { model: "Tomato_Crop", size: 2.6 },
  pumpkin: { model: "Pumpkin_Crop", size: 1.3 },
  mushroom: { model: "MushroomPicked", size: 1.6 },
};

interface Flight {
  readonly from: Vector3;
  crop: CropId;
  slot: Slot;
  /** Below zero while it waits its turn. */
  age: number;
  quality: Quality;
  size: number;
}

/** Harvested crops on their way from the soil to the hands of whoever picked them. */
export function createFlights(models: Models, hands: (slot: Slot, target: Vector3) => Vector3, onArrive: (at: Vector3, quality: Quality) => void) {
  const time = { value: 0 };
  const looks = new Map<InstancedMesh, InstancedBufferAttribute>();
  const meshOf = (model: BufferGeometry) => {
    const { geometry, looks: look } = withLooks(model, CAPACITY);
    const mesh = new InstancedMesh(geometry, cropMaterial(geometry, time), CAPACITY);
    looks.set(mesh, look);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  };
  const meshes: Readonly<Record<CropId, InstancedMesh>> = {
    carrot: meshOf(models.prop(PICKED.carrot.model)),
    tomato: meshOf(models.prop(PICKED.tomato.model)),
    pumpkin: meshOf(models.prop(PICKED.pumpkin.model)),
    mushroom: meshOf(models.prop(PICKED.mushroom.model)),
  };
  const all = Object.values(meshes);
  const pool = Array.from({ length: CAPACITY }, (): Flight => ({ from: new Vector3(), crop: "carrot", slot: 0, age: FLIGHT_SECONDS, quality: "normal", size: 1 }));
  let next = 0;
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const side = new Vector3(0, 0, 1);
  const at = new Vector3();
  const to = new Vector3();
  const scale = new Vector3();

  function place({ from, age, slot, crop, quality, size: grown }: Flight): void {
    const t = Math.max(0, (age / FLIGHT_SECONDS - POP_SHARE) / (1 - POP_SHARE));
    const eased = t * t * (3 - 2 * t);
    const { wide, tall } = popScale(age * 1.4);
    const size = (START_SIZE + (END_SIZE - START_SIZE) * eased) * PICKED[crop].size * QUALITY_SIZE[quality] * grown;
    at.copy(from).lerp(hands(slot, to), eased);
    at.y += Math.min(1, age / FLIGHT_SECONDS / POP_SHARE) * 0.5 * (1 - eased) + ARC_HEIGHT * 4 * t * (1 - t);
    turn.setFromAxisAngle(side, eased * Math.PI * 1.5 * Math.sign(to.x - from.x || 1));
    const mesh = meshes[crop];
    looks.get(mesh)?.setXY(mesh.count, QUALITY_LOOK[quality], 0);
    mesh.setMatrixAt(mesh.count, matrix.compose(at, turn, scale.set(size * wide, size * Math.max(0.6, tall), size * wide)));
    mesh.count += 1;
    mesh.instanceMatrix.needsUpdate = true;
    const look = looks.get(mesh);
    if (look) look.needsUpdate = true;
  }

  return {
    meshes: all,
    /** From a tile, or from wherever a crow let go of it. `size` is for a giant, `wait` in seconds for a second one of a twin. */
    add(crop: CropId, slot: Slot, from: number | Vector3, quality: Quality = "normal", size = 1, wait = 0): void {
      const flight = pool[next];
      next = (next + 1) % CAPACITY;
      if (!flight) return;
      if (typeof from === "number") flight.from.set(tileCenter(from).x, 0.3, tileCenter(from).z);
      else flight.from.copy(from);
      Object.assign(flight, { crop, slot, age: -wait, quality, size });
    },
    update(seconds: number): void {
      time.value += seconds;
      for (const mesh of all) mesh.count = 0;
      for (const flight of pool) {
        if (flight.age >= FLIGHT_SECONDS) continue;
        flight.age += seconds;
        if (flight.age >= FLIGHT_SECONDS) onArrive(hands(flight.slot, to), flight.quality);
        else if (flight.age >= 0) place(flight);
      }
    },
  };
}
