# Analiza i architektura

## Dostarczony projekt

- `mockup/index.html`, `core.js`, `style.css`: mobilny portfel, szczegóły dokumentów, czat, historia w pamięci, karty potwierdzeń i Face ID jako symulacja.
- `osoby.js`: cztery fikcyjne profile – Marta Kowalska, Jan Wiśniewski, Ewa Nowak i Kacper Zieliński. Dokumenty i zdjęcia należą do poszczególnych profili. `profile-picker.js` wyświetla ekran wyboru przed otwarciem portfela. Dopiero jawny wybór osoby tworzy sesję i pobiera uprawnienia. Profil jest wskazany w adresie, a przełączenie osoby przeładowuje stronę.
- `variants.js`: stos, lista, siatka, karuzela i układ pionowy. Oryginał nie ma klasycznego dolnego menu; dolna część to pole rozmowy.
- `scenarios.js`: lokalne scenariusze pokazowe; wykryto dane Marty wpisane na stałe także przy wyborze innych osób. Adapter `legacy-profile-fixes.js` poprawia podstawowe sprawy, dokumenty i dane aktywnego profilu.
- `agent.js`: integracja starego agenta, głos, historia konwersacji. Stare wysyłanie pełnego stanu zostało zastąpione endpointem Bielika.
- `serwer/server.py`: standardowy `ThreadingHTTPServer`, pliki statyczne, API rozmowy, audio, słowniki, przekazywanie danych znakiem. `persony.py`, `dane.py`, `akcje.py`, `narzedzia.py` zawierają fikcyjne usługi i dane.
- `wiedza.py` i pliki JSONL: wcześniejszy korpus stron gov.pl; ma inną historię weryfikacji, dlatego nie jest automatycznie uznany za nową zweryfikowaną bazę RAG.
- Brak npm, frameworka UI, kompilatora i testów w dostarczonym katalogu. Katalog nie był repozytorium Git. `polecenie.md` zawiera dwukrotnie tę samą zasadniczą specyfikację; nie usuwano tekstu użytkownika.

Żaden z 20 nowych typów nie występował w pierwotnym portfelu. Oryginalne mDowód, prawo jazdy, KDR, legitymacja studencka i pojazdy nie są duplikowane.

## Rozszerzenie

```mermaid
flowchart TD
  UI[Oryginalny portfel i moduł uprawnień] --> API[Wspólne API]
  API --> CS[CredentialService]
  CS --> CR[CredentialRepository]
  CR --> DEMO[DemoCredentialProvider i JSON]
  CS --> STATUS[Statusy dat i rejestru]
  STATUS --> N[NotificationService]
  API --> POLICY[Walidacja i decyzje lokalne]
  POLICY --> KB[OfficialKnowledgeRepository]
  KB --> B[BielikService]
  B --> MODEL[API wybranego dostawcy Bielika]
  API --> LIMIT[SQLite lokalnie lub D1 w Cloudflare]
```

`backend/domain.mjs` rozdziela rejestr typów, dostawcę, repozytorium, usługi i powiadomienia. Dane są w `data/`, nie w komponentach. `backend/assistant.mjs` implementuje wyszukiwanie, polityki, minimalizację i dostawcę modelu. Prompt jest edytowalny w osobnym pliku.

`backend/api.mjs` jest wspólne dla `tools/dev.mjs` i `backend/worker.mjs`. Node dodano, aby uruchamiać identyczną logikę lokalnie i w Workerze bez przepisywania istniejącego interfejsu lub kopiowania reguł biznesowych do drugiego języka. Python zachowuje wcześniejsze usługi lokalne. SQLite to wbudowany moduł Node; komunikat o eksperymentalnym API tej biblioteki może pojawić się przy starcie.

Sesja jest podpisanym tokenem obejmującym identyfikator, profil, datę początku i wygaśnięcie. Nie zawiera dokumentów. Backend odtwarza dane właściwej osoby, nie przyjmuje od klienta statusów i terminów. Historia, przypięcia i odczyt przypomnień żyją w pamięci strony. Odświeżenie je usuwa; techniczne limity kosztów przeżywają restart.

Wywołania modelu nie są wymagane do otwierania modułu, filtrowania, liczenia dat ani prezentacji przypomnień. Worker nie uruchamia modelu – korzysta z zewnętrznego API.

Pole na dole pulpitu jest jedynym wejściem do doradcy. Powiadomienia i szczegóły dokumentów działają samodzielnie. Filtr „Ważność i status” wskazuje konkretne stany, zamiast zbiorczej etykiety „Do sprawdzenia”. Doradca opisuje procedury, a jawne akcje wcześniejszych usług otwierają osobny widok sprawy. Samo pytanie w czacie nie uruchamia scenariusza usługowego. Rama telefonu na komputerze jest zakotwiczona w środku okna; fokus wraca bez przewijania strony.

`home-content` układa aktywny widok dokumentów i panel uprawnień w jednej kolumnie z odstępem 14 px. Obszar mieści się między nagłówkiem a polem rozmowy i przewija się, gdy zawartość przekracza dostępną wysokość. Widoki mają wysokość wynikającą z kart, podpisów i wskaźników przewijania; nie rezerwują pustej przestrzeni do dolnej krawędzi. Minimalne rozmiary kart i wierszy chronią czytelność. `ResizeObserver` uwzględnia zmianę rozmiaru aplikacji, pola rozmowy i panelu, także po przypięciu dokumentu lub wczytaniu fontu. Zmiana widoku wraca na początek kolumny. W orientacji poziomej przy wysokości do 520 px interfejs wykorzystuje szerokość okna do 760 px, bez ozdobnej ramy. Rozmowa i szczegóły korzystają z rzeczywistej wysokości ekranu.

Po ponownym przeglądzie UX moduł zachowuje kontekst nawigacji (lista lub powiadomienia), pozycję listy, fokus i miejsce podczas przypinania. Asynchroniczne odpowiedzi ekranów są powiązane z ich generacją, więc zamknięty widok nie otwiera się ponownie po opóźnionej odpowiedzi. Rozmowa ma własny, widoczny kontekst dokumentu; zmiana tematu jest rozstrzygana na backendzie i przekazywana do UI. Stare scenariusze używają danych aktywnego profilu, a wyniki pokazowe nie deklarują rzeczywistej wysyłki do urzędu.
