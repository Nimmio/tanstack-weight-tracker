import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProfileSecuritySection } from "./ProfileSecuritySection";

vi.mock("./NameForm", () => ({
	NameForm: ({ initialName }: { initialName: string }) => (
		<div>Name form {initialName}</div>
	),
}));

vi.mock("#/features/auth/components/ChangeEmailForm", () => ({
	ChangeEmailForm: ({ emailConfigured }: { emailConfigured: boolean }) => (
		<div>Email form {String(emailConfigured)}</div>
	),
}));

vi.mock("#/features/auth/components/ChangePasswordForm", () => ({
	ChangePasswordForm: () => <div>Password form</div>,
}));

vi.mock("#/features/auth/components/ActiveSessionsCard", () => ({
	ActiveSessionsCard: () => <div>Sessions card</div>,
}));

describe("ProfileSecuritySection", () => {
	it("renders the profile heading, name, email, password, and sessions", () => {
		render(<ProfileSecuritySection userName="Ada" emailConfigured />);

		expect(
			screen.getByRole("heading", { level: 2, name: "Profile & security" }),
		).toBeInTheDocument();
		expect(screen.getByText("Name form Ada")).toBeInTheDocument();
		expect(screen.getByText("Email form true")).toBeInTheDocument();
		expect(screen.getByText("Password form")).toBeInTheDocument();
		expect(screen.getByText("Sessions card")).toBeInTheDocument();
	});
});
