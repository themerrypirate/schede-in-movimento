import { defineNotifications } from "./os/notifications";

export const reminders = defineNotifications(
  {
    // While the app is open the screen and its own beep say it already; away from it the notification makes the same three beeps.
    restBeeps: { label: "Fine recupero, con suono", interruption: "timeSensitive", whileOpen: "silent", sound: "rest.wav" },
    restQuiet: { label: "Fine recupero, senza suono", interruption: "timeSensitive", whileOpen: "silent", sound: false },
  },
  // "rest" rang with the phone's own sound; "send" reminded people to send workouts to the trainer.
  { retired: ["rest", "send"] },
);
