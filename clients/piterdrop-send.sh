#!/bin/sh
# Wysyla pliki do PiterDrop z linii polecen / menu plikow (Linux, macOS, WSL), z wznawianiem.
# Send files to PiterDrop from the command line or a file-manager action, resumable.
#
#   piterdrop-send.sh FILE [FILE...]
#
# Pliki lecą porcjami po 4 MiB (jak w aplikacji). Po zerwaniu sieci ponowne uruchomienie tego samego
# polecenia wznawia od miejsca, które serwer już ma. / Files go up in 4 MiB chunks like in the app;
# after a dropped connection, run the same command again and it resumes where the server left off.
#
# Konfiguracja / config: ~/.config/piterdrop.conf  (chmod 600), np.:
#   PD_URL=http://pa
#   PD_PASSWORD=twoje-haslo
#   PD_DEVICE="Laptop Piotra"      # (opcjonalnie, w cudzyslowie) nazwa widoczna przy pliku; domyslnie hostname
# (mozna tez zmienna srodowiskowa PITERDROP_CONFIG ze sciezka do innego pliku)
set -eu

CONF="${PITERDROP_CONFIG:-$HOME/.config/piterdrop.conf}"
[ -f "$CONF" ] || { echo "Brak pliku konfiguracji / missing config: $CONF" >&2; exit 2; }
# shellcheck disable=SC1090
. "$CONF"
: "${PD_URL:?PD_URL nie ustawione / not set in $CONF}"
: "${PD_PASSWORD:?PD_PASSWORD nie ustawione / not set in $CONF}"
PD_URL="${PD_URL%/}"
PD_DEVICE="${PD_DEVICE:-$(hostname 2>/dev/null || echo cli)}"
CHUNK="${PD_CHUNK:-4194304}"                     # rozmiar porcji (zmiana tylko do testow / tests only)
[ "$#" -gt 0 ] || { echo "Uzycie / usage: $0 FILE [FILE...]" >&2; exit 2; }

TMP=$(mktemp "${TMPDIR:-/tmp}/piterdrop.XXXXXX")
trap 'rm -f "$TMP"' EXIT INT TERM

urlenc() { # kodowanie procentowe (bajtami, bez zaleznosci od locale)
  LC_ALL=C awk 'BEGIN{for(i=0;i<256;i++)o[sprintf("%c",i)]=i}
    {n=split($0,c,"");r="";for(i=1;i<=n;i++){ch=c[i];
      if(ch~/[A-Za-z0-9._~-]/)r=r ch;else r=r sprintf("%%%02X",o[ch])}printf "%s",r}'
}
cu() { curl -sS -H "PW: $PD_PASSWORD" "$@"; }
status() { cu -o /dev/null -w '%{http_code}' "$@" 2>/dev/null || echo 000; }
mtime() { stat -c %Y "$1" 2>/dev/null || stat -f %m "$1" 2>/dev/null || echo 0; }
part_size() { # ile pliku ma serwer; 0 = nie ma go wcale; kod 1 = brak odpowiedzi, 2 = serwer odmowil
  head=$(cu -I -w 'http=%{http_code}\n' "$1" 2>/dev/null | tr -d '\r')
  case "$(printf '%s\n' "$head" | sed -n 's/^http=//p' | tail -n 1)" in
    404) echo 0 ;;
    200) n=$(printf '%s\n' "$head" | awk -F': *' 'tolower($1)=="content-length"{print $2}' | tail -n 1)
         [ -n "$n" ] || return 1
         echo "$n" ;;
    408|429|5??|000|"") return 1 ;;
    *) return 2 ;;
  esac
}

