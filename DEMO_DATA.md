# Dane demonstracyjne

Imiona, nazwiska, zdjęcia i wcześniejsze dokumenty zachowano z oryginału. Dodatkowe kwalifikacje są fikcyjnymi historiami zawodowymi i rekreacyjnymi, nie danymi z rejestrów.

| Profil | Nowe dokumenty | Uzasadnienie scenariusza |
|---|---|---|
| Marta, 35 lat | G1, G2, wózki, suwnice, F-gazy | Dodatkowe kwalifikacje techniczne; oryginał nie określa jej zawodu |
| Jan, 43 lata | koparka, ładowarka, żurawie, podesty, G3, diagnosta, instruktor B | Przedsiębiorca z wieloletnim prawem jazdy B/C i kwalifikacjami technicznymi |
| Ewa, 57 lat | broń, PZŁ, ratownik wodny, karta pływacka, sternik motorowodny | Nauczycielka; aktywność łowiecka oraz pływanie i prowadzenie łodzi jako uzupełnienie szkolenia ratowniczego |
| Kacper, 20 lat | karta wędkarska, żeglarz, sternik motorowodny, karta pływacka, pilot A1/A3 | Rekreacja studenta; nie przypisano mu zawodu diagnosty ani instruktora wymagającego wcześniejszego stażu |

Każda osoba ma od 5 do 8 dodatkowych uprawnień: Marta 5, Jan 7, Ewa 5, Kacper 5. Łącznie są 22 dokumenty obejmujące 20 typów. Ewa i Kacper mają wspólną kartę pływacką oraz patent sternika motorowodnego; pozostałe typy są przypisane tylko jednej osobie. Każdy dokument ma własny identyfikator i numer w profilu. Wspólne podstawowe dokumenty, takie jak mDowód, pozostają w oryginalnym portfelu. Koparka i ładowarka mogą być wpisami w jednej rzeczywistej książce operatora; w pokazie są osobnymi rekordami zakresu tego rodzaju dokumentu. W przyszłym dostawcy można je zgrupować według wspólnego dokumentu, zamiast wymuszać dwa blankiety.

## Tematy do omówienia

- **Broń:** wybierz Ewę → „Moje uprawnienia” → „Legitymacja posiadacza broni”. Profil ma fikcyjny scenariusz pozwolenia do celów łowieckich, widoczny w polu „Cel pozwolenia”. Legitymacja i decyzja o pozwoleniu są odrębnymi dokumentami; aplikacja nie wydaje pozwolenia. Wyszukanie „broń” prowadzi do tej karty.
- **Dron:** wybierz Kacpra → „Moje uprawnienia” → „Kompetencje pilota drona”. Dokument obejmuje A1/A3 i ma termin za 14 dni od początku sesji, dzięki czemu można pokazać przypomnienie. Rejestracja operatora i pozostałe kategorie nie są utożsamiane z tym dokumentem.
- **Różnorodność:** Marta pokazuje energetykę i UDT, Jan budownictwo i transport, Ewa łowiectwo i ratownictwo, Kacper sporty wodne i lotnictwo. Opisy na ekranie wyboru wskazują te różnice przed otwarciem profilu.

Numery nowych dokumentów zawsze zaczynają się od `DEMO-`. Nowy moduł nie generuje PESEL, urzędowych kodów weryfikacyjnych ani numerów umożliwiających potwierdzanie autentyczności. Istniejące identyfikatory oryginalnego prototypu pozostają fikcyjnymi danymi oryginału.

Daty wygaśnięcia są deterministyczne względem dnia rozpoczęcia sesji w Europe/Warsaw. Nie zmieniają się losowo przy odświeżeniu w tym samym dniu. Nowa sesja w kolejnym dniu ponownie ustawia reprezentatywne scenariusze:

- Marta: G1 +30 dni, G2 −5 dni, wózki +1 dzień, suwnice zawieszone z przyszłą datą, F-gazy bezterminowo.
- Jan: żurawie +7 dni, podesty +60 dni, G3 +720 dni, kwalifikacja diagnosty cofnięta, instruktor wymaga weryfikacji i brak daty.
- Ewa: broń, karta pływacka i sternik motorowodny bezterminowo; status członkostwa PZŁ nieznany, ratownik wymaga weryfikacji innych warunków.
- Kacper: pilot +14 dni; pozostałe dokumenty bezterminowe.

Daty wydania kwalifikacji okresowych cofnięto odpowiednio o 5 lub 10 lat od terminu. Pozostałe przykładowo wydano 15.04.2025, po osiągnięciu dorosłości przez wszystkie cztery osoby. Status rejestrowy jest niezależny od daty i zawsze symulowany.

`mockup/legacy-profiles.json` to ograniczony eksport istniejących scenariuszy Python dla poprawek starego UI. Po zmianie oryginalnych profili można go odtworzyć poleceniem `python tools/export_legacy.py`. Nie jest przesyłany do Bielika.
