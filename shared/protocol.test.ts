import { expect, test } from "vitest";
import { isFarmCode, parseClientMessage } from "./protocol";

test("accepts well-formed messages", () => {
  expect(parseClientMessage('{"type":"move","x":1,"z":-1}')).toEqual({ type: "move", x: 1, z: -1 });
  expect(parseClientMessage('{"type":"ping","t":12.5}')).toEqual({ type: "ping", t: 12.5 });
});

test("drops fields that are not part of the message", () => {
  expect(parseClientMessage('{"type":"ping","t":1,"admin":true}')).toEqual({ type: "ping", t: 1 });
});

test.each([
  ["not JSON", "{"],
  ["null", "null"],
  ["an unknown type", '{"type":"money","amount":999}'],
  ["a speed hack", '{"type":"move","x":50,"z":0}'],
  ["a missing axis", '{"type":"move","x":1}'],
  ["a non-numeric time", '{"type":"ping","t":"now"}'],
  ["a binary frame", new ArrayBuffer(4)],
  ["an oversized message", `{"type":"ping","t":1,"pad":"${"x".repeat(2000)}"}`],
])("rejects %s", (_name, raw) => {
  expect(parseClientMessage(raw)).toBeNull();
});

test("farm codes are exactly six capital letters", () => {
  expect(isFarmCode("CARROT")).toBe(true);
  for (const bad of ["carrot", "CARRO", "CARROTS", "CARR0T", "CARROT\n", "", null]) {
    expect(isFarmCode(bad)).toBe(false);
  }
});
