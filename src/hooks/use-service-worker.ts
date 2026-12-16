import { useEffect } from "react";

/**
 * Registers the production service worker after the page loads. Development
 * runs skip registration so Vite's dev server and hot reload stay untouched.
 *
 * @returns Nothing.
 */
export function useServiceWorker(): void {
	useEffect(() => {
		if (!import.meta.env.PROD) return;
		if (!("serviceWorker" in navigator)) return;

		const register = () => {
			void navigator.serviceWorker
				.register("/sw.js", { type: "module" })
				.catch((error) => {
					console.error("[pwa] Service worker registration failed", error);
				});
		};

		if (document.readyState === "complete") {
			register();
			return;
		}

		window.addEventListener("load", register, { once: true });
		return () => window.removeEventListener("load", register);
	}, []);
}
