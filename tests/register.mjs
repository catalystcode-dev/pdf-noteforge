import { registerHooks } from "node:module";

// What the app's build knows and Node needs to be told: "@/…" is this folder, and Next.js has
// its files under names without ".js".
const root = new URL("../", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) return next(new URL(specifier.slice(2), root).href, context);
    return next(specifier === "next/server" ? "next/server.js" : specifier, context);
  },
});
