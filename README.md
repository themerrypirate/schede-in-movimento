# Schede in Movimento

Vorrei che mi creassi un'app Android per gli allenamenti. Ne ho una che mi piace ma ha troppe cose: la vorrei più "pulita" e adatta alle mie esigenze, senza le funzioni che non mi interessano. Questa è l'app che uso e che vorrei prendere come impronta: https://github.com/InlitX/GymMane/releases/tag/v2.10.0 (GymMane, gym log offline per Android).

Decisioni prese:
- App Android **nativa**, da installare sul telefono senza pubblicarla sullo store (Install → Try on Android).
- Versione per **iPhone da browser**, installabile nella schermata Home. In futuro la pubblicherò gratis su GitHub Pages con il mio account GitHub, quindi niente che la leghi al backend di Lovable.
- **Nessun account**, nessun server: i dati restano sul telefono.
- Lingue: **italiano e inglese**.

Funzioni da tenere:
- Schede di allenamento
- Mappa dei muscoli
- Libreria esercizi
- Sessione con timer di recupero, ma deve essere un'opzione **on/off**
- Progressi e storico
- Misure corporee

Funzioni da NON includere: alimentazione e tutto il resto di GymMane (diario, luoghi, widget, smartwatch, ecc.).

Funzione personal trainer (senza account e senza server, anche per più trainer, nessuno dipende dal mio account GitHub):
- Il trainer scarica l'app, prepara la scheda, preme "Condividi" e manda un link al cliente, per esempio su WhatsApp. La scheda è compressa dentro il link (nella parte dopo il #, che non arriva a nessun server).
- Su Android il link apre l'app e chiede di importare la scheda. Su iPhone apre la versione browser, che la importa allo stesso modo.
- Se il trainer modifica la scheda e manda un nuovo link, l'app riconosce che è la stessa scheda aggiornata e la sostituisce, senza duplicarla.
- Monitoraggio: il cliente preme "Invia al trainer" e manda un link con gli allenamenti fatti dall'ultimo invio (esercizi, serie, pesi, ripetizioni, note). L'app del trainer li aggiunge al cliente giusto e mostra storico e progressi per ogni persona che segue, senza doppioni se lo stesso periodo arriva due volte. Se i dati sono troppi per un link, si inviano come file. Promemoria facoltativo tipo "Non mandi i tuoi allenamenti da 7 giorni".
- L'indirizzo base dei link punta alla versione browser che pubblicherò su GitHub Pages: rendilo facile da configurare.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/02f6064b-fb59-4d35-9fa0-800e95aa0f0a).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
