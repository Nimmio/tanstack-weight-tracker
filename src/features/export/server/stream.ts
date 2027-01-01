import { logError } from "#/lib/logging";

/**
 * Wraps a web stream so failures during streaming are logged with context
 * instead of disappearing inside the Response body pipe.
 *
 * @param stream - Source stream.
 * @param label - Log context for the failure.
 * @returns A stream that logs and re-errors when the source fails.
 */
export function logStreamErrors<T>(
	stream: ReadableStream<T>,
	label: string,
): ReadableStream<T> {
	const reader = stream.getReader();
	return new ReadableStream<T>({
		async pull(controller) {
			try {
				const { done, value } = await reader.read();
				if (done) {
					controller.close();
				} else {
					controller.enqueue(value);
				}
			} catch (error) {
				logError(`[export] ${label} failed while streaming:`, error);
				controller.error(error);
			}
		},
		cancel(reason) {
			return reader.cancel(reason);
		},
	});
}
