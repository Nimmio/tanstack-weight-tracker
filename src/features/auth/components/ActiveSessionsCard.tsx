import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card";
import { Skeleton } from "#/components/ui/skeleton";
import { formatDate } from "#/lib/format";
import { m } from "#/paraglide/messages";
import {
	useRevokeOtherSessions,
	useRevokeSession,
	useSessions,
} from "../queries";

/**
 * Lists active sessions with device, last-used date, and a current badge, and
 * lets the user sign out one session or all other sessions.
 *
 * @returns The active sessions card.
 */
export function ActiveSessionsCard() {
	const sessions = useSessions();
	const revokeSession = useRevokeSession();
	const revokeOthers = useRevokeOtherSessions();
	const router = useRouter();
	const queryClient = useQueryClient();
	const data = sessions.data ?? [];

	const signOutSession = async (id: string) => {
		try {
			const result = await revokeSession.mutateAsync(id);
			if (result.current) {
				queryClient.clear();
				await router.invalidate();
				await router.navigate({ to: "/login" });
				return;
			}
			toast.success(m.session_revoked());
		} catch {
			toast.error(m.session_revoke_error());
		}
	};

	const signOutOthers = async () => {
		try {
			await revokeOthers.mutateAsync();
			toast.success(m.sessions_revoked_others());
		} catch {
			toast.error(m.session_revoke_error());
		}
	};

	return (
		<Card>
			<CardHeader>
				<CardTitle className="text-base">{m.active_sessions_title()}</CardTitle>
			</CardHeader>
			<CardContent className="space-y-3">
				<p className="text-sm text-muted-foreground">
					{m.active_sessions_description()}
				</p>
				{sessions.isLoading ? (
					<Skeleton className="h-24 w-full" />
				) : sessions.isError ? (
					<div className="flex flex-wrap items-center gap-3 text-sm">
						<p className="text-muted-foreground">{m.query_error()}</p>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => void sessions.refetch()}
						>
							{m.retry()}
						</Button>
					</div>
				) : (
					<>
						<ul className="space-y-2">
							{data.map((session) => (
								<li
									key={session.id}
									className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2"
								>
									<div className="min-w-0 space-y-1">
										<div className="flex flex-wrap items-center gap-2">
											<span className="truncate text-sm font-medium">
												{session.device ?? m.session_device_unknown()}
											</span>
											{session.current ? (
												<Badge variant="secondary">{m.current_session()}</Badge>
											) : null}
										</div>
										<p className="text-xs text-muted-foreground">
											{m.session_last_used({
												date: formatDate(
													session.updatedAt.slice(0, 10),
													"medium",
												),
											})}
										</p>
									</div>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={revokeSession.isPending}
										onClick={() => void signOutSession(session.id)}
									>
										{m.sign_out()}
									</Button>
								</li>
							))}
						</ul>
						{data.length > 1 ? (
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={revokeOthers.isPending}
								onClick={() => void signOutOthers()}
							>
								{m.sign_out_other_sessions()}
							</Button>
						) : null}
					</>
				)}
			</CardContent>
		</Card>
	);
}
