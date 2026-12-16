import { loadModels } from "./art/models";
import { createAudio, type GameAudio } from "./audio/audio";
import { codeInAddress, showCodeInAddress } from "./farmCode";
import { startGame } from "./game";
import { identityFor, savedName } from "./identity";
import { createScene, type GameScene } from "./scene/scene";
import { createSettings } from "./settings";
import "./style.css";
import { element, setText } from "./ui/elements";
import { createLobby, type Entry } from "./ui/lobby";

/** Remembers, for this tab only, which farm was open, so a reload goes straight back in. */
const PLAYING_KEY = "farm-playing";

function openTitle(canvas: HTMLCanvasElement, scene: GameScene, audio: GameAudio): void {
  let onTitle = true;
  let last = performance.now();
  const drawTitle = (now: number) => {
    if (!onTitle) return;
    scene.renderTitle(now, Math.max(0, now - last) / 1000);
    last = now;
    requestAnimationFrame(drawTitle);
  };
  const lobby = createLobby(enter);

  function enter({ code, name, create }: Entry): void {
    startGame({
      code,
      identity: identityFor(name),
      create,
      scene,
      audio,
      canvas,
      withBot: new URL(location.href).searchParams.get("bot") === "1",
      onStatus: (status) => {
        lobby.show(status);
        if (status === "missing") sessionStorage.removeItem(PLAYING_KEY);
        if (status !== "connected") return;
        // Comes round again after every reconnect, but the title only closes once.
        if (onTitle) scene.leaveTitle();
        onTitle = false;
        sessionStorage.setItem(PLAYING_KEY, code);
        showCodeInAddress(code);
        lobby.hide();
      },
    });
  }

  requestAnimationFrame(drawTitle);
  const returning = codeInAddress();
  if (returning && returning === sessionStorage.getItem(PLAYING_KEY) && savedName()) {
    enter({ code: returning, name: savedName(), create: false });
  }
}

async function start(): Promise<void> {
  const canvas = element("#game", HTMLCanvasElement);
  const loading = element("#loading", HTMLElement);
  const audio = createAudio(createSettings());
  try {
    const scene = createScene(canvas, await loadModels());
    openTitle(canvas, scene, audio);
    loading.hidden = true;
    element("#title", HTMLElement).hidden = false;
  } catch (error) {
    console.error(error);
    setText(loading, "The farm could not be loaded. Check your connection and reload the page");
  }
}

void start();
