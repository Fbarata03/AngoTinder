// GitHub Pages has no SPA fallback: deep links like /discover answer 404 (then 404.html
// redirects). Copying index.html to <route>.html makes Pages serve them with 200.
// Keep this list in sync with src/app/routes.tsx.
import { copyFileSync, existsSync } from "node:fs";

const ROUTES = [
  "register", "discover", "chat", "contacts", "calls", "likes", "top-picks",
  "settings", "profile", "search", "friends", "admin",
];

if (!existsSync("dist/index.html")) {
  console.error("spa-routes: dist/index.html not found — run vite build first");
  process.exit(1);
}
for (const route of ROUTES) copyFileSync("dist/index.html", `dist/${route}.html`);
console.log(`spa-routes: ${ROUTES.length} route pages written`);
