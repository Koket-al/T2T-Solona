import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const getVar = (key, fallback = "") => process.env[key] || env[key] || fallback;

  return {
    plugins: [react()],
    resolve: {
      alias: {
        buffer: "buffer/",
      },
    },
    define: {
      global: "globalThis",
      "process.env": {},
      "import.meta.env.API_URL": JSON.stringify(getVar("API_URL")),
      "import.meta.env.SOLANA_CLUSTER": JSON.stringify(getVar("SOLANA_CLUSTER", "devnet")),
      "import.meta.env.SOLANA_RPC_URL": JSON.stringify(getVar("SOLANA_RPC_URL")),
      "import.meta.env.SOLANA_PROGRAM_ID": JSON.stringify(getVar("SOLANA_PROGRAM_ID")),
      "import.meta.env.T2T_MINT_ADDRESS": JSON.stringify(getVar("T2T_MINT_ADDRESS")),
    },
    optimizeDeps: {
      include: ["buffer"],
      esbuildOptions: {
        define: {
          global: "globalThis",
        },
      },
    },
  };
});
