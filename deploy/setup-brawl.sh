#!/usr/bin/env bash
# Brawl — installation du jeu et de son serveur sur le VPS (à lancer UNE fois, en root).
# Usage : sudo bash deploy/setup-brawl.sh   (depuis un clone du dépôt yvanngn/brawl)
# Fait : dossiers, service systemd « brawl » (port 3001), droit de redémarrage pour deploy,
# snippet Nginx, et ajout de « include snippets/brawl.conf; » dans le bloc HTTPS de zedtk.com
# (avec sauvegarde, restauration automatique si nginx -t échoue). Relançable sans risque.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Lance ce script avec sudo."; exit 1; }
DIR="$(cd "$(dirname "$0")" && pwd)"
APP=/srv/brawl-server
WEB=/var/www/zedtk/brawl
CONF=/etc/nginx/sites-available/zedtk.conf

# 1. Dossiers
install -d -o deploy -g www-data -m 755 "$WEB"
install -d -o deploy -g deploy -m 755 "$APP"

# 2. Service systemd du serveur de jeu
cat > /etc/systemd/system/brawl.service <<UNIT
[Unit]
Description=Brawl - serveur de jeu (WebSocket)
After=network.target

[Service]
User=deploy
WorkingDirectory=$APP
Environment=PORT=3001 HOST=127.0.0.1 NODE_ENV=production
ExecStart=/usr/bin/node server/index.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable brawl

# 3. Droit pour deploy de redémarrer ce seul service
echo 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart brawl, /usr/bin/systemctl status brawl' > /etc/sudoers.d/brawl
chmod 440 /etc/sudoers.d/brawl && visudo -cf /etc/sudoers.d/brawl

# 4. Snippet Nginx
install -m 644 "$DIR/nginx-brawl.conf" /etc/nginx/snippets/brawl.conf

# 5. Include dans le bloc HTTPS de zedtk.com (automatique, avec sauvegarde)
if grep -q 'snippets/brawl.conf' "$CONF"; then
  echo "include déjà présent dans $CONF"
else
  cp "$CONF" "$CONF.bak-brawl"
  python3 - "$CONF" <<'PY'
import sys, re
p = sys.argv[1]
s = open(p, encoding='utf-8').read()
# trouve chaque bloc « server { ... } » de premier niveau et ajoute l'include dans celui qui écoute en 443 pour zedtk.com
out, i, depth, start = [], 0, 0, None
blocks = []
for m in re.finditer(r'[{}]', s):
    if m.group() == '{':
        if depth == 0: start = m.start()
        depth += 1
    else:
        depth -= 1
        if depth == 0 and start is not None:
            blocks.append((start, m.end())); start = None
target = None
for a, b in blocks:
    body = s[a:b]
    if re.search(r'listen\s+(\[::\]:)?443', body) and 'zedtk.com' in body:
        target = (a, b); break
if not target:
    sys.exit("Bloc HTTPS de zedtk.com introuvable : ajoute l'include à la main.")
a, b = target
body = s[a:b]
body = body[:-1].rstrip() + "\n    include snippets/brawl.conf;\n}"
s = s[:a] + body + s[b:]
open(p, 'w', encoding='utf-8').write(s)
print("include ajouté dans le bloc HTTPS de zedtk.com")
PY
fi

# 6. Test et rechargement de Nginx (retour arrière si erreur)
if nginx -t; then
  systemctl reload nginx
else
  echo "Erreur Nginx : restauration de $CONF"
  [ -f "$CONF.bak-brawl" ] && cp "$CONF.bak-brawl" "$CONF"
  nginx -t && systemctl reload nginx || true
  exit 1
fi

echo
echo "✅ Brawl installé. Le serveur de jeu démarrera au premier déploiement GitHub."
echo "   Site : https://zedtk.com/brawl/   Logs : sudo journalctl -u brawl -f"
