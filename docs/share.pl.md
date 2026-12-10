# Wysyłanie do PiterDrop z każdej platformy

Menu „Udostępnij” / „Wyślij do” należą do systemu, więc PiterDrop wpina się w każde tak, jak dany
system pozwala. Zamień `http://pa` na swój adres, jeśli jest inny.

| Platforma | Jak | Konfiguracja |
|---|---|---|
| **Android** (Chrome, Edge), **ChromeOS** | Udostępnij -> *PiterDrop* (zainstalowana PWA, Web Share Target) | Otwórz `https://pa.<tailnet>.ts.net`, *Zainstaluj aplikację* (wymaga nakładki HTTPS) |
| **iPhone / iPad / Mac** | Udostępnij -> *PiterDrop* (Skrót Apple) | Zrób skrót poniżej (2 min) |
| **Windows** | Prawy klik -> *Wyślij do* -> *PiterDrop* | `clients\windows\Install-PiterDrop.ps1` |
| **Linux** | Dolphin: prawy klik -> *Wyślij do PiterDrop*; Nautilus: menu *Skrypty*; albo wiersz poleceń | `clients/piterdrop-send.sh` + konfiguracja |
| **macOS / WSL / dowolna powłoka** | `piterdrop-send.sh PLIK...` | `clients/piterdrop-send.sh` + konfiguracja |

Safari i iOS nie obsługują Web Share Target, więc urządzenia Apple wymagają Skrótu; aplikacja
webowa nie ma innej drogi.

## Windows

```powershell
cd clients\windows
.\Install-PiterDrop.ps1          # zapyta o adres i hasło
```

Kopiuje skrypt do `%APPDATA%\PiterDrop`, zapisuje hasło chronione przez Windows DPAPI (odczyta je
tylko Twoje konto Windows) i dodaje `PiterDrop` do menu *Wyślij do*. Potrzebuje `curl.exe`, który
jest w Windows 10/11. Usuwanie: `.\Install-PiterDrop.ps1 -Uninstall`.

## Linux / macOS / powłoka

```sh
install -m 755 clients/piterdrop-send.sh ~/.local/bin/
printf 'PD_URL=http://pa\nPD_PASSWORD=twoje-haslo\n' > ~/.config/piterdrop.conf
chmod 600 ~/.config/piterdrop.conf
piterdrop-send.sh zdjecie.jpg raport.pdf
```

- **Dolphin (KDE):** `cp clients/linux/piterdrop-send.desktop ~/.local/share/kio/servicemenus/`
- **Nautilus (GNOME):** `ln -s ~/.local/bin/piterdrop-send.sh ~/.local/share/nautilus/scripts/"Send to PiterDrop"`
- **macOS Finder:** Automator -> *Akcja szybka* (pliki, Finder) -> *Uruchom skrypt powłoki* z
  `~/.local/bin/piterdrop-send.sh "$@"` (dane wejściowe: *jako argumenty*); albo Skrót poniżej.

Wysyłanie jest porcjami i wznawialne (po zerwaniu połączenia uruchom to samo polecenie). Gdy nazwa jest zajęta, skrypt dopisuje znacznik czasu zamiast nadpisywać.

## iPhone, iPad i Mac (Skróty)

Nie objęte testami automatycznymi - opisane na podstawie działania aplikacji Skróty.

1. *Skróty* -> **+** -> nazwij `PiterDrop`.
2. Szczegóły skrótu (i) -> włącz **Pokaż w arkuszu udostępniania** i **Odbieraj** obrazy, multimedia, pliki, PDF.
3. Dodaj **Powtórz dla każdego** dla *Wejścia skrótu*.
4. Wewnątrz: **Pobierz zawartość adresu URL**
   - URL: `http://pa/drop/` i zmienna *Element powtórzenia -> Nazwa*
   - Pokaż więcej -> Metoda **PUT**, Nagłówki: `PW` = Twoje hasło, Treść żądania **Plik** = *Element powtórzenia*
5. Po pętli: **Pokaż powiadomienie** „Wysłano do PiterDrop”.

Ten sam skrót pojawia się w menu Udostępnij na Macu i w Akcjach szybkich (macOS 12+).
