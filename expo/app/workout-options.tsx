import { Platform } from "react-native";

import { Page, Panel, SectionTitle } from "@/components/app/ui";
import { SegmentedControl, Stepper, Toggle } from "@/components/native";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { playChime, readyChime } from "@/lib/chime";
import { useL } from "@/lib/i18n";
import { askNotificationPermission } from "@/lib/os/notifications";
import { DEFAULT_PAUSE } from "@/lib/rest";
import { setRest, updateSettings, useStore } from "@/lib/store";

/** What happens while training, opened from Options: the rests and the effort. */
export default function WorkoutOptionsScreen() {
  const L = useL();
  const toast = useToast();
  const s = useStore((x) => x.settings);

  return (
    <Page>
      <SectionTitle className="mb-stack">{L("Recuperi", "Rests")}</SectionTitle>
      <Panel className="mb-group gap-item">
        <Toggle label={L("Timer di recupero", "Rest timer")} detail={L("Parte dopo ogni serie", "Starts after each set")} value={s.restOn} onChange={(restOn) => { updateSettings({ restOn }); if (!restOn) setRest(null); }} />
        {s.restOn ? (
          <>
          <Stepper label={L("Tra le serie", "Between sets")} detail={L("Se non indicato", "Unless set")} value={s.restSec} min={15} max={600} step={15} onChange={(restSec) => updateSettings({ restSec })} format={(v) => `${v} s`} />
          <Stepper label={L("Tra gli esercizi", "Between exercises")} detail={L("Dopo l'ultima serie", "After the last set")} value={s.restNextSec ?? 0} min={0} max={600} step={15} onChange={(restNextSec) => updateSettings({ restNextSec })} format={(v) => (v ? `${v} s` : L("Spento", "Off"))} />
          <Toggle
            label={L("Suono", "Sound")}
            detail={L("Tre bip a fine recupero", "Three beeps when the rest ends")}
            value={s.restSound ?? false}
            onChange={(restSound) => {
              updateSettings({ restSound });
              // Heard once, to know what to expect.
              if (restSound) {
                readyChime();
                playChime();
              }
            }}
          />
          {Platform.OS === "web" ? null : (
            <Toggle
              label={L("Notifica", "Notification")}
              detail={L("Anche a schermo bloccato", "Even with the screen locked")}
              value={s.restNotify ?? false}
              onChange={async (restNotify) => {
                updateSettings({ restNotify });
                if (!restNotify || (await askNotificationPermission().catch(() => false))) return;
                updateSettings({ restNotify: false });
                toast.show({ message: L("Notifiche bloccate nelle impostazioni del telefono", "Notifications are blocked in the phone's settings") });
              }}
            />
          )}
          </>
        ) : null}
      </Panel>

      <SectionTitle className="mb-stack">{L("Tipi di serie", "Kinds of set")}</SectionTitle>
      <Panel className="mb-group gap-item">
        <Toggle label={L("Riscaldamento (R)", "Warm-up (W)")} detail={L("Non conta nei totali", "Left out of totals")} value={s.warmOn ?? false} onChange={(warmOn) => updateSettings({ warmOn })} />
        <Toggle label={L("Rest-pause e cluster (RP)", "Rest-pause and cluster (RP)")} detail={L("Pausa breve prima", "Short rest before")} value={s.rpOn ?? false} onChange={(rpOn) => updateSettings({ rpOn })} />
        {s.rpOn && s.restOn ? (
          <Stepper label={L("Pausa prima di RP", "Rest before RP")} value={s.restPauseSec ?? DEFAULT_PAUSE} min={5} max={120} step={5} onChange={(restPauseSec) => updateSettings({ restPauseSec })} format={(v) => `${v} s`} />
        ) : null}
      </Panel>

      <SectionTitle className="mb-stack">{L("Annota lo sforzo", "Log effort")}</SectionTitle>
      <Panel className="gap-item">
        <SegmentedControl
          options={[{ label: L("Spento", "Off"), value: "off" }, { label: "RPE", value: "rpe" }, { label: "RIR", value: "rir" }]}
          value={s.effort ?? "off"}
          onChange={(v) => updateSettings({ effort: v === "off" ? undefined : v })}
        />
        <Text variant="caption">{s.effort === "rpe" ? L("10 = al limite, 8 = ne avevi ancora 2", "10 = all out, 8 = 2 more in you") : s.effort === "rir" ? L("Quante ripetizioni avevi ancora", "How many reps you had left") : L("Quanto è stata dura ogni serie", "How hard each set was")}</Text>
      </Panel>
    </Page>
  );
}
