import { showCodeInAddress, codeInAddress } from "./farmCode";
import { startGame } from "./game";
import { identityFor, savedName } from "./identity";
import { createScene } from "./scene/scene";
import "./style.css";
import { element } from "./ui/elements";
import { createLobby, type Entry } from "./ui/lobby";

/** Remembers, for this tab only, which farm was open, so a reload goes straight back in. */
const PLAYING_KEY = "farm-playing";

const canvas = element("#game", HTMLCanvasElement);
const scene = createScene(canvas);
const lobby = createLobby(enter);

function enter({ code, name, create }: Entry): void {
  startGame({
    code,
    identity: identityFor(name),
    create,
    scene,
    canvas,
    withBot: new URL(location.href).searchParams.get("bot") === "1",
    onStatus: (status) => {
      lobby.show(status);
      if (status === "missing") sessionStorage.removeItem(PLAYING_KEY);
      if (status !== "connected") return;
      sessionStorage.setItem(PLAYING_KEY, code);
      showCodeInAddress(code);
      lobby.hide();
    },
  });
}

const returning = codeInAddress();
if (returning && returning === sessionStorage.getItem(PLAYING_KEY) && savedName()) {
  enter({ code: returning, name: savedName(), create: false });
}
