import { toast } from "sonner";
import type { WeightUnit } from "#/features/settings/schemas";
import { formatDate } from "#/lib/format";
import { toSafeErrorMessage } from "#/lib/safe-errors";
import { formatWeight } from "#/lib/units";
import { m } from "#/paraglide/messages";

/**
 * Tells the user that a weight was not saved after its dialog was closed, for
 * example an offline entry the server rejected later. The message stays until
 * dismissed and repeats the values so they can be entered again.
 *
 * @param error - The caught save error.
 * @param entry - The weight and day that were not saved.
 * @param unit - The user's display unit.
 */
export function showLostWeight(
	error: unknown,
	entry: { weightKg: number; date: string },
	unit: WeightUnit,
): void {
	toast.error(toSafeErrorMessage(error, m.unable_save(), unit), {
		description: `${formatDate(entry.date, "long")}: ${formatWeight(entry.weightKg, unit)}`,
		duration: Number.POSITIVE_INFINITY,
		closeButton: true,
	});
}
