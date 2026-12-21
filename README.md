# Pobieracz MP4

Rozszerzenie do Chrome, Edge, Brave i Opery. Wykrywa filmy MP4 wczytywane przez stronę (to, co widać w F12 → Network) i pobiera je jednym kliknięciem.

## Instalacja

1. Pobierz `pobieracz-mp4.zip` i rozpakuj go w stałym miejscu.
2. Otwórz `chrome://extensions` (w Edge: `edge://extensions`).
3. Włącz **Tryb dewelopera**.
4. Kliknij **Załaduj rozpakowane** i wskaż folder z plikiem `manifest.json`.

## Użycie

1. Odśwież stronę z filmem i włącz odtwarzanie.
2. Kliknij ikonę rozszerzenia. Liczba na ikonie to liczba wykrytych filmów.
3. Zmień nazwę, jeśli chcesz, i kliknij **Pobierz**. Możesz też wkleić link ręcznie.

## Ograniczenia

- Nie pobiera strumieni HLS/DASH (`.m3u8`, `.mpd`, `.m4s`) ani filmów z DRM.
- Gdy serwer odrzuci zwykłe pobieranie, rozszerzenie próbuje pobrać film przez stronę. Plik trafia wtedy najpierw do pamięci, więc przy bardzo dużych filmach może to nie zadziałać.
- Pobieraj tylko filmy, do których masz prawo.
