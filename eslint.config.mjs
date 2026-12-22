import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default [
  {
    ignores: [
      "**/dist/**",
      "**/coverage/**",
      "**/generated/**",
      "**/playwright-report/**"
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended
];