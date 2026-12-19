import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

/** Glow is soft, so it is drawn at window size even when the screen has more pixels: the same look for a quarter of the work. */
export class SoftBloomPass extends UnrealBloomPass {
  override setSize(width: number, height: number): void {
    const share = Math.min(1, window.innerWidth / width);
    super.setSize(width * share, height * share);
  }
}
