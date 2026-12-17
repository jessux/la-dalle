#!/usr/bin/env bash
# Zip à envoyer sur CrazyGames : la version web + leur SDK (ajouté seulement ici). Sortie : la-dalle-crazygames.zip
set -e
cd "$(dirname "$0")"
rm -rf cg la-dalle-crazygames.zip && mkdir cg && cp index.html sim.js render3d.js three.min.js cg/
sed -i 's#<script src="three.min.js">#<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n<script src="three.min.js">#' cg/index.html
grep -q crazygames-sdk cg/index.html
if command -v zip >/dev/null; then (cd cg && zip -qr ../la-dalle-crazygames.zip .); fi
