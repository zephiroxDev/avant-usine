# Signer Android sans déplacer la clé
1. Conteneur : build-tools 36 (dl.google.com), `zipalign -P 16 -f 4` de l'APK non signé vers `aligned.apk` ; ancien APK publié dans `old.apk` (certificat public).
2. `java -cp apksigner.jar:. Rs collect tmp.apk` écrit `tosign-<empreinte>.bin` (v2 et v3, environ 1,4 Ko chacun).
3. PC d'Iloan (dossier attaché, avec son accord) : signer ces octets en SHA512withRSA avec `cles-android` (modèle : `android-27-0/Signer.java`), afficher seulement les signatures en base64.
4. Conteneur : les ranger dans `sig-<empreinte>.b64`, `java … Rs apply <apk final>`, puis `apksigner verify` : le certificat doit être c56f1a5c….
