import { existsSync } from "node:fs";
import path from "node:path";

const FONTS_DIR = path.join(process.cwd(), "src", "features", "documents", "fonts");

export const FONT_REGULAR = path.join(FONTS_DIR, "IBMPlexSans-Regular.ttf");
export const FONT_MEDIUM = path.join(FONTS_DIR, "IBMPlexSans-Medium.ttf");
export const FONT_SERIF = path.join(FONTS_DIR, "SourceSerif4-Semibold.ttf");

export function documentFontsAvailable() {
  return existsSync(FONT_REGULAR) && existsSync(FONT_MEDIUM) && existsSync(FONT_SERIF);
}
