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

## Diagnostyka Doradcy Bielik i Turnstile

Kontrola produkcji 01.12.2026 odtworzyła dokładny problem: `/api/assistant` odpowiadał `403` z kodem `turnstile_required` na pierwsze żądanie bez tokenu. Dotychczasowy interfejs celowo dopiero wtedy uruchamiał widget. Skrypt Turnstile ładował się poprawnie, ale widget zwracał **`400020` — nieprawidłowy publiczny Site Key**. Token nie powstawał; drugie żądanie z tokenem i wywołanie Siteverify nie następowały. Sam `content-length` nie wystarcza do ustalenia przyczyny; potwierdzono ją obserwacją żądania i kodu widgetu w przeglądarce. Znaczenie kodu opisuje [Cloudflare](https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/).

Właściciel powinien skopiować pełny, publiczny **Site Key** z istniejącego widgetu Cloudflare Turnstile do `TURNSTILE_SITE_KEY` w ustawieniach Workera. Nie należy go odtwarzać ręcznie ani zmieniać wielkości liter. Hostname widgetu musi obejmować `mobywatel-uprawnienia-asystent-bielik.rafgra123.workers.dev`, bez protokołu i ścieżki. Istniejący `TURNSTILE_SECRET_KEY` musi należeć do tego widgetu; poprawka nie zmienia żadnego sekretu. Klucz publiczny jest pobierany w czasie działania, więc jego zmiana w panelu nie wymaga wpisywania wartości do repozytorium.

Ponowny odczyt 01.12.2026 potwierdził zmianę publicznej wartości w produkcji przez właściciela. W kolejnym teście nie wystąpił błąd `400020`; widget pozostawał oczekujący w przeglądarce automatycznej. Taki wynik nie potwierdza jeszcze odpowiedzi modelu w produkcji — wyzwanie należy ukończyć w zwykłej przeglądarce.

Nowy przepływ:

1. `POST /api/assistant/prepare` otrzymuje `question` i opcjonalne `credentialId`, z `X-Demo-Session` i poprawnym Origin. Odpowiada lokalnie na pytania o dane i terminy; dla pytania wymagającego modelu zwraca `verificationRequired` i publiczne `turnstileSiteKey`. Nie wywołuje Siteverify ani modelu i nie rezerwuje limitu modelu.
2. Frontend ładuje oficjalne `api.js?render=explicit`, czeka na gotowość SDK i renderuje nowy widget z `action: assistant`. Skrypt ma jawne `async=false`, ponieważ rzeczywiste SDK odrzuca `ready()` dla skryptów ładowanych z async/defer, a skrypty tworzone dynamicznie są domyślnie asynchroniczne. Nie przechowuje tokenów pomiędzy pytaniami. Usuwa widget po zakończeniu, błędzie lub wygaśnięciu.
3. Dopiero callback z tokenem pozwala wykonać `POST /api/assistant` z `question`, opcjonalnym `credentialId` i **`turnstileToken`**. Backend przekazuje ten token jako **`response`**, a sekret jako **`secret`**, do oficjalnego Siteverify. Sprawdza `success === true`, zgodność hostname i `action === assistant`; czas oczekiwania wynosi maksymalnie 7 s.
4. Po `turnstile_required` lub `turnstile_invalid` interfejs może wykonać dokładnie jedno automatyczne ponowienie z nowym widgetem i nowym tokenem. Nie ponawia żądania z wykorzystanym tokenem. Awaria usługi nie otwiera dostępu do modelu; dostępne pozostają lokalne informacje i źródła. [Tokeny Cloudflare są jednorazowe i ważne przez 300 sekund](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).

W **Worker → Observability → Logs** filtruj wpisy po `event: assistant_turnstile`. Zawierają losowy `requestId`, etap i przyczynę; nie zawierają pytań, IP, danych profili, tokenów ani sekretów. Raport widgetu trafia przez uwierzytelniony `POST /api/assistant/verification`, przyjmujący wyłącznie pole `code`, z limitem 10 raportów/minutę na aktora. Jest to informacja diagnostyczna zgłoszona przez przeglądarkę, a nie potwierdzenie przejścia weryfikacji.

| Przyczyna w logu | Znaczenie |
| --- | --- |
| `widget_invalid_sitekey` | Widget odrzucił publiczny klucz, np. kodem `400020`. |
| `widget_hostname_not_allowed` | Domena nie jest dozwolona w konfiguracji widgetu. |
| `widget_script_unavailable` | Skrypt jest zablokowany, niedostępny lub nie zdążył się wczytać. |
| `token_missing`, `token_invalid` | Żądanie nie zawiera poprawnego pola `turnstileToken`. |
| `siteverify_rejected` | Siteverify odrzuciło token; lista `errorCodes` zawiera wyłącznie znane kody Cloudflare, np. `timeout-or-duplicate` lub `invalid-input-secret`. |
| `hostname_mismatch`, `action_mismatch` | Token wystawiono dla innej domeny albo akcji. |
| `siteverify_http_error`, `siteverify_network_error`, `siteverify_timeout`, `siteverify_invalid_response` | Niedostępność lub nieprawidłowa odpowiedź Siteverify. |
| `site_key_missing`, `secret_missing` | Brak wymaganej konfiguracji ochrony. |
| `origin_mismatch` | Żądanie przyszło z innego pochodzenia. |

Konfiguracja zapisuje własne logi diagnostyczne, z wyłączonymi automatycznymi logami wywołań. [Cloudflare Observability Free od 01.12.2026](https://developers.cloudflare.com/observability/pricing/) obejmuje 0,5 GB danych dziennie i 7 dni przechowywania; po osiągnięciu puli przestaje przyjmować nowe logi. Poprawka nie dodaje płatnych bindingów i nie wymaga migracji D1. Zabezpieczenie pozostaje obowiązkowe, a globalny limit wywołań modelu wynosi maksymalnie **200 pytań dziennie** (ustawienie niższe jest respektowane). Sam preflight, diagnostyka i odpowiedzi lokalne nie zużywają tej puli.

GitHub CI uruchamia testy jednostkowe, transportowe, przeglądarkowe (w tym cykl życia tokenów) i pakowanie Workera. Po aktualizacji `main` wdrażanie pozostaje zgodne z istniejącą integracją Workers Builds. Sekrety pozostają w Cloudflare; `keep_vars: true` zachowuje publiczne wartości z panelu. Po wdrożeniu sprawdź w narzędziach sieciowych: `prepare` → widget → `/api/assistant` z `turnstileToken` → odpowiedź. Brak `400020` i poprawna odpowiedź modelu potwierdzą również konfigurację istniejącego widgetu i sekretu.

Walidacja poprawki 01.12.2026: 251 testów jednostkowych, 59 testów przeglądarkowych na lokalnym Workerze z D1, po 21 kontroli HTTP na Node i Workerze oraz 7 scenariuszy transportu modelu — wszystkie zakończone poprawnie. Rzeczywisty skrypt Cloudflare wygenerował token przy oficjalnym kluczu testowym; frontend wysłał jedno żądanie z tokenem i usunął widget, bez błędów CSP. Rzeczywiste Siteverify zwróciło oczekiwane wyniki dla oficjalnych danych testowych: sukces, odrzucenie i `timeout-or-duplicate`. Te testy nie używały sekretów konta ani nie zastępowały ustawień produkcyjnych. Pakowanie `wrangler deploy --dry-run` zakończyło się poprawnie: 61 plików statycznych, Worker 78,17 KiB (23,17 KiB gzip). Nowa wersja kodu wymaga wysłania do GitHuba i wdrożenia przez istniejący Workers Builds.

## Wspólne terminy portfela i doradcy

Pytanie o wygasające **dokumenty** obejmuje dokumenty głównego portfela, OC i badania pojazdów oraz dodatkowe uprawnienia. Pytanie wyłącznie o **uprawnienia** zachowuje ich zakres i liczby 5–8. Podstawowe dokumenty są zwracane osobno jako `walletDocuments`; nie zwiększają liczby dodatkowych uprawnień. Terminy i dane profilu nadal oblicza backend lokalnie, bez wywoływania modelu.

Adapter `mockup/wallet-dates.js` odczytuje bezwzględne daty z pól oryginalnych dokumentów w `mockup/osoby.js` i oblicza etykiety względem dnia w Europe/Warsaw. Ten sam adapter tworzy przez `tools/sync-wallet.mjs` plik `data/demo-wallet.json` dla Workera. Synchronizacja następuje przy uruchomieniu `npm run dev` i budowaniu; nie przepisuj dat ręcznie do wygenerowanego JSON. Nieznana data końca ważności pozostaje nieznana — np. koniec okresu próbnego prawa jazdy nie staje się datą wygaśnięcia dokumentu.

Poprawka z 01.12.2026 usuwa stały tekst „za 48 dni” przy dowodzie Ewy ważnym do 05.12.2026. Dla 01.12.2026 poprawny wynik to 4 dni, a 06.12.2026 dokument jest już po terminie. Przeszło 245 testów logiki, API, bezpieczeństwa i wspólnych dat oraz budowanie frontendu. Dodano regresje przeglądarkowe zgodności spraw z odpowiedzią i otwierania dowodu z tabeli; ich końcowe uruchomienie zatrzymał limit automatycznej weryfikacji uprawnień środowiska. Nowa poprawka portfela nie została jeszcze opublikowana.

## ARK Cloud i rzeczywista odpowiedź Bielika 3.1

Potwierdzona przyczyna natychmiastowych błędów transportu na Cloudflare: stary adapter wywoływał globalne `fetch` jako metodę `BielikService` i ustawiał `redirect: error`. Rzeczywisty silnik Workerd odrzuca pierwszy wzorzec jako `Illegal invocation`, a drugą opcję komunikatem, że obsługiwane są tylko `follow` i `manual`. Oba błędy powstają przed odpowiedzią HTTP i nie występowały w teście PowerShell ani w testach z podmienionym fetch. Klient zachowuje teraz globalnego odbiorcę przez `fetcher.bind(globalThis)`, używa `redirect: manual` i jawnie odrzuca 3xx, bez przekazywania klucza pod adres przekierowania.

`npm run test:worker-transport` uruchamia rzeczywisty Workerd, odtwarza oba stare błędy i sprawdza poprawiony klient z kontrolowanym transportem wychodzącym. Ten test jest częścią GitHub CI i uzupełnia testy Node oraz przeglądarki; nie stanowi sam w sobie dowodu rzeczywistej odpowiedzi modelu.

Konfiguracja produkcyjna wskazuje nadal ten sam Worker i D1. Publiczne wartości `BIELIK_BASE_URL=https://api.ark-labs.cloud/api/v1`, `BIELIK_MODEL=arklabsai/Bielik-11B-v3.1-Instruct`, `BIELIK_RESPONSE_MODE=text` i `BIELIK_MAX_TOKENS=600` są zapisane we Wranglerze. `BIELIK_API_KEY`, `SESSION_SECRET` i `TURNSTILE_SECRET_KEY` pozostają istniejącymi sekretami. `keep_vars=true` zachowuje pozostałe publiczne wartości z panelu. Limit modelu pozostaje atomowo egzekwowany przez D1 i wynosi maksymalnie 200 pytań/dobę.

Porównanie z udanym, niezależnym testem PowerShell właściciela:

| Element | Udany PowerShell | Poprzedni backend | Aktualny backend |
| --- | --- | --- | --- |
| Endpoint | `/api/v1/chat/completions` | Zawsze dopisywał `/chat/completions`, również do pełnego adresu. | Rozpoznaje adres bazowy i pełny endpoint; normalizuje ARK bez duplikatów. |
| Model | Bielik 11B v3.1 | Wartość z panelu, przejściowo 3.0. | Jawnie 3.1; inny model zgłoszony w odpowiedzi jest odrzucany. |
| Nagłówki | Bearer i JSON | Bearer i JSON | Bearer i JSON; białe znaki wokół konfiguracji są usuwane. |
| Parametry | `model`, `messages`, `max_tokens: 200` | Te same pola oraz `temperature: 0.1`, domyślnie 800 tokenów. | Wyłącznie `model`, `messages`, `max_tokens`; 600 tokenów dla krótkiego opisu procedury, najwyżej 1200. |
| Format treści | Zwykła odpowiedź | Prompt wymagał ścisłego obiektu JSON z polami aplikacji. | Zwykły tekst, materiały dołącza aplikacja. Opcjonalny tryb JSON nadal jest dostępny. |
| Odczyt | `choices[0].message.content` | To samo poprawne pole. | To samo pole; osobne rozpoznanie pustej treści, rozumowania, ucięcia i wywołań narzędzi. |
| Oczekiwanie | Krótki test | 20 s/próbę. | 32 s/próbę, 42 s łącznie; najwyżej druga próba po HTTP 5xx. |

Nie dodajemy `response_format`, `reasoning_effort`, `enable_thinking` ani parametrów narzędzi. [Dokumentacja ARK](https://www.ark-labs.cloud/developers/docs/quickstart/) potwierdza endpoint i pole odpowiedzi; [karta Bielika 3.1](https://huggingface.co/speakleash/Bielik-11B-v3.1-Instruct) opisuje domyślne wyłączenie rozumowania. Nie wolno traktować `reasoning` jako odpowiedzi użytkowej. Pełny, początkowy blok `think` może zostać pominięty, ale bez końcowej treści wynik jest odrzucany. W trybie JSON opcjonalne `steps` i `followUps` mogą nie występować; nieznane źródła i uszkodzony JSON pozostają błędem.

`/api/health` zwraca `bielikConfiguration`: wersję integracji, obecność konfiguracji, poprawność endpointu, informację o docelowym modelu, tryb odpowiedzi i limit tokenów. Nie wykonuje pytania do modelu. Samo `bielik: true` nadal nie oznacza potwierdzonego połączenia.

W logach Workera filtruj `event: assistant_bielik` i konkretny `requestId`. Etapy to `request`, `http`, `completion`, `validation`, `complete`; logi zawierają czas od rozpoczęcia, status HTTP, numer próby, znany kod błędu dostawcy i znany parametr, powód zakończenia, liczbę znaków oraz zgodność modelu. Nie zawierają pytań, odpowiedzi, rozumowania, nagłówków autoryzacji, tokenów ani wartości sekretów. Treść błędu dostawcy także nie jest logowana. Odrzucenie ma konkretny `reason`, np. `provider_http`, `provider_timeout`, `provider_reasoning_only`, `provider_missing_content`, `provider_truncated`, `provider_model_mismatch`, `response_invalid_json`, `response_invalid_sources`, `response_action_promise` lub `response_secret`.

Odpowiedź awaryjna zawiera diagnostycznie `modelStatus: failed`, `failureCode` i `requestId`; nie jest oznaczana jako odpowiedź modelu. Za potwierdzenie sukcesu uznajemy odpowiedź z `origin: bielik`, `modelStatus: accepted`, `modelVerified: true`, `providerModel: arklabsai/Bielik-11B-v3.1-Instruct` i zgodnym `requestId` w logu `complete / accepted`, a także jej wyświetlenie w interfejsie.

Po zalogowaniu Wranglera i wdrożeniu uruchom `npm run test:production`. Skrypt otwiera rzeczywistą aplikację produkcyjną, wybiera Martę i zadaje „Jak odnowić świadectwo G1?”. Jeśli Turnstile tego wymaga, ukończ wyzwanie ręcznie w otwartym oknie. Skrypt nie podmienia żadnej odpowiedzi, nie omija weryfikacji i wykonuje rzeczywiste pytanie do modelu. Zapisuje wyłącznie dowód z metadanymi w ignorowanym `.runtime/bielik-production-proof.json` i zrzut rozmowy po sukcesie. Skrypt nie potrzebuje lokalnej kopii klucza ARK. Alternatywnie wykonaj to pytanie w zwykłej przeglądarce, a w F12 → Network → `POST /api/assistant` → Response sprawdź wymienione pola. Nie kopiuj nagłówków żądania ani tokenów.

Jeśli Turnstile nie akceptuje przeglądarki sterowanej testem, nie wyłączaj ochrony ani nie używaj kluczy testowych w produkcji. Wykonaj pytanie w swojej zwykłej przeglądarce. Taki przebieg można potwierdzić przez odpowiedź interfejsu i zgodny `requestId` w rzeczywistych logach `assistant_bielik`.

## Potwierdzenie naprawy produkcyjnej — 01.12.2026

Rzeczywiste pytanie o odnowienie świadectwa G1, zadane przez właściciela w zwykłej przeglądarce, przeszło Turnstile i zostało obsłużone przez ARK Cloud. Logi produkcyjne potwierdziły HTTP 200, zgodność modelu Bielik 11B v3.1, `finish_reason: stop`, 786 znaków odpowiedzi i czas 8667 ms. Etap `complete` zakończył się `accepted`, a właściciel potwierdził wyświetlenie treści pod nagłówkiem „Odpowiedź na podstawie źródeł”. Identyfikator tej próby: `28bd4d7c-2fd6-40d4-b169-13c6772b0675`. Nie był to wynik symulowanego API ani odpowiedź zapasowa.

Dodatkowo poprawiono klasyfikację pytania „Gdzie odebrać legitymację studencką?”. Zachowuje ono teraz intencję odbioru i korzysta z oficjalnych materiałów MNiSW oraz PG. Zasady odbioru na PG pozostają przykładem dotyczącym wyłącznie tej uczelni; bez wskazania uczelni pytanie przekazane modelowi wymaga doprecyzowania i odróżnienia karty ELS od dokumentu mobilnego.

## Pozostałe ograniczenia wdrożeniowe

Nowe dokumenty i Bielik mają wspólną logikę w obu środowiskach. Adapter znaku i słowników działa w Workerze. Dawne usługi audio OpenAI/ElevenLabs pozostają w Pythonie lokalnym, nie w Cloudflare. Zdalne migracje, plan konta i połączenie Workers Builds pozostają niezweryfikowane bez uwierzytelnienia Cloudflare. Nie zmieniano planu ani nie tworzono płatnych usług.
