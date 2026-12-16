// The sound board: every sound in the game, to listen to and to check by eye.
//   npx vite tools/audio        then open http://localhost:5180/board.html
import { createPlayer, load } from "../../client/src/audio/player";
import { LOOPS, SOUNDS } from "../../client/src/audio/sounds";
import { createSettings } from "../../client/src/settings";
import { measure } from "./measure";

const LOWEST = 50;
const HIGHEST = 16000;
const player = createPlayer(createSettings());
const rows = document.querySelector("tbody");

/** Wave on top, spectrogram below with low pitches at the bottom. */
function draw(canvas, { samples, spectrogram, hertz }) {
  const context = canvas.getContext("2d");
  const { width, height } = canvas;
  const half = height / 2;
  const loudest = Math.max(...spectrogram.map((column) => Math.max(...column)));
  for (let x = 0; x < width; x += 1) {
    const column = spectrogram[Math.floor((x / width) * spectrogram.length)];
    for (let y = 0; y < half; y += 1) {
      const pitch = LOWEST * (HIGHEST / LOWEST) ** (1 - y / half);
      const strength = 1 + (10 * Math.log10(column[Math.round(pitch / hertz)] / loudest + 1e-9)) / 60;
      if (strength <= 0) continue;
      context.fillStyle = `rgb(243 192 82 / ${strength})`;
      context.fillRect(x, half + y, 1, 1);
    }
    const from = Math.floor((x / width) * samples.length);
    const part = samples.subarray(from, Math.max(from + 1, Math.floor(((x + 1) / width) * samples.length)));
    const tall = part.reduce((most, value) => Math.max(most, Math.abs(value)), 0) * half;
    context.fillStyle = "#fff0d2";
    context.fillRect(x, half / 2 - tall / 2, 1, Math.max(1, tall));
  }
}

function playButton(name) {
  const button = document.createElement("button");
  button.textContent = name;
  if (!(name in LOOPS)) {
    button.addEventListener("click", () => player.play(name));
    return button;
  }
  button.ariaPressed = "false";
  button.addEventListener("click", () => {
    const on = button.ariaPressed !== "true";
    button.ariaPressed = String(on);
    player.loop(name, on ? { gain: 1, pan: 0 } : null);
  });
  return button;
}

function addRow(name, note, measured) {
  const row = rows.insertRow();
  row.insertCell().append(playButton(name));
  const about = row.insertCell();
  about.className = "note";
  about.textContent = note;
  const canvas = document.createElement("canvas");
  Object.assign(canvas, { width: 520, height: 112 });
  draw(canvas, measured);
  row.insertCell().append(canvas);
  const { loudness, rms, peak, seconds, strongest } = measured;
  for (const text of [`${loudness.toFixed(1)} dB`, `${rms.toFixed(1)} dB`, `${peak.toFixed(1)} dB`, `${seconds.toFixed(2)} s`, `${strongest.toFixed(0)} Hz`]) {
    const cell = row.insertCell();
    cell.className = "number";
    cell.textContent = text;
  }
}

window.measurements = {};
for (const [name, sound] of Object.entries({ ...SOUNDS, ...LOOPS })) {
  const { samples, spectrogram, hertz, ...numbers } = await measure(await load(sound));
  addRow(name, sound.note, { samples, spectrogram, hertz, ...numbers });
  window.measurements[name] = { ...numbers, level: sound.level };
}
document.querySelector("#status").textContent = `${rows.rows.length} sounds. A loudness 10 dB lower sounds about half as loud, and 0 dB is the limit.`;
document.documentElement.dataset.ready = "";
