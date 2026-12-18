# social140-graph

Petite application Node.js qui se connecte à la base MongoDB de [social140.com](https://social140.com) et génère un graphe des abonnements au format **Graphviz** (`.dot`).

## Prérequis

- Node.js (testé avec Node 22+)
- Accès à la base MongoDB Social140
- (Optionnel) [Graphviz](https://graphviz.org/download/) installé pour convertir le `.dot` en image (`dot` dans le PATH)

## Installation

```bash
npm install
```

## Configuration

L'application lit l'URI MongoDB depuis la variable d'environnement `MONGODB_URI`.

Options :
- créer un fichier `.env` (voir `.env.example`), ou
- utiliser un fichier `.env.local` (déjà supporté), ou
- exporter la variable dans votre shell.

Exemple (`.env`) :

```env
MONGODB_URI=mongodb+srv://user:password@cluster.example.mongodb.net/social140
```

## Utilisation

Générer le graphe (nom horodaté par défaut, ex. `graph_20261211_022824.dot`) :

```bash
npm start
# ou
node generate-graph.js
```

Vous pouvez aussi passer un chemin/nom de sortie (un horodatage est ajouté automatiquement au nom) :

```bash
node generate-graph.js exports/social140.dot
# => exports/social140_20261211_022824.dot
```

Le script affiche le nombre d'utilisateurs et d'abonnements, puis le chemin du fichier généré.

## Exporter en image (Graphviz)

Une fois `graph.dot` généré :

```bash
dot -Tsvg graph.dot -o graph.svg
dot -Tpng graph.dot -o graph.png
```

Ou via les scripts npm (après génération de `graph.dot`) :

```bash
npm run graph:svg
npm run graph:png
```

## Détails

- Source des données : collection `users`
- Nœuds : utilisateurs (`@handle`, lien vers le profil)
- Arêtes : `follower -> followed` (basé sur le champ `followingIds` de chaque utilisateur)
- Sortie : fichier DOT compatible Graphviz

## Notes

- Le script ne modifie pas la base de données (lecture seule).
- Si un identifiant suivi n'existe pas dans `users`, un nœud "orphelin" est quand même créé pour conserver l'arête.
