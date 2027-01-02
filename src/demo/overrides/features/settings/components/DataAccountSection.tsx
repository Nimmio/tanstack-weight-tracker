import { Download } from "lucide-react";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import type * as real from "#/features/settings/components/DataAccountSection";
import { SettingsSection } from "#/features/settings/components/SettingsSection";
import { useWeightUnit } from "#/features/settings/queries";
import { useWeights } from "#/features/weights/queries";
import { downloadWeightCsv } from "#/lib/weight-csv";
import { m } from "#/paraglide/messages";

/** Data section with the CSV export and a note about what the demo leaves out. */
export const DataAccountSection: typeof real.DataAccountSection = () => {
	const { data: entries = [] } = useWeights();
	const unit = useWeightUnit();

	return (
		<SettingsSection
			id="data"
			title={m.demo_settings_data_title()}
			description={m.demo_settings_data_description()}
		>
			<Card>
				<CardContent className="space-y-4">
					<Button
						type="button"
						variant="outline"
						disabled={entries.length === 0}
						onClick={() =>
							downloadWeightCsv("weight-tracker-data.csv", entries, unit)
						}
					>
						<Download className="size-4" aria-hidden="true" />
						{m.export_weights_csv()}
					</Button>
					<p className="text-sm text-muted-foreground">
						{m.demo_settings_hint()}
					</p>
				</CardContent>
			</Card>
		</SettingsSection>
	);
};
