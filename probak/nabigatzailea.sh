#!/bin/sh
# Nabigatzaileko probak (Chromium), taldeka eta aldi berean: ~30 s, bata bestearen atzetik ~75 s. Txabola_03/ karpetatik: sh probak/nabigatzailea.sh
# Proba bakoitzak bere broker, simulagailu eta orria ditu (ataka askeak): ez dute elkar ukitzen. Azken taldeak gainerako guztiak hartzen ditu.
irteera=$(mktemp -d)
A="^(Errele|Datuak|Simul|429|Gakorik)"; B="^Ordutegi"; C="^(Tenporizadorea|IAk|IAren|Eskaera)"; D="^Galdera"; E="^Hesia"; F="^(Pantaila|Txata)"
talde() { izena=$1; shift; node --test "$@" probak/jarvis_e2e.mjs > "$irteera/$izena" 2>&1 || echo "$izena" >> "$irteera/huts"; }
talde a --test-name-pattern="$A" &
talde b --test-name-pattern="$B" &
talde c --test-name-pattern="$C" &
talde d --test-name-pattern="$D" --test-name-pattern="$E" &
talde f --test-name-pattern="$F" &
talde e --test-skip-pattern="$F" --test-skip-pattern="$A" --test-skip-pattern="$B" --test-skip-pattern="$C" --test-skip-pattern="$D" --test-skip-pattern="$E" &
wait
cat "$irteera"/? | grep -E '^ℹ (pass|fail|skipped)' | awk '{n[$2]+=$3} END {printf "nabigatzailea: %d ondo, %d huts, %d saltatuta\n", n["pass"], n["fail"], n["skipped"]}'
if [ -f "$irteera/huts" ]; then
  for t in $(cat "$irteera/huts"); do sed -n '/failing tests/,$p' "$irteera/$t"; done
  exit 1
fi
