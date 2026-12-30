import { defineNotifications } from "./os/notifications";

export const reminders = defineNotifications({
  send: { label: "Invio allenamenti al trainer" },
  // While the app is open the screen and its own beep say it already.
  rest: { label: "Fine recupero, con suono", interruption: "timeSensitive", whileOpen: "silent" },
  restQuiet: { label: "Fine recupero, senza suono", interruption: "timeSensitive", whileOpen: "silent", sound: false },
});
