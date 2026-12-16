// Used by `npx vite tools/audio`. Keeps its own port and cache, so it can run next to the game.
export default {
  publicDir: "../../client/public",
  cacheDir: "../../node_modules/.vite-sounds",
  server: { port: 5180, strictPort: true },
};
