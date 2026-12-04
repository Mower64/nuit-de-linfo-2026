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
