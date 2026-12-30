import { defineNotifications } from "./os/notifications";

export const reminders = defineNotifications({
  send: { label: "Invio allenamenti al trainer" },
  rest: { label: "Fine recupero", interruption: "timeSensitive" },
});
