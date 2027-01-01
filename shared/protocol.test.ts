import { expect, test } from "vitest";
import { DEFAULT_LOOKS } from "./looks";
import { cleanName, type ClientMessage, encode, isFarmCode, KNOWS, parseClientMessage } from "./protocol";
import { KNACKS, legalTree, RANKS, type Tree } from "./skills";
import { skillsMessage, treeOf } from "./spending";
import { MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH, SKILLS } from "./tuning";

const token = "0b9f6a52-3c1e-4f43-9a51-7f2f6f0c8d11";

test.each<ClientMessage>([
  { type: "join", token, name: "Gus", create: true },
  { type: "ping", t: 12.5 },
  { type: "move", x: 1, z: -1, seq: 3 },
  { type: "roll", x: 0, z: -1, seq: 4 },
  { type: "aim", angle: -1.2, distance: 7.5 },
  { type: "tool", tool: "shooter" },
  { type: "tool", tool: "mortar" },
  { type: "tool", tool: "sprinkler" },
  { type: "craft", recipe: "crossbow" },
  { type: "craft", recipe: "wall" },
  { type: "place", item: "turret", square: 12 },
  { type: "pickUp", square: 0 },
  { type: "ping", x: -3.25, z: 11 },
  { type: "buyTech", tech: "bigCan" },
  { type: "buyTech", tech: "mortarTurret" },
  { type: "buyTech", tech: "boltThrower" },
  { type: "buyTech", tech: "crowRattle" },
  { type: "use", tool: "can", tile: 4 },
  { type: "use", tool: "seeds", tile: 4, crop: "tomato" },
  { type: "buy", crop: "pumpkin", count: 3 },
  { type: "interact", down: true, tile: 3, dish: "pie" },
  { type: "shoot", down: true },
  { type: "interact", down: true, tile: null, dish: null },
  { type: "ready", ready: false },
  { type: "fit", holder: "crossbow", blueprint: "twinBolts" },
  { type: "fit", holder: "kitchen", blueprint: null },
  { type: "wear", gearSlot: "belt", gear: "chef" },
  { type: "skills", r: [4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], k: [0, 15] },
  { type: "skills", r: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], k: [] },
])("accepts a well-formed $type message", (message) => {
  expect(parseClientMessage(JSON.stringify(message))).toEqual(message);
});

test("a look comes along with joining, or alone, and never turns anybody away", () => {
  for (const look of [DEFAULT_LOOKS[0], [99, -1], "suit", null]) {
    expect(parseClientMessage(JSON.stringify({ type: "join", token, name: "Gus", create: false, look }))).toEqual({ type: "join", token, name: "Gus", create: false, look });
    expect(parseClientMessage(JSON.stringify({ type: "look", look }))).toEqual({ type: "look", look });
  }
  expect(parseClientMessage('{"type":"look"}')).toEqual({ type: "look" });
});

test("a client says in joining which phase's events it knows, and nonsense there turns nobody away", () => {
  const join = { type: "join", token, name: "Gus", create: false };

  expect(parseClientMessage(JSON.stringify({ ...join, knows: KNOWS }))).toEqual({ ...join, knows: KNOWS });
  for (const knows of [-1, 1.5, "16", null, 1e999]) expect(parseClientMessage(JSON.stringify({ ...join, knows }))).toEqual(join);
});

test("the longest name with the longest look still fits in a message, with room for a ninth number", () => {
  const look = Array.from({ length: 9 }, () => 99);
  expect(parseClientMessage(JSON.stringify({ type: "join", token, name: "W".repeat(MAX_NAME_LENGTH), create: false, look, knows: 99 }))).not.toBeNull();
});

test("drops fields that are not part of the message", () => {
  expect(parseClientMessage('{"type":"ping","t":1,"admin":true}')).toEqual({ type: "ping", t: 1 });
});

