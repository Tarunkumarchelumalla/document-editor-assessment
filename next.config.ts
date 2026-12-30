import type { NextConfig } from "next";

const config: NextConfig = {
  // Node-only document parsers: load from node_modules instead of bundling.
  serverExternalPackages: ["mammoth", "happy-dom", "@tiptap/html"],
  agentRules: false,
};

export default config;
