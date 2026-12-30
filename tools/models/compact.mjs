// Packs a GLB tighter without changing what it shows: equal data is stored once, turns take two bytes a number, not four.

const JSON_CHUNK = 0x4e4f534a;
const BINARY_CHUNK = 0x004e4942;
const [SHORT, FLOAT] = [5122, 5126];
const BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const NUMBERS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
/** Vertex data must start on whole words, each vertex too. Everything here does. */
const WORD = 4;

function chunksOf(glb) {
  const jsonLength = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
  return { gltf, binary: glb.subarray(28 + jsonLength) };
}

function toShorts(bytes) {
  const shorts = Buffer.alloc(bytes.length / 2);
  for (let at = 0; at < bytes.length; at += 4) shorts.writeInt16LE(Math.round(Math.max(-1, Math.min(1, bytes.readFloatLE(at))) * 32767), at / 2);
  return shorts;
}

const padded = (bytes) => Buffer.concat([bytes, Buffer.alloc((WORD - (bytes.length % WORD)) % WORD)]);

export function compact(glb) {
  const { gltf, binary } = chunksOf(glb);
  const { accessors, bufferViews } = gltf;
  const samplers = (gltf.animations ?? []).flatMap((clip) => clip.samplers);
  const turns = new Set((gltf.animations ?? []).flatMap(({ channels, samplers: own }) => channels.filter(({ target }) => target.path === "rotation").map(({ sampler }) => own[sampler].output)));
  const moving = new Set(samplers.flatMap(({ input, output }) => [input, output]));
  const inputs = new Set(samplers.map(({ input }) => input));
  const places = new Set((gltf.meshes ?? []).flatMap(({ primitives }) => primitives.map(({ attributes }) => attributes.POSITION)));

  const kept = [];
  const chunks = [];
  const known = new Map();
  let length = 0;
  const views = [];
  // Data that moves bones needs no stride, so all of it shares one view.
  const movement = { buffer: 0, byteOffset: 0, byteLength: 0 };
  const replaced = accessors.map((accessor, index) => {
    const view = bufferViews[accessor.bufferView];
    const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const size = view.byteStride ? view.byteStride * accessor.count : accessor.count * NUMBERS[accessor.type] * BYTES[accessor.componentType];
    const original = binary.subarray(start, start + size);
    const isTurn = turns.has(index) && accessor.componentType === FLOAT;
    return { accessor, view, index, isTurn, bytes: padded(isTurn ? toShorts(original) : original) };
  });
  // All movement first, in one run.
  const order = [...replaced.filter(({ index }) => moving.has(index)), ...replaced.filter(({ index }) => !moving.has(index))];
  const moved = new Map();
  for (const { accessor, view, index, isTurn, bytes } of order) {
    const isMovement = moving.has(index);
    const { type, count, min, max, normalized } = accessor;
    const componentType = isTurn ? SHORT : accessor.componentType;
    const key = [type, count, componentType, view.byteStride ?? 0, view.target ?? 0, bytes.toString("base64")].join();
    if (!known.has(key)) {
      known.set(key, kept.length);
      const isLimited = places.has(index) || inputs.has(index);
      if (!isMovement) views.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, ...(view.byteStride && { byteStride: view.byteStride }), ...(view.target && { target: view.target }) });
      kept.push({ bufferView: isMovement ? 0 : views.length, ...(isMovement && length > 0 && { byteOffset: length }), componentType, count, type, ...((normalized || isTurn) && { normalized: true }), ...(isLimited && { min, max }) });
      chunks.push(bytes);
      length += bytes.length;
      if (isMovement) movement.byteLength = length;
    }
    moved.set(index, known.get(key));
  }

  const at = (index) => moved.get(index);
  const result = {
    ...gltf,
    accessors: kept,
    bufferViews: [movement, ...views],
    buffers: [{ byteLength: length }],
    meshes: gltf.meshes.map((mesh) => ({
      ...mesh,
      primitives: mesh.primitives.map((each) => ({ ...each, attributes: Object.fromEntries(Object.entries(each.attributes).map(([name, index]) => [name, at(index)])), indices: at(each.indices) })),
    })),
    skins: gltf.skins.map((skin) => ({ ...skin, inverseBindMatrices: at(skin.inverseBindMatrices) })),
    animations: gltf.animations.map((clip) => ({ ...clip, samplers: clip.samplers.map(({ input, output }) => ({ input: at(input), output: at(output) })) })),
  };
  const text = Buffer.from(JSON.stringify(result));
  const json = Buffer.concat([text, Buffer.alloc((WORD - (text.length % WORD)) % WORD, " ")]);
  const header = (size, kind) => {
    const words = Buffer.alloc(8);
    words.writeUInt32LE(size, 0);
    words.writeUInt32LE(kind, 4);
    return words;
  };
  const start = Buffer.alloc(12);
  glb.copy(start, 0, 0, 8);
  start.writeUInt32LE(12 + 8 + json.length + 8 + length, 8);
  return Buffer.concat([start, header(json.length, JSON_CHUNK), json, header(length, BINARY_CHUNK), ...chunks]);
}
