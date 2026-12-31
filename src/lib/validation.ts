import { z } from "zod";
import { m } from "#/paraglide/messages";

/** Shared identifier validation: non-empty and bounded to 64 characters. */
export const idSchema = z.string().min(1).max(64);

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
		case "Use at least 8 characters":
		case "Use at least 6 characters":
		case "Use at least 12 characters":
			return m.password_min();
		case "Confirm your password":
			return m.confirm_password_required();
		case "Passwords do not match":
			return m.passwords_do_not_match();
		case "The password you entered has been compromised. Please choose a different password.":
			return m.password_compromised();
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
		case "Enter a valid weight":
			return m.valid_weight();
		case "Missing date":
			return m.import_error_missing_date();
		case "Ambiguous date format":
			return m.import_error_ambiguous_date();
		case "Missing weight":
			return m.import_error_missing_weight();
		case "Note is too long":
			return m.import_error_note_too_long();
		case "Duplicate date in file":
			return m.import_error_duplicate_date();
		case "Unsupported file header":
			return m.import_error_header();
		case "Too many rows":
			return m.import_error_too_many_rows();
		case "No valid rows to import":
			return m.import_error_no_valid_rows();
		case "Current password is required":
			return m.current_password_required();
		case "Invalid password":
			return m.invalid_password();
		case "Email is the same":
			return m.email_same();
		case "Email already in use":
			return m.email_already_in_use();
		case "Email is not configured":
			return m.change_email_not_configured();
		case "Unable to send confirmation email":
			return m.change_email_error();
		case "Enter a length between 20 and 300 cm":
			return m.measurement_value_length();
		case "Enter a body fat percentage between 1 and 75":
			return m.measurement_value_body_fat();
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

	const heightMinimum = message.match(/^Height must be at least (\d+) cm$/);
	if (heightMinimum) {
		return m.height_min({ min: heightMinimum[1] });
	}

	const heightMaximum = message.match(/^Height must be at most (\d+) cm$/);
	if (heightMaximum) {
		return m.height_max({ max: heightMaximum[1] });
	}

	if (message === "Band must be at least 0.1 kg") return m.band_min();
	if (message === "Band must be at most 20 kg") return m.band_max();

	return message;
}
