import { loadModels } from "./art/models";
import { createAudio, type GameAudio } from "./audio/audio";
import { codeInAddress, isReload, lastFarm, rememberFarm, showCodeInAddress } from "./farmCode";
import { type Game, startGame } from "./game";
import { identityFor, savedName } from "./identity";
import { createScene, type GameScene } from "./scene/scene";
import { createSettings, type SettingsStore } from "./settings";
import "./style.css";
import { createCredits } from "./ui/credits";
import { prefersCalm } from "./ui/draw";
import { element, setText } from "./ui/elements";
import { createLobby, type Entry } from "./ui/lobby";
import "./ui/screens.css";
import { createSettingsScreen } from "./ui/settingsScreen";
import { createTitleLook } from "./ui/titleLook";

/** Remembers, for this tab only, which farm was open, so a reload goes straight back in. */
const PLAYING_KEY = "farm-playing";

function openTitle(canvas: HTMLCanvasElement, scene: GameScene, audio: GameAudio, settings: SettingsStore): void {
  let onTitle = true;
  let last = performance.now();
  let game: Game | null = null;
  let farm = "";
  const drawTitle = (now: number) => {
    if (!onTitle) return;
    const seconds = Math.max(0, now - last) / 1000;
    const looks = titleLook.looks();
    const glass = titleLook.glass();
    if (glass) scene.drawGlass(glass, looks[0], seconds);
    scene.renderTitle(prefersCalm() ? 0 : now, seconds, looks, glass !== null);
    last = now;
    requestAnimationFrame(drawTitle);
  };
  const titleLook = createTitleLook();
  const lobby = createLobby(enter);
  const settingsScreen = createSettingsScreen({ settings, onToggle: (open) => game?.setPaused(open), onLeave: leave });
  createCredits();

  function enter({ code, name, create }: Entry): void {
    farm = code;
    // A try that is still waiting for a free seat, for example.
    game?.stop();
    game = startGame({
      code,
      identity: identityFor(name),
      create,
      scene,
      audio,
      canvas,
      withBot: new URL(location.href).searchParams.get("bot") === "1",
      onStatus: (status) => {
        // Playing on here would change nothing on the farm, so it must not look as if it could.
        if (status === "replaced" && !onTitle) leave();
        lobby.show(status);
        if (status === "missing") {
          sessionStorage.removeItem(PLAYING_KEY);
          if (lastFarm() === code) rememberFarm(null);
          // Still on the title, where another code may be tried, so nothing of this try may stay behind.
          if (onTitle) game?.stop();
        }
        if (status !== "connected") return;
        // Comes round again after every reconnect, but the title only closes once.
        if (onTitle) openFarm();
        sessionStorage.setItem(PLAYING_KEY, code);
        rememberFarm(code);
        showCodeInAddress(code);
      },
    });
  }

  function openFarm(): void {
    onTitle = false;
    scene.leaveTitle();
    lobby.hide();
    closeScreens();
    settingsScreen.setFarm(farm);
  }

  function leave(): void {
    game?.stop();
    game = null;
    sessionStorage.removeItem(PLAYING_KEY);
    closeScreens();
    settingsScreen.setFarm(null);
    scene.enterTitle();
    titleLook.refresh(farm);
    onTitle = true;
    last = performance.now();
    requestAnimationFrame(drawTitle);
    lobby.reopen(farm);
  }

  requestAnimationFrame(drawTitle);
  const returning = codeInAddress();
  if (returning && isReload(returning, sessionStorage.getItem(PLAYING_KEY)) && savedName()) {
    enter({ code: returning, name: savedName(), create: false });
  }
}

/** A farm can open while someone is reading the credits, and it should not open behind them. */
function closeScreens(): void {
  for (const dialog of document.querySelectorAll("dialog")) dialog.close();
}

async function start(): Promise<void> {
  const canvas = element("#game", HTMLCanvasElement);
  const loading = element("#loading", HTMLElement);
  const settings = createSettings();
  const audio = createAudio(settings);
  try {
    const scene = createScene(canvas, await loadModels(), settings);
    openTitle(canvas, scene, audio, settings);
    loading.hidden = true;
    element("#title", HTMLElement).hidden = false;
    element("#menu", HTMLElement).hidden = false;
  } catch (error) {
    console.error(error);
    setText(loading, "The farm could not be loaded. Check your connection and reload the page");
  }
}

void start();
