import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // The PDF reader has a root layout of its own, so going there is always a full page load. See app/(workspace)/layout.tsx.
      "@next/next/no-location-assign-relative-destination": "off",
    },
  },
  { files: ["tests/**"], rules: { "@typescript-eslint/no-explicit-any": "off" } },
  globalIgnores([".next/**", "data/**", "next-env.d.ts"]),
]);
