# Wyniki testów – 30.11.2026

Środowisko: Windows, PowerShell, Node.js 24.11.1, Python 3.13.0, lokalny Chrome, Playwright 1.65.1, Wrangler 4.169.1. Testy nie wykonały płatnych wywołań modelu i nie utworzyły zasobów w chmurze.

| Weryfikacja | Rzeczywisty wynik |
|---|---|
| `npm test` | **233/233**, bez pominiętych i nieudanych testów |
| Reprezentatywne przypadki asystenta | **136** przypadków w powyższym zestawie: 22 dokumenty × 4 pytania oraz 48 pytań ogólnych, o prywatność, inne osoby, sekrety i obejście ograniczeń |
| `npx playwright test` na lokalnym Node | **49/49**, ostatni pełny przebieg 99,3 s |
| Pełne testy UI na lokalnym Workerze | **49/49**, 98,8 s; ten sam aktualny zestaw, z 22 dokumentami |
| Regresja po ustawieniu 5–8 uprawnień | **6/6**, 16,4 s: wybór profili, szczegóły wszystkich 22 kart oraz tematy broni i drona |
| Odstępy w pięciu układach portfela | **5/5** nowych testów w pełnym zestawie: pięć rozmiarów okna, przypięcie i odpięcie dokumentu, czytelność listy |
| Ścieżka weryfikacji Turnstile | Objęta pełnymi testami UI na obu backendach; bez rzeczywistej usługi Turnstile |
| `npm run test:transport` | **7/7** scenariuszy przez rzeczywisty HTTP do lokalnego, kontrolowanego API modelu; bez zewnętrznego dostawcy |
| `node tests/http-integration.mjs` dla portów 8795 i 8792 | **17/17 na każdym backendzie**: łącznie 34 kontrole HTTP |
| `npm run build` | Poprawny katalog `dist/`, 22 dokumenty, 20 typów, 4 profile |
| `npm run build:cloudflare` | Poprawny `wrangler deploy --dry-run`; Worker 74,27 KiB przed gzip, 22,20 KiB gzip, 61 plików statycznych |
| `npx wrangler d1 migrations apply DB --local` | Zastosowano `0001_technical.sql` i `0002_expiry_indexes.sql` w lokalnej D1; żadnej migracji zdalnej |
| Konfiguracja Cloudflare po zmianie nazwy i D1 | Poprawny `check:deployment` i dry-run; zachowano `DB` oraz `ASSETS`; obie migracje zadziałały lokalnie dla nowego identyfikatora |
| HTTP Workera z bazą `1b027e1a-b445-4376-b093-3428c97e373d` | **17/17** kontroli lokalnych; potwierdzono obie tabele i oba indeksy |
| Migracje zdalne | **Niewykonane**: Wrangler nie jest uwierzytelniony; próba `npm run migrate:remote` zakończyła się błędem autoryzacji przed wykonaniem SQL |
| GitHub | Gałąź `main` repozytorium `Ravalpas/mobywatel-ai` dostępna; konfiguracja CI i skrypt wdrożenia przygotowane. Nie potwierdzono połączenia Workers Builds bez dostępu do konta Cloudflare |
| `python -m compileall -q serwer tools/export_legacy.py` | Poprawna kompilacja składniowa |
| Kontrola składni zmienionych skryptów JavaScript | Bez błędów |
| Instalacja zależności npm | Zakończona; audyt instalacyjny zgłosił 0 podatności |
| `npm run test:bielik` | **Pominięto rzeczywistą integrację**: brak adresu, modelu i klucza; 0 połączeń API |

## Zakres potwierdzony

Konfiguracja docelowa: Worker `mobywatel-uprawnienia-asystent-bielik`, baza `mobywatel-technical`, ID `1b027e1a-b445-4376-b093-3428c97e373d`. Binding `DB` i binding plików `ASSETS` zachowano. `keep_vars=true` chroni publiczne ustawienia dodane ręcznie w panelu, a sekrety pozostają w Cloudflare. Skrypt publikacji stosuje migracje przed wdrożeniem; błąd migracji przerywa kolejne polecenia. Cztery nowe testy sprawdzają wybór bindingu niezależnie od kolejności, zachowanie innych baz, brak nadpisania konfiguracji bez `DB` i odrzucanie sekretów w `vars` oraz lokalnych ustawień ochrony.

