import sharp from "sharp";
import { mkdir } from "node:fs/promises";

await mkdir("public/icons", {
  recursive: true
});

for (const size of [180, 192, 512]) {
  const width = Math.round(size * 0.72);

  const logo = await sharp("src/krikbuzz.webp")
    .resize(width, width, {
      fit: "inside"
    })
    .negate({
      alpha: false
    })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: size,
      height: size,
      channels: 3,
      background: "#d11046"
    }
  })
    .composite([
      {
        input: logo,
        gravity: "centre"
      }
    ])
    .png()
    .toFile(`public/icons/krikbuzz-${size}.png`);
}