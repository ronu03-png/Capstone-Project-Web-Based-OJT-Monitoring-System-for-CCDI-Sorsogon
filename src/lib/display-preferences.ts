export const TEXT_SIZE_COOKIE = "ojt_text_size";
export const MOTION_COOKIE = "ojt_reduce_motion";
export function displayPreferences(textSize?: string, reducedMotion?: string) {
  return { textSize: textSize === "large" ? "large" as const : "standard" as const, reducedMotion: reducedMotion === "true" };
}
