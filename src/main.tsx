import * as React from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import "@fontsource-variable/vazirmatn";
import "./index.css";
import { App } from "./App";
import { CaptureApp } from "./CaptureApp";

const isCapture = window.location.hash.startsWith("#/capture");

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isCapture ? (
      <CaptureApp />
    ) : (
      <HashRouter>
        <App />
      </HashRouter>
    )}
  </React.StrictMode>
);
