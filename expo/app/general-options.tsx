import { Page, Panel, SectionTitle } from "@/components/app/ui";
import { SegmentedControl, Toggle } from "@/components/native";
import { useL } from "@/lib/i18n";
import { updateSettings, useStore } from "@/lib/store";

/** How the app looks and speaks, and what Home shows, opened from Options. */
export default function GeneralOptionsScreen() {
  const L = useL();
  const s = useStore((x) => x.settings);

  return (
    <Page>
      <SectionTitle className="mb-stack">{L("Lingua", "Language")}</SectionTitle>
      <Panel className="mb-group">
        <SegmentedControl
          options={[{ label: "Auto", value: "auto" }, { label: "Italiano", value: "it" }, { label: "English", value: "en" }]}
          value={s.lang}
          onChange={(lang) => updateSettings({ lang })}
        />
      </Panel>

      <SectionTitle className="mb-stack">{L("Aspetto", "Appearance")}</SectionTitle>
      <Panel className="mb-group">
        <SegmentedControl
          options={[{ label: "Auto", value: "auto" }, { label: L("Chiaro", "Light"), value: "light" }, { label: L("Scuro", "Dark"), value: "dark" }]}
          value={s.theme ?? "auto"}
          onChange={(theme) => updateSettings({ theme })}
        />
      </Panel>

      <SectionTitle className="mb-stack">Home</SectionTitle>
      <Panel>
        <Toggle
          label={L("Pass palestra", "Gym pass")}
          detail={L("La tua tessera, pronta da mostrare", "Your membership card, ready to show")}
          value={s.passOn}
          onChange={(passOn) => updateSettings({ passOn })}
        />
      </Panel>
    </Page>
  );
}
