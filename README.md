# AIRobot

Ogni giorno l'utente accede, avvia il robot (5 minuti) e riceve il saldo + un rendimento casuale tra 1,8% e 2,5% (scelto all'avvio).

Stack: Next.js (App Router) + Supabase (Auth + Postgres) + Tailwind.

## Backend (Supabase)
Progetto Supabase dedicato "AIRobot", separato da "machine". Lo schema è già applicato; i file in `supabase/` servono solo come copia di riferimento (o per ricreare il database da zero):
1. `supabase/00_schema.sql`: tabelle, indici, sicurezza (RLS), permessi e chat in tempo reale.
2. `supabase/01_functions.sql`: funzioni (robot, depositi, prelievi, ticket, admin), trigger di registrazione e job che chiude le corse scadute ogni 10 secondi.

### Primo admin
Registra il tuo account dal sito, poi nel SQL editor di Supabase esegui:
```sql
update public.profiles set role = 'admin' where email = 'tua@email.it';
```

## Avvio
1. `npm install`
2. `.env.local` contiene già URL e chiave pubblica del progetto AIRobot (modello in `.env.local.example`)
3. `npm run dev`

## Regole
- Prova di 3 giorni con 100 crediti di prova (non prelevabili); dopo la prova il robot si usa solo depositando.
- Depositi: l'utente invia la richiesta con l'hash, l'admin la approva e il saldo viene accreditato. Prelievi: l'importo viene trattenuto subito; se rifiutato o annullato viene rimborsato.
- Bonus invito: 0,50 crediti quando l'admin approva il primo deposito dell'amico (una sola volta per amico).
- Gli admin possono avviare il robot senza limite giornaliero; gli altri una volta al giorno.

## Grafica
Tema neon futuristico: palette e token in `app/globals.css` (`--brand` ciano, `--brand2` viola, `--ok`, `--bad`), font Chakra Petch + IBM Plex Sans, logo in `components/Logo.tsx`, animazione del robot in `components/RobotAnimation.tsx`.
