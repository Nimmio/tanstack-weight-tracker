import "@fontsource-variable/fraunces";
import "@fontsource-variable/manrope";
import { createRoot } from "react-dom/client";
import { BODY_CLASS } from "#/components/AppShell";
import { overwriteGetLocale } from "#/paraglide/runtime";
import { DemoApp } from "./DemoApp";
import "./demo.css";
import { getDemoLocale } from "./demo-session";

overwriteGetLocale(getDemoLocale);

// The static title is for link previews; from here on the routes set it.
document.querySelector("title")?.remove();
document.body.className = BODY_CLASS;

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");
createRoot(root).render(<DemoApp />);
