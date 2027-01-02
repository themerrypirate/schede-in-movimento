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
        <Toggle label={L("Timer di recupero", "Rest timer")} detail={L("Parte da solo dopo ogni serie segnata", "Starts on its own after each logged set")} value={s.restOn} onChange={(restOn) => { updateSettings({ restOn }); if (!restOn) setRest(null); }} />
        {s.restOn ? (
          <>
          <Stepper label={L("Tra le serie", "Between sets")} detail={L("Se l'esercizio non ha il suo", "When the exercise has none of its own")} value={s.restSec} min={15} max={600} step={15} onChange={(restSec) => updateSettings({ restSec })} format={(v) => `${v} s`} />
          <Stepper label={L("Rest-pause e cluster", "Rest-pause and cluster")} detail={L("Prima delle serie segnate RP: in allenamento, due tocchi sul loro numero", "Before sets marked RP: while training, tap their number twice")} value={s.restPauseSec ?? DEFAULT_PAUSE} min={5} max={120} step={5} onChange={(restPauseSec) => updateSettings({ restPauseSec })} format={(v) => `${v} s`} />
          <Stepper label={L("Tra gli esercizi", "Between exercises")} detail={L("Dopo l'ultima serie. Se spento, recupero normale", "After the last set. When off, the normal rest")} value={s.restNextSec ?? 0} min={0} max={600} step={15} onChange={(restNextSec) => updateSettings({ restNextSec })} format={(v) => (v ? `${v} s` : L("Spento", "Off"))} />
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

      <SectionTitle className="mb-stack">{L("Annota lo sforzo", "Log effort")}</SectionTitle>
      <Panel className="gap-item">
        <SegmentedControl
          options={[{ label: L("Spento", "Off"), value: "off" }, { label: "RPE", value: "rpe" }, { label: "RIR", value: "rir" }]}
          value={s.effort ?? "off"}
          onChange={(v) => updateSettings({ effort: v === "off" ? undefined : v })}
        />
        <Text variant="caption">{L("Dopo ogni serie puoi dire quanto è stata dura. Se non vuoi, vai avanti e basta. Il trainer lo vede quando gli mandi gli allenamenti.", "After each set you can say how hard it was, or just carry on. Your trainer sees it in the workouts you send.")}</Text>
        <Text variant="caption">{L("RPE è un voto: 10 se non ne facevi un'altra, 8 se te ne restavano due.", "RPE is a score: 10 if you had no rep left, 8 if you had two.")}</Text>
        <Text variant="caption">{L("RIR conta le ripetizioni che ti restavano: 0, 1, 2…", "RIR counts the reps you had left: 0, 1, 2…")}</Text>
      </Panel>
    </Page>
  );
}
