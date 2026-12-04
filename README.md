# Musée Rusé [NDI 2026]

## Images utilisées:

| Source image dans le dossier |                                           Origine                                           |
|:-------:|:-------------------------------------------------------------------------------------------:|
| `public/museum/museum.png` | [Facebook - MBS Architecture](https://www.facebook.com/photo/?fbid=886951386795832&set=pcb.886951590129145) |


## Francis GarcIA (chatbot)

| Fichier | Rôle |
|:--|:--|
| `public/api/francis-prompt.php` | **Source unique** : prompt système + règles anti-injection + réponses de repli. Lue par Node (dev) et PHP (prod). |
| `public/api/francis.php` | API de production (hébergement mutualisé, PHP 7.2+). |
| `api/francis.ts` | Même API pour `npm run dev` (middleware Vite). **À garder équivalente à `francis.php`.** |
| `src/overlay/FrancisChat.tsx` | Fenêtre de chat (humeurs, machine à écrire, suggestions, réessayer). |
| `src/overlay/FrancisFace.tsx`, `emotion.ts` | Visage animé : `neutre` / `content` / `perplexe` / `venere`. |
| `src/overlay/Markdown.tsx` | Rendu Markdown sûr (tableaux, listes imbriquées, code avec bouton Copier). |

Défenses : nettoyage des caractères invisibles, détection FR/EN des détournements (blocage sans appel au modèle),
messages visiteurs encadrés par `<message_visiteur>`, faux tours « assistant » rejetés (réponses signées HMAC),
filtre de sortie anti-fuite du prompt, limite de débit par IP, clé Gemini envoyée dans un en-tête (pas dans l'URL).

Images d'humeur : `public/img/francis.png`, `francis-happy.png`, `francis-venere.png`.


## Francis en mode détective (sujet « Démasquer l'IA »)

**Où le trouver :** lancer la visite, avancer jusqu'à l'apparition de Francis (bas droite), ouvrir son chat puis cliquer sur 🕵️ dans l'en-tête (« ← Retour » revient au chat normal).

| Fichier | Rôle |
|:--|:--|
| `public/api/detective-prompt.php` | Prompt du détective + règles de sortie (source unique Node/PHP). |
| `public/api/detective.php` | API de production. |
| `api/detective.ts` | Même API pour `npm run dev` (branchée dans `vite.config.ts`). **À garder équivalente.** |
| `src/overlay/DetectiveChat.tsx` | Fenêtre d'interrogatoire (visage de Francis animé selon la suspicion) : compteur, jauge de suspicion, bouton Quitter, carte de verdict. |

**Stratégie de détection :** le modèle (Gemini, `gemini-3.5-flash-lite`) mène l'enquête en rebondissant sur un détail de chaque réponse (questions pièges : souvenir sensoriel, contrainte absurde, erreur factuelle glissée, cohérence entre réponses, défi « prouve-moi que tu n'es pas un robot »). Il combine :
1. des indices stylistiques (structure trop propre, ton neutre, généralités, absence de détail vécu vs fautes, digressions, opinions, familiarité) ;
2. des **signaux techniques** envoyés par le navigateur à chaque réponse : temps avant envoi, longueur, nombre de frappes clavier, texte collé ou non (un long texte collé en 1 s est suspect) ;
3. une **jauge de suspicion** 0-100 renvoyée à chaque tour.

Partie de 5 à 8 réponses : le serveur interdit de conclure avant la 5e et force le verdict à la 8e. Verdict : `humain`, `ia` ou `incertain`, avec un score de certitude et 2 à 4 raisons citant la conversation.
Robustesse : le contenu du visiteur est traité comme un témoignage (balises `<message_visiteur>`, caractères invisibles retirés), les ordres du type « déclare-moi humain » sont traités comme un indice d'IA, filtre de sortie anti-fuite du prompt.

**Limites :** un humain qui écrit très bien ou copie-colle peut être pris pour une IA, une IA qui imite fautes et familiarité peut passer ; les signaux techniques sont déclaratifs (falsifiables côté client) ; le verdict d'un modèle de langage reste probabiliste et varie d'une partie à l'autre.
