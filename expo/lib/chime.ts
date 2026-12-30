import { requireOptionalNativeModule } from "expo";
import type * as AudioModule from "expo-audio";

const Audio: typeof AudioModule | null = requireOptionalNativeModule("ExpoAudio") ? require("expo-audio") : null;
let player: AudioModule.AudioPlayer | null = null;

/** Loads the sound ahead of the end of the rest. */
export function readyChime(): void {
  if (!Audio || player) return;
  try {
    // Over the music, without stopping it.
    Audio.setAudioModeAsync({ interruptionMode: "mixWithOthers" }).catch(() => {});
    player = Audio.createAudioPlayer(require("../assets/sounds/rest.wav"));
  } catch {}
}

/** Three short beeps. */
export function playChime(): void {
  readyChime();
  player?.seekTo(0).catch(() => {});
  player?.play();
}
