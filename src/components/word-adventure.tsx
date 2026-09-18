import { useEffect } from "react";
import gameHtml from "../game/body.html?raw";

declare global {
  interface Window {
    __pipEngineLoaded?: boolean;
  }
}

export function WordAdventure() {
  useEffect(() => {
    if (window.__pipEngineLoaded) return;
    window.__pipEngineLoaded = true;
    const script = document.createElement("script");
    script.src = "/game-engine.js";
    script.async = false;
    document.body.appendChild(script);
  }, []);

  return <div dangerouslySetInnerHTML={{ __html: gameHtml }} />;
}
