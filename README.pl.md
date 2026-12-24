# PiterDrop

Wymiana plików w stylu AirDrop między własnymi urządzeniami, serwowana z Raspberry Pi przez
[Tailscale](https://tailscale.com). Zdjęcia i pliki między telefonem a laptopem - bez chmury,
nic w publicznym internecie. Oparte na [copyparty](https://github.com/9001/copyparty) (Docker).
English: [README.md](README.md).

W tailnecie pojawia się jako osobny węzeł `pa` (`http://pa`).

![PiterDrop na telefonie: logowanie, skrzynka, akcje na pliku, notatka](docs/screenshots/piterdrop-mobile-pl.png)

*Logowanie, skrzynka Odebrane, akcje na pliku i szybka notatka. Interfejs jest po polsku i po angielsku (zależnie od języka przeglądarki; przełącznik PL/EN w rogu).*

![PiterDrop: podgląd, urządzenia, Zachowane, QR](docs/screenshots/piterdrop-features-pl.png)

*Skrzynka z transferem na żywo, podgląd na cały ekran, zakładka Zachowane i kod QR do parowania.*

- **Telefon na pierwszym miejscu:** duży przycisk wysyłania, skróty Zdjęcia / Aparat / Notatka,
  żywa skrzynka, miniatury, pobieranie / udostępnianie / kopiowanie / usuwanie, zip wszystkiego.
- **Wysyłanie z każdej platformy:** menu Udostępnij na Androidzie (PWA), Skrót na iOS/macOS, *Wyślij do* w Windows, powłoka i menedżery plików na Linuksie/macOS - zobacz [docs/share.pl.md](docs/share.pl.md).
- **Podgląd, kto wysłał, transfery na żywo, Zachowane, ntfy, QR:** podgląd zdjęć/wideo/PDF na cały ekran, urządzenie nadawcy przy pliku, wysyłki innych urządzeń na żywo, opcjonalna zakładka *Zachowane* na karcie SD, push przez ntfy i kod QR do parowania - zobacz [docs/advanced.pl.md](docs/advanced.pl.md).
- **Dwa języki:** interfejs po polsku i angielsku; zależnie od języka przeglądarki, przełącznik PL/EN (zapamiętywany na urządzeniu).
- **Wznawianie:** pliki lecą porcjami po 4 MiB; po zerwaniu połączenia wysyłanie wraca od miejsca,
  które serwer już ma. Plik pojawia się dopiero, gdy na serwerze ma ten sam rozmiar.
- **PWA:** z HTTPS (`docker-compose.https.yml`, wymaga *Enable HTTPS* na stronie DNS w Tailscale)
  instaluje się na ekranie głównym i pojawia się w menu „Udostępnij” na Androidzie.
- **Oszczędza kartę SD i RAM:** katalog wymiany i indeks to **tmpfs**, pliki znikają po 36 h,
  wolumen ma limit 640 MiB, wymagane jest logowanie. Po restarcie Pi wymiana jest pusta.
  Surowy interfejs copyparty i WebDAV: `http://pa/drop/`.

## Uruchomienie

```sh
cp cfg/copyparty.conf.example cfg/copyparty.conf
sed -i "s/CHANGE-ME/$(openssl rand -base64 18 | tr -d '/+=')/" cfg/copyparty.conf
export TS_AUTHKEY=tskey-auth-...          # panel Tailscale -> Settings -> Keys; tylko przy pierwszym starcie
docker compose up -d                       # http://pa
# opcjonalnie PWA (HTTPS + port 80):
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
```

Konto to `piotr` (zmienisz w `cfg/copyparty.conf`, tam też rozmiar i czas życia: `vmaxb`, `lifetime`).

## Testy

```sh
pip install pytest pyyaml pillow
pytest
```

## Licencja

MIT - zobacz [LICENSE](LICENSE).
