# Brawl FPS – Razzia de gemmes

Jeu de tir à la première personne en 3D, jouable dans le navigateur, inspiré de Brawl Stars.
Mode **Razzia de gemmes** en 3 contre 3, en multijoueur (WebSocket) avec bots optionnels.

## Lancer le serveur

```bash
npm install
npm start            # http://localhost:3000 (variable PORT pour changer le port)
```

Prérequis : Node.js 18 ou plus récent. Le serveur sert aussi la page du jeu, donc
il suffit d'ouvrir `http://<adresse-du-serveur>:3000` depuis plusieurs navigateurs pour jouer ensemble.
Pour un accès depuis Internet en HTTPS, placez le serveur derrière un reverse proxy
(nginx, Caddy…) qui gère `wss://`. Le client choisit automatiquement `ws://` ou `wss://`.

## Règles

- Deux équipes (bleue / rouge) de 3 joueurs. Les équipes sont complétées avec des bots
  seulement si l'option « Compléter avec des bots » est cochée et que la recherche dure 20 s.
- « Jouer contre des bots » lance immédiatement un match 1 joueur contre 5 bots.
- Gemmes : elles apparaissent au centre. Chaque gemme ramassée augmente le compteur de l'équipe (max 10).
  Une équipe qui tient 10 gemmes pendant 15 s gagne. À la mort, l'équipe perd 3 gemmes (elles retombent au sol).
- Temps limite : 2 min 30. En cas d'égalité, on compare les gemmes puis les éliminations.
- Réapparition après 3 s à la base.

## Personnages

| Personnage | Rôle | Spécial |
|---|---|---|
| Colto | Tireur rapide (débloqué) | Esquive : dash vers l'avant |
| Shelo | Fusil à pompe (débloqué) | Nuée : salve large de 12 plombs |
| Tanko | Tank (300 pièces) | Charge : fonce et percute les ennemis |
| Snipa | Sniper (600 pièces) | Balle perçante : traverse deux ennemis |

Les pièces se gagnent en match (30 + 8 par élimination, +80 si victoire).
Elles servent à débloquer et améliorer les personnages (+5 % PV et dégâts par niveau, max 10).
La progression est stockée dans le navigateur (localStorage).

## Commandes

- ZQSD / WASD : se déplacer, souris : viser
- Clic gauche ou Espace (maintenir) : attaque normale, bouton ATTAQUE à l'écran
- Clic droit ou E : attaque spéciale, bouton SPÉCIAL à l'écran
- Échap : libérer la souris

Sur mobile : le joystick avance, recule (haut/bas) et tourne (gauche/droite) ; glisser sur l'écran tourne plus vite.
La visée est horizontale, avec une aide : le tir part vers l'ennemi visible, à portée, à moins de 20° du centre
(marqueur rouge). Elle s'applique aussi aux spéciaux de tir.

## Architecture

- `shared/config.js` : constantes, personnages, carte, collision (identique client et serveur)
- `server/match.js` : simulation autoritaire d'un match (tirs, dégâts, gemmes, bots)
- `server/index.js` : serveur HTTP, WebSocket, file d'attente et création des matchs
- `public/` : interface, rendu Three.js (`public/js/render.js`), réseau et boucle de jeu (`public/js/app.js`)

Le serveur valide les positions envoyées par les clients (vitesse maximale, pas de murs traversés)
et calcule seul les dégâts. La triche reste possible sur le niveau des personnages, car le profil
est local : à améliorer si le jeu devient public (comptes et sauvegarde serveur).
