# Doradca Bielik

Endpoint: `POST /api/assistant`, JSON `{question, credentialId?, turnstileToken?}` i podpisany nagłówek `X-Demo-Session`. Backend nie przyjmuje historii ani dodatkowych pól, np. własnego statusu. Kontekst dokumentu musi należeć do profilu z podpisanej sesji.

Doradca ma jedno wejście w polu na dole ekranu głównego. Nazwa „Doradca Bielik” pojawia się w nagłówku rozmowy, obok widocznego przycisku „Zamknij”. Nie ma przycisków doradcy w powiadomieniach ani szczegółach dokumentów. Wybór dokumentu w odpowiedzi doprecyzowującej kontynuuje pytanie w tym kontekście.

Rola jest wyłącznie informacyjna: wyjaśnianie wymagań, terminów i procedur. Polecenia wykonania formalności otrzymują lokalne wyjaśnienie tej granicy. Prompt i walidacja odpowiedzi modelu odrzucają obietnice złożenia wniosku, zapisu na kurs czy nadania uprawnień. Pytanie w czacie nie uruchamia dawnych scenariuszy usług; te są dostępne przez konkretne akcje aplikacji, z nagłówkiem „Szczegóły sprawy”.

1. Walidacja typu i długości pytania (1200 znaków).
2. Polityki ochronne: instrukcje zmiany roli, sekrety, dane innych osób, oczywiste dane osobowe i pytania spoza zakresu.
3. Daty, statusy i lista dokumentów liczone lokalnie. Niejednoznaczna prośba o odnowienie proponuje wybór dokumentu; pytanie o wiek dla prawa jazdy prosi o kategorię.
4. Pobranie powiązanych wpisów wiedzy. Brak odpowiednich materiałów jest zgłaszany użytkownikowi.
5. Utworzenie kanonicznego pytania z zamkniętego zestawu intencji i tytułów źródeł. **Surowe pytanie nie jest wysyłane modelowi**, również gdy zawiera nierozpoznane dane osobowe.
6. Weryfikacja Turnstile w konfiguracji publicznej i atomowa rezerwacja limitu kosztów.
7. Jedno żądanie Chat Completions; maksymalnie drugie przy HTTP 5xx. Bez ponawiania 429, błędu walidacji i timeoutu. Maksymalnie 32 s na próbę i 42 s łącznie. Domyślnie 600 tokenów odpowiedzi, najwyżej 1200. Kontekst źródeł ograniczony do 14 tys. znaków, najwyżej 3 źródła, bez historii rozmowy (limit historii wysyłanej: 0). Wysyłane są tylko `model`, `messages`, `max_tokens`; brak `response_format`, `temperature`, `reasoning_effort` i `enable_thinking`.
8. ARK domyślnie odpowiada zwykłym tekstem (`BIELIK_RESPONSE_MODE=text`). Aplikacja dołącza przekazane modelowi materiały, sprawdza tekst, obietnice działania, sekrety i nieznane adresy. Opcjonalny kontrakt `json` nadal sprawdza pola, tabele i ID źródeł; brak opcjonalnych list oznacza puste listy. Nie prezentuje się treści rozumowania, odpowiedzi uciętej limitem ani wywołań narzędzi. UI escapuje tekst i korzysta z kontrolowanych komponentów.

Prompt: `backend/bielik-prompt.txt`. Provider: `BielikService`. Brak konfiguracji, błędna odpowiedź, limit albo awaria dają podpisane informacje lokalne, nigdy udawaną odpowiedź modelu.

Limit domyślny: 200 pytań wymagających modelu na dobę w Europe/Warsaw, 30 wszystkich żądań doradcy/min oraz osobno 6 pytań modelowych/min na techniczny identyfikator klienta. Pytania lokalne i pierwsze żądanie uruchamiające Turnstile nie zużywają tych 6 wywołań modelowych. Jedno pytanie może oznaczać dwa połączenia przy błędzie 5xx: ustaw też limity wydatków i tokenów u dostawcy. `BIELIK_DAILY_LIMIT` pozwala obniżyć limit, ale backend nie dopuści więcej niż 200 pytań modelowych dziennie. Regresje sprawdzają także próbę podniesienia konfiguracji ponad 200.

Pole `contextId` odpowiedzi opisuje faktycznie wybrany kontekst. UI pokazuje go nad rozmową i umożliwia wyczyszczenie; jawnie wskazany nowy temat wygrywa z wcześniejszą kartą. Zakres, wydawca, numer i indywidualne daty są udzielane lokalnie. Ogólne pytanie o załączniki proponuje wybór dokumentu, zamiast listować posiadane dokumenty.

Przy błędzie sieci UI pozwala ponowić pytanie. Kolejne pytanie wpisane podczas oczekiwania pozostaje w polu wiadomości. Weryfikacja Turnstile korzysta z kodów błędu API; awaria serwerowej weryfikacji udostępnia lokalną wiedzę. Pojedyncza otoczka Markdown wokół poprawnego JSON modelu jest tolerowana, ale nieprawidłowe źródła, duplikaty i niewidoczne znaki sterujące są odrzucane.

Nie przesyła się nazw, PESEL, adresów, numerów dokumentów, zdjęć, danych medycznych, stanu całej aplikacji ani indywidualnych dat. Profil i jego terminy są prezentowane lokalnie przez aplikację.

Ograniczenia: klasyfikacja jest regułowa, a kanonizacja zmniejsza szczegółowość pytań. Nie jest to uniwersalny model rozumienia intencji. Cytat i poprawne ID nie dowodzą automatycznie, że każda fraza modelu wynika ze źródła. Jakość poszczególnych odpowiedzi nadal wymaga oceny na podstawie źródeł. Po naprawie adaptera Workerd potwierdzono rzeczywistą odpowiedź Bielika 3.1 na produkcji: HTTP 200, finish_reason stop i zaakceptowana treść wyświetlona w aplikacji, potwierdzona przez właściciela. Szczegóły dowodu i przyczyn awarii opisuje DEPLOYMENT.md.
