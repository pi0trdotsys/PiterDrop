# Funkcje zaawansowane

## Podgląd, urządzenia, transfery na żywo
- Dotknij pliku, żeby otworzyć podgląd na cały ekran: zdjęcia (swipe lub strzałki), wideo, audio,
  PDF i tekst. Przycisk `...` przy wierszu otwiera pobieranie / udostępnianie / kopiowanie /
  zachowywanie / usuwanie.
- Każdy plik pokazuje, **które urządzenie go wysłało**. Domyślna nazwa to np. „Telefon z Androidem”;
  zmienisz ją przyciskiem *To urządzenie* na dole skrzynki. Nazwa jedzie w małym pliku
  `<nazwa>.pdinfo` obok pliku (w aplikacji ukryty, znika razem z plikiem).
- Gdy inne urządzenie coś wysyła, pasek **Wysyłane teraz** pokazuje nazwę pliku, urządzenie i postęp
  (podczas transferu aplikacja odpytuje serwer co 2 s).
- **Dodaj urządzenie:** przycisk QR w nagłówku pokazuje kod z adresem, pod którym otwarto PiterDrop.
  Zeskanuj go aparatem telefonu (telefon musi być w tym samym Tailscale).

## Zachowane (przeżyje wygaśnięcie po 36 h)
Katalog wymiany jest w RAM-ie i wygasa. Opcjonalny drugi wolumen na karcie SD daje zakładkę
*Zachowane* i przycisk **Zachowaj**, który tam przenosi plik:

```sh
mkdir -p data/keep                              # obok docker-compose.yml
# docker-compose.yml: odkomentuj   - ./data/keep:/w/keep
# cfg/copyparty.conf: odkomentuj sekcję [/keep] (limity: 2 GB wolnego, 3 GB, 14 dni)
docker compose up -d
```
Zakładka pojawia się sama, gdy `/keep` istnieje i można do niego pisać. Zachowane pliki trafiają na
kartę SD, więc zostaw rozsądne limity.

## Powiadomienia (ntfy)
Hook copyparty (`cfg/hooks/ntfy.py`, włączony w przykładowej konfiguracji) wysyła jedno powiadomienie
na **ukończony** plik - nie na porcję - do [ntfy](https://ntfy.sh), razem z nazwą urządzenia. Travel
compose z repozytorium Cyberdeck ma już własny ntfy; aplikacja ntfy na telefonie daje wtedy prawdziwy
push na zablokowanym ekranie.

```sh
cp cfg/ntfy.url.example cfg/ntfy.url            # potem uzupełnij: url=..., opcjonalnie click=, token=, names=0
docker compose restart copyparty
```
Nazwy plików trafiają na serwer ntfy. Na cudzym serwerze (ntfy.sh) użyj trudnego do odgadnięcia
tematu i `names=0`. W starszym `cfg/copyparty.conf` dopisz w `[/drop]` flagę
`xar: f,j,/cfg/hooks/ntfy.py`, żeby włączyć hook.

## Klienty wiersza poleceń z wznawianiem
`clients/piterdrop-send.sh` i skrypt *Wyślij do* w Windows wysyłają porcjami po 4 MiB jak aplikacja.
Po zerwaniu sieci **uruchom to samo polecenie jeszcze raz**: pyta serwer, ile już ma, i kontynuuje.
Zapisują też urządzenie nadawcy (`PD_DEVICE` w `~/.config/piterdrop.conf` albo nazwa podana przy
`Install-PiterDrop.ps1`).
