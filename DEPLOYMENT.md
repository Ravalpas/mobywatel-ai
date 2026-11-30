# Uruchomienie i Cloudflare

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

Oficjalne [limity Workers](https://developers.cloudflare.com/workers/platform/limits/) podają dla Free 100 000 żądań/dobę, 10 ms CPU/wywołanie i 128 MB pamięci. [D1 jest dostępne na Free](https://developers.cloudflare.com/d1/reference/faq/), z własnymi limitami odczytów, zapisów i rozmiaru. Czas oczekiwania na zewnętrzny model nie jest trenowaniem ani uruchomieniem modelu w Workerze.

Mała baza JSON, prosta punktacja i pojedyncze wywołanie HTTP pasują do lekkiego backendu. Lokalna kontrola nie stanowi pomiaru limitu CPU na rzeczywistym planie Free. Przy wdrożeniu sprawdź aktualne limity i metryki. 100 pytań dziennie wymaga też odpowiedniego limitu/tokenów u dostawcy Bielika; hosting nie zapewnia darmowego modelu.

## Przygotowanie zasobów na własnym koncie

Poniższe polecenia wykonuje właściciel. W trakcie implementacji nie utworzono zasobów w chmurze i niczego nie opublikowano.

1. Ustaw konto Cloudflare na Workers Free i zaloguj Wrangler:

   ```powershell
   npx wrangler login
   npx wrangler d1 create mobywatel-technical
   ```

2. Skopiuj zwrócony UUID bazy (nie klucz API) do konfiguracji:

   ```powershell
   npm run configure:cloudflare -- UUID_BAZY_Z_POPRZEDNIEGO_KROKU
   npx wrangler d1 migrations apply DB --remote
   ```

   `wrangler.jsonc` zawiera początkowo UUID zerowy przeznaczony do lokalnych testów. `npm run deploy` odmówi publikacji, dopóki go nie zastąpisz. Migracje tworzą liczniki i krótkotrwały stan znaku, nie bazę obywateli.

   Wykonaj wszystkie migracje, także `0002_expiry_indexes.sql`, dodającą indeksy wygaszania. Przy aktualizacji istniejącego wdrożenia zastosuj ją przed nową wersją Workera, aby czyszczenie stanu technicznego nie skanowało całych tabel.

3. W `wrangler.jsonc` w sekcji `vars` ustaw publiczną konfigurację dostawcy `BIELIK_BASE_URL`, `BIELIK_MODEL`, `TURNSTILE_SITE_KEY`; zachowaj `DATA_MODE=demo`, `REQUIRE_TURNSTILE=true`. Przykład dla powyższego dostawcy:

   ```json
   "vars": {
     "DATA_MODE": "demo",
     "BIELIK_DAILY_LIMIT": "200",
     "REQUIRE_TURNSTILE": "true",
     "BIELIK_BASE_URL": "https://api.ark-labs.cloud/api/v1",
     "BIELIK_MODEL": "arklabsai/Bielik-11B-v3.1-Instruct",
     "TURNSTILE_SITE_KEY": "WKLEJ_PUBLICZNY_SITEKEY"
   }
   ```

   Nazwa Workera może wymagać dostosowania do konta. Utwórz widget [Turnstile w trybie Managed](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/) i dodaj docelowy hostname, bez `https://` i ścieżki. Jeśli adres poznasz dopiero po wdrożeniu, uzupełnij hostname wtedy; do tego czasu weryfikacja modelowych pytań nie zadziała.

4. Do pierwszego wdrożenia przygotuj lokalny plik `.env.cloudflare.json`, zawierający wyłącznie trzy sekrety. Ta nazwa jest wykluczona przez istniejący `.gitignore` (`.env.*`). Wstaw własne wartości:

   ```json
   {
     "BIELIK_API_KEY": "WKLEJ_KLUCZ_DOSTAWCY_MODELU",
     "SESSION_SECRET": "WKLEJ_WYGENEROWANY_LOSOWY_SEKRET",
     "TURNSTILE_SECRET_KEY": "WKLEJ_SEKRET_TURNSTILE"
   }
   ```

   `SESSION_SECRET` powinien mieć co najmniej 32 losowe znaki; wygeneruj go lokalnie:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Klucze modelu i Turnstile weź z kont dostawców. Nie używaj `.dev.vars` jako pliku sekretów wdrożenia: zawiera lokalne ustawienia, w tym `REQUIRE_TURNSTILE=false`. Sekrety trzymaj poza kodem i `vars`. Aplikacja bez konfiguracji ochrony nie wykona płatnego wywołania Bielika.

5. Sprawdź i opublikuj:

   ```powershell
   npm test
   npm run build:cloudflare
   npm run deploy -- --secrets-file .env.cloudflare.json
   ```

   Końcowe polecenie publikuje Worker i przesyła sekrety razem z kodem przez [obsługiwane przez Cloudflare `--secrets-file`](https://developers.cloudflare.com/workers/configuration/secrets/#upload-secrets-alongside-code). Nie trzeba wcześniej tworzyć pustego Workera. `build:cloudflare` jest wyłącznie próbą pakowania. Nie zastępuje migracji ani dodania sekretów.

   Przy kolejnych aktualizacjach kodu wystarczy `npm run deploy` — istniejące sekrety pozostają w Cloudflare. Do ich zmiany w istniejącym Workerze możesz użyć `npx wrangler secret put NAZWA_SEKRETU` albo panelu Variables and Secrets. `secret put` publikuje nową wersję od razu; nie jest tylko lokalnym zapisem.

6. Sprawdź URL zwrócony przez Cloudflare: moduł, cztery osoby, powiadomienia i pomoc Bielika. W panelu dostawcy modelu ustaw limit wydatków. Domyślne 200 pytań modelowych/dobę oznacza do 400 prób HTTP przy błędach 5xx; 429 nie jest ponawiane.

## Automatyczne aktualizacje z GitHub

Dodaj źródła do własnego repozytorium z zachowaniem `LICENSE`; `.gitignore` wyklucza sekrety. Przed publicznym udostępnieniem uwzględnij wyłączenia licencyjne zdjęć, godła i oznaczeń opisane w README.

W Cloudflare wybierz Workers & Pages → istniejący Worker → Settings / Builds → połączenie repozytorium GitHub. Ustaw katalog główny na ten projekt, polecenie budowania `npm ci && npm run build`, wdrożenie `npm run deploy`. Nazwa Workera w panelu musi odpowiadać `name` w pliku Wrangler. Nadaj integracji wymagane uprawnienia do wybranego repozytorium. Podstawą jest oficjalna [konfiguracja Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).

Sekrety skonfiguruj jako runtime secrets Workera. Nie potrzebują ich kompilacja ani testy jednostkowe. Kolejne commity na skonfigurowanej gałęzi uruchomią kompilację i wdrożenie. Zmiany schematu D1 wymagają osobnego zastosowania migracji. Workflow `.github/workflows/ci.yml` wykonuje testy i próbę pakowania, bez publikowania i bez sekretów Cloudflare.

## Test lokalnego Workera

```powershell
npm run build
npx wrangler d1 migrations apply DB --local
# W .dev.vars ustaw co najmniej SESSION_SECRET (32+ znaków)
npx wrangler dev --local --port 8792
```

To emulator lokalny, nie wdrożenie. Dla testów przeglądarkowych można ustawić `TEST_BASE_URL=http://127.0.0.1:8792`.

## Ograniczenia wdrożenia

Nowe dokumenty i Bielik mają wspólną logikę w obu środowiskach. Adapter znaku i słowników działa w Workerze. Dawne usługi audio OpenAI/ElevenLabs pozostają w Pythonie lokalnym, nie w Cloudflare. Żadne konto nie zostało połączone z GitHub/Cloudflare podczas tej realizacji. Nie zmieniano płatnego planu ani nie tworzono płatnych usług.
