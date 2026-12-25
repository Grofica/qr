# AR Studio: tehnički pregled i integracija

Ovo je za kasnije, kad budeš razmišljao o postavljanju (deployment) i povezivanju sa nečim drugim.

## Delovi

| Fajl | Šta radi |
|---|---|
| `editor.html` + `editor.js` | Vizuelni editor. Pravi `project.json` i fajlove u `assets/`. Radi u pregledaču, ništa se ne šalje na server. |
| `viewer.html` (u izvozu `index.html`) + `viewer.js` | AR stranica za telefon: čita `project.json`, prepoznaje fotografije kamerom (MindAR), pokreće engine. |
| `engine.js` + `items.js` | Jezgro: efekti na fotografiji, elementi, animacije, čestice, gestovi. Ne zavisi od MindAR-a ni od editora. |
| `project.json` | Ceo sadržaj (fotografije, elementi, efekti, gestovi). Običan JSON, verzija formata je u polju `version`. |
| `assets/` | Slike, video i audio na koje `project.json` upućuje po imenu fajla. |
| `targets.mind` | Unapred pripremljeni "otisci" fotografija za prepoznavanje. Pravi ga editor pri izvozu. Ako nedostaje ili ne odgovara, stranica ih napravi u telefonu (sporije prvi put). |

## Oblik project.json (skraćeno)

```json
{
  "format": "ar-studio", "version": 1, "name": "Naziv",
  "targets": { "file": "targets.mind", "key": "foto.jpg:1100x1466|..." },
  "cards": [{
    "id": "dragon", "name": "Dragon voće", "image": "dragon_foto.jpg",
    "effects": [ { "type": "waves", "rect": [0.1,0.4,0.9,0.8], "mode": "water", "strength": 0.008 }, { "type": "ripple" } ],
    "gestures": [ { "on": "doubletap", "target": "photo", "do": "hearts" } ],
    "items": [{
      "id": "b1", "type": "bubble", "text": "Nama se nije svidelo",
      "x": 1.12, "y": 0.86, "w": 0.5, "rot": 0, "opacity": 1,
      "enter": { "anim": "pop", "from": "photo", "delay": 3200, "dur": 600 },
      "idle": { "anim": "bob" },
      "exit": { "after": 8000, "dur": 500 },
      "trigger": { "on": "auto" },
      "gestures": [ { "on": "tap", "do": "hearts" } ],
      "draggable": false, "scalable": false, "rotatable": false
    }]
  }]
}
```

* `x`, `y`: središte elementa u razmerama fotografije. `0..1` je unutar fotografije, van toga je pored nje. `y` se meri u delovima visine.
* `w`: širina u delovima širine fotografije.
* Tipovi elemenata: `image`, `video`, `text`, `bubble`, `panel`, `pages`, `button`, `shape`, `particles`, `audio`. Polja svakog tipa su opisana u `items.js` (`ARStudio.SCHEMA`), isto odatle editor pravi formulare.
* Efekti na fotografiji: `waves` (voda, njihanje, žele; do 4 regiona), `sparkle`, `shimmer`, `breath`, `glow`, `colorpop`, `ripple`.
* Okidači (`trigger.on`): `auto`, `tap`, `doubletap`, `longpress`, `swipe-*`, `shake`, `after` (posle drugog elementa).
* Gestovi i akcije: `ARStudio.GESTURES` i `ARStudio.ACTIONS`. Moguće akcije između ostalog: srca, konfete, talas na slici, puštanje/pauza/zvuk videa, sledeća strana, prikaži/sakrij/prebaci element, otvori link, zvuk, vibracija.
* Video: ceo i u originalnom odnosu strana kad je `ratio` 0 ili ga nema. `startOn`: `auto` (počinje sam) ili `touch` (tek kad ga dodirneš ili priđeš prstom). Na kartici `videoMode`: `exclusive` (svira samo jedan: poslednji dodirnut, sa zvukom, ostali staju) ili `independent` (svaki za sebe).

## Postavljanje

1. Editor: izvezi zip, raspakuj, prevuci folder na https://app.netlify.com/drop (ili GitHub Pages / bilo koji statički hosting). Treba HTTPS, inače telefon ne daje kameru.
2. Link otvori na telefonu, "Pokreni AR kameru".
3. Fotografije za štampu su u `assets/`.

Nema servera ni baze: sve su statički fajlovi.

## Gde se kasnije može povezati