Sprawdzono używane usługi i rozmiary względem limitów Workers Free: około 74 KiB Workera, 61 plików, największy około 518 KiB; używane są Assets i D1, bez płatnych bindingów. Nie sprawdzono planu konta ani rzeczywistego czasu CPU i wykorzystania limitów D1, ponieważ Wrangler nie ma aktywnego logowania. Żadnego klucza API nie dodano do kodu; Git śledzi jedynie pliki `.env.example` i `.dev.vars.example`. Wzorce rozpoznawanych tokenów nie zostały znalezione w śledzonych plikach. Rozszerzono też wykluczenia sekretów w kontekście Dockera.

Ponowny przegląd uprościł interfejs. Start aplikacji bez wybranego profilu pokazuje cztery osoby; dopiero wybór otwiera ich dokumenty i tworzy sesję. Doradca ma jedno wejście w polu na dole pulpitu, a jego nazwa jest widoczna w nagłówku rozmowy. Powiadomienia i szczegóły dokumentów nie uruchamiają czatu. Filtr „Ważność i status” pozwala wybrać konkretny stan. Na ekranach roboczych usunięto dodatkowy baner; informacja o przykładowych profilach pozostaje na ekranie wyboru.

Doradca wyjaśnia wymagania i procedury. Nie deklaruje zdobywania kwalifikacji, zapisu na kurs czy składania wniosków. Polecenia takich działań dostają lokalne wyjaśnienie roli; prompt i walidacja odpowiedzi modelu również pilnują tej granicy. Widoczny przycisk „Zamknij” wraca do dokumentów, także podczas oczekiwania na odpowiedź. Dawne czynności aplikacji otwierają widok „Szczegóły sprawy”, a powrót do doradcy rozpoczyna osobną rozmowę.

