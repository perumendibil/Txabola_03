#!/bin/sh
# Ordenagailuko proba guztiak, aldi berean (firmwarea g++-ekin, app-a Node-rekin). Txabola_03/ karpetatik, Git Bash-en: sh probak/denak.sh
# Firmwareko proba bakoitzaren konpilazio-agindua bere goiburuan dago («g++.exe …»): hemen hura irakurtzen da.
irteera=$(mktemp -d)
for p in probak/*_proba.cpp; do
  ( c=$(sed -n 's|^//.*g++\.exe \(.*\)$|\1|p' "$p" | tr -d '\r' | head -1)
    g++ $c && "./${p%.cpp}.exe" ) > "$irteera/$(basename "$p")" 2>&1 || echo "$p" >> "$irteera/huts" &
done
node_proba() {   # izena, fitxategia, node-ren aukerak
  izena=$1; p=$2; shift 2
  node --test "$@" "$p" > "$irteera/$izena.test.mjs" 2>&1 || echo "$izena.test.mjs" >> "$irteera/huts"
}
for p in probak/*.test.mjs; do
  izena=$(basename "$p" .test.mjs)
  [ "$izena" = sarea ] || node_proba "$izena" "$p" &
done
# sarea: bi proba motelek 6-7 s dituzte itxaroten; aparte, besteekin batera. Broker bakoitzak bere ataka du.
node_proba sarea1 probak/sarea.test.mjs --test-name-pattern="^pasahitz okerra" &
node_proba sarea2 probak/sarea.test.mjs --test-name-pattern="^brokerra eroriz" &
node_proba sarea3 probak/sarea.test.mjs --test-skip-pattern="^pasahitz okerra" --test-skip-pattern="^brokerra eroriz" &
wait
for p in "$irteera"/*_proba.cpp; do tail -1 "$p"; done
cat "$irteera"/*.test.mjs | grep -E '^ℹ (pass|fail)' | awk '{n[$2]+=$3} END {printf "node: %d ondo, %d huts\n", n["pass"], n["fail"]}'
if [ -f "$irteera/huts" ]; then
  echo "HUTS EGIN DUTENAK:"; cat "$irteera/huts"
  while read -r p; do echo "--- $p"; grep -E '^✖|Error|HUTSEGITEA|error:' "$irteera/$(basename "$p")" | head -20; done < "$irteera/huts"
  exit 1
fi