* **Drugi izvor sadržaja:** `viewer.html?project=https://tvoj-server/nesto/project.json`. Fajlovi iz `assets/` se traže pored tog JSON-a, a ime fajla može biti i pun URL (`https://...`). Dakle sadržaj može da dolazi iz CDN-a, CMS-a ili iz sopstvenog API-ja koji vraća isti JSON.
* **Ugradnja u svoju stranicu ili aplikaciju:** otvori `viewer.html?card=<id>` u iframe-u (potrebna je dozvola `allow="camera"`), ili uključi `engine.js` i `items.js` i koristi `new ARStudio.Card(cfg, env)` na bilo kom THREE sceni. `env` je `{ assetUrl(key), images, layoutMode:false, hooks:{ toast, link, relayout, nextCard } }`.
* **Kukice (hooks):** `hooks.link(url)` se zove kad element otvara link: tu se može dodati brojanje dodira, analitika, sopstveni ruter.
* **Više fotografija:** svaka fotografija je jedna "kartica". Praktično ograničenje je veličina `targets.mind` i vreme pripreme; desetine fotografija je realno, stotine traže podelu na više kolekcija (više `project.json` fajlova).
* **Menjanje bez editora:** `project.json` je običan tekst, može da se menja ručno ili skriptom; editor ga ponovo učita kroz "Otvori projekat".
* **Biblioteke:** A-Frame 1.5.0 i MindAR 1.2.5 se učitavaju sa cdn.jsdelivr.net. Za rad bez interneta ili sa sopstvenog servera, preuzmi ih i promeni dve `<script>` linije u `index.html`.

## Poznata ograničenja

* Kamera radi samo u običnom pregledaču preko HTTPS (Chrome, Safari). Unutar nekih aplikacija (na primer ugrađeni pregledači) kamera nije dostupna.
* Zvuk i video mogu da krenu tek posle prvog dodira (pravilo pregledača); video kreće bez zvuka, dodir uključuje zvuk.
* Protresanje telefona na iPhone-u traži dozvolu koju stranica traži pri pokretanju.
* Video sa telefona u H.265 (HEVC) neki pregledači ne puštaju; najsigurniji je H.264 mp4.
* Dobra fotografija za prepoznavanje ima dosta detalja i kontrasta. Glatke ili ponavljajuće slike se loše prepoznaju.

## Hologram (po Z osi)
Svaki element može imati `tilt` (0 do 90, stepeni), `zoff` (visina iznad fotografije, deo širine fotke) i `face` (podrazumevano true).
Kad je `tilt` veći od 0, `x`/`y` je tačka na fotografiji gde element "stoji" (donja ivica), a element se uspravlja iz ravni fotke po Z osi.
Sa `face` aktivnim okreće se ka kameri (engine čita `Studio.viewCam`, viewer ga postavlja svaki frejm).
U editoru: Raspored → Hologram, i dugme "3D pregled" za gledanje iskosa.

## Animacije kao u PowerPoint-u
`enter.anim`: none, fade, fly (smer = `enter.from`), rise, sink, fall, wipe-l/r/t/b, stretch, grow-turn, pop, zoom, grow, flip, spin, drop, bounce, wobble.
`enter.easing`: out, lin, inout, back, elastic, bounce. `exit.anim` (+ `exit.from`): isti izbor, ili "same" (pojavljivanje unazad).
Start: trigger auto = sa prethodnim, after = posle izabranog elementa, tap = na dodir.

## YouTube
Element tipa `youtube`: `{url, title, w, radius, shadow}`. U AR-u je sličica sa dugmetom; dodir (akcija `youtube`) otvara video preko celog ekrana (youtube-nocookie embed, `Studio.youtube(url)`). Sličica se učitava sa i.ytimg.com, potreban je internet.

## Uvećavanje slike / videa
Svaka slika i svaki video (i kad je samo jedan) može da se uveća preko celog ekrana: slika na dodir, video na dvostruki dodir (dvostruki dodir radi i na slici). Slika se u uvećanju štipa i povlači, dvostruki dodir je 2,5x. Po elementu se isključuje kvačicom "Uveća se preko celog ekrana" (`zoom:false`). Ako slika ima pravu akciju na dodir (link, YouTube...), dodir radi nju, a uvećanje ostaje na dvostruki dodir.

## Trajanja i glađenje
Podrazumevano ulaz traje 2000 ms, izlaz 1500 ms (`animV2` u fotografiji označava da je starije projekte već prevelo). Na kameri se poza fotografije ublažava: mirno stoji bez drhtanja, a brz pokret prati odmah.

## Štipanje i uvećanje videa
Sve slike i svi video snimci su podrazumevano skalabilni sa dva prsta (`scalable:true`, 0,3x do 4x; pri ponovnom skeniranju se vrate na početnu veličinu). Uvećanje videa preko celog ekrana koristi isti video element (bez drugog dekodiranja), pa ne opterećuje telefon.

## Učitavanje videa
U pregledu i na telefonu svaki video na početku učitava samo osnovne podatke (preload=metadata), a ceo se učitava tek kad njegova fotografija dođe na red. Tako 10+ videa ne zagušuje telefon. U editoru je i dalje sve učitano radi pregleda.
