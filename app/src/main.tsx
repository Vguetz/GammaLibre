import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./styles.css";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { createRoot } from "react-dom/client";
import { initLang } from "./i18n";

// El idioma se decide antes de cargar la interfaz (algunos textos se arman al importar los módulos).
void (async () => {
  initLang(await invoke<string>("system_lang").catch(() => ""));
  const root = createRoot(document.getElementById("root")!);
  if (getCurrentWindow().label === "mini") {
    document.documentElement.dataset.mini = "";
    const { Mini } = await import("./Mini");
    root.render(<Mini />);
  } else {
    const { App } = await import("./App");
    root.render(<App />);
  }
})();
