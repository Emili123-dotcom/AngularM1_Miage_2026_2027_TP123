# Crédits des fichiers audio de démonstration

Ces fichiers sont utilisés par `npm run seed:demo` (voir
`backend/scripts/seed-data.js`).

## Vrais enregistrements, libres de droits (Wikimedia Commons)

| Fichier | Œuvre | Interprète | Licence | Source |
|---|---|---|---|---|
| `chopin-nocturne-op15-1.ogg` | Chopin, Nocturne op. 15 n° 1 | Luke Faulkner (Musopen) | CC0 1.0 | [Commons](https://commons.wikimedia.org/wiki/File:Chopin_-_Nocturne_Op._15_no._1_in_F_major.ogg) |
| `beethoven-pathetique-adagio.ogg` | Beethoven, Sonate n° 8 « Pathétique », II. Adagio cantabile | Paul Pitman (Musopen) | CC0 1.0 | [Commons](https://commons.wikimedia.org/wiki/File:Beethoven,_Sonata_No._8_in_C_Minor_Pathetique,_Op._13_-_II._Adagio_cantabile.ogg) |
| `sarasate-zapateado-kubelik-1910.ogg` | Sarasate, Zapateado | Jan Kubelík, violon (1910) | Domaine public | [Commons](https://commons.wikimedia.org/wiki/File:Zapateado_(1910).ogg) |
| `sarasate-zingaresca-kubelik-1910.ogg` | Sarasate, Zingaresca | Jan Kubelík, violon (1910) | Domaine public | [Commons](https://commons.wikimedia.org/wiki/File:Zingaresca_(1910).ogg) |

## Fichiers fournis avec le projet de départ

`song1.mp3` et `song2.mp3` : fichiers de test fournis par l'enseignant.

## Sons générés

Les autres morceaux de démonstration (batterie, basse, guitare, piano, voix)
ne sont pas des fichiers : ils sont **générés par le calcul** au lancement de
`npm run seed:demo`, par `backend/scripts/synth.js`. Ce sont des compositions
originales écrites pour le projet. « Comping jazz » reprend seulement la
grille d'accords d'*Autumn Leaves* (une suite d'accords n'est pas protégée),
jamais sa mélodie.
