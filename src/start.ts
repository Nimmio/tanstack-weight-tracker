import { createCsrfMiddleware, createStart } from "@tanstack/react-start";
import { appErrorAdapter } from "#/lib/app-error-adapter";

/**
 * TanStack Start only adds its CSRF protection while no start instance exists,
 * so it has to be registered here. This file is also part of the browser
 * bundle: import nothing server-only.
 */
const csrfMiddleware = createCsrfMiddleware({
	filter: (ctx) => ctx.handlerType === "serverFn",
});

/** Global Start configuration shared by server and browser. */
export const startInstance = createStart(() => ({
	serializationAdapters: [appErrorAdapter],
	requestMiddleware: [csrfMiddleware],
}));
