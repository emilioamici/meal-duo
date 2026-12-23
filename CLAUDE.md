# Regole del progetto

## Rilasci: versione e «Novità» a ogni PR
Ogni PR verso `main` (cioè ogni deploy):
1. aumenta di UNO l'ultimo numero della versione `2.0.N` in `package.json` e `package-lock.json` (`npm version <nuova> --no-git-tag-version`);
2. aggiunge in cima a `src/data/releases.ts` una voce `{ version, date, title, items }` con cosa è cambiato per chi usa l'app (non per chi sviluppa), in italiano e in inglese;
3. se la PR è un'aggiunta a una PR ancora aperta, la versione resta quella di quella PR e si aggiorna la sua voce.

Si passa a `3.0.0` solo quando lo decide il proprietario. I test (`src/data/releases.test.ts`) e il workflow *Versione aumentata* controllano che versione e voce coincidano e che la versione sia aumentata. Dettagli in README, «Versioni e Novità».

## Interfaccia: Material 3
- Colori, forme, testo e movimento solo dai token (`src/styles/`): nessun colore scritto a mano nei componenti. `md-tokens.css` e `icons.tsx` sono generati (`npm run theme`, `npm run symbols`): non si modificano a mano.
- Il tema scuro è nero neutro, mai marrone (`src/styles/tokens.test.ts` lo controlla insieme ai contrasti). Dettagli in README §11.

## Altro
- Il merge delle PR lo fa il proprietario: ci si ferma alla PR.
- Testi dell'app in italiano dentro `t('…')`, con la traduzione in `src/i18n/en.ts` (i test lo verificano).