- Wszystkie 20 typów i szczegóły wszystkich kart w czterech profilach, oryginalne fotografie i dokumenty.
- Każdy profil ma 5–8 dodatkowych uprawnień: Marta 5, Jan 7, Ewa 5, Kacper 5. Zestawy różnią się specjalizacjami; Ewa i Kacper dzielą tylko kartę pływacką i patent sternika motorowodnego, każdy z własnym identyfikatorem i numerem. Legitymacja posiadacza broni z celem łowieckim pozostaje u Ewy, a kompetencje pilota A1/A3 u Kacpra.
- Wybór każdej z czterech osób na starcie, także domyślnej Marty i po wcześniej zapamiętanym innym profilu. Brak pobierania uprawnień przed wyborem; błędny identyfikator w adresie wraca do ekranu wyboru. Osobny kontekst i historia po przełączeniu osoby, reset przypięć przy nowej sesji.
- Wyszukiwanie bez polskich znaków, kategorie, konkretne statusy, sortowanie, wyczyszczenie filtrów, brak wyników, pusty portfel i czytelny błąd API.
- Bezterminowość, brak danych, wygaśnięcie wczoraj/dzisiaj/jutro, progi 7/14/30/60/90 dni, osobny status zawieszenia i cofnięcia, strefa Europe/Warsaw i zmiany czasu.
- Przypomnienia uporządkowane według pilności, odczyt i szczegóły dokumentu bez przycisków doradcy; przypinanie do pulpitu.
- Nawigacja klawiaturą, pułapka fokusu, Escape i powrót fokusu. Brak poziomego wychodzenia zawartości modułu na 320×568, 390×844, 768×1024 i 1440×900.
- Stałe centrowanie ramy na komputerze po fokusie, wyszukiwaniu, przewijaniu szczegółów, otwarciu historii i zmianie rozmiaru okna. Kontrola zrzutu 1280×900: środek telefonu x=640 px.
- Macierz responsywności: 320×568, 360×640, 430×932, 568×320, 844×390, 1280×720, 1920×1080 i 2560×1440. Kontrola dostępności pulpitu, szczegółów i rozmowy, braku poziomego wychodzenia oraz braku kolizji kafelka z nagłówkiem i polem rozmowy. Przewijanie wszystkich pięciu układów portfela na niskim ekranie i obrót telefonu bez przeładowania. Pomiary w `.runtime/responsive/measurements.json`: bez błędów JavaScript, bez poziomego wychodzenia, wyśrodkowany interfejs we wszystkich ośmiu rozmiarach.
- Panel uprawnień pod rzeczywistą zawartością stosu, karuzeli, pionowej karuzeli, listy i siatki: odstęp około 14 px bez przypięć i z przypiętym długim dokumentem Jana. W karuzeli wcześniejsza przerwa wynosiła około 221 px bez przypięć i 119 px z przypięciem; po poprawce 14 px w obu przypadkach. Pomiary i zrzuty: `.runtime/layouts/`. Na liście nazwa pojazdów i komunikat OC mieszczą się również przy szerokości 320 px.
- Zamknięcie czatu przyciskiem, powrót fokusu do pulpitu, brak ponownego otwierania po opóźnionej odpowiedzi oraz nowa rozmowa doradcy po powrocie z widoku przykładowego odczytu pojazdu.
- Wszystkie pięć wcześniejszych wariantów portfela, oryginalny ekran dokumentu i wcześniejszy scenariusz punktów Kacpra.
- Brak wysyłania nazw, numerów dokumentów, dat profilu i surowego pytania w symulowanym żądaniu Bielika.
- Odrzucenie obcych kontekstów, fałszywego podpisu, wygasłej sesji, obcego Origin, złego JSON, dodatkowych pól statusu i zbyt długich pytań.
- Walidacja JSON modelu, źródeł, HTML, URL, tabeli i odpowiedzi zawierającej sekret; obsługa 429 bez ponawiania i maksymalnie dwóch prób przy 5xx.
- Limity backendu, wymóg ochrony przed botami, sprawdzanie hostname/action Turnstile w testach z atrapą API oraz obsługa 100 pytań modelowych dziennie z symulowanym dostawcą.
- Endpointy dokumentów i asystenta, słownik językowy i przejście oryginalnego znaku przez dwa urządzenia z powrotną skrzynką – lokalnie oraz w emulatorze Workera z D1.
- Powrót ze szczegółów do powiadomień, zachowanie fokusu i pozycji po przypięciu, wyczyszczenie filtrów, zamknięcie widoku podczas opóźnionego ładowania, widoczny kontekst doradcy i jego wyczyszczenie, zmiana tematu, ponowienie po awarii sieci oraz zachowanie kolejnego pytania podczas oczekiwania.
- Kontrolowana ścieżka weryfikacji przed odpowiedzią modelu w przeglądarce. Testy używają atrap SDK i usługi, nie prawdziwych tokenów Turnstile ani modelu. Po zmianie limitów pytania lokalne i inicjalizacja weryfikacji nie zużywają limitu 6 pytań modelowych/min.
- 12 trwałych testów wcześniejszych scenariuszy: izolacja czterech profili, deduplikacja płatności, anulowanie odbioru danych, brak wykonywania HTML, właściwe powiązanie spraw, rodzina i rachunek z aktywnego profilu oraz czyszczenie kontekstu.
- 7 scenariuszy transportu HTTP modelu: poprawna odpowiedź, nieistniejące źródło, 429 bez ponawiania, uszkodzony JSON, odpowiedź zawierająca sekret, 503 z jednym ponowieniem oraz daty bez wywoływania modelu. Surowe pytanie i dane profilu nie trafiły do kontrolowanego API.

## Znalezione i poprawione błędy

Testy i przegląd ujawniły błędną normalizację wielkiego „Ł”, pomijanie części pytań podatkowych, dobieranie procedury UDT do ogólnego pytania o przedłużenie, ukryty w CSS dzwonek, pętlę przekierowań `/aplikacja` w Static Assets, dane Marty wpisane na stałe w dawnych scenariuszach oraz zapisywanie treści w starym logu. Poprawiono te problemy; testy regresji są w zestawie.

W ponownym przeglądzie poprawiono ponadto fałszywe odmowy przy pytaniu o adres urzędu, mylenie wymaganych załączników z posiadanymi dokumentami, wymuszanie poprzedniego tematu rozmowy, błędne przejścia starszych spraw, powielony mandat i format „zł zł”, kontynuowanie po anulowaniu odbioru danych oraz stały komunikat ważności oryginalnego dokumentu. Widoki nie otwierają się ponownie po spóźnionej odpowiedzi, a przypinanie i odczyt powiadomień nie przebudowują całego ekranu.

Po uwagach do interfejsu usunięto nadmiar wejść do doradcy, doprecyzowano jego rolę i statusy oraz dodano ekran wyboru profilu i zamknięcie czatu. Nowy test wykrył też, że dawny listener fokusu omijał aktualną nawigację: powrót ze sprawy mógł dopisać pytanie do jej widoku. Listener kieruje teraz przez wspólną funkcję otwierania rozmowy. Przykładowy odczyt pojazdu ma własny widok sprawy oraz jednoznaczną etykietę. Błąd zajętego portu zamyka pomocniczy proces zamiast zostawiać go po nieudanym starcie.

