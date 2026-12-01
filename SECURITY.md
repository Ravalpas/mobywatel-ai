# Bezpieczeństwo i prywatność

Projekt jest demonstracją. Nie przeszedł audytu bezpieczeństwa dla administracji ani certyfikacji zgodności z WCAG/RODO. Nie używaj w nim rzeczywistych danych obywateli.

## Działające mechanizmy

- Podpisane HMAC-SHA256 sesje przypisane do jednego z czterech profili, termin ważności 24 godziny. Sprawdzanie właściciela dokumentu po stronie serwera.
- Dane dokumentu odtwarzane z repozytorium; endpoint nie zmienia oficjalnych statusów ani dat i nie przyjmuje ich od klienta.
- Kontrola Origin dla żądań POST, ograniczenie rozmiaru JSON, długości pytania, odpowiedzi dostawcy i tokenów modelu.
- Atomowe liczniki SQLite lokalnie i D1 w Workerze. Nie są przechowywane w przeglądarce ani pamięci pojedynczego Workera. Brak D1 blokuje chronione API.
- Turnstile przed wywołaniem modelu przy wdrożeniu publicznym. Weryfikowane są `success`, hostname i action. `REQUIRE_TURNSTILE=true` bez konfiguracji nie dopuszcza płatnego wywołania.
- Sekrety wyłącznie w backendzie / Cloudflare Secrets. Frontend dostaje tylko publiczny site key Turnstile.
- Adres dostawcy pochodzi z konfiguracji administratora; brak fetchowania adresów podanych przez użytkownika, odmowa przekierowań i niedozwolonych schematów. Wyjątek HTTP dotyczy wyłącznie jawnie dopuszczonego localhost w środowisku lokalnym.
- Surowe pytania, dane profilu, numery i indywidualne daty nie trafiają do modelu. Reprezentacja kanoniczna usuwa również dane, których regułowy detektor nie rozpoznał.
- Tekst modelu jest sprawdzany, a w opcjonalnym trybie JSON także struktura i ID źródeł. W trybie tekstowym źródła dołącza backend z materiałów przekazanych modelowi. Tekst, listy i tabele są escapowane; nie renderuje się HTML ani treści rozumowania modelu.
- CSP, `nosniff`, brak osadzania w ramkach, ograniczenie referera, kontrola uprawnień przeglądarki.
- Nowa historia, przypięcia i odczyt przypomnień tylko w pamięci. Przełączenie osoby przeładowuje aplikację. Techniczne identyfikatory limitów to HMAC adresu IP i dnia; nie zapisuje się surowego IP ani rozmów w licznikach.
- Log oryginalnego Pythona ograniczono do metadanych; historyczny agent wysyłający profil jest niedostępny przez HTTP.

## Granice

Wybór profilu jest publicznym wyborem fikcyjnej osoby, nie uwierzytelnieniem obywatela. Podpis sesji zapobiega podmianie jej pól; nie ma tu prawdziwych kont ani prywatnych rekordów państwowych.

Regułowe wykrywanie prompt injection i danych osobowych nie rozpoznaje wszystkich form. Główną barierą przed wysyłaniem danych jest brak surowego pytania w żądaniu modelu. Nie gwarantuje to poprawności wszystkich generowanych treści prawnych.

D1 zawiera techniczne liczniki i krótkotrwały stan oryginalnej demonstracji przekazywania danych znakiem (maks. 120 sekund). Nie jest bazą rzeczywistych obywateli. Mechanizm znaków pochodzi z prototypu; nie jest produkcyjnym protokołem weryfikacji dokumentów.

Historyczne skryptowe procedury zawierają przykładowe czynności i starsze opisy prawa. Są jawnie oznaczone jako symulacja i pozostają oddzielne od nowej zweryfikowanej bazy. Potrzebny byłby osobny przegląd całego starszego prototypu przed wdrożeniem państwowym.

Nowy moduł obsługuje klawiaturę, pułapkę fokusu, Escape, opisy pól, tekstowe statusy i przewijane tabele. WCAG 2.2 AA pozostaje celem projektowym; nie wykonano pełnego audytu czytników ekranu.
