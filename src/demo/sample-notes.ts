import { m } from "#/paraglide/messages";

const PREFIX = "demo-note:";

const SAMPLE_NOTES = {
	start: () => m.demo_note_start(),
	goal: () => m.demo_note_goal(),
	holiday: () => m.demo_note_holiday(),
	restart: () => m.demo_note_restart(),
	running: () => m.demo_note_running(),
	birthday: () => m.demo_note_birthday(),
};

export type SampleNote = keyof typeof SAMPLE_NOTES;

/**
 * Builds the stored form of a sample note. Only the key is stored, so the note
 * follows a language switch.
 *
 * @param key - Which sample note.
 * @returns The value for the `note` field.
 */
export function sampleNote(key: SampleNote): string {
	return `${PREFIX}${key}`;
}

/**
 * Turns a stored note into the text to show.
 *
 * @param stored - Stored note, either typed by the visitor or a sample key.
 * @returns The note in the current language.
 */
export function noteText(stored: string | null): string | null {
	if (!stored?.startsWith(PREFIX)) return stored;
	const key = stored.slice(PREFIX.length);
	return key in SAMPLE_NOTES ? SAMPLE_NOTES[key as SampleNote]() : stored;
}

/**
 * Decides what to store for an edited note. An unchanged sample note keeps its
 * key, and an omitted note keeps the stored one.
 *
 * @param stored - The note stored so far.
 * @param input - The submitted note.
 * @returns The note to store.
 */
export function nextNote(
	stored: string | null,
	input: string | null | undefined,
): string | null {
	return input === undefined || input === noteText(stored) ? stored : input;
}
