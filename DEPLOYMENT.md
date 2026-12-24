# Market Scanner V2 — deployment guide (Serbian)

## 0. Šta je dostavljeno

V2 je dodatak postojećem javnom repozitorijumu
https://github.com/wolfscanai/Market-Scanner. V1 ostaje netaknut.

- market_scanner_v2.html — samostalni HTTPS frontend.
- backend/worker.mjs — Cloudflare Worker i persistentni dnevni limit (SQLite Durable Object).
- backend/wrangler.jsonc — konfiguracija backend-a, AI_ENABLED=false.
- backend/worker.test.mjs — lokalni testovi sa simuliranim OpenAI odgovorom.
- .gitignore — sprečava slučajno dodavanje tipičnih fajlova sa tajnama.

Nisu kreirani nalozi, nije aktiviran hosting niti naplata i nije poslat nijedan
stvarni AI zahtev. Backend nije deploy-ovan. V2 će raditi sa kamerom
odmah nakon objave; realni AI tek posle odobrenog povezivanja OpenAI API naloga.

## 1. GitHub Pages — napravi V2 bez troška

1. Otvori repo, granu main. V2 frontend i backend source su u repozitorijumu.
2. Ostavi market_scanner_v1.html kao rezervu.
3. GitHub Pages služi statične fajlove; ne pokreće Worker. Ne dodaj lokalne secrets fajlove.
4. Sačekaj uspešan Pages deployment i otvori:
   https://wolfscanai.github.io/Market-Scanner/market_scanner_v2.html
5. Start camera → Allow. Tap to scan bez backend-a prikazuje lokalni kadar.
   Testiraj kameru, Flip, Scan item i Stop camera. AI je tada namerno nedostupan.

## 2. Pripremi Cloudflare Worker na Free planu, bez AI troška

Radi sa računara (Windows PowerShell ili terminal), sa Node.js 24 LTS ili
drugom aktuelnom podržanom verzijom. Cloudflare Workers Free podržava
SQLite-backed Durable Objects u granicama besplatnog plana. Proveri da nalog
ostaje na Free planu. Ako se pojavi zahtev za plaćeni plan, stani.

Otvori terminal u folderu backend/ iz raspakovane arhive, zatim:

    node --test worker.test.mjs
    npx wrangler@4 login
    npx wrangler@4 deploy

Prijavi se na svoj Cloudflare nalog preko zvaničnog OAuth prozora. Ako
Cloudflare zatraži da napraviš workers.dev poddomen, odaberi besplatan
poddomen. Wrangler ispisuje HTTPS adresu Worker-a. Ako ime worker-a ne može
da se koristi, promeni samo property "name" u wrangler.jsonc.

Generiši poseban nasumičan token od 32 bajta na svom računaru:

    node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"

Sačuvaj ga privatno (password manager). Nemoj ga poslati u chat, uploadovati
na GitHub ili uneti u izvorni kod. Postavi kao Cloudflare secret:

    npx wrangler@4 secret put SCANNER_TOKEN

Kada CLI zatraži vrednost, nalepi generisani token. U aplikaciji na telefonu:
AI connection settings → Worker root HTTPS URL → Scanner access token.
Označi saglasnost i Connect AI. Očekivano: "Backend reachable. AI is disabled
by the owner." Ovo proverava konekciju bez slanja slike ili plaćenog poziva.
Ne postavljaj OpenAI key na frontend ili u GitHub Secrets za ovaj workflow.
Ne upisuj token u wrangler.jsonc.

## 3. STOP: Potrebno je tvoje odobrenje za OpenAI API

ChatGPT Plus nije API kredit. API pozivi se naplaćuju nezavisno.
Ne kupuj kredit i ne uključuj AI_ENABLED pre nego što odobriš budžet.
Model je GPT-5.4 mini, koji podržava image input i Structured Outputs.
Model može da se promeni server-side (proveri kompatibilnost pre promene).
U ovoj verziji nema plaćenog web search / marketplace API poziva.

Tek kada odobriš upotrebu:
1. U https://platform.openai.com/ napravi poseban projekat za Market Scanner.
   Proveri billing, cene i pristup modelu. Definiši budžet/alerts, ograniči key
   na Responses API ako je moguće. Project budget može biti upozorenje, ne
   nužno hard stop; limit aplikacije služi kao dodatna zaštita.
2. Kreiraj projektni API ključ. Ne šalji ga meni niti u javni repo.
3. U backend/ folderu unesi:

       npx wrangler@4 secret put OPENAI_API_KEY

   Nalepi ključ tek na sigurni prompt. Ovo ga čuva na Worker-u.
4. U backend/wrangler.jsonc promeni AI_ENABLED na "true". Ostavi dnevni
   limit 20 (maksimum koji kod dozvoljava je 100). Sačuvaj pa pokreni:

       npx wrangler@4 deploy

