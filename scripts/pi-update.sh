#!/bin/sh
# Aktualizacja PiterDrop na Raspberry Pi (uruchamiane NA Pi, w katalogu ~/copyparty). Idempotentne.
# Run ON the Pi inside ~/copyparty after unpacking the update archive. Safe to run repeatedly.
#   - wlacza hook ntfy w [/drop] (flaga xar) i wolumen /keep (zakladka "Zachowane"),
#   - tworzy data/keep i odkomentowuje jego montowanie w docker-compose.yml,
#   - zostawia kopie *.bak, potem odtwarza kontenery.
set -eu
CONF=cfg/copyparty.conf; COMPOSE=docker-compose.yml
[ -f "$CONF" ] && [ -f "$COMPOSE" ] || { echo "Uruchom w katalogu z docker-compose.yml i cfg/copyparty.conf (np. ~/copyparty)." >&2; exit 2; }

cp -n "$CONF" "$CONF.bak" 2>/dev/null || true
cp -n "$COMPOSE" "$COMPOSE.bak" 2>/dev/null || true

# 1) hook ntfy: flaga xar w sekcji [/drop], zaraz po vmaxn
if grep -q 'hooks/ntfy.py' "$CONF"; then echo "conf: hook ntfy juz jest"; else
  awk '/^\[\/drop\]/{d=1} /^\[/ && !/^\[\/drop\]/{d=0}
       {print} d && /^[[:space:]]+vmaxn:/ && !done {print "    xar: f,j,/cfg/hooks/ntfy.py   # powiadomienie ntfy (dziala z cfg/ntfy.url)"; done=1}' "$CONF" > "$CONF.new"
  if grep -q 'hooks/ntfy.py' "$CONF.new"; then mv "$CONF.new" "$CONF"; echo "conf: dodano hook ntfy"; else rm -f "$CONF.new"; echo "UWAGA: nie znalazlem linii vmaxn w [/drop] - dopisz recznie: xar: f,j,/cfg/hooks/ntfy.py" >&2; fi
fi

# 2) wolumen /keep w konfiguracji
if grep -q '^\[/keep\]' "$CONF"; then echo "conf: [/keep] juz jest"; else
  user=$(awk '/^\[accounts\]/{a=1;next} a && /^[[:space:]]*[A-Za-z0-9_.-]+:/{sub(/^[[:space:]]+/,""); sub(/:.*/,""); print; exit}' "$CONF")
  [ -n "$user" ] || user=piotr
  cat >> "$CONF" <<KEEP

# Trwaly katalog na karcie SD (zakladka "Zachowane" w aplikacji).
[/keep]
  /w/keep
  accs:
    rwmd: $user
  flags:
    e2ds
    # nie zejdz ponizej 2 GiB wolnego miejsca na karcie
    df: 2g
    vmaxb: 3g
    # 14 dni
    lifetime: 1209600
KEEP
  echo "conf: dodano [/keep] (konto $user)"
fi

# 3) katalog i montowanie w compose
mkdir -p data/keep
if grep -Eq '^[[:space:]]+- \./data/keep:/w/keep' "$COMPOSE"; then echo "compose: montowanie keep juz jest"
elif grep -Eq '^[[:space:]]*# - \./data/keep:/w/keep' "$COMPOSE"; then
  sed -i 's|^\([[:space:]]*\)# - \./data/keep:/w/keep|\1- ./data/keep:/w/keep|' "$COMPOSE"; echo "compose: wlaczono montowanie keep"
else echo "UWAGA: w docker-compose.yml nie ma linii z ./data/keep - dopisz w volumes: '- ./data/keep:/w/keep'" >&2; fi

# 4) restart
FILES="-f $COMPOSE"; [ -f docker-compose.https.yml ] && FILES="$FILES -f docker-compose.https.yml"
# shellcheck disable=SC2086
docker compose $FILES up -d --force-recreate copyparty   # nowy plik konfiguracji = nowy i-wezel; bez tego kontener widzi stary
sleep 4
# shellcheck disable=SC2086
docker compose $FILES ps
[ -f cfg/ntfy.url ] || echo "ntfy: brak cfg/ntfy.url - powiadomienia wylaczone (patrz cfg/ntfy.url.example)"
echo "Gotowe. Odswiez http://pa (na telefonie zamknij i otworz karte)."
