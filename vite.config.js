import { defineConfig } from "vite";

const allowedHosts = [
  "catellani-app.memoways.com",
];

export default defineConfig({
  preview: {
    host: "0.0.0.0",
    port: Number(process.env.PORT) || 4173,
    allowedHosts,
  },
});