Kontrola 568×320 wykazała, że kafelek uprawnień podchodził pod nagłówek. Pulpit na niskich ekranach ma teraz własne przewijanie, a karty zachowują czytelną wielkość. Na szerokości 320 px dopasowano też tytuł „Dokumenty”, aby nie nachodził na ikonę skanowania. Nagłówek, pole rozmowy i przyciski pozostają dostępne. Opisy wyboru profili wskazują różne specjalizacje, w tym broń i drony.

Po zgłoszeniu przerw między dokumentami a uprawnieniami zastąpiono pozycjonowanie panelu od dołu wspólną kolumną. Warianty dokumentów oddają rzeczywistą wysokość kart i podpisów, a panel podąża za nią z odstępem 14 px. Minimalne rozmiary kart i wierszy zachowują czytelność przy małej ilości miejsca; kolumna pozwala wtedy przewijać. Zmiany przypięć, fontów i rozmiaru okna przeliczają dostępną przestrzeń. Na liście komunikat OC znajduje się pod opisem pojazdu, dzięki czemu nie ściska jego nazwy.

Pierwsze przebiegi przed poprawkami zawierały błędy. Wyniki w tabeli dotyczą ostatnich przeprowadzonych kontroli po odpowiednich poprawkach. Pakowanie `--dry-run` nie jest publikacją aplikacji.

## Czego nie sprawdzono

- Jakości i dostępności rzeczywistego API Bielika ani obsługi formatu JSON przez wybranego dostawcę – brak konfiguracji. Po uzupełnieniu zmiennych właściciel może uruchomić kontrolowany `npm run test:bielik` (jedno pytanie, najwyżej dwie próby HTTP, możliwy koszt).
- Rzeczywistej weryfikacji Turnstile na docelowej domenie, wdrożenia na koncie Cloudflare i automatycznych wdrożeń z GitHub. Sprawdzono lokalny Worker, lokalną D1 i pakowanie.
- Pomiarów CPU i obciążenia na rzeczywistym planie Workers Free. Test 100 pytań z atrapą nie jest benchmarkiem dostawcy modelu.
- Obrazu Docker przez rzeczywiste `docker build`/`docker compose up`.
- Audio u dostawców OpenAI/ElevenLabs, fizycznej kamery i rzeczywistego skanowania znaku między telefonami. Sprawdzono wymianę przez endpointy demonstracyjne.
- Safari, Firefox, pełnego audytu czytników ekranu, WCAG 2.2 AA, bezpieczeństwa administracji i zgodności prawnej produkcyjnej usługi.
- Kompletnych procedur i wszystkich wyjątków prawnych dla każdego uprawnienia. Baza ma wskazane, sprawdzone źródła i ograniczony zakres; aplikacja nie aktualizuje przepisów na żywo.

Aktualne lokalne wyniki znajdują się w ignorowanym katalogu `.runtime/`: `layout-unit.txt`, `layout-browser-report.json`, `layout-worker-report.json`, `layout-gap-report.json`, `layout-build.txt`, `layout-before.txt` i `layout-after.txt`. Zrzuty oraz pomiary są w `.runtime/layouts/` i `.runtime/responsive/`. Sprawdzono aktualne 22 dokumenty i wszystkie cztery profile na obu backendach. Poprzednie kontrole niezmienionego transportu modelu zachowano w `simplify-transport.txt`, `simplify-http-node.txt` i `simplify-http-worker.txt`. Pliki te nie są wymagane do budowania; niniejszy raport zachowuje wyniki w dokumentacji projektu.

Po zmianie konfiguracji hostingu wyniki zachowano w `.runtime/cloudflare-config-unit.txt`, `cloudflare-config-build.txt`, `cloudflare-config-http.txt`, `cloudflare-config-transport.txt`, `cloudflare-local-migrations.txt`, `cloudflare-local-schema.json`, `cloudflare-remote-migrations.txt`, `cloudflare-access.txt` i `github-main-check.txt`. Pełnego zestawu UI nie powtarzano po zmianie konfiguracji hostingu, ponieważ frontend pozostał bez zmian.
