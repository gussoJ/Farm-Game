import { type BufferGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import { tileCenter } from "../../../../shared/field";
import type { CropId, Slot } from "../../../../shared/state";
import type { Models } from "../../art/models";
import { toonMaterial } from "../../art/toon";
import { popScale } from "./feel";

const CAPACITY = 8;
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
  mushroom: { model: "Pumpkin_Crop", size: 0.6 },
};

interface Flight {
  readonly from: Vector3;
  crop: CropId;
  slot: Slot;
  age: number;
}

/** Harvested crops on their way from the soil to the hands of whoever picked them. */
export function createFlights(models: Models, hands: (slot: Slot, target: Vector3) => Vector3, onArrive: (at: Vector3) => void) {
  const meshOf = (geometry: BufferGeometry) => {
    const mesh = new InstancedMesh(geometry, toonMaterial(), CAPACITY);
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
  const pool = Array.from({ length: CAPACITY }, (): Flight => ({ from: new Vector3(), crop: "carrot", slot: 0, age: FLIGHT_SECONDS }));
  let next = 0;
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const side = new Vector3(0, 0, 1);
  const at = new Vector3();
  const to = new Vector3();
  const scale = new Vector3();

  function place({ from, age, slot, crop }: Flight): void {
    const t = Math.max(0, (age / FLIGHT_SECONDS - POP_SHARE) / (1 - POP_SHARE));
    const eased = t * t * (3 - 2 * t);
    const { wide, tall } = popScale(age * 1.4);
    const size = (START_SIZE + (END_SIZE - START_SIZE) * eased) * PICKED[crop].size;
    at.copy(from).lerp(hands(slot, to), eased);
    at.y += Math.min(1, age / FLIGHT_SECONDS / POP_SHARE) * 0.5 * (1 - eased) + ARC_HEIGHT * 4 * t * (1 - t);
    turn.setFromAxisAngle(side, eased * Math.PI * 1.5 * Math.sign(to.x - from.x || 1));
    const mesh = meshes[crop];
    mesh.setMatrixAt(mesh.count, matrix.compose(at, turn, scale.set(size * wide, size * Math.max(0.6, tall), size * wide)));
    mesh.count += 1;
    mesh.instanceMatrix.needsUpdate = true;
  }

  return {
    meshes: all,
    /** From a tile, or from wherever a crow let go of it. */
    add(crop: CropId, slot: Slot, from: number | Vector3): void {
      const flight = pool[next];
      next = (next + 1) % CAPACITY;
      if (!flight) return;
      if (typeof from === "number") flight.from.set(tileCenter(from).x, 0.3, tileCenter(from).z);
      else flight.from.copy(from);
      Object.assign(flight, { crop, slot, age: 0 });
    },
    update(seconds: number): void {
      for (const mesh of all) mesh.count = 0;
      for (const flight of pool) {
        if (flight.age >= FLIGHT_SECONDS) continue;
        flight.age += seconds;
        if (flight.age >= FLIGHT_SECONDS) onArrive(hands(flight.slot, to));
        else place(flight);
      }
    },
  };
}
