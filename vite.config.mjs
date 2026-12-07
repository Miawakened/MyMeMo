import { defineConfig, transformWithOxc } from "vite";
import react from "@vitejs/plugin-react";

const transformJsxInJs = () => ({
  name: "transform-jsx-in-js",
  enforce: "pre",
  async transform(code, id) {
    if (!id.endsWith(".js")) {
      return null;
    }

    return transformWithOxc(code, id, { lang: "jsx" });
  },
});

export default defineConfig({
  plugins: [transformJsxInJs(), react()],
  optimizeDeps: {
    entries: ["index.html"],
    rolldownOptions: {
      moduleTypes: {
        ".js": "jsx",
      },
    },
  },
});