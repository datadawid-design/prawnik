# Prawnik

Strona z odpowiedziami na pytania prawne: https://datadawid-design.github.io/prawnik/

Działa w przeglądarce, bez serwera, kont, kluczy i modeli językowych. Pytanie nie opuszcza urządzenia.

## Co jest w środku

- Odpowiedzi z 11 dziedzin, każda z cytatem z ustawy i procentem pewności.
- Teksty 45 ustaw z API Sejmu, z oznaczonymi przyszłymi zmianami.
- Przegląd tygodnia, kalendarz zmian, 7 kalkulatorów i 15 wzorów pism.

Odpowiedzi przygotowała AI. Nie sprawdzał ich adwokat ani radca prawny. To informacja o prawie, a nie porada.

## Cotygodniowe odświeżanie

`.github/workflows/strona.yml` uruchamia się w poniedziałek rano i robi kolejno:

1. pobiera ustawy, nowe akty i projekty (`pipeline/fetch.py`),
2. zamienia PDF na tekst i porównuje go z drugim programem (`parse_acts.py`, `verify_parse.py`); ustawa, która nie przejdzie kontroli, zostaje w poprzedniej wersji,
3. szuka nowelizacji nieujętych jeszcze w tekstach jednolitych (`unmerged.py`),
4. sprawdza każdy cytat i każdą liczbę (`build_answers.py`, `audit_numbers.py`),
5. składa przegląd tygodnia (`weekly.py`),
6. buduje stronę, uruchamia testy i publikuje. Gdy test nie przejdzie, zostaje poprzednia wersja strony.

Ręczne uruchomienie: Actions → strona → Run workflow.

## Gdzie co zmienić

- `content/answers/*.txt`: odpowiedzi. `#` id, klasa i pytanie, `~` inne sformułowania, `=` odpowiedź, `-` informacje, `>` kroki, `!` terminy, `?` wyjątki, `@` ustawa, artykuł i cytat, `%` źródło zewnętrzne.
- `content/variants.txt`: potoczne sformułowania pytań.
- `content/weekly/RRRR-NN.json`: opcjonalna redakcja przeglądu. Bez niej przegląd jest automatyczny.
- `content/calendar.json`: kalendarz zmian.

Po zmianie odpowiedzi sprawdzonej z ustawą: `python pipeline/build_answers.py --strict --verify`.

## Pytanie z terminala

    node pipeline/ask.mjs "szef nie wypłacił pensji"
    node pipeline/ask.mjs "art. 188 kodeksu pracy"

## Testy

    node --test tests/*.test.mjs
    node pipeline/quality.mjs
    node tests/e2e.mjs

`tests/golden/real.tsv` zawiera tytuły publicznych wątków z forumprawne.org, `dictated.tsv` pytania ułożone przez AI. Połowa pytań służy do strojenia, połowa tylko do pomiaru.

## Źródła i licencje

Teksty ustaw: [API Sejmu](https://api.sejm.gov.pl/eli.html) i [ISAP](https://isap.sejm.gov.pl/). Kroje Playfair Display i Instrument Sans: SIL Open Font License 1.1.
