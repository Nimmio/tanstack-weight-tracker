import { createSerializationAdapter } from "@tanstack/react-router";
import { AppError, type AppErrorCode, isAppError } from "./errors";

/**
 * Keeps `AppError` message and code across the server boundary. Without it the
 * built-in error serializer only sends the message.
 */
export const appErrorAdapter = createSerializationAdapter({
	key: "AppError",
	test: (value: unknown): value is AppError => isAppError(value),
	toSerializable: (
		error: AppError,
	): { message: string; code: AppErrorCode } => ({
		message: error.message,
		code: error.code,
	}),
	fromSerializable: ({ message, code }) => new AppError(message, code),
});