5. Na telefonu ponovo otvori V2, Connect AI i Start camera. Tap to scan,
   usmeri kameru ka jednoj stvari, drži mirno i pritisni Scan item.
6. Live scan → Start auto analysis ponavlja analizu sa razmakom od
   najmanje 20 s nakon završenog uspešnog poziva, sve dok postoji kvota.
   Manual i Live koriste istu kvotu. Povratak sa druge aplikacije zahteva
   ponovno pokretanje kamere.

## 4. Market research — kako koristiti

AI daje marku, model, kategoriju, okvirnu eru, vidljivo stanje,
kvalitativnu samoprocenu pouzdanosti i predlog koju oznaku proveriti.
Nije autentifikator; test funkcionalnosti i originalnosti je fizički.

Klikni eBay sold listings za ostvarene cene (ako su dostupne u prikazanim
rezultatima), eBay active i Catawiki za međunarodno tržište, KP i Limundo
za domaće. KP, Limundo i Catawiki linkovi su Google site-pretrage,
ne autorizovane direktne integracije. Unesi porediv raspon cena u EUR,
kupovnu cenu i troškove u RSD. Calculator prikazuje oba valutna raspona i
potencijalnu neto zaradu. Menjaj kurs prema stvarnom kursu dana; 117.2 je
samo početni primer. Ne mešaj cene aktivnih oglasa sa realizovanim prodajama.
Pri automatskom novom skenu brišu se prethodne ručno unete cene da ne bi
bile pripisane drugom predmetu; za valuaciju prvo zaustavi auto.

## 5. Bezbednost i zaustavljanje

- Frontend ima samo URL Worker-a; token se unosi ručno i drži u memoriji
  tokom sesije. API key postoji isključivo kao Worker secret.
- Worker zahteva zaseban Bearer token, CORS za https://wolfscanai.github.io,
  ograničenje sadržaja i JPEG format. CORS nije autentifikacija; svako ko
  zna token može pozvati backend. Zbog deljenog GitHub Pages origin-a ne
  otvaraj nepouzdane aplikacije pod tim istim origin-om.
- Server-side globalna persistentna SQLite kvota je 20 pokušaja/UTC dan,
  minimum 15 s između prihvaćenih pokušaja; greške pružaoca usluge takođe
  troše kvotu. Ovo nije garantovan monetarni limit. Worker ne retry-uje
  AI pozive. Ograničen je broj izlaznih tokena i veličina ulaza.
- Aplikacija ne skladišti slike na backend-u. OpenAI store:false ne znači
  garantovano da su svi provider logovi isključeni; proveri pravila
  zadržavanja podataka provajdera. Izbegavaj snimanje ljudi i dokumenata.
- Stop auto / Stop camera zaustavljaju nove pozive. Zahtev već prosleđen
  OpenAI-u može i dalje završiti i naplatiti se.
- Emergency stop: postavi AI_ENABLED=false pa deploy; po potrebi opozovi
  API ključ na OpenAI platformi. Rotiraj SCANNER_TOKEN ako procuri.
- Ograniči pristup repozitorijumu za write; pre commit-a proveri da nema
  secrets, .dev.vars, .env, privatnih logova ili tokena.

## 6. Testiranje i troubleshooting

Lokalno: node --test backend/worker.test.mjs (iz root-a V2, Node 24).
Testovi koriste fake provider i in-memory SQLite umesto pravog DO runtime-a.
Backend deploy, stvarni OpenAI odgovor i kamera S24 Ultra nisu testirani
u ovoj sesiji. Nakon deploy-a proveri health i tek uz odobrenje jedan scan.
- Camera denied: otvori tačnu HTTPS Pages adresu u Chrome, site permissions.
- Connection failed: proveri da URL završava na .workers.dev (bez /analyze),
  da Worker postoji, da je token isti kao SCANNER_TOKEN i da si na baš
  https://wolfscanai.github.io origin-u.
- AI disabled: očekivano — potreban je owner approval, ključ i AI_ENABLED.
- 429: sačekaj 15 s ili sledeći UTC dan.
- 502: proveri OpenAI API project permissions, model access, billing i
  da li je kadar dovoljno oštar. Nema automatskog ponavljanja greške.
- Browser refresh: token se briše po dizajnu, pa se ponovo unosi.

Zvanična dokumentacija:
https://developers.openai.com/api/docs/guides/images-vision
https://developers.openai.com/api/docs/guides/structured-outputs
https://developers.openai.com/api/docs/models/gpt-5.4-mini
https://developers.cloudflare.com/workers/configuration/secrets/
https://developers.cloudflare.com/durable-objects/platform/pricing/
