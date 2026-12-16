import { m } from "#/paraglide/messages";

/**
 * Translates the shared Zod validation messages into the active app language.
 * Schemas stay locale-agnostic so the same messages work on the server.
 *
 * @param message - A message produced by a validation schema.
 * @returns The localized message, or the original when it is unknown.
 */
export function localizeValidationMessage(message: string): string {
	switch (message) {
		case "Email is required":
			return m.email_required();
		case "Enter a valid email":
			return m.email_invalid();
		case "Password is required":
			return m.password_required();
		case "Use at least 12 characters":
			return m.password_min();
		case "Name is required":
			return m.name_required();
		case "Name is too long":
			return m.name_too_long();
		case "Photo must be 10 MB or smaller":
			return m.photo_too_large();
		case "Enter a valid date":
			return m.date_invalid();
		case "Date cannot be in the future":
			return m.date_future();
		case "Enter a weight":
			return m.weight_enter();
		default:
			break;
	}

	const minimum = message.match(/^Weight must be at least (\d+) kg$/);
	if (minimum) {
		return m.weight_min({ min: minimum[1] });
	}

	const maximum = message.match(/^Weight must be at most (\d+) kg$/);
	if (maximum) {
		return m.weight_max({ max: maximum[1] });
	}

	return message;
}
