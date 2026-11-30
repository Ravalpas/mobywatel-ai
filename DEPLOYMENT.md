# Uruchomienie i Cloudflare

## Konfiguracja tego projektu

- Worker: `mobywatel-uprawnienia-asystent-bielik`.
- D1: `mobywatel-technical`, identyfikator `1b027e1a-b445-4376-b093-3428c97e373d`.
- Binding bazy w kodzie i migracjach: `DB`; binding plików: `ASSETS`.
- Repozytorium: `https://github.com/Ravalpas/mobywatel-ai`, gałąź produkcyjna `main`, katalog główny `/`.
- Node.js 24 jest wskazany w `.nvmrc` i używany także przez GitHub CI.

Kontrola dostępu 30.11.2026: Wrangler zgłosił brak uwierzytelnienia. Próba migracji zdalnych zakończyła się błędem autoryzacji przed wykonaniem SQL. Obie migracje zastosowano i sprawdzono lokalnie. Po zalogowaniu możesz wykonać poniższe polecenia albo uruchomić wdrożenie przez Cloudflare Workers Builds.

## Lokalnie

```powershell
npm ci
Copy-Item .dev.vars.example .dev.vars
npm run dev
```

Adres: http://127.0.0.1:8790/aplikacja. Frontend i API mają wspólne pochodzenie. Node 24.11+; do dawnych usług również Python 3.9+. Na Linux/macOS ustaw `PYTHON=python3`, jeśli polecenie `python` nie istnieje. Zatrzymaj Ctrl+C. `.runtime/usage.sqlite` zawiera wyłącznie liczniki kosztów i częstotliwości, które celowo nie resetują się wraz z sesją użytkownika.

W `.dev.vars` wprowadź rzeczywiste `BIELIK_BASE_URL`, `BIELIK_MODEL`, `BIELIK_API_KEY`. Nie ma domyślnego chmurowego dostawcy ani zastępczego modelu. Dla lokalnego endpointu localhost można jawnie włączyć `ALLOW_LOCAL_BIELIK=true`.

## Podłączenie rzeczywistego Bielika

Integracja oczekuje API zgodnego z OpenAI Chat Completions, z uwierzytelnieniem `Authorization: Bearer`. Wybierz dostawcę, uzyskaj klucz i wpisz do `.dev.vars` adres bazowy API, dokładny identyfikator modelu oraz klucz. Plik `.dev.vars` służy wyłącznie do uruchomienia lokalnego; Wrangler nie przenosi go automatycznie do sekretów wdrożenia.