send_one() {
  f=$1; name=$(basename "$f"); size=$(wc -c < "$f" | tr -d ' ')
  id="pd-sh-$(printf '%s|%s|%s' "$name" "$size" "$(mtime "$f")" | cksum | awk '{print $1}')-$size"
  part="$PD_URL/drop/$id.pdpart"

  # Porcja bez odpowiedzi mogla dojsc w calosci, w czesci albo wcale. Dlatego przed kazda porcja i na koncu
  # pytamy serwer, ile ma, i bez tej liczby nic nie dopisujemy. Poprawny rozmiar lezy miedzy min a max.
  # A chunk without a reply may have arrived whole, in part or not at all, so ask the server before every chunk.
  fails=0; restarts=0; min=0; max=$size; first=1
  if [ "$size" -eq 0 ]; then : > "$TMP"; cu -fo /dev/null -T "$TMP" "$part?apnd&ck"; fi
  while :; do
    rc=0; off=$(part_size "$part") || rc=$?
    if [ "$rc" -eq 0 ]; then
      if [ "$off" -lt "$min" ] || [ "$off" -gt "$max" ]; then   # cos dopisalo sie dwa razy albo zginelo: od nowa
        cu -X POST -o /dev/null "$part?delete" 2>/dev/null || true
        restarts=$((restarts + 1))
        if [ "$restarts" -gt 3 ]; then echo; echo "BLAD / FAILED (zly rozmiar na serwerze / wrong size on the server): $f" >&2; return 1; fi
        min=0; max=0; continue
      fi
      if [ "$first" -eq 1 ] && [ "$off" -gt 0 ]; then echo "Wznawiam od / resuming at $off z / of $size B: $name"; fi
      first=0
      [ "$off" -lt "$size" ] || break
      tail -c +$((off + 1)) "$f" | head -c "$CHUNK" > "$TMP"
      min=$off; max=$((off + $(wc -c < "$TMP")))
      cu -fo /dev/null -T "$TMP" "$part?apnd&ck" || rc=$?
      if [ "$rc" -eq 0 ]; then
        min=$max; fails=0
        printf '\r%s: %d%%' "$name" $((max * 100 / size))
        continue
      fi
      [ "$rc" -ne 22 ] || rc=2                           # 4xx/5xx od serwera (np. zle haslo, brak miejsca)
    fi
    if [ "$rc" -eq 2 ]; then                             # bez ponawiania
      echo; echo "BLAD / FAILED (serwer odrzucil / server refused): $f" >&2
      cu -X POST -o /dev/null "$part?delete" 2>/dev/null || true; return 1
    fi
    fails=$((fails + 1))
    if [ "$fails" -gt 8 ]; then echo; echo "BLAD / FAILED (brak sieci / no network): $f - uruchom ponownie, aby wznowic / run again to resume" >&2; return 1; fi
    sleep $((fails < 8 ? fails * 2 : 15))
  done
  [ "$size" -eq 0 ] || echo

  # Nie nadpisuj: jesli nazwa jest zajeta, dopisz znacznik czasu.
  final=$name
  if [ "$(status -I "$PD_URL/drop/$(printf %s "$final" | urlenc)")" = "200" ]; then
    base="${name%.*}"; ext=""; [ "$base" != "$name" ] && ext=".${name##*.}"
    final="$base-$(date +%H%M%S)$ext"
  fi
  # Opis "kto wyslal" przed zmiana nazwy (hook powiadomien tez z niego korzysta).
  info="$PD_URL/drop/$(printf %s "$final.pdinfo" | urlenc)"
  cu -X POST -o /dev/null "$info?delete" 2>/dev/null || true
  dev=$(printf %s "$PD_DEVICE" | sed 's/\\/\\\\/g; s/"/\\"/g' | cut -c1-40)
  printf '{"d":"%s","t":%s}' "$dev" "$(date +%s)" > "$TMP"
  cu -o /dev/null -T "$TMP" "$info" 2>/dev/null || true

  reply=$(cu -X POST "$part?move=$(printf %s "/drop/$final" | urlenc)" | sed 's/<[^>]*>/ /g' | tr -s ' \n' ' ')
  case "$reply" in
    k|"k "*) echo "OK: $final" ;;
    *) cu -X POST -o /dev/null "$part?delete" || true; cu -X POST -o /dev/null "$info?delete" || true
       echo "BLAD / FAILED: $f ($reply)" >&2; return 1 ;;
  esac
}

fail=0
for f in "$@"; do
  if [ ! -f "$f" ]; then echo "Pomijam (to nie plik) / skipping: $f" >&2; fail=1; continue; fi
  send_one "$f" || fail=1
done
exit "$fail"
