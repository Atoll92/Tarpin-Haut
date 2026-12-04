# Mentions légales et confidentialité de Tarpin Haut — BROUILLON

> **Brouillon, à faire relire par un juriste.** Les champs entre crochets sont à remplir par l'éditeur ; le reste décrit ce que fait le serveur (`server/`, `deploy/LISEZ-MOI.md` § 9, § 16, § 17) au 2 décembre 2026. À tenir à jour si le serveur change.

## Éditeur

- Éditeur : [nom, prénom, ou raison sociale et forme juridique, capital]
- Adresse : [adresse postale]
- [SIRET / RCS, si applicable]
- Directeur de la publication : [nom]
- Contact : [adresse de contact à renseigner] (la même que `VITE_CONTACT_EMAIL`, affichée dans le jeu)

## Hébergement

- Le serveur du jeu et de ses scores : Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen, Allemagne, www.hetzner.com (serveur situé dans l'Union européenne : [centre de données, à vérifier dans la console Hetzner]).
- La copie de secours du site : GitHub Pages, GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis. Cette copie n'envoie de scores au serveur que si l'éditeur l'a réglée ainsi.
- [Si les niveaux passent par un CDN (Cloudflare R2…) : l'ajouter ici.]

## Données personnelles

**Responsable du traitement** : l'éditeur, ci-dessus.

**Ce qui est gardé, pour quoi, combien de temps**

| Donnée | Pourquoi | Durée |
|---|---|---|
| Identifiant de pilote (tiré au hasard), nom de pilote choisi | classements, défi du jour | jusqu'à 2 ans sans vol, ou effacement demandé |
| Empreinte de la clé de chaque appareil lié | reconnaître le pilote sans compte ni mot de passe | idem |
| Chiffres de jeu (km, livraisons, sardines, style, vitesse et combo maxi), quartier | classements | idem |
| Temps de course avec un échantillon du vol | contrôle anti-triche, classements | idem ; temps refusés : 30 jours |
| « Fantôme » du meilleur temps du jour | le rejouer aux autres joueurs | 30 jours ; classements du jour : 400 jours |
| « Fantôme » de son meilleur vol sur chaque parcours (position et orientation du drone 4 fois par seconde), **public** avec le nom de pilote et le temps | le faire poursuivre par les pilotes classés juste derrière | tant que ce vol reste son meilleur sur ce parcours (défi du jour : 3 jours), ou effacement demandé |
| Circuits publiés, « j'aime », signalements | circuits de la communauté | tant que le circuit est en ligne ; un circuit supprimé : 180 jours (pour que l'auteur lise la raison) |
| Empreinte salée du réseau d'origine d'un signalement (/24 ou /64) | compter des signalements venus de réseaux différents | 90 jours |
| Code « Jouer sur un autre appareil » | lier un appareil | 15 minutes, une seule utilisation |
| Trace d'un pilote effacé (son identifiant seul) | empêcher de le recréer tel quel | 90 jours |
| Adresses IP | limiter les abus (en mémoire seulement) ; journaux du serveur web | journaux : 14 jours |
| Copies de sauvegarde de la base | reprise après panne | 14 jours [+ copies hors serveur, si l'éditeur en garde : durée à indiquer] |

Pas de compte, pas d'adresse e-mail, pas de cookie, pas de publicité, pas de revente. [Si un compteur de visites est ajouté (GoatCounter sur le serveur de l'éditeur, sans cookie) : le mentionner.]

**Base légale** : [à valider : exécution du service demandé par le joueur (article 6.1.b du RGPD) pour les classements et circuits ; intérêt légitime (6.1.f) pour l'anti-triche, la limitation des abus et la modération.]

**Destinataires** : l'éditeur seul ; l'hébergeur traite les données pour son compte. Sont publics dans le jeu : le nom de pilote, les temps et classements, les circuits publiés (nom, portes, auteur, record).

**Vos droits** (accès, rectification, effacement, opposition, limitation, portabilité) : dans le jeu, panneau des pilotes → « Mes données » → « Télécharger mes données » ou « Effacer mes données » ; le nom se change dans le jeu. Appareil perdu ou toute autre demande : [adresse de contact à renseigner], en donnant si possible l'identifiant du pilote (dans le fichier téléchargé, ou le nom de pilote et la date d'un temps). Réclamation possible auprès de la CNIL (www.cnil.fr).

**Mineurs** : [à trancher avec le juriste, voir les CGU § 3.]

## Crédits et licences

Voir les crédits du menu du jeu : données IGN (Licence Ouverte 2.0), OpenStreetMap (ODbL, « © les contributeurs d'OpenStreetMap »), photographies Panoramax (Licence Ouverte 2.0, dont la Région Sud et les contributeurs nommés), données de la Ville de Marseille et de la RTM, modèles 3D (CC BY 4.0, auteurs dans `vendor/cars/`), three.js (MIT), photographies de Matthieu Colin (avec son accord, non reproduites). [Musiques : à mettre à jour selon la décision de l'éditeur.]
