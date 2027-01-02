import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	AlertDialog,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "./alert-dialog";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
	DialogTrigger,
} from "./dialog";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerTitle,
	DrawerTrigger,
} from "./drawer";

// The global setup replaces this component for all other tests.
vi.unmock("#/components/ui/dismiss-success-toasts");

const titles = () =>
	toast.getToasts().map((item) => ("title" in item ? item.title : undefined));

const dialogs = {
	dialog: (
		<Dialog>
			<DialogTrigger>Open</DialogTrigger>
			<DialogContent>
				<DialogTitle>Title</DialogTitle>
				<DialogDescription>Description</DialogDescription>
			</DialogContent>
		</Dialog>
	),
	drawer: (
		<Drawer>
			<DrawerTrigger>Open</DrawerTrigger>
			<DrawerContent>
				<DrawerTitle>Title</DrawerTitle>
				<DrawerDescription>Description</DrawerDescription>
			</DrawerContent>
		</Drawer>
	),
	"alert dialog": (
		<AlertDialog>
			<AlertDialogTrigger>Open</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogTitle>Title</AlertDialogTitle>
				<AlertDialogDescription>Description</AlertDialogDescription>
			</AlertDialogContent>
		</AlertDialog>
	),
};

describe("DismissSuccessToasts", () => {
	afterEach(() => {
		toast.dismiss();
	});

	it.each(Object.entries(dialogs))(
		"closes plain success toasts when the %s opens",
		async (_name, element) => {
			render(element);
			toast.success("Saved");
			toast.success("Deleted", {
				action: { label: "Undo", onClick: () => {} },
			});
			toast.error("Failed");
			toast.loading("Working");
			expect(titles()).toHaveLength(4);

			fireEvent.click(screen.getByRole("button", { name: "Open" }));

			await waitFor(() =>
				expect(titles()).toEqual(["Deleted", "Failed", "Working"]),
			);
		},
	);

	it("keeps success toasts raised while a dialog is open", async () => {
		render(dialogs.dialog);
		fireEvent.click(screen.getByRole("button", { name: "Open" }));
		await screen.findByRole("dialog");

		toast.success("Saved");

		expect(titles()).toEqual(["Saved"]);
	});
});
