# Interface série RGB3

Le navigateur transmet les couleurs des 27 LED au contrôleur. À chaque envoi, il fournit une image complète du cube. Le contrôleur n’a donc pas à recalculer les animations. Le rendu de la caméra, les reflets et les halos restent propres à l’écran.

Le contrôleur et le type de LED restent à choisir. Leur pilote devra décoder **RGB3**, le format défini pour ce projet, puis convertir les coordonnées logiques en adresses physiques. Ce flux série ne commande pas directement des LED.

## Ouverture du port

L’utilisateur choisit explicitement le port du contrôleur dans un navigateur qui prend en charge [Web Serial](https://developer.chrome.com/docs/capabilities/serial) sur HTTPS ou localhost. Le navigateur ouvre le port à **115 200 bit/s**, avec 8 bits de données, sans parité, un bit d’arrêt et sans contrôle de flux. Le navigateur envoie les données en binaire, sans séparateur ni fin de ligne.

L’état « connecté » indique que le port est ouvert. Le protocole est unidirectionnel, sans accusé de réception. Il ne mesure ni l’instant d’affichage matériel ni la lumière réellement émise.

## Coordonnées et couleur

Les axes sont fixes par rapport au circuit imprimé, même lorsque la caméra tourne. Dans la vue initiale, l’origine se situe à l’arrière gauche de la couche inférieure. Les coordonnées prennent les valeurs 0, 1 ou 2. L’axe `x` avance vers la droite, `z` vers l’avant et `y` vers le haut.

L’indice de la LED vaut `i = x + 3*z + 9*y`. Chaque couche contient neuf LED. Sur la couche inférieure, les indices 0 à 2 forment la rangée arrière, 3 à 5 la rangée centrale et 6 à 8 la rangée avant. Les couches centrale et supérieure commencent aux indices 9 et 18.

Chaque composante est un entier non signé de 0 à 255. La luminosité générale est déjà appliquée. Les octets sont ordonnés **rouge, vert, bleu**, même si le pilote du composant exige ensuite une permutation des canaux.

## Format binaire

Une trame mesure **89 octets**. Les décalages partent de zéro. Les entiers de 16 bits sont transmis octet de poids faible en premier.

| Décalage | Octets | Contenu |
| --- | ---: | --- |
| 0–3 | 4 | Signature ASCII `RGB3`, soit `52 47 42 33` en hexadécimal |
| 4–5 | 2 | Numéro de séquence, initialisé à 0 à chaque connexion et incrémenté modulo 65 536 |
| 6–86 | 81 | Triplets RVB. La composante rouge de la LED `i` est à l’octet `6 + 3*i` |
| 87–88 | 2 | CRC-16/CCITT-FALSE calculé sur les octets 0 à 86 inclus |

Le CRC utilise le polynôme `0x1021`, une valeur initiale de `0xFFFF`, sans réflexion des bits et sans XOR final. Il sert à détecter les erreurs de transmission.

À 30 images/s, le flux occupe 2 670 octets/s, soit 26 700 bit/s avec les bits de départ et d’arrêt. La durée théorique de transmission d’une image est de 7,73 ms sur une liaison UART à ce débit, hors délais logiciels et USB.

En cas de saturation, le navigateur conserve uniquement l’image en cours d’envoi et la dernière image en attente. Des sauts de séquence sont donc possibles. L’image complète suivante suffit pour reprendre l’affichage.

## Réception et synchronisation

Le pilote peut traiter le flux comme suit. Une lecture du port peut contenir une partie de trame ou plusieurs trames.

```text
ajouter les octets reçus au tampon
tant que le tampon contient au moins 4 octets
    si les 4 premiers octets diffèrent de la signature RGB3
        retirer le premier octet et continuer
    si le tampon contient moins de 89 octets
        attendre la prochaine lecture
        sortir de la boucle
    si le CRC des octets 0 à 86 diffère du CRC reçu
        retirer le premier octet et continuer
    copier les octets 6 à 86 dans une image de travail
    retirer les 89 premiers octets du tampon
    rendre l’image de travail disponible pour le prochain rafraîchissement
```

Une signature peut apparaître dans les couleurs. Il faut valider le CRC avant de rejeter ou de remplacer une image complète. Sur un cube multiplexé, le pilote peut permuter deux tampons au début du balayage de la couche inférieure afin que toutes les couches utilisent la même image. Le redémarrage du contrôleur et la perte de liaison doivent être gérés par le micrologiciel selon le matériel retenu. Une pause du navigateur peut interrompre temporairement le flux.

## Vecteur de vérification

Pour une séquence `0x1234` et une charge utile constituée des 81 octets consécutifs de `0x00` à `0x50`, l’en-tête vaut `52 47 42 33 34 12`. Le CRC calculé vaut `0x7853` et les deux derniers octets transmis sont `53 78`.

```js
import { packet } from './link.js';
const frame = Uint8Array.from({ length: 81 }, (_, i) => i);
const data = packet(frame, 0x1234);
console.log(data.length, data[87], data[88]); // 89, 83, 120
```

Exécuter `node --test tests/link.test.mjs` avec Node.js 24 pour vérifier l’encodage et le transport simulé. Ces tests ne nécessitent aucun périphérique.
