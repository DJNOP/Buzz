# Signal Sprint: fire robotter, to baner (prototype)

To visuelle forslag til den samme runde. Prototypen er ikke en del af selve spillet, og ingen af banerne er valgt.

Hver robot står ved en stjernevælger med fem låse, én for hver knap på telefonen. Den lås, der er næste mål, lyser selv i
knappens farve: lilla øverst, rød og blå i midten, gul og grøn nederst. Der er ingen skilte, tegn eller farvenavne i billedet.
Er spilleren på pause eller væk, er alle låse mørke. Robotten fører grebet hen til låsen for den knap, spilleren faktisk trykkede på.

- **A · Stormslusen:** rigtig lås giver efter, skralden drejer ét hak, og én lamel mere lukker mod stormen.
  Forkert lås holder, grebet springer tilbage, og vandet slår robotten tilbage. Lamellerne bliver, hvor de er.
- **B · Spejltaget:** rigtig lås giver efter, spejlet rammer modtageren og tænder ét blad mere.
  Forkert lås holder, spejlet vipper skævt, og lyset går forbi. Bladene bliver, som de er.

## Se og optag

Åbn `index.html` direkte i Edge, vælg bane, og tryk `Afspil`. Runden varer 36,5 s og er den samme i begge baner.
`Fuld skærm` viser den faste runde som et rent 16:9-billede uden point, navne og tid. I et levende spil bliver de stående. Mellemrum starter forfra, og Esc lukker. `Lyd` er slået fra, til du trykker.
Skal mappen kopieres, så tag hele `prototypes/` med. Til optagelse kan `signalArenas.seek(sekunder, 'A' | 'B')`
og `signalArenas.play()` bruges i konsollen.

Lyden kan lægges i din egen lydgraf, også en `OfflineAudioContext`:
`signalArenas.strike(context, tid, udfald, 'A' | 'B')`. Udfaldene står i `signalArenas.state().outcomes`, og hånden
rammer låsen `signalArenas.contact` sekunder efter udfaldets tid.

Den faste runde ligger i `tape.js` og er spillets egne regler kørt på opdigtede tryk, ikke en optagelse af rigtige spillere.

## Spil selv

Kræver Node 24. Fra projektets rod:

```powershell
npm.cmd ci                                                                     # første gang i en ny kopi
npm.cmd run build --workspace @party-game/shared
node --import tsx prototypes/signal-sprint-arenas/live.ts                      # kun denne computer
node --import tsx prototypes/signal-sprint-arenas/live.ts --lan=192.168.x.x    # rigtige telefoner på samme netværk
```

Åbn adressen, der skrives, og tryk `Spil selv`. Scan koden, skriv et navn, og tryk `Start runden`.
`--lan` skal være computerens egen private adresse; en forkert værdi viser de mulige. Der lyttes kun på den adresse.
Kan telefonen ikke komme på, så tjek Windows' firewall. Prøven ændrer den ikke.

## Sådan hænger det sammen

Spillets egen server afgør point, fejl, pauser og tid, og telefonen er den uændrede controller fra `apps/controller`.
`timeline.ts` bestemmer kun, hvornår der trykkes i den faste runde, og skriver `tape.js`. `arena.js` gør serverens
beskeder og den trykkede knap til bevægelse, `scene.js` tegner, og `live.ts` er den lokale server.

## Kilde og test

[`arena.js`](arena.js) omsætter serverens udfald og den valgte knap til handling.
[`scene.js`](scene.js) tegner signalet og robotterne. Brug
[`browser.cjs --signal`](tests/browser.cjs) til at måle farven i det viste
billede. Prøven kontrollerer også, at slukkede låse ikke ligner aktive signaler.
Med [`geometry.cjs --kontrol`](../robot-motion/tests/geometry.cjs) kan du se,
at en indsat arm i robottens eget ben bliver afvist.

## Kontrol, fra projektets rod

```powershell
node --import tsx prototypes/signal-sprint-arenas/timeline.ts             # skriver tape.js igen
node --import tsx prototypes/signal-sprint-arenas/tests/arena.ts          # regler, silhuetter og geometri ved 60 Hz (langsom)
node --import tsx prototypes/signal-sprint-arenas/tests/arena.ts --hz=12  # hurtig udgave
$env:PLAYWRIGHT = '<mappe med playwright>'
node prototypes/signal-sprint-arenas/tests/browser.cjs                    # Edge, optagelse og fire telefoner; --lan=<adresse> kan tilføjes
node prototypes/signal-sprint-arenas/tests/browser.cjs --signal           # kun låsenes farve, målt i det viste billede
node prototypes/signal-sprint-arenas/tests/browser.cjs --live             # kun de fire telefoner
node prototypes/robot-motion/tests/geometry.cjs --kontrol                 # viser, at målingen afviser en arm i eget ben
```

Kun browsertesten kræver Playwright og Edge; Playwright er ikke en del af projektet. Dens fire telefoner er efterlignet i
browseren på samme computer. Rigtige telefoner, kamera og fjernsyn over `--lan` skal prøves for sig.

Signalet er kun farve. Hver farve har en fast plads på vælgeren, men pladserne svarer ikke til telefonens knapper.
Det er ikke afprøvet, om signalet kan læses uden farvesyn.

Overarmen må kun nå ind i robottens egen krop ved skulderen. Geometritesten måler ikke hoftesamlinger, antenner og Fjeders hale, eller en hånd mod sin egen stang.
