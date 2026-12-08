#!/bin/sh
# Wysyla pliki do PiterDrop z linii polecen / menu plikow (Linux, macOS, WSL).
# Send files to PiterDrop from the command line or a file-manager action.
#
#   piterdrop-send.sh FILE [FILE...]
#
# Konfiguracja / config: ~/.config/piterdrop.conf  (chmod 600), np.:
#   PD_URL=http://pa
#   PD_PASSWORD=twoje-haslo
# (mozna tez zmienna srodowiskowa PITERDROP_CONFIG ze sciezka do innego pliku)
set -eu

CONF="${PITERDROP_CONFIG:-$HOME/.config/piterdrop.conf}"
[ -f "$CONF" ] || { echo "Brak pliku konfiguracji / missing config: $CONF" >&2; exit 2; }
# shellcheck disable=SC1090
. "$CONF"
: "${PD_URL:?PD_URL nie ustawione / not set in $CONF}"
: "${PD_PASSWORD:?PD_PASSWORD nie ustawione / not set in $CONF}"
PD_URL="${PD_URL%/}"
[ "$#" -gt 0 ] || { echo "Uzycie / usage: $0 FILE [FILE...]" >&2; exit 2; }

urlenc() { # kodowanie procentowe (bajtami, bez zaleznosci od locale)
  LC_ALL=C awk 'BEGIN{for(i=0;i<256;i++)o[sprintf("%c",i)]=i}
    {n=split($0,c,"");r="";for(i=1;i<=n;i++){ch=c[i];
      if(ch~/[A-Za-z0-9._~-]/)r=r ch;else r=r sprintf("%%%02X",o[ch])}printf "%s",r}'
}

fail=0
for f in "$@"; do
  if [ ! -f "$f" ]; then echo "Pomijam (to nie plik) / skipping: $f" >&2; fail=1; continue; fi
  name=$(basename "$f")
  # Nie nadpisuj: jesli nazwa jest zajeta, dopisz znacznik czasu.
  code=$(curl -s -o /dev/null -w '%{http_code}' -I -H "PW: $PD_PASSWORD" "$PD_URL/drop/$(printf %s "$name" | urlenc)" || true)
  if [ "$code" = "200" ]; then
    base="${name%.*}"; ext=""; [ "$base" != "$name" ] && ext=".${name##*.}"
    name="$base-$(date +%H%M%S)$ext"
  fi
  printf 'Wysylam / sending: %s\n' "$name"
  if curl -fS --progress-bar -H "PW: $PD_PASSWORD" -T "$f" "$PD_URL/drop/$(printf %s "$name" | urlenc)" -o /dev/null; then
    echo "OK"
  else
    echo "BLAD / FAILED: $f" >&2; fail=1
  fi
done
exit "$fail"
