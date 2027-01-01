# Bozze per il nuovo repository di Forge

Solo su questo ramo, da non unire a `main`.

- `icona/`: le tre varianti (ambra, arancione, notte), quadrate 1024.
- `repository/`: README in inglese e immagini (`docs/`). Per rifarle: export web dell'app, poi `node shots.js <export> <cartella>` (schermate, scure e chiare, con dati inventati) e `node banners.js <cartella>` (copertina e due fasce; l'icona è presa da `docs/icon.svg`). Le immagini di RepDB si possono mostrare solo dentro una schermata vera dell'app, con il credito nel README (FAQ del loro repository, letta il 1 gennaio 2027); mai i file da soli. `train.webp` è animata: due fotogrammi con le due pose.
- `profilo/`: simbolo e banner del profilo GitHub; `mod.js` li disegna.
- Pulsanti Obtainium e Fonte nel README: i link usano il nome provvisorio `themerrypirate/forge` (due punti da cambiare se il nome cambia) e funzionano solo quando il repository è pubblico con una release che contiene l'APK. I due badge sono quelli ufficiali, non modificati: tenerli alti uguali (80). Il link di Fonte richiede Fonte 0.1.23; formato e regole in `docs/add-link.md` di Turtlecute33/Fonte.
- Licenza (scelta da Merry il 1 gennaio 2027): `LICENSE` è il testo ufficiale della GPL-3.0, da non modificare; `NOTICE.md` dice cosa resta fuori (nome, icona, immagini) e contiene l'eccezione per le librerie Google dell'app Android. Se quelle librerie vengono tolte dall'app, togliere anche l'eccezione e la frase nel README.
