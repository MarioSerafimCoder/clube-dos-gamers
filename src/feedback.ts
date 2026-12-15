import type { Appearance } from "../shared/appearance";

export type FeedbackCue = "confirm" | "select" | "error" | "achievement" | "level" | "max-level" | "item" | "celebrate" | "card";
const cues: Record<FeedbackCue, number[]> = {
  confirm: [440, 660], select: [392], error: [220, 165], achievement: [523, 659, 784, 1047],
  level: [330, 440, 554, 660, 880], item: [440, 523, 880], celebrate: [523, 784, 1047],
  "max-level": [330, 440, 554, 660, 880, 1109, 1320],
  card: [392, 587, 784, 988, 1175],
};
let audio: AudioContext | undefined;
let last = -Infinity;

export function prepareFeedback(appearance: Appearance) {
  if (appearance.sound && "AudioContext" in window) {
    try {
      audio ??= new AudioContext();
      if (audio.state === "suspended") void audio.resume().catch(() => {});
    } catch { /* Audio is optional. */ }
  }
}

export function feedback(cue: FeedbackCue, preferences: Appearance) {
  if (document.hidden || (!preferences.sound && !preferences.haptic)) return;
  if (cue !== "error" && performance.now() - last < 120) return;
  last = performance.now();
  if (preferences.haptic && navigator.userActivation?.hasBeenActive && typeof navigator.vibrate === "function") {
    try { navigator.vibrate(cue === "select" ? 8 : cues[cue].length > 2 ? [14, 30, 18] : 14); } catch {}
  }
  if (!preferences.sound || !preferences.volume || audio?.state !== "running") return;
  const clock = audio.currentTime;
  const max = preferences.volume / 100 * 0.09;
  cues[cue].forEach((frequency, index) => {
    const start = clock + index * 0.065;
    const tone = audio!.createOscillator();
    const gain = audio!.createGain();
    tone.type = cue === "error" ? "triangle" : "square";
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(max, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.065);
    tone.connect(gain).connect(audio!.destination);
    tone.onended = () => { tone.disconnect(); gain.disconnect(); };
    tone.start(start);
    tone.stop(start + 0.069);
  });
}
