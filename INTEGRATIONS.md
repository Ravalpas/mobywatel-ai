# Przyszłe integracje

Nie wdrożono połączeń z PESEL, Policją, UDT, ULC, starostwami ani związkami. Nie założono, że mają publiczne API. Nie utworzono fikcyjnych adresów państwowych endpointów.

Aby zastąpić demo:

1. Uzgodnij z właścicielem rejestru podstawę prawną, sposób uwierzytelniania, zakres danych, SLA i model uprawnień.
2. Dodaj dostawcę zgodnego z `DemoCredentialProvider.list(ownerId, anchor)` w `backend/domain.mjs` albo wydziel ten interfejs do osobnego modułu. Zwracaj wspólny model: właściciel, typ, numer, instytucja, daty, rodzaj ważności, status rejestru, zakres, dodatkowe pola, czas i pochodzenie danych.
3. W `CredentialRepository` dodaj jawne mapowanie trybu produkcyjnego. Przy awarii zwracaj niedostępność lub oznaczony brak aktualnych danych, nigdy demo.
4. Zastąp wybór publicznego profilu rzeczywistym, uzgodnionym uwierzytelnianiem i autoryzacją dostępu do każdego dokumentu. Obecna podpisana sesja nie jest logowaniem obywatela.
5. Zachowaj deterministyczną logikę `statusOf`, osobny status rejestrowy i ograniczenie danych wysyłanych modelowi. Zgrupuj zakresy potwierdzane wspólnym blankietem tam, gdzie wynika to z rejestru.
6. Przeprowadź analizę ochrony danych, ocenę ryzyka, testy bezpieczeństwa i właściwy odbiór prawny przed użyciem rzeczywistych danych.

Potencjalni właściciele danych: Policja, UDT, ULC, komisje kwalifikacyjne, Łukasiewicz-WIT, właściwe starostwa, PZŻ, PZMWiNW, PZŁ i organizacje ratownicze. Rodzaj i dostępność integracji wymagają ustaleń z każdą instytucją.
