import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./styles.css";
import { invoke } from "@tauri-apps/api/core";
import { createRoot } from "react-dom/client";
import { initLang } from "./i18n";

// El idioma se decide antes de cargar la interfaz (algunos textos se arman al importar los módulos).
void (async () => {
  initLang(await invoke<string>("system_lang").catch(() => ""));
  const { App } = await import("./App");
  createRoot(document.getElementById("root")!).render(<App />);
})();
