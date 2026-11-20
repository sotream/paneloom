import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "virtual:paneloom-tokens.css";
import "@paneloom/design-system/styles.css";
import "./ui/ui.css";
import "./ui/paneloom-p.css";
import "./screens/sign-in/sign-in.css";
import "./canvas/canvas.css";
import { App } from "./App.js";
import { initTheme } from "./theme.js";

initTheme();

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
