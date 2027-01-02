import { useSyncExternalStore } from "react";
import { DEMO_USER_ID } from "#/demo/sample-data";
import { readState, subscribeState, updateState } from "#/demo/store";
import type { authClient as realClient } from "#/lib/auth-client";

type RealSession = NonNullable<
	ReturnType<typeof realClient.useSession>["data"]
>;

const START = new Date(0);
let cached: RealSession | undefined;

/**
 * Builds the session of the sample person. The object only changes with the
 * name, so components do not render again without a reason.
 *
 * @returns The session.
 */
function readSession(): RealSession {
	const { userName } = readState();
	if (cached?.user.name !== userName) {
		cached = {
			user: {
				id: DEMO_USER_ID,
				name: userName,
				email: "alex@example.com",
				emailVerified: true,
				createdAt: START,
				updatedAt: START,
			},
			session: {
				id: "demo-session",
				userId: DEMO_USER_ID,
				token: "demo",
				expiresAt: new Date(8.64e15),
				createdAt: START,
				updatedAt: START,
			},
		};
	}
	return cached;
}

/** The parts of the auth client that are reachable in the demo. */
export const authClient = {
	useSession: () => ({
		data: useSyncExternalStore(subscribeState, readSession),
		isPending: false,
		error: null,
		refetch: async () => {},
	}),
	updateUser: async ({ name }: { name?: string }) => {
		updateState((draft) => {
			draft.userName = name ?? draft.userName;
		});
		return { data: { status: true }, error: null };
	},
} satisfies {
	useSession: () => Pick<
		ReturnType<typeof realClient.useSession>,
		"data" | "isPending" | "error" | "refetch"
	>;
	updateUser: (
		input: NonNullable<Parameters<typeof realClient.updateUser>[0]>,
	) => Promise<{ data: { status: boolean }; error: null }>;
};
