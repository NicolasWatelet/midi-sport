# Midi

Petite PWA pour noter ses séances de **course** et de **musculation** en une phrase, les cocher une fois faites, et les envoyer dans **Google Calendar** avec une alerte à **12h00** le jour de la séance. Sans dépendance ni étape de build ; les données restent sur l'appareil.

```
muscu jambes vendredi 18h      → 🏋️ Musculation — jambes, ven. à 18:00
course demain                  → 🏃 Course, demain à 12:00
footing 28/12                  → 🏃 Course, le 28/12 à 12:00
```

Phrases comprises : `aujourd'hui`, `demain`, `après-demain`, un jour de semaine (prochaine occurrence), `28/12`, `le 3 janvier`, `dans 3 jours`, `18h` / `18h30`. Sans date : aujourd'hui. Sans heure : 12:00.

## Utilisation

- **Saisie** (barre en bas, à portée de pouce) : des puces montrent en direct ce qui est compris (type, jour, heure). Si le type n'est pas reconnu, touche « Course » ou « Musculation ».
- **Calendrier** en haut, en bascule **Semaine / Mois** (flèches pour naviguer, « Aujourd'hui » pour revenir). Les cases ont une taille fixe. Chaque pastille est une séance : **couleur = type** (orange course, violet musculation), **remplissage = état** (pleine = faite, claire = à venir, grise en pointillés = manquée).
- **Toucher un jour** affiche ses séances dessous. Une phrase saisie sans date tombe sur le jour choisi.
- **Déplacer une séance** : maintiens-la (doigt) ou attrape-la (souris) puis dépose-la sur un jour ; ou touche 📅 pour choisir une date. L'heure est conservée, une notification propose « Annuler », et l'événement Google suit s'il existe.
- **Liste « À venir »** groupée par jour (« En retard », « Aujourd'hui », « Demain »…).
- **Cocher** avec le rond à gauche ; les séances faites passent dans « Faites ». **Supprimer** avec ✕ : une notification propose « Annuler » pendant 6 secondes.

## Lancer

```bash
python3 -m http.server 4173 --bind 127.0.0.1   # puis ouvrir http://127.0.0.1:4173
npm test                                       # analyseur, alarme, .ics, Google, affichage
```

## Agenda iPhone

Une page web ne peut pas écrire directement dans l'app Calendrier d'Apple. Deux chemins :

1. **Via Google Calendar (automatique).** Une fois la synchronisation Google configurée (ci-dessous), ajoute ton compte Google dans *Réglages › Calendrier › Comptes › Ajouter un compte*. Les séances apparaissent alors dans l'app Calendrier de l'iPhone, avec leur alerte.
2. **Via un fichier .ics (sans compte).** Le bouton « Ajouter à Calendrier (.ics) » ouvre la feuille de partage si le navigateur accepte le fichier, sinon télécharge le .ics ; l'ouvrir propose de l'ajouter à Calendrier avec l'alarme de 12h00.

## Google Calendar (facultatif)

1. Dans la console Google Cloud, crée un projet et active **Google Calendar API**.
2. Crée un **identifiant client OAuth** de type *Application Web*. Ajoute en *origines JavaScript autorisées* l'adresse où l'app est servie (`http://127.0.0.1:4173` en local, l'URL HTTPS en production).
3. Écran de consentement : ajoute ton compte comme utilisateur de test.
4. Dans l'app : ⚙︎ → colle l'identifiant client, puis **Synchroniser**.

Seule la portée `calendar.events` est demandée. Le jeton reste en mémoire : Google redemande l'accord à chaque ouverture de l'app, après un geste (ajout, case cochée ou bouton Synchroniser).

## Mettre en ligne (GitHub Pages)

Le workflow [.github/workflows/pages.yml](.github/workflows/pages.yml) lance les tests puis publie le site à chaque push sur `main`. Le dépôt doit être **public** (offre gratuite) : il ne contient aucune donnée perso, tes séances et ton identifiant Google restent dans le navigateur.

```bash
gh repo create midi-sport --public --source . --push
gh api -X POST repos/:owner/midi-sport/pages -f build_type=workflow   # active Pages avec Actions
```

L'adresse sera `https://<ton-compte>.github.io/midi-sport/`. Pour Google, ajoute `https://<ton-compte>.github.io` (sans chemin) aux *origines JavaScript autorisées* de l'identifiant OAuth.

## Installer sur téléphone

Une fois l'app en ligne en **HTTPS** :

- **iPhone** : Safari → Partager → *Sur l'écran d'accueil*.
- **Android** : Chrome → menu → *Installer l'application*.

## Limites connues

- L'alerte est un `popup` Google avec un décalage calculé pour tomber à 12h00 (0 min si la séance est avant midi).
- Cocher une séance ajoute « ✅ » au titre de l'événement Google ; la supprimer supprime l'événement.
- **Non testé sur un vrai appareil** : l'envoi Google (il faut un identifiant client), le partage du .ics sur iPhone, la synchronisation Google → Calendrier iPhone, et le mode hors ligne (service worker). L'interface, l'analyseur, l'alarme et l'export .ics sont couverts par les tests et vérifiés dans un navigateur.
