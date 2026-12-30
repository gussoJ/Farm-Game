import { THROW } from "./slugPose";

/** Thieves just thrown off a crop and still in the air. Their number and stun marks wait until they land, so the flight is seen. */
export function createAloft() {
  const left = new Map<number, number>();
  return {
    toss(id: number): void {
      left.set(id, THROW.wait + THROW.seconds);
    },
    has: (id: number): boolean => left.has(id),
    update(seconds: number): void {
      for (const [id, still] of left) {
        if (still > seconds) left.set(id, still - seconds);
        else left.delete(id);
      }
    },
  };
}
