import type { AnimationAction } from "three";

export interface GestureLook {
  /** How much faster than recorded it plays. */
  readonly pace: number;
  /** Seconds it takes to take over the arms, and to give them back. */
  readonly rise: number;
  readonly fall: number;
}

/** Most of the arms a gesture gets. The rest keeps following the body. */
const FULL = 0.9;

/** One frame closer to having the arms, or to letting them go. From 0 to 1. */
export function stepShare(share: number, isOver: boolean, seconds: number, { rise, fall }: GestureLook): number {
  return isOver ? Math.max(0, share - seconds / fall) : Math.min(1, share + seconds / rise);
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Weights that give each gesture its share against everything else, which together weighs 1. */
export function weightsFor(shares: readonly number[]): readonly number[] {
  const parts = shares.map((share) => smooth(share) * FULL);
  const sum = parts.reduce((all, part) => all + part, 0);
  const fit = sum > FULL ? FULL / sum : 1;
  return parts.map((part) => (part * fit) / (1 - Math.min(FULL, sum)));
}

interface Track {
  readonly action: AnimationAction;
  readonly look: GestureLook;
  readonly seconds: number;
  age: number;
  share: number;
  isOver: boolean;
}

/** Short movements of the arms on top of whatever the body does. Each needs two copies, so one can start while the last one still fades. */
export function createGestures<Name extends string>(looks: Readonly<Record<Name, GestureLook>>, copy: (name: Name, index: number) => AnimationAction) {
  const names = Object.keys(looks) as Name[];
  const tracks = new Map(
    names.map((name) => [
      name,
      [0, 1].map((index): Track => {
        const action = copy(name, index);
        return { action, look: looks[name], seconds: action.getClip().duration / looks[name].pace, age: 0, share: 0, isOver: true };
      }),
    ]),
  );
  const all = [...tracks.values()].flat();

  return {
    start: (name: Name): void => {
      const pair = tracks.get(name) ?? [];
      for (const track of all) track.isOver = true;
      // Whichever copy has faded the furthest.
      const [next] = [...pair].sort((a, b) => a.share - b.share);
      if (!next) return;
      Object.assign(next, { age: 0, share: 0, isOver: false });
      next.action.reset().setEffectiveTimeScale(next.look.pace).setEffectiveWeight(0).play();
    },
    update(seconds: number): void {
      if (all.every(({ share, isOver }) => isOver && share === 0)) return;
      for (const track of all) {
        if (track.isOver && track.share === 0) continue;
        track.age += seconds;
        if (track.age > track.seconds - track.look.fall) track.isOver = true;
        track.share = stepShare(track.share, track.isOver, seconds, track.look);
        if (track.share === 0) track.action.stop();
      }
      const weights = weightsFor(all.map(({ share }) => share));
      all.forEach(({ action }, index) => action.setEffectiveWeight(weights[index] ?? 0));
    },
  };
}