test.each([
  ["not JSON", "{"],
  ["null", "null"],
  ["an unknown type", '{"type":"money","amount":999}'],
  ["a speed hack", '{"type":"move","x":50,"z":0,"seq":1}'],
  ["a missing axis", '{"type":"move","x":1,"seq":1}'],
  ["a missing sequence number", '{"type":"move","x":1,"z":0}'],
  ["an angle out of range", '{"type":"aim","angle":1e300,"distance":1}'],
  ["an infinite angle", '{"type":"aim","angle":1e999,"distance":1}'],
  ["aim without a distance", '{"type":"aim","angle":1}'],
  ["a negative distance", '{"type":"aim","angle":1,"distance":-1}'],
  ["an infinite distance", '{"type":"aim","angle":1,"distance":1e999}'],
  ["a distance that is text", '{"type":"aim","angle":1,"distance":"5"}'],
  ["a roll that goes nowhere", '{"type":"roll","x":0,"z":0,"seq":1}'],
  ["a roll at ten times the speed", '{"type":"roll","x":10,"z":0,"seq":1}'],
  ["a roll without a number", '{"type":"roll","x":1,"z":0}'],
  ["a recipe that does not exist", '{"type":"craft","recipe":"cannon"}'],
  ["a recipe named after a built-in", '{"type":"craft","recipe":"toString"}'],
  ["a recipe in a list", '{"type":"craft","recipe":["wall"]}'],
  ["building something that cannot be built", '{"type":"place","item":"crossbow","square":1}'],
  ["a square below zero", '{"type":"place","item":"wall","square":-1}'],
  ["half a square", '{"type":"place","item":"wall","square":1.5}'],
  ["a missing square", '{"type":"place","item":"wall"}'],
  ["picking up a square that is text", '{"type":"pickUp","square":"1"}'],
  ["picking up beyond counting", '{"type":"pickUp","square":1e300}'],
  ["tech that does not exist", '{"type":"buyTech","tech":"laser"}'],
  ["tech named after a built-in", '{"type":"buyTech","tech":"__proto__"}'],
  ["a ping at no spot", '{"type":"ping"}'],
  ["a ping with half a spot", '{"type":"ping","x":1}'],
  ["a ping infinitely far away", '{"type":"ping","x":1e999,"z":0}'],
  ["a ping at a spot that is text", '{"type":"ping","x":"1","z":0}'],
  ["an infinite time", '{"type":"ping","t":1e999}'],
  ["a list instead of a message", '[{"type":"ready","ready":true}]'],
  ["a tool that does not exist", '{"type":"tool","tool":"laser"}'],
  ["using a tool that has no tile", '{"type":"use","tool":"shooter","tile":1}'],
  ["a negative tile", '{"type":"use","tool":"can","tile":-1}'],
  ["a fractional tile", '{"type":"interact","down":true,"tile":1.5,"dish":null}'],
  ["a crop that does not exist", '{"type":"use","tool":"seeds","tile":1,"crop":"gold"}'],
  ["a crop named after a built-in", '{"type":"buy","crop":"constructor","count":1}'],
  ["buying a negative amount", '{"type":"buy","crop":"carrot","count":-5}'],
  ["a dish that does not exist", '{"type":"interact","down":true,"tile":null,"dish":"cake"}'],
  ["a made-up token", '{"type":"join","token":"me","name":"Gus","create":true}'],
  ["a blank name", `{"type":"join","token":"${token}","name":"  ","create":true}`],
  ["a non-numeric time", '{"type":"ping","t":"now"}'],
  ["skills with a rank too few", '{"type":"skills","r":[0,0,0,0,0,0,0,0,0,0,0],"k":[]}'],
  ["skills with a rank too many", '{"type":"skills","r":[0,0,0,0,0,0,0,0,0,0,0,0,0],"k":[]}'],
  ["skills with a fifth step", '{"type":"skills","r":[5,0,0,0,0,0,0,0,0,0,0,0],"k":[]}'],
  ["skills with a step below none", '{"type":"skills","r":[-1,0,0,0,0,0,0,0,0,0,0,0],"k":[]}'],
  ["skills with half a step", '{"type":"skills","r":[0.5,0,0,0,0,0,0,0,0,0,0,0],"k":[]}'],
  ["skills with a step that is text", '{"type":"skills","r":["1",0,0,0,0,0,0,0,0,0,0,0],"k":[]}'],
  ["skills with ranks that are no list", '{"type":"skills","r":{"length":12},"k":[]}'],
  ["skills without knacks", '{"type":"skills","r":[0,0,0,0,0,0,0,0,0,0,0,0]}'],
  ["a knack beyond the last", '{"type":"skills","r":[0,0,0,0,0,0,0,0,0,0,0,0],"k":[16]}'],
  ["a knack that is null", '{"type":"skills","r":[0,0,0,0,0,0,0,0,0,0,0,0],"k":[null]}'],
  ["the same knack twice", '{"type":"skills","r":[4,0,0,0,0,0,0,0,0,0,0,0],"k":[0,0]}'],
  ["a binary frame", new ArrayBuffer(4)],
  ["an oversized message", `{"type":"ping","t":1,"pad":"${"x".repeat(2000)}"}`],
])("rejects %s", (_name, raw) => {
  expect(parseClientMessage(raw)).toBeNull();
});

test("the fullest legal tree fits in one message, and comes out whole", () => {
  const ranks = Object.fromEntries(RANKS.map((id) => [id, SKILLS.steps])) as Tree["ranks"];
  const fullest: Tree = { ranks, knacks: KNACKS };
  expect(legalTree(fullest, 80)).toBe(true);

  const sent = JSON.stringify(skillsMessage(fullest));

  expect(sent.length).toBeLessThan(MAX_MESSAGE_LENGTH);
  expect(JSON.stringify(fullest).length).toBeGreaterThan(MAX_MESSAGE_LENGTH);
  const heard = parseClientMessage(sent);
  expect(heard?.type === "skills" && treeOf(heard)).toEqual(fullest);
});

test("a heartbeat never turns into a ping on the map, whatever else it carries", () => {
  expect(parseClientMessage('{"type":"ping","t":1,"x":2,"z":3}')).toEqual({ type: "ping", t: 1 });
  expect(parseClientMessage('{"type":"ping","t":"now","x":2,"z":3}')).toBeNull();
});

test("names are trimmed, and hidden characters removed", () => {
  expect(cleanName("  Gus\u0000‮ ")).toBe("Gus");
  expect(cleanName("x".repeat(17))).toBeNull();
});

test("farm codes are exactly six capital letters", () => {
  expect(isFarmCode("CARROT")).toBe(true);
  for (const bad of ["carrot", "CARRO", "CARROTS", "CARR0T", "CARROT\n", "", null]) {
    expect(isFarmCode(bad)).toBe(false);
  }
});

test("messages to clients round to a thousandth", () => {
  expect(encode({ type: "pong", t: 1.23456 })).toBe('{"type":"pong","t":1.235}');
});
