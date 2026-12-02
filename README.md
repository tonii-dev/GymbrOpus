# GymbrOpus

Web app per il tuo Upper A: il telefono sul pacco pesi conta le rep, misura la velocità di spinta, la durata della discesa e la perdita di velocità verso il cedimento, e ti guida con la voce (su / tieni / giù).

**Online:** https://tonii-dev.github.io/GymbrOpus/

## Sull'iPhone
1. Apri il link in **Safari**.
2. Condividi → **Aggiungi alla schermata Home** (così funziona come un'app, anche offline, e Safari non cancella i dati).
3. In una serie su macchina: **Traccia col telefono** → appoggia il telefono sulla piastra in cima al pacco → **Inizia** → consenti l'accesso ai sensori.
4. Cuffie consigliate per i comandi vocali.

## Sviluppo (serve Node.js 20+)
```
npm install
npm run dev      # server locale
npm test         # test del motore delle rep su serie simulate (npx tsx scripts/sweep.ts ne prova 120)
npm run build    # crea dist/
```

Ogni push su `main` fa partire i test e pubblica l'app su GitHub Pages (`.github/workflows/deploy.yml`).
Per i sensori dell'iPhone serve HTTPS: prova sul link pubblicato, non in locale.

## Struttura
- `src/lib/sensor/engine.ts` — rilevamento rep: calibrazione della gravità, filtro, integrazione con reset a velocità zero e correzione della deriva, macchina a stati delle fasi.
- `src/lib/sensor/simulator.ts` — serie realistiche simulate (usate da test e dal tasto "Simula una serie").
- `src/lib/analytics.ts` — progressione dei carichi, massimale stimato, serie per muscolo, rep stimolanti.
- `src/components/three/` — scene 3D (pacco pesi live, corpo con il volume settimanale).
- `src/screens/` — Oggi, Allenamento, Serie live, Progressi, Impostazioni.
