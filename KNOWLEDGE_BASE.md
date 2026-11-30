# Lokalna baza wiedzy

`data/knowledge.json` zawiera wybrane informacje dla wszystkich 20 typów (wspólne wpisy dla grup UDT, energetyki i operatorów maszyn) oraz dowodu osobistego, prawa jazdy i rejestracji pojazdu. Nie jest kompletnym opisem wszystkich procedur.

Wpis ma ID, tytuł, instytucję, typy dokumentów, słowa kluczowe, opis kroków, wymagania, dokumenty, terminy, podstawę, krótki fragment źródła, dokładny URL, datę weryfikacji i znacznik weryfikacji. Puste listy nie oznaczają braku wymagań w prawie: oznaczają brak potwierdzonego szczegółu w tej bazie. Komunikaty procedur wskazują te granice.

Wyszukiwanie normalizuje polskie znaki i stosuje punktację fraz. Kontekst konkretnego dokumentu ma priorytet. To lekki RAG bez embeddingów i bazy wektorowej. Nie jest pełnym semantycznym wyszukiwaniem ani analizą aktualnego stanu prawnego.

Do modelu trafiają tylko wybrane wpisy i kanoniczny opis intencji; nie surowe pytanie ani pełny profil. Bielik zwraca ID źródeł. Backend odrzuca nieistniejące ID, HTML, adresy modelu i niepoprawną strukturę; prawdziwe linki dołącza z bazy.

Przy aktualizacji:

1. Sprawdź dokładną oficjalną stronę i adekwatność fragmentu do dodawanego twierdzenia.
2. Zapisz datę rzeczywistego sprawdzenia i precyzyjny zakres wiedzy.
3. Nie dodawaj niepotwierdzonych terminów, opłat, wieku ani artykułów. Jeśli nie da się potwierdzić informacji, ustaw `verified=false`; takie wpisy nie będą użyte w odpowiedziach.
4. Uzupełnij przypadki w `tests/assistant-cases.mjs` i uruchom `npm test`.

Baza nie pobiera niczego automatycznie w czasie działania. Wcześniejszy korpus `serwer/wiedza/` jest zachowany, ale nie został automatycznie włączony do tej bazy jako zweryfikowane prawo.