Przykład sprawdzony w dokumentacji dostawcy 30.11.2026: [ARK Cloud](https://www.ark-labs.cloud/products/ark-cloud/) i [Bielik 11B v3.1 w katalogu ARK](https://www.ark-labs.cloud/models/). Nie wykonano żądania do tego dostawcy bez klucza użytkownika.

```dotenv
DATA_MODE=demo
BIELIK_BASE_URL=https://api.ark-labs.cloud/api/v1
BIELIK_MODEL=arklabsai/Bielik-11B-v3.1-Instruct
BIELIK_API_KEY=WKLEJ_WLASNY_KLUCZ_ARK
ALLOW_LOCAL_BIELIK=false
REQUIRE_TURNSTILE=false
```

To ustawienia do lokalnego testu. Przy publicznym wdrożeniu zachowaj `REQUIRE_TURNSTILE=true` w pliku Wrangler i skonfiguruj widget. Dostawca rozlicza inferencję osobno od hostingu Cloudflare; sprawdź dostępność modelu i warunki na swoim koncie.

Po zapisaniu konfiguracji uruchom:

```powershell
npm run test:bielik
npm run dev
```

`test:bielik` wykonuje jedno rzeczywiste pytanie, z najwyżej jedną dodatkową próbą po błędzie serwera; może zużyć płatne tokeny. Wynik potwierdza połączenie oraz format odpowiedzi i źródeł. Po zmianie `.dev.vars` zrestartuj działający serwer. W aplikacji zapytaj np. „Jak odnowić świadectwo G1?”. Pytania o daty i posiadane dokumenty nadal obsługuje aplikacja bez modelu. `bielik: true` w `/api/health` oznacza obecność konfiguracji, a nie potwierdzone połączenie z dostawcą.

Cloudflare obsługuje frontend i backend projektu. Model działa pod skonfigurowanym adresem API; samo wdrożenie aplikacji nie uruchamia wag Bielika w Workerze.

## Darmowy plan – ograniczenia sprawdzone 30.11.2026

Oficjalne [limity Workers](https://developers.cloudflare.com/workers/platform/limits/) podają dla Free 100 000 żądań/dobę, 10 ms CPU/wywołanie, 128 MB pamięci, do 20 000 plików statycznych i 25 MiB na plik. [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) obejmuje 5 mln odczytanych wierszy i 100 000 zapisanych wierszy dziennie oraz 5 GB łącznej przestrzeni konta. Przekroczenie limitów Free blokuje dalsze operacje zgodnie z zasadami Cloudflare.

Konfiguracja korzysta z Workers Assets i D1, dostępnych na Free. Pakowanie sprawdzono: Worker około 74 KiB przed gzip, 61 plików statycznych, największy plik około 518 KiB. Nie wymaga płatnych bindingów ani uruchamiania modelu w pamięci Workera. Indeksy z drugiej migracji ograniczają skanowanie przy wygaszaniu liczników i sygnałów. Czekanie na API modelu nie zużywa czasu CPU; rzeczywisty czas CPU i zużycie D1 trzeba sprawdzić w metrykach po wdrożeniu. Plan konta nie został zmieniony. Dostęp do modelu jest rozliczany osobno od Cloudflare, a limit aplikacji wynosi domyślnie 200 pytań modelowych dziennie.

## Przygotowanie zasobów na własnym koncie

Projekt wskazuje istniejącą bazę podaną przez właściciela. Migracje dodają dwie tabele techniczne i indeksy przez `IF NOT EXISTS`; nie usuwają tabel ani danych. Nie utworzono nowej bazy w chmurze i nie opublikowano Workera podczas tej aktualizacji.

1. Zaloguj Wrangler na konto posiadające wskazaną bazę:

   ```powershell
   npx wrangler login
   ```

2. Sprawdź konfigurację i zastosuj obie migracje na istniejącej bazie:

   ```powershell
   npm run check:deployment
   npm run migrate:remote
   ```

   Skrypt używa bindingu `DB`, który wskazuje wyłącznie bazę `1b027e1a-b445-4376-b093-3428c97e373d`. `0001_technical.sql` tworzy liczniki i krótkotrwały stan znaku, a `0002_expiry_indexes.sql` dodaje dwa indeksy wygaszania. Są to dane techniczne, nie rekordy obywateli. Kontrola wdrożenia odrzuca brak poprawnego bindingu i sekrety zapisane w `vars`.

   `npm run deploy` także stosuje wszystkie oczekujące migracje przed publikacją. Błąd migracji zatrzymuje wdrożenie. Wrangler zapisuje historię zastosowanych migracji, więc kolejne wdrożenie nie uruchamia ponownie tych samych plików. Lokalny odpowiednik to `npm run migrate:local`.

3. W panelu tego Workera, **Settings → Variables and Secrets**, dodaj publiczne wartości typu Text:

   - `BIELIK_BASE_URL` — adres bazowy API wybranego dostawcy.
   - `BIELIK_MODEL` — dokładny identyfikator Bielika u dostawcy.
   - `TURNSTILE_SITE_KEY` — publiczny klucz widgetu Turnstile.

   Plik Wrangler zachowuje `DATA_MODE=demo`, `BIELIK_DAILY_LIMIT=200` i `REQUIRE_TURNSTILE=true`. Ustawienie `keep_vars=true` chroni publiczne wartości dodane ręcznie w panelu przed usunięciem przy kolejnym wdrożeniu. Utwórz widget [Turnstile w trybie Managed](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/) i dodaj docelowy hostname, bez `https://` i ścieżki. Jeśli adres poznasz dopiero po wdrożeniu, uzupełnij hostname wtedy; do tego czasu weryfikacja modelowych pytań nie zadziała.

4. W tym samym panelu dodaj wartości typu **Secret**:

   - `BIELIK_API_KEY` — klucz dostawcy, dodawany ręcznie w Cloudflare zgodnie z ustaleniem.
   - `SESSION_SECRET` — co najmniej 32 losowe znaki; wymagany do działania sesji dokumentów.
   - `TURNSTILE_SECRET_KEY` — prywatny klucz widgetu; wymagany do publicznych pytań modelowych.

   `SESSION_SECRET` powinien mieć co najmniej 32 losowe znaki; wygeneruj go lokalnie:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Klucze modelu i Turnstile weź z kont dostawców. Sekrety nie są potrzebne GitHub CI ani kompilacji i pozostają w Cloudflare przy aktualizacji kodu. Nie wpisuj ich do `wrangler.jsonc`, repozytorium ani poleceń budowania. Lokalne pliki `.env*` i `.dev.vars*` są wyłączone z Git i kontekstu Dockera. Aplikacja bez konfiguracji ochrony nie wykona płatnego wywołania Bielika.

5. Sprawdź i opublikuj:

   ```powershell
   npm test
   npm run build:cloudflare
   npm run deploy
   ```

   `deploy` buduje frontend, sprawdza binding, stosuje migracje zdalne i dopiero potem publikuje kod. `build:cloudflare` jest wyłącznie próbą pakowania — bez migracji i publikowania. Przy pierwszym połączeniu przez Workers Builds utwórz Worker pod dokładną nazwą z konfiguracji i dodaj wymagane sekrety w panelu.

   Do zmiany sekretów istniejącego Workera używaj panelu Variables and Secrets. Dostępne jest też `npx wrangler secret put NAZWA_SEKRETU`; ta komenda publikuje nową wersję od razu.

6. Sprawdź URL zwrócony przez Cloudflare: moduł, cztery osoby, powiadomienia i pomoc Bielika. W panelu dostawcy modelu ustaw limit wydatków. Domyślne 200 pytań modelowych/dobę oznacza do 400 prób HTTP przy błędach 5xx; 429 nie jest ponawiane.

## Automatyczne aktualizacje z GitHub

Lokalny katalog jest repozytorium `Ravalpas/mobywatel-ai`, a gałąź `main` jest dostępna na zdalnym GitHubie. Zaktualizowaną konfigurację trzeba wysłać na tę gałąź, aby Workers Builds mogło jej użyć. Połączenie repozytorium z Workers Builds jest ustawieniem konta Cloudflare, nie pliku Wrangler; bez logowania nie potwierdzono go ani nie zmieniono.

W Cloudflare wybierz **Workers & Pages → mobywatel-uprawnienia-asystent-bielik → Settings → Builds → Connect** i połącz GitHub. Ustaw:

| Pole | Wartość |
|---|---|
| Repozytorium | `Ravalpas/mobywatel-ai` |
| Gałąź produkcyjna | `main` |
| Root directory | `/` — katalog z `package.json` i `wrangler.jsonc` |
| Build command | `npm ci && npm test && npm run test:transport` |
| Deploy command | `npm run deploy` |
| Node.js | 24, wskazany przez `.nvmrc` |

Nazwa Workera w panelu musi odpowiadać `name` w pliku Wrangler. Token używany przez Workers Builds musi pozwalać na wdrożenie Workera oraz edycję wskazanej bazy: **Account → D1 → Edit**. Bez uprawnień D1 migracja zatrzyma wdrożenie. Zasady konfiguracji opisują oficjalne [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) i [obraz budowania](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/).

Sekrety modelu, sesji i Turnstile ustaw jako runtime secrets Workera, a nie Build variables. Kolejne commity na `main` uruchomią testy, kompilację, oczekujące migracje i wdrożenie. Nie trzeba przekazywać klucza Bielika do GitHuba. Workflow `.github/workflows/ci.yml` niezależnie wykonuje kontrolę konfiguracji, testy i próbę pakowania; publikacją zajmuje się połączone Cloudflare Workers Builds.

## Test lokalnego Workera

```powershell
npm run build
npx wrangler d1 migrations apply DB --local
# W .dev.vars ustaw co najmniej SESSION_SECRET (32+ znaków)
npx wrangler dev --local --port 8792
```

To emulator lokalny, nie wdrożenie. Dla testów przeglądarkowych można ustawić `TEST_BASE_URL=http://127.0.0.1:8792`.

## Ograniczenia wdrożenia

Nowe dokumenty i Bielik mają wspólną logikę w obu środowiskach. Adapter znaku i słowników działa w Workerze. Dawne usługi audio OpenAI/ElevenLabs pozostają w Pythonie lokalnym, nie w Cloudflare. Zdalne migracje, plan konta i połączenie Workers Builds pozostają niezweryfikowane bez uwierzytelnienia Cloudflare. Nie zmieniano planu ani nie tworzono płatnych usług.
