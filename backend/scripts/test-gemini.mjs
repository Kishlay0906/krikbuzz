import console from "node:console";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";

import { geminiText } from "../dist/modules/ai/gemini.js";

const key = process.env.GEMINI_API_KEY?.trim();

if (!key) {
  throw new Error("GEMINI_API_KEY is missing");
}

const files = await readdir("../frontend/dist", {
  recursive: true,
  withFileTypes: true
});

for (const file of files) {
  if (!file.isFile()) continue;

  const bytes = await readFile(
    join(file.parentPath, file.name)
  );

  if (bytes.includes(key)) {
    throw new Error(
      "Key found in frontend build. Stop before deployment."
    );
  }
}

console.log("PASS: Key absent from frontend build");

const reply = await geminiText(
  "Reply with only this word: READY"
);

if (reply !== "READY") {
  throw new Error("Expected READY from Gemini");
}

console.log("PASS: Gemini replied READY");