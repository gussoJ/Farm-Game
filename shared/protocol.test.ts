import { expect, test } from "vitest";
import { cleanName, type ClientMessage, encode, isFarmCode, parseClientMessage } from "./protocol";

const token = "0b9f6a52-3c1e-4f43-9a51-7f2f6f0c8d11";

test.each<ClientMessage>([
  { type: "join", token, name: "Gus", create: true },
  { type: "ping", t: 12.5 },
  { type: "move", x: 1, z: -1, seq: 3 },
  { type: "aim", angle: -1.2 },
  { type: "tool", tool: "shooter" },
  { type: "use", tool: "can", tile: 4 },
  { type: "use", tool: "seeds", tile: 4, crop: "tomato" },
  { type: "buy", crop: "pumpkin", count: 3 },
  { type: "interact", down: true, tile: 3, dish: "pie" },
  { type: "shoot", down: true },
  { type: "interact", down: true, tile: null, dish: null },
  { type: "ready", ready: false },
])("accepts a well-formed $type message", (message) => {
  expect(parseClientMessage(JSON.stringify(message))).toEqual(message);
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
  ["an angle out of range", '{"type":"aim","angle":1e300}'],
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
  ["a binary frame", new ArrayBuffer(4)],
  ["an oversized message", `{"type":"ping","t":1,"pad":"${"x".repeat(2000)}"}`],
])("rejects %s", (_name, raw) => {
  expect(parseClientMessage(raw)).toBeNull();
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
