# 🍕 La Dalle

> Ils ont faim, ils sont de plus en plus nombreux, et tu es le seul chef en cuisine.

Un jeu de survie culinaire en 3D : des hordes de monstres affamés déboulent dans ta trattoria, et ton seul moyen de t'en sortir, c'est de les **rassasier** à coups de tomates, de pizzas et de spaghettis.

<p align="center">
  <a href="https://jessux.github.io/la-dalle/"><strong>▶ Jouer dans le navigateur</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/jessux/la-dalle/releases/latest/download/la-dalle.apk"><strong>📱 Télécharger l'APK Android</strong></a>
</p>

<p align="center">
  <img src="docs/accueil.jpg" width="260" alt="Écran titre de La Dalle">
  &nbsp;&nbsp;
  <img src="docs/partie.jpg" width="260" alt="Une partie en pleine vague 9">
</p>

## Comment on joue

- **Bouge** avec le joystick-assiette en bas de l'écran (ou les flèches / ZQSD au clavier).
- **Les plats partent tout seuls** sur les monstres autour de toi.
- **Ramasse les pourboires** pour monter de niveau et choisir une amélioration parmi trois bons de commande.
- **Touche les bonbonnes de gaz** pour tout faire sauter.
- Chaque monstre rassasié remplit la jauge du **Coup de feu** (cadence doublée), et les combos s'enchaînent : *Miam !*, *Festin !*, *Banquet !*… jusqu'à l'*Apocalypse culinaire !*

## Au menu

| Plat | Ce qu'il fait | Recette signature (niveau 6) | Contrepartie |
|---|---|---|---|
| 🍅 Tomates | Lancées sur le plus proche | Coulis royal : chaque tomate éclate, et chaque monstre qu'elle rassasie éclate à son tour (réaction en chaîne) | −30 % de PV max |
| 🍕 Pizzas | Tournent autour de toi | Quatre fromages : une 2e couronne, plus large, en sens inverse | Tu marches 25 % moins vite |
| 🌶️ Piments | Explosent en zone | Volcan : ils pleuvent sur tout l'écran, 2× plus nombreux | Leurs explosions te brûlent aussi |
| 🍝 Spaghettis | Rebondissent d'un monstre à l'autre | Nouille éternelle : rebondit sur tous les monstres de l'écran | 30 % de monstres en plus |
| 🍲 Soupe | Flaque qui nourrit et ralentit | Grande marmite : couvre tout l'écran | Tomates 2× plus lentes |
| 🥖 Baguettes | Traversent tout, puis reviennent | Baguette d'or : 2× plus nombreuses, 2× plus grosses | −40 % de pourboires |

Chaque plat passe un **palier tous les 6 niveaux**. Au niveau 6, la recette signature double ses dégâts et change son effet, **mais elle a une contrepartie** pour toute la partie : refuser la carte, c'est rester au niveau 5. Chaque palier suivant ajoute +25 % de dégâts.

## Le service

- Une nouvelle **vague** toutes les 25 secondes, de plus en plus chargée.
- Toutes les 5 vagues, **le critique arrive** : un boss qui charge et crache en cercle.
- Aux vagues 8, 13, 18… **un car de touristes** débarque : trois fois plus de monstres.
- Chaque vague survécue rapporte **1 point de compétence** pour faire progresser ton chef entre les parties (Poigne de fer, Estomac d'acier, Bonne étoile…).
- La pause montre tes plats et tous tes bonus, et la partie est **sauvegardée** : tu peux quitter et reprendre plus tard.
- **Commandes du service** : trois défis gardés d'une partie à l'autre (vagues, critiques, bonbonnes…), chacun rapporte des points de compétence en plus.
- **Recettes secrètes** : un plat en recette signature plus le bon ingrédient donne une carte qui change ta façon de jouer, **2 au plus par partie** : traînée de sauce qui brûle (Sauce arrabbiata), monstres ligotés (Bolognaise), soin à chaque monstre rassasié par la soupe (Minestrone), couronne de pizzas qui arrête les crachats (Calzone), explosion à chaque coup reçu (Chili con carne), baguettes qui repoussent tout (Fougasse). Le **livre de recettes** garde celles que tu as trouvées.
- Le jeu est en **anglais** si ton navigateur n'est pas en français (`?lang=fr` ou `?lang=en` pour forcer).
- À la fin, l'addition te dit ce que tu as **presque** eu : un record, une commande ou une recette à portée de main.
- Une fois par partie, tu peux **revivre** en regardant une pub de 30 secondes. C'est toi qui choisis : pas de pub si tu refuses.

## Sous le capot

Du HTML, du JavaScript et [three.js](https://threejs.org/), sans aucune étape de build.

| Fichier | Rôle |
|---|---|
| `index.html` | Interface, commandes, sons et boucle de jeu |
| `sim.js` | Règles du jeu, sans affichage (l'état est du JSON pur, sauvegardable tel quel) |
| `render3d.js` | Rendu 3D de la cuisine, des monstres et des effets |
| `sim.test.js` | Un bot joue des parties complètes, vérifie les règles et l'équilibrage |
| `android/` | Appli Android : une WebView qui se met à jour toute seule |
| `crazygames.sh` | Fabrique le zip pour CrazyGames (la version web + leur SDK : pub récompensée, sauvegarde liée au compte) |
| `cover.html`, `crazygames/` | Couvertures et vidéos de présentation CrazyGames (la vraie scène 3D + le titre, `node crazygames/video.mjs`) et fiche du jeu en anglais |

```sh
# Jouer en local : ouvrir index.html dans un navigateur
# Lancer les tests et l'équilibrage
node sim.test.js
```

À chaque push sur `main`, GitHub Actions lance les tests, construit l'APK signée et la publie en [release](https://github.com/jessux/la-dalle/releases). L'appli Android télécharge la nouvelle version toute seule au lancement. La release contient aussi `la-dalle-crazygames.zip`, prêt à envoyer sur CrazyGames.

Bon service, chef ! 👨‍🍳
