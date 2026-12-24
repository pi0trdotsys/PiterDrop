<div align="center">

<img src="web/icon-192.png" width="96" alt="">

# PiterDrop

**Przesyłaj zdjęcia i pliki między własnym telefonem, tabletem i laptopem, bez chmury i bez kabla.**

[🇬🇧 English](README.md) · 🇵🇱 Polski

[![CI](https://github.com/pi0trdotsys/PiterDrop/actions/workflows/ci.yml/badge.svg)](https://github.com/pi0trdotsys/PiterDrop/actions/workflows/ci.yml)
![Raspberry Pi](https://img.shields.io/badge/Raspberry%20Pi-A22846?logo=raspberrypi&logoColor=white)
[![Licencja](https://img.shields.io/github/license/pi0trdotsys/PiterDrop)](LICENSE)
[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/pi0trdotsys/PiterDrop)](https://scorecard.dev/viewer/?uri=github.com/pi0trdotsys/PiterDrop)

[**Wysyłanie z każdego urządzenia**](docs/share.pl.md) · [Funkcje zaawansowane](docs/advanced.pl.md) · [Zgłoś problem](https://github.com/pi0trdotsys/PiterDrop/issues)

</div>

PiterDrop działa jak AirDrop, ale dla mieszanki Androida, iPhone'a, Windows, Linuksa i Maca: otwierasz stronę, dotykasz *Wyślij*, a plik czeka w skrzynce na pozostałych urządzeniach.

Działa na domowym Raspberry Pi i jest dostępny tylko w Twojej prywatnej sieci [Tailscale](https://tailscale.com), jako osobne urządzenie o nazwie `pa` (`http://pa`). W publicznym internecie nic nie widać. Pliki przechowuje [copyparty](https://github.com/9001/copyparty), serwer plików działający w Dockerze.

## Zrzuty ekranu

| Skrzynka | Akcje na pliku | Szybka notatka | Logowanie |
|---|---|---|---|
| ![Skrzynka na telefonie: duży przycisk Wyślij, skróty do zdjęć, aparatu i notatki oraz lista odebranych plików](docs/screenshots/mobile-pl-inbox.png) | ![Panel jednego pliku z przyciskami Pobierz, Udostępnij, Kopiuj link i Usuń](docs/screenshots/mobile-pl-sheet.png) | ![Okno do wpisania notatki lub linku](docs/screenshots/mobile-pl-note.png) | ![Ekran logowania z polem na hasło](docs/screenshots/mobile-pl-login.png) |

![Cztery ekrany: skrzynka z trwającym transferem, podgląd zdjęcia na cały ekran, zakładka Zachowane i kod QR do dodania urządzenia](docs/screenshots/piterdrop-features-pl.png)

*Od lewej: plik przychodzący z innego urządzenia, podgląd na cały ekran, zakładka Zachowane, kod QR, który dodaje telefon.*

## Funkcje

- **Zrobiony pod telefon.** Duży przycisk wysyłania i skróty do zdjęć, aparatu i notatek. Skrzynka sama się odświeża w ciągu kilku sekund.
- **Wysyłanie z każdego systemu.** Menu Udostępnij na Androidzie, Skrót na iPhonie i Macu, *Wyślij do* w Windows, wiersz poleceń i menedżery plików na Linuksie i Macu. Konfiguracja: [docs/share.pl.md](docs/share.pl.md).
- **Wznawianie.** Pliki lecą porcjami po 4 MiB. Po zerwaniu połączenia wysyłanie rusza od miejsca, które serwer już ma, a plik pojawia się dopiero, gdy kopia na serwerze ma właściwy rozmiar.
- **Podgląd na cały ekran.** Zdjęcia, wideo, audio, PDF i tekst otwierają się na całym ekranie, od razu w przeglądarce.
- **Widać, kto wysłał.** Przy każdym pliku jest nazwa urządzenia, a wysyłanie z innych urządzeń widać na żywo.
- **Wszystko naraz.** Pobieraj, udostępniaj, kopiuj i usuwaj pojedyncze pliki albo weź całą skrzynkę jako zip.
- **Zakładka Zachowane.** Opcjonalnie: przenosi plik na kartę SD, zanim wygaśnie.
- **Powiadomienia.** Opcjonalnie: wiadomość push przez [ntfy](https://ntfy.sh), gdy przyjdzie plik.
- **Instaluje się jak aplikacja.** Po włączeniu HTTPS trafia na ekran główny i pojawia się w menu Udostępnij na Androidzie.
- **Dwa języki.** Polski i angielski, zależnie od języka przeglądarki albo z przycisku PL/EN.

## Jak zacząć

Potrzebujesz Raspberry Pi (albo innego komputera z Linuksem) z Docker Compose oraz konta [Tailscale](https://tailscale.com) z dodanymi urządzeniami.

### Instalacja

1. Pobierz projekt i utwórz konfigurację z losowym hasłem:

   ```sh
   git clone https://github.com/pi0trdotsys/PiterDrop.git
   cd PiterDrop
   cp cfg/copyparty.conf.example cfg/copyparty.conf
   sed -i "s/CHANGE-ME/$(openssl rand -base64 18 | tr -d '/+=')/" cfg/copyparty.conf
   ```

2. W panelu Tailscale (Settings → Keys) wygeneruj klucz. Jest potrzebny tylko przy pierwszym starcie:

   ```sh
   export TS_AUTHKEY=tskey-auth-...
   docker compose up -d
   ```

3. Otwórz `http://pa` na dowolnym swoim urządzeniu i zaloguj się hasłem z `cfg/copyparty.conf`.

Aby zainstalować PiterDrop jako aplikację na telefonie, najpierw włącz *Enable HTTPS* na stronie DNS w panelu Tailscale, a potem uruchom go z drugim plikiem:

```sh
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
```

Adres to wtedy `https://pa.<twój-tailnet>.ts.net`. Więcej uwag jest na początku pliku [`docker-compose.yml`](docker-compose.yml).

### Aktualizacja

```sh
git pull
docker compose up -d
```

Jeśli używasz HTTPS, powtórz dłuższe polecenie z poprzedniego kroku. Hasło, adres ntfy i katalog `data/` nie należą do repozytorium, więc `git pull` ich nie rusza.

`scripts/pi-update.sh`, uruchomiony na Pi w katalogu projektu, uzupełnia starszą konfigurację: włącza hook ntfy i zakładkę Zachowane, zostawia kopie `*.bak` i uruchamia serwer ponownie razem z plikiem HTTPS.

## Konfiguracja

Ustawienia są w `cfg/copyparty.conf`:

| Ustawienie | Domyślnie | Znaczenie |
|---|---|---|
| `[accounts]` | `piotr` | nazwa konta i hasło; po zmianie nazwy zmień ją też w `rwmd:` |
| `lifetime` | 36 godzin | po tym czasie plik znika |
| `vmaxb` | 640 MiB | rozmiar całej skrzynki |
| `vmaxn` | 2048 | liczba plików |

Zakładkę Zachowane, powiadomienia, nazwy urządzeń i klienty wiersza poleceń opisuje [docs/advanced.pl.md](docs/advanced.pl.md).

## Jak to działa

- Na Pi działają dwa kontenery: Tailscale, który dołącza do Twojej sieci jako `pa`, i copyparty, które korzysta z jego połączenia. Na samym Pi nie jest otwierany żaden port.
- Skrzynka i jej indeks są w pamięci (tmpfs), więc nic nie zapisuje się na karcie SD i karta się nie zużywa. Po restarcie skrzynka jest pusta. Tak ma być.
- Strona w `web/` to zwykły HTML i JavaScript, który rozmawia z copyparty.
- Oryginalny interfejs copyparty i WebDAV (Finder, Eksplorator, rclone) zostają pod `http://pa/drop/`.

## Prywatność

- Pliki krążą tylko między Twoimi urządzeniami a Twoim Pi, wewnątrz Tailscale. Odczyt i wysyłanie plików wymagają hasła, nawet w tej sieci.
- Strona nie ładuje niczego z zewnętrznych serwerów i nie ma analityki.
- Jeśli włączysz ntfy, nazwa i rozmiar pliku oraz nazwa urządzenia nadawcy trafiają na wybrany przez Ciebie serwer ntfy. Na cudzym serwerze użyj trudnego do odgadnięcia tematu i ustaw `names=0`, co usuwa nazwę pliku z treści.

## Technologie

- Docker Compose, copyparty i Tailscale
- Interfejs: HTML, CSS i JavaScript bez kroku budowania, instalowany jako PWA
- Klienty: powłoka POSIX i PowerShell
- Testy: pytest i wbudowane testy Node.js

## Dla deweloperów

| Ścieżka | Co tam jest |
|---|---|
| `web/` | strona PiterDrop |
| `cfg/` | przykładowa konfiguracja i hook ntfy |
| `clients/` | wysyłanie z Windows, Linuksa i Maca |
| `docs/` | poradniki i zrzuty ekranu |
| `tests/` | testy strony, konfiguracji i klientów |

```sh
pip install pytest pyyaml
pytest
node --test tests/*.test.mjs
```

Zgłaszanie luk bezpieczeństwa: [SECURITY.md](SECURITY.md).

## Status projektu

Projekt aktywny. Znane ograniczenia:

- Jedno wspólne konto. PiterDrop jest dla Twoich własnych urządzeń, a nie dla grupy osób.
- Pojedynczy plik nie może być większy niż skrzynka (domyślnie 640 MiB), bo wszystko jest w pamięci.
- Safari i iOS nie pozwalają stronom dołączyć do menu Udostępnij, więc iPhone i Mac potrzebują Skrótu z [docs/share.pl.md](docs/share.pl.md). Nie obejmują go testy automatyczne.

## Licencja

[MIT](LICENSE)

Część serwerowa to [copyparty](https://github.com/9001/copyparty). PiterDrop zaczynał jako część projektu [Cyberdeck-RPi-4](https://github.com/pi0trdotsys/Cyberdeck-RPi-4/blob/main/README.pl.md).
