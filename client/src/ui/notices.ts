import type { Phase } from "../../../shared/state";

/** News that went away by itself, kept so it can be read again on the notice board. */
export interface Notice {
  readonly title: string;
  readonly detail: string;
  readonly day: number;
  readonly phase: Phase;
}

export const NOTICES_KEPT = 12;
const PHASE_WORDS: Readonly<Record<Phase, string>> = { morning: "morning", day: "daytime", dusk: "dusk", night: "night" };

/** Newest first, and only the last few. */
export function addNotice(list: readonly Notice[], notice: Notice): readonly Notice[] {
  return [notice, ...list].slice(0, NOTICES_KEPT);
}

export function noticeWhen({ day, phase }: Pick<Notice, "day" | "phase">): string {
  return `Day ${day}, ${PHASE_WORDS[phase]}`;
}
