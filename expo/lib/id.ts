// The phone has no global crypto; ids only need to be unique across a handful of devices.
const ALPHA = "0123456789abcdefghijklmnopqrstuvwxyz";
export function newId(): string {
  let s = Date.now().toString(36);
  for (let i = 0; i < 10; i++) s += ALPHA[Math.floor(Math.random() * 36)];
  return s;
}
