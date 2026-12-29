# La Bataille de 9h

Appli web à installer sur l'écran d'accueil de l'iPhone (iOS 16.4+). Chaque matin à 9h, heure de
Paris, elle envoie une notification avec une grande bataille de l'histoire. Un toucher ouvre le récit
complet.

Elle tourne sur Cloudflare Workers et reste dans les limites du forfait gratuit (45 abonnés maximum).
Les clés de notification sont créées toutes seules au premier lancement.

## Mise en ligne sans terminal

1. Crée un compte gratuit sur <https://dash.cloudflare.com>.
2. Dans **Workers & Pages**, crée une application en important ce dépôt GitHub.
3. Garde le nom `bataille-de-9h` et la commande de déploiement `npx wrangler deploy`, puis valide.
4. Ouvre l'adresse `https://bataille-de-9h.<ton-compte>.workers.dev`.

Avec un terminal : `npm install`, puis `npx wrangler deploy`.

Ne change plus d'adresse ensuite : chaque ami devrait se réinscrire.

## Sur chaque iPhone

1. Ouvrir l'adresse dans Safari.
2. Partager › **Sur l'écran d'accueil** › Ajouter.
3. Ouvrir l'appli depuis l'icône, toucher **Activer les notifications**. Une première notification
   arrive aussitôt. Un doute ? Le bouton **M'envoyer un essai** en renvoie une et affiche l'erreur éventuelle.

## Modifier

- Batailles : `src/batailles.js`. Il y en a 365, une par jour, sans répétition.
  La dernière part le 23 décembre 2027. Ensuite, plus d'envoi tant qu'on n'en ajoute pas à la fin.
- Illustrations : dessinées en SVG par `public/scenes.js` selon l'époque et le lieu de chaque bataille.
  Quand `src/images.js` a une entrée pour la bataille, une peinture ou une photo d'époque prend la place du dessin.
- Images : fichiers dans `public/img/` (réduits à 900 px), venus de Wikimedia Commons. La légende, l'auteur, la
  licence et la page d'origine sont dans `src/images.js` ; garder ces crédits, les licences l'exigent.
  Une seconde image peut illustrer le milieu du récit : même principe, dans `src/images2.js`, fichiers `NNN-2.webp`.
- Tableau des forces : `src/forces.js`. Deux camps par bataille, avec chefs, effectifs et pertes.
- Cartes : `public/cartes/NNN.svg`, tirées de Natural Earth (domaine public). Position et article Wikipédia : `src/lieux.js`.
- Quiz : `src/quiz.js`, une question par bataille, la bonne réponse en premier, le passage du récit qui la
  donne en dernier. La réponse ne doit pas se trouver dans l'anecdote, un test le vérifie. Le classement (`src/jeu.js`) ne garde
  qu'un prénom choisi par le joueur et un numéro au hasard ; un prénom vidé retire du classement.
- Hors connexion : `public/sw.js` garde les dernières batailles lues et range celle du jour dès la notification.
- Heure : `HEURE` dans `src/calendrier.js` **et** `crons` (en UTC) dans `wrangler.jsonc`.
- Tests : `npm test`. En local : `npm run dev`.
