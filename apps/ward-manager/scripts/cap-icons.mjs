import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const src = join(root, "public/icon-512.png");
const out1024 = join(root, "public/icon-1024.png");
const appIcon = join(root, "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png");

// App Store rejects icons with an alpha channel (90717).
await sharp(src).resize(1024, 1024).flatten({ background: "#003366" }).png().toFile(out1024);

if (existsSync(dirname(appIcon))) {
  mkdirSync(dirname(appIcon), { recursive: true });
  copyFileSync(out1024, appIcon);
}