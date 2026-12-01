# mObywatel – Moje uprawnienia i Doradca Bielik

Aplikacja demonstracyjna z fikcyjnymi danymi, **bez mocy prawnej**. Nie jest oficjalną aplikacją rządową i nie łączy się z rejestrami obywateli. Nie wpisuj prawdziwych danych osobowych.

Rozszerzenie dostarczonego prototypu zachowuje frontend HTML/CSS/JavaScript, cztery osoby, zdjęcia, dokumenty, pięć układów portfela, historię rozmów w pamięci i scenariusze pokazowe. Dodaje 20 rodzajów uprawnień, wyszukiwanie, kategorie, sortowanie, szczegóły, przypinanie, statusy, przypomnienia i asystenta Bielik z lokalną bazą urzędową.

## Uruchomienie

Wymagane: **Node.js 24.11+**, npm 10+, Python 3.9+ dla zachowanych usług prototypu. Nie potrzeba `pip install`.

```powershell
npm ci
Copy-Item .dev.vars.example .dev.vars
npm run dev
```

Otwórz **http://127.0.0.1:8790/aplikacja**. Na macOS/Linux użyj `cp .dev.vars.example .dev.vars` i w razie potrzeby `PYTHON=python3 npm run dev`. Możesz ustawić `PORT` i `HOST`; domyślnie aplikacja jest dostępna tylko lokalnie.

Bez klucza działają wszystkie nowe dokumenty, daty, powiadomienia, informacje z lokalnej bazy i deterministyczne odpowiedzi asystenta. Odpowiedzi lokalne są wyraźnie odróżnione od odpowiedzi Bielika.

W `.dev.vars` skonfiguruj według wybranego dostawcy:

```dotenv
DATA_MODE=demo
BIELIK_BASE_URL=
BIELIK_MODEL=
BIELIK_API_KEY=
```

Produkcja korzysta z `https://api.ark-labs.cloud/api/v1` i modelu `arklabsai/Bielik-11B-v3.1-Instruct`, zapisanych jako publiczne ustawienia we Wranglerze. `BIELIK_API_KEY` pozostaje istniejącym sekretem Cloudflare. Backend przyjmuje także pełny adres `/chat/completions` i nie dopisuje go drugi raz. ARK generuje zwykły tekst (`BIELIK_RESPONSE_MODE=text`); aplikacja dołącza materiały źródłowe. Dostępny pozostaje opcjonalny kontrakt `json` dla zgodnych integracji. Aplikacja nie wybiera innego modelu przy awarii. Dla lokalnego serwera modelu na localhost ustaw `ALLOW_LOCAL_BIELIK=true`. Na Cloudflare używaj HTTPS.

Nie przekazuj klucza agentowi ani nie dodawaj go do repozytorium. Pliki `.env`, `.dev.vars`, logi i stan lokalny są ignorowane przez Git. Lokalnie klucz podpisywania sesji jest generowany przy starcie, jeśli nie ustawiono `SESSION_SECRET`.

## Szybki pokaz

1. Na ekranie startowym wybierz Martę, Jana, Ewę albo Kacpra. Każda osoba ma własny zestaw dokumentów i uprawnień. Bez parametru `?osoba=…` aplikacja zawsze prosi o wybór profilu, również jeśli wcześniej zapamiętano inną osobę.
2. Otwórz „Moje uprawnienia”. Sprawdź wyszukiwanie, kategorię, filtr „Ważność i status” oraz sortowanie.
3. U Marty otwórz operatora wózków: dokument wygasa jutro. G2 jest już wygasłe, suwnice zawieszone, F-gazy bezterminowe.
4. Przypnij dokument do pulpitu. Dzwonek otwiera przypomnienia; pozostaje też dostęp do wcześniejszych spraw.
5. Pole „Zapytaj wirtualnego doradcę” na dole pulpitu otwiera rozmowę. Doradca Bielik wyjaśnia wymagania i procedury; nie wykonuje formalności, nie zapisuje na kursy ani nie uzyskuje kwalifikacji. Zapytaj o terminy – aplikacja obliczy je bez modelu. Przy pytaniach proceduralnych ze skonfigurowanym API odpowie Bielik, w przeciwnym razie pojawi się podpisana informacja z bazy. Przycisk „Zamknij” wraca do dokumentów.
6. Rozwiń „Dokumenty”, aby zmienić osobę: poprzednie dokumenty i rozmowy nie przechodzą do kolejnego profilu. Odświeżenie zachowuje profil wskazany w adresie, lecz rozpoczyna nową sesję, usuwa przypięcia, odczytane przypomnienia i historię.

Powiadomienia i szczegóły dokumentów zawierają własne informacje, procedury oraz odnośniki urzędowe, bez przycisków uruchamiających doradcę. Wcześniejsze sprawy otwierają widok „Szczegóły sprawy”; nie są odpowiedziami Bielika. Wpisanie polecenia w rozmowie nie uruchamia tych scenariuszy.

Temat broni jest dostępny u Ewy (legitymacja posiadacza broni, cel łowiecki), a temat dronów u Kacpra (A1/A3). Każda osoba ma od 5 do 8 dodatkowych uprawnień: Marta 5, Jan 7, Ewa 5, Kacper 5. Łącznie są 22 dokumenty obejmujące 20 typów, z dwoma wspólnymi rodzajami uprawnień wodnych u Ewy i Kacpra. Szczegóły: [DEMO_DATA.md](DEMO_DATA.md).

Na telefonie interfejs korzysta z dostępnego ekranu, a na komputerze zachowuje wyśrodkowaną ramę. W każdym z pięciu widoków panel „Moje uprawnienia” znajduje się 14 px pod rzeczywistą zawartością dokumentów. Kolumna przewija się między nagłówkiem a polem rozmowy, gdy brakuje miejsca; przypięcia i obrót telefonu nie wymagają przeładowania strony. Zrzuty i pomiary można wykonać przez `node tools/inspect-responsive.mjs` oraz `node tools/inspect-layouts.mjs` przy działającym serwerze (zmienna `TEST_BASE_URL` zmienia adres).

## Sprawdzenie i budowanie

```powershell
npm test
npm run test:transport
npm run build
npm run build:cloudflare
# Kontrolowany test jednego pytania po konfiguracji rzeczywistego API (może być płatny):
npm run test:bielik
# Osobno, przy uruchomionym npm run dev i dostępnej przeglądarce:
npm run test:browser
```

Testy przeglądarkowe na Windows używają zainstalowanego Chrome. Zmienna `CHROME_PATH` pozwala wskazać inną instalację. Na Linux/macOS można zainstalować testowy Chromium przez `npx playwright install chromium`. Wyniki rzeczywiście przeprowadzonych testów opisuje [TEST_REPORT.md](TEST_REPORT.md).

`test:transport` sprawdza rzeczywistą komunikację HTTP z lokalnym, kontrolowanym serwerem zgodnym z API modelu. Nie łączy się z płatnym dostawcą. Obejmuje poprawną odpowiedź, błędne źródła, niepoprawny JSON, 429/503 i ochronę sekretu.

Doradca ma widoczny kontekst wybranego dokumentu. Możesz otworzyć tę kartę z rozmowy lub wyczyścić kontekst. Jawne pytanie o inny dokument zmienia temat. Pytania o zakres, wydawcę i daty korzystają z danych profilu; wymagane załączniki są doprecyzowywane, gdy nie wiadomo, którego dokumentu dotyczą. Przypinanie zachowuje miejsce i fokus, a powrót ze szczegółów otwartych w powiadomieniu wraca do powiadomień.

`npm run build` przygotowuje `dist/`; `build:cloudflare` dodatkowo pakuje Worker przez `wrangler deploy --dry-run` i **niczego nie publikuje**. Wdrożenie i automatyczne aktualizacje z GitHub: [DEPLOYMENT.md](DEPLOYMENT.md).

Docelowy Worker to `mobywatel-uprawnienia-asystent-bielik`, a istniejąca baza `mobywatel-technical` pozostaje pod bindingiem `DB`. `npm run deploy` buduje aplikację i stosuje oczekujące migracje D1 przed publikacją. `npm run migrate:remote` pozwala wykonać same migracje po zalogowaniu do Cloudflare. Sekret `BIELIK_API_KEY` dodaje właściciel ręcznie w panelu Workera; nie jest potrzebny podczas kompilacji ani w GitHub CI.

## Architektura i ograniczenia

Nowa logika backendu jest współdzielona między lokalnym Node.js i Cloudflare Worker. Jest to adapter do istniejącego prototypu, a nie przepisany frontend. Node uruchamia oryginalny serwer Python na prywatnym porcie dla wcześniejszych usług. Historyczny endpoint agenta przesyłający profil do modelu jest wyłączony; zastępuje go `/api/assistant`. Samo `python serwer/server.py` uruchamia wyłącznie historyczny serwer, **nie cały rozszerzony projekt**.

W Cloudflare działa adapter dotychczasowego znaku przekazywania danych i słowników językowych. Integracje głosowe dawnych dostawców pozostają lokalne; nie zostały przeniesione do Workera. Dotychczasowe skryptowe scenariusze są podpisane jako symulacja; zawierają historyczne opisy i nie są zweryfikowaną bazą bieżącego prawa.

Opcjonalny głos lokalny: ustaw `ENABLE_LEGACY_VOICE=true` oraz `OPENAI_API_KEY` lub `ELEVENLABS_API_KEY`. Nagranie trafia wtedy do dostawcy STT, a odpowiedź do TTS; usługi mogą być płatne. Mają osobny limit `VOICE_DAILY_LIMIT` (domyślnie 100 operacji/dobę) i wymagają sesji. Bez konfiguracji mikrofon informuje o braku usługi zamiast udawać rozpoznawanie nagrania. Głosu nie testowano z rzeczywistymi dostawcami.

`DATA_MODE=production` w warstwie nowych uprawnień zgłasza niedostępność integracji. Nie udostępnia danych demo zamiast danych z rejestrów. Cała aplikacja pozostaje prototypem – ten przełącznik nie tworzy produkcyjnego uwierzytelniania ani usługi administracji publicznej.

Lokalna baza zawiera wybrane fakty i procedury, nie całe polskie prawo ani kompletną ścieżkę uzyskania każdego dokumentu. Nie pobiera przepisów automatycznie. Każde źródło ma datę sprawdzenia i jawne ograniczenia. Polityki AI ograniczają ryzyko, ale nie gwarantują poprawności prawnej każdej generowanej wypowiedzi.

## Dokumentacja

- [ARCHITECTURE.md](ARCHITECTURE.md) – analiza oryginału i architektura rozszerzenia.
- [DEMO_DATA.md](DEMO_DATA.md) – podział 22 dokumentów i scenariusze.
- [INTEGRATIONS.md](INTEGRATIONS.md) – zastąpienie danych demo rejestrami.
- [KNOWLEDGE_BASE.md](KNOWLEDGE_BASE.md), [DATA_SOURCES.md](DATA_SOURCES.md) – baza wiedzy i oficjalne źródła.
- [AI_ASSISTANT.md](AI_ASSISTANT.md), [SECURITY.md](SECURITY.md) – Bielik, minimalizacja danych i zabezpieczenia.
- [DEPLOYMENT.md](DEPLOYMENT.md), [TEST_REPORT.md](TEST_REPORT.md) – wdrożenie i walidacja.

## Docker

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Adres: http://127.0.0.1:8790/aplikacja. Kontener zawiera Node i Python, bez dodatkowych zależności runtime npm/pip. Nie testowano uruchomienia kontenera w tej sesji.

## Licencja

Kod oryginału jest na licencji MIT, Copyright (c) 2026 Janusz Cieszyński. Zachowano plik [LICENSE](LICENSE). MIT **nie obejmuje** godła RP, nazwy i oznaczeń mObywatela, wyglądu istniejących dokumentów, zdjęć osób ani tekstów usług gov.pl. Te zasoby pozostają w prototypie pokazowym; ich publiczne wykorzystanie wymaga sprawdzenia odrębnych praw i zasad. Nowe karty są komponentami HTML/CSS, bez generowania imitacji urzędowych zabezpieczeń, numerów PESEL czy kodów autentyczności.
