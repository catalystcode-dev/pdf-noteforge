import type { NextConfig } from "next";

/**
 * What pages may load. The important part: nothing from other websites. A PDF can carry hidden
 * text that talks the AI into writing a link to a picture somewhere, with your notes in its
 * address. The browser refuses to fetch that.
 */
const dev = process.env.NODE_ENV === "development";
const policy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  "connect-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  // Next.js would otherwise write its own AGENTS.md into this folder.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { root: import.meta.dirname },
  // These run in Node as they are: the PDF engine loads its own WebAssembly.
  serverExternalPackages: ["@embedpdf/engine", "@embedpdf/engine-runtime"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Content-Security-Policy", value: policy },
        ],
      },
    ];
  },
};

export default config;
