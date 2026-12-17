import { cleanName } from "../../../shared/protocol";
import { MAX_NAME_LENGTH } from "../../../shared/tuning";
import { codeInAddress, lastFarm, randomFarmCode, readFarmCode } from "../farmCode";
import { savedName } from "../identity";
import type { Status } from "../net/connection";
import { play } from "./draw";
import { element, setText } from "./elements";

const VEIL_MS = 500;

export interface Entry {
  readonly code: string;
  readonly name: string;
  readonly create: boolean;
}

/** The title screen: pick a name, then create a farm or join one. */
export function createLobby(onEnter: (entry: Entry) => void) {
  const form = element("#lobby", HTMLFormElement);
  const name = element("#name", HTMLInputElement);
  const code = element("#code", HTMLInputElement);
  const create = element("#create", HTMLButtonElement);
  const join = element("#join", HTMLButtonElement);
  const message = element("#lobby-message", HTMLElement);
  const proceed = element("#continue", HTMLButtonElement);
  const proceedTo = element("#continue span", HTMLElement);

  const invited = codeInAddress();
  name.maxLength = MAX_NAME_LENGTH;
  name.value = savedName();
  const offer = (farm: string | null) => {
    code.value = farm ?? "";
    // Back to the last farm under the last name takes one press. Otherwise, with a farm to go to, Enter and the big button join it.
    const canContinue = farm !== null && farm === lastFarm() && savedName() !== "";
    proceed.hidden = !canContinue;
    setText(proceedTo, canContinue ? `${farm} as ${savedName()}` : "");
    const main = canContinue ? proceed : farm ? join : create;
    for (const button of [proceed, join, create]) {
      button.type = button === main ? "submit" : "button";
      button.classList.toggle("primary", button === main);
    }
  };
  offer(invited ?? lastFarm());

  const busy = (working: boolean) => {
    for (const button of [proceed, join, create]) button.disabled = working;
  };
  const enter = (creating: boolean) => {
    const player = cleanName(name.value);
    const farm = creating ? randomFarmCode() : readFarmCode(code.value);
    if (!player) {
      setText(message, "Type your name first");
      name.focus();
      return;
    }
    if (!farm) {
      setText(message, "A farm code is six letters, like CARROT");
      code.focus();
      return;
    }
    busy(true);
    setText(message, "Opening the gate");
    onEnter({ code: farm, name: player, create: creating });
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
  });
  create.addEventListener("click", () => {
    enter(true);
  });
  join.addEventListener("click", () => {
    enter(false);
  });
  proceed.addEventListener("click", () => {
    name.value = savedName();
    code.value = lastFarm() ?? "";
    enter(false);
  });

  return {
    hide(): void {
      element("#title", HTMLElement).hidden = true;
      // The camera jumps from the title's view to the farm, so the farm fades in from the sign's green.
      play(element("#veil", HTMLElement), [{ opacity: 1 }, { opacity: 0 }], VEIL_MS);
    },
    /** Opens the title again, ready to go back to the farm that was just left. */
    reopen(farm: string): void {
      offer(farm);
      setText(message, "");
      busy(false);
      element("#title", HTMLElement).hidden = false;
      (proceed.hidden ? join : proceed).focus();
    },
    /** Explains why the farm has not opened yet. */
    show(status: Status): void {
      if (status === "full") {
        setText(message, "This farm already has two players. You will get in when a seat frees up");
        busy(false);
      }
      if (status === "replaced") setText(message, "This farm was opened in another tab or window. Join to play here instead");
      if (status === "missing") {
        setText(message, "No farm has this code. Check it with your partner");
        busy(false);
      }
    },
  };
}
