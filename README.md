# RGB LED CUBE

[Ouvrir le cube interactif](https://speccy88.github.io/RGB-LED-CUBE/) · [Protocole série RGB3](PROTOCOLE.md) · [Sketch p5.js d’origine](https://editor.p5js.org/speccy88/sketches/nUUIETghK)

La simulation représente un cube de 27 LED RGB sur trois étages de 3 × 3. Une seule trame de 81 octets fixe les couleurs de l’affichage, de l’inspecteur et du futur contrôleur. Le modèle 3D s’inspire de LED diffusantes à collerette sur une grille métallique soudée. Les proportions et le circuit sont illustratifs.

## Commandes

Glisser sur le cube permet de le faire pivoter. Le pincement et la molette règlent le zoom. La barre sous le cube permet d’activer la rotation automatique, de changer d’animation, de suspendre la lecture ou de réinitialiser la caméra. Un double-clic rétablit aussi la vue initiale.

| Touche | Fonction |
| --- | --- |
| 1 | Arc-en-ciel, variation continue de la teinte selon la position |
| 2 | LED unique, point ambre à l’origine |
| 3 | Secondes, cycle de teinte de 60 secondes à vitesse normale |
| 4 | Aléatoire, transition indépendante de chaque LED |
| 5 | Étincelles, impulsions de couleur |
| 6 | Strates, éclairage successif des étages |
| 7 | Rotation, deux bandes opposées autour de l’axe vertical |
| 8 | Aurore, dégradé mobile sélectionné au démarrage |
| Espace | Pause ou reprise quand la scène a le focus |
| Flèches, +, −, R | Orientation, zoom et réinitialisation de la caméra |

La luminosité modifie les valeurs RVB envoyées. La vitesse règle l’horloge commune des animations. Le halo et la caméra agissent uniquement sur la représentation optique. Le mode de réduction des animations du système lance la simulation en pause.

## Vérification du cube physique

1. Ouvrir **Cube physique** avec le bouton USB. Les trois matrices montrent les étages vus du dessus, dans le repère de la carte.
2. Sélectionner une position pour consulter son indice, ses coordonnées et ses valeurs RVB. **Isoler la LED** allume en ambre la position sélectionnée et éteint les 26 autres. Changer de position permet de vérifier le câblage. **Rétablir** ou fermer la fenêtre rétablit le motif précédent.
3. Utiliser **Exporter** pour enregistrer une trame binaire RGB3 de 89 octets, avec le numéro de séquence 0. L’export fonctionne sans port série.
4. Une fois le récepteur programmé, utiliser **Choisir le port** dans un navigateur compatible Web Serial. L’animation vise 30 trames par seconde lorsque le port est ouvert. Une image fixe est retransmise environ toutes les 500 ms. L’onglet doit rester visible.

Le format [RGB3](PROTOCOLE.md) définit l’ordre des couleurs, les coordonnées, le compteur et la somme de contrôle. Le contrôleur et le type de LED restent à choisir. Il faudra adapter le micrologiciel au câblage réel et étalonner les couleurs. La liaison est unidirectionnelle. L’ouverture du port ne confirme pas l’affichage physique.

## Rendu

Le moteur utilise JavaScript et WebGPU natif, sans bibliothèque externe. Les motifs sont calculés dans `patterns.js` afin que le navigateur et le contrôleur reçoivent les mêmes valeurs numériques sans relecture du GPU. Le shader WGSL simule la diffusion dans la lentille, les reflets sur les pattes et les plages de lumière sur le circuit imprimé.

- Le maillage d’une LED et de ses connexions est réutilisé pour les 27 positions par instanciation. Les tampons de géométrie restent sur le GPU.
- Une passe de rendu regroupe le fond, la carte, les LED et les halos. Les halos utilisent des surfaces additives locales avec test de profondeur. L’anticrénelage multisampling utilise quatre échantillons par pixel.
- La résolution interne dépend de la surface et de la densité de pixels. Le moteur limite à deux le nombre de soumissions en attente. Une scène immobile sans sortie active ne redessine pas en continu.
- Canvas 2D assure le démarrage et prend le relais si WebGPU est indisponible ou perdu. Il utilise la même caméra et les mêmes couleurs avec un tri de profondeur approximatif pour les fils.

## Exécution et tests

Servir le dossier en HTTP local avec `python3 -m http.server 8000`, puis ouvrir [localhost:8000](http://localhost:8000/). En déploiement, utiliser HTTPS pour les API WebGPU et Web Serial. L’ouverture directe depuis le système de fichiers ne permet pas de charger correctement les modules.

Lancer `node --test tests/*.mjs` avec Node.js 24. Les tests couvrent les motifs, l’adressage des LED, la géométrie, l’encodage et la liaison série simulée. Aucun matériel n’est nécessaire.

[Version p5.js archivée dans l’historique Git](https://github.com/speccy88/RGB-LED-CUBE/tree/44d563bf6ce3b4296fe9d7f2b1c1a6afb312d278)
