import { expect, test } from "vitest";
import { pickSeat } from "./seats";

test("a returning player gets their old seat, even if the other one is free", () => {
  expect(pickSeat("b", { 0: "a", 1: "b" }, new Map())).toBe(1);
});

test("a new player leaves a remembered seat for its owner when there is a choice", () => {
  expect(pickSeat("new", { 0: "a" }, new Map())).toBe(1);
});

test("a new player may take a remembered seat when it is the only one free", () => {
  expect(pickSeat("new", { 0: "a", 1: "b" }, new Map([[0, "a"]]))).toBe(1);
});

test("a player joining twice takes over their own seat", () => {
  expect(pickSeat("a", {}, new Map([[0, "a"], [1, "b"]]))).toBe(0);
});

test("a third player finds no seat", () => {
  expect(pickSeat("c", {}, new Map([[0, "a"], [1, "b"]]))).toBeNull();
});
