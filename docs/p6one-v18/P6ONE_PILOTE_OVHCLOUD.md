# Pilote P6ONE V1 sur OVHcloud

Le VPS est livré. Les autorisations d’ajout de clé SSH, de sécurisation du serveur, d’installation de Docker/Coolify, de déploiement QA et de changement DNS sont indépendantes. Le pilote s’appuie sur la matrice V1 et le plan directeur existants.

## Reprise Founder du 28 novembre 2026

Le Founder confirme le VPS‑2 2027 de Gravelines, 4 vCPU, 8 Go et 75 Go NVMe, avec Ubuntu 24.04 LTS, le compte initial ubuntu et la sauvegarde automatique standard active. Le DNS du nom vps-64ce8497.vps.ovh.net répond 51.83.45.92. Le port TCP 22 répond avec OpenSSH Ubuntu. Les connexions TCP sur 80 et 443 sont refusées depuis le poste de recette. Les ports réservés 3000, 6001, 6002 et 8000 ne sont pas joignables depuis ce poste. L’inventaire des services, les mises à jour, le pare-feu, le dernier point de sauvegarde et les caractéristiques à l’intérieur de la VM restent à constater.

### Précontrôle en lecture seule

Depuis la console KVM OVHcloud du VPS, relever l’empreinte de la clé hôte publique ED25519. Comparer le SHA‑256 à celui présenté par SSH depuis Windows avant de valider la première connexion. L’empreinte présentée sur le réseau le 28 novembre est SHA256:CGboUylDkPDzrW3Q+uc3qVmOgY035rI59XxF0QgRL/Q. En cas d’écart, suspendre la connexion et confirmer l’identité via OVHcloud. Sur le Manager, relever uniquement la date du dernier point de sauvegarde disponible et son état. [Console KVM OVHcloud](https://docs.ovhcloud.com/en/guides/bare-metal-cloud/virtual-private-servers/using-kvm-for-vps) · [Sauvegardes automatiques VPS](https://docs.ovhcloud.com/en/guides/bare-metal-cloud/virtual-private-servers/using-automated-backups-on-a-vps)

~~~bash
sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub -E sha256
hostname -s
grep -E '^(ID|VERSION_ID|PRETTY_NAME)=' /etc/os-release
uname -m
nproc
free -h
df -h /
lsblk -d -o NAME,SIZE,ROTA,TRAN
sudo ss -lntup
systemctl list-units --type=service --state=running --no-pager
systemctl list-timers 'apt-daily*' --all --no-pager
apt-config dump | grep -E '^APT::Periodic::(Update-Package-Lists|Unattended-Upgrade) ' || true
sudo ufw status verbose
sudo nft list tables
sudo sshd -T | grep -E '^(port|pubkeyauthentication|passwordauthentication|kbdinteractiveauthentication|permitrootlogin|allowtcpforwarding) '
~~~

La clé utilisateur ED25519 dédiée a été créée dans C:/Users/moham/.ssh/p6one_ovh_qa_ed25519. OpenSSH a confirmé qu’une passphrase est requise. L’empreinte publique est SHA256:vTSORPyCXE6OF1vFoJK0lyQGnxF91Q/ySNJFUmD8IjQ. Le GO du 28 novembre a été exécuté sur 51.83.45.92 uniquement. L’ajout contrôle la présence de la clé avant toute écriture et conserve les entrées existantes dans /home/ubuntu/.ssh/authorized_keys. Le propriétaire ubuntu, l’absence de liaison et l’absence d’écriture pour le groupe et les autres ont été contrôlés. La seconde connexion, ouverte sans multiplexage et avec les méthodes mot de passe désactivées côté client, a confirmé PASS SSH_KEY_LOGIN. Sudo a été validé dans cette session par sudo -v puis sudo -n true. L’accès initial reste disponible. Aucune règle SSH ou de pare-feu n’a été modifiée. Stocker la clé privée uniquement dans un emplacement contrôlé par le Founder.

### Reprise KVM et secours

Le précontrôle du 28 novembre a réussi sur Ubuntu 24.04.4 LTS avec sudo, getty@tty1, serial-getty@ttyS0 et qemu-guest-agent actifs. Le Founder a confirmé les accès SSH par clé et par mot de passe. La connexion KVM à Ubuntu reste à qualifier. La présence de getty indique que les consoles invitées tournent. Elle ne confirme ni la disposition de clavier, ni la réception des touches par le navigateur.

1. Dans le Manager OVHcloud, ouvrir l’onglet Console KVM du VPS, puis son lien d’ouverture dans une nouvelle fenêtre. Cliquer dans la console. Si l’écran est vide, appuyer une fois sur Entrée et attendre l’invite login.
2. À l’invite login, taper azqw123 sans valider. Si l’affichage diffère, sélectionner la disposition anglaise États-Unis dans Windows avec Windows + Espace si elle est déjà disponible, vider la ligne et refaire le test. Corriger la disposition côté poste avant de saisir un secret. Effacer le test, vérifier Verr Maj, saisir ubuntu, puis saisir le mot de passe Ubuntu dans l’invite masquée.
3. Après connexion, exécuter id -un puis tty. Les résultats attendus sont ubuntu et un terminal console, par exemple /dev/tty1. Si l’affichage du test est exact mais que l’authentification échoue, conserver le message visible et l’heure pour un diagnostic en lecture seule. Garder l’accès SSH ouvert.

En cas de perte des connexions SSH, KVM est le premier secours une fois sa connexion prouvée. Si KVM est également indisponible, le mode rescue OVHcloud démarre un système temporaire distinct et est accessible avec les identifiants de secours transmis au contact technique. Vérifier maintenant l’accès au Manager et aux messages du contact technique. L’activation du mode rescue exige un GO de redémarrage. Garder l’empreinte SSH du système normal épinglée et traiter la clé hôte du système temporaire séparément. Vérifier le disque système avec lsblk et commencer par un montage en lecture seule lorsqu’un diagnostic est possible. Le backup automatique est un dernier recours de restauration, avec décision distincte pour éviter d’écraser un état actif. [KVM et disposition du clavier](https://docs.ovhcloud.com/fr/guides/bare-metal-cloud/virtual-private-servers/using-kvm-for-vps) · [Mode rescue OVHcloud](https://docs.ovhcloud.com/en/guides/bare-metal-cloud/virtual-private-servers/rescue) · [Sauvegardes VPS](https://docs.ovhcloud.com/en/guides/bare-metal-cloud/virtual-private-servers/using-automated-backups-on-a-vps)

Le modèle de sécurisation SSH et UFW reste local. Le [script préparatoire](../../deploy/qa/secure-vps-pilot.sh) réserve un retour arrière temporisé et attend une connexion indépendante entre les étapes. Il a été contrôlé syntaxiquement. Son application, les mises à jour et les tests réels du retour arrière restent suspendus jusqu’à une validation du secours et un GO Founder.

### Incident du lanceur Windows du 28 novembre 2026

Le Founder a validé KVM avec la disposition française et les deux accès SSH. Le lanceur interactif Windows PowerShell 5.1 Desktop, sans profil, a hérité du PSModulePath de pwsh 7.6.9 Core. La reproduction en Start-Process a chargé Microsoft.PowerShell.Utility 7.0.0.0 dans le processus 5.1, sans Get-FileHash. L’import explicite du module natif Utility 3.1.0.0 rétablit la commande. La politique d’exécution de fichiers Windows PowerShell 5.1 est Restricted et reste en place.

L’arrêt est survenu au contrôle local du SHA‑256, avant la première commande SSH du lanceur. Le nouveau diagnostic en lecture seule, réussi par clé sur IPv4 à 11 h 43 UTC, retrouve les mêmes paramètres SSH, services, ports et versions de paquets que le précontrôle. Le journal dpkg ne contient aucune installation ni mise à niveau dans cet intervalle. UFW est inactif, la table nftables est vide, le port 22 répond en IPv4 et IPv6, et les ports 80, 443 et 8000 ne répondent pas. La sauvegarde de configuration du lot, le nouveau fichier SSH et les deux minuteries de rollback sont absents ou inactifs. Aucun redémarrage demandé par Ubuntu. Empreinte SHA‑256 du reçu 28b63ae85f21971f65d85bd2e59bade2f891eb14c9a7d3f40f01836a0c340cb5.

Le [lanceur corrigé](../../deploy/qa/invoke-vps-security.ps1) utilise SHA‑256 .NET sur les octets mêmes qui seront envoyés. L’empreinte attendue est fixée dans le lanceur. La vérification sans réseau est le défaut. Elle passe avec pwsh et le calcul est également vérifié sous Windows PowerShell 5.1. Une copie altérée est refusée avant SSH. Relancer uniquement après la décision du Founder, avec pwsh et le paramètre explicite Execute. Garder KVM et une session de secours ouvertes. L’ordre reste sauvegarde, mises à jour, UFW, nouvelle connexion par clé, durcissement SSH, puis connexion indépendante et arrêt des minuteries après vérification.

### Durcissement VPS et retour arrière du 28 novembre 2026

**SECURITY_BASELINE = PARTIAL.** Le lanceur corrigé a exécuté la phase initiale avec pwsh et Execute. La sauvegarde dans /var/backups/p6one-vps-security-20261128 a été contrôlée par SHA-256. Sur Ubuntu 24.04.4 LTS, dpkg enregistre 153 mises à niveau et 6 nouveaux paquets, dont le noyau 6.8.0-151-generic. Le noyau actif reste 6.8.0-136-generic. Ubuntu demande un redémarrage.

UFW a été actif avec entrée refusée par défaut et limitation de 22/tcp sur les deux familles. Les sondes IPv4 et IPv6 ont confirmé la joignabilité de 22 et l’absence de réponse sur 80, 443, 3000, 6001, 6002 et 8000 pendant cette phase. La deuxième commande du lanceur s’est arrêtée avec le code SSH 255. Le contrôle indépendant de 13 h 17 (Paris) a confirmé SSH ED25519 et sudo sous UFW. Le journal SSH ne rattache pas de fermeture à cette tentative et le journal noyau ne contient aucun événement UFW pour 22 sur l’intervalle étudié. Le délai d’authentification de 120 secondes pendant l’attente de la passphrase est une hypothèse. Le reçu du lanceur ne capture pas le détail d’erreur OpenSSH.

Le rollback UFW s’est exécuté avec succès de 13 h 23 min 25 s à 13 h 23 min 27 s (Paris). À 13 h 24 min 17 s, une nouvelle session IPv4 par clé ED25519 et sudo a réussi. UFW est inactif et les quatre fichiers de configuration et de règles correspondent octet pour octet aux sauvegardes. La gestion IPv6 reste configurée. Les deux minuteries sont inactives et les règles ajoutées sont absentes. Le port 22 reste en écoute sur IPv4 et IPv6. SSH conserve PermitRootLogin without-password, PasswordAuthentication yes et MaxAuthTries 6. Getty reste actif et la dernière connexion KVM a été validée par le Founder avant le lot. Les paquets mis à jour restent installés.

Reprendre uniquement après GO ciblé UFW/SSH. Garder KVM et la session de secours ouvertes. Réutiliser les sauvegardes vérifiées et réarmer un rollback avant chaque modification. Attendre une confirmation de disponibilité à chaque étape avant d’ouvrir la nouvelle connexion par clé, avec un reçu qui capture les erreurs OpenSSH. Activer UFW limité sur 22 dans les deux familles, valider une nouvelle connexion et sudo. Vérifier ensuite le blocage root, la conservation du mot de passe ubuntu et le port 22 avec sshd -t et sshd -T avant de recharger SSH. Valider de nouveau par clé avant d’arrêter les minuteries. Les commandes de secours restent à exécuter depuis KVM en cas de nécessité, conformément au GO. Le script rollback-ufw, dans le répertoire de sauvegarde ci-dessus, a été exécuté automatiquement et vérifié. Le lot SSH préparera son rollback avant toute modification SSH.

Planifier séparément le redémarrage contrôlé avec un GO explicite. Confirmer KVM, une session indépendante par clé, sudo et l’état du firewall. Vérifier après redémarrage le noyau actif, le marqueur reboot-required, SSH par clé, sudo, les ports et la persistance UFW. Conditionner le prochain lot Docker/Coolify à ce contrôle.

Empreintes SHA-256 des reçus Windows conservés localement. Exécution 40c432b8249ad63a90a5885b949eb9b4a58008fb30108c06d8f0160a2faa85cd. Vérification avant et pendant rollback f480e30c51e9a52da3b4b81e98a84f48e36d264e9065daf99d6f0b20f03f5fbb. Connexion et contrôle après rollback da7b884c397c340242aee027d78e7bfa8187f8015eabbf6bbbb0e713f549229f.

### Reprise ciblée UFW et SSH du 28 novembre 2026

**SECURITY_BASELINE = PASS pour le lot UFW et SSH**, validé à 13 h 35 min 50 s (Paris). Le lanceur vérifié a effectué trois connexions indépendantes par clé ED25519 en IPv4. Le journal SSH confirme l’authentification de chacune et aucun message de niveau erreur sur leurs fenêtres de contrôle. Sudo a réussi à chaque étape. Le Founder a confirmé la disponibilité de KVM et de la session SSH de secours avant le démarrage. Le service console est resté actif et la session de secours était toujours ouverte en fin de lot.

L’agent éphémère de Git pour Windows a chargé uniquement la clé dédiée après une saisie masquée. L’accès à l’agent distant est désactivé. La signature a été testée localement et le processus de l’agent s’est arrêté en fin de séquence. Le service ssh-agent Windows reste arrêté et désactivé.

UFW est actif au démarrage et applique deny incoming, allow outgoing et ALLOW IN 22/tcp en IPv4 et IPv6. Les sondes externes ont confirmé 22 joignable et aucune réponse sur 80, 443, 3000, 6001, 6002 et 8000 sur les deux familles. SSH applique PermitRootLogin no, PubkeyAuthentication yes et PasswordAuthentication yes pour ubuntu sur le port 22. MaxAuthTries reste à 6 par connexion. Aucune limitation par adresse n’a été ajoutée. Les minuteries distinctes UFW et SSH ont été désarmées et leur inactivité vérifiée après le dernier contrôle SSH et sudo.

Retour arrière manuel depuis KVM, si nécessaire et autorisé. Vérifier d’abord les empreintes du dossier /var/backups/p6one-vps-security-20261128 avec sha256sum --check config.sha256 depuis ce dossier. Vérifier la configuration courante avant d’exécuter le script rollback-ssh de ce dossier, puis contrôler une nouvelle connexion. Restaurer UFW via rollback-ufw uniquement si le retour à l’ancien pare-feu est nécessaire. Confirmer ensuite sshd -t, port 22, sudo et le statut UFW.

Le lot n’a installé ni paquet ni service. Le noyau 6.8.0-151-generic est toujours en attente du redémarrage contrôlé. Après un GO distinct, tenir KVM ouverte, vérifier SSH et sudo, redémarrer, puis confirmer le noyau actif, le démarrage d’UFW et l’accès par clé et sudo. Docker et Coolify restent à autoriser séparément.

Empreinte SHA-256 du reçu exécution 329a98d1ded1d0085871cad7781604e8089056c245c5b2c9cc76155a960a4773. Empreinte SHA-256 du script distant b9229cd998641dedaa52fa7f1094480f5a59ad4cc4412abc0096f7461c764880.

### Redémarrage contrôlé du 28 novembre 2026

**SECURITY_BASELINE = PASS.** Un seul redémarrage a été programmé après validation de KVM par le Founder et contrôle des prérequis. Le précontrôle a vérifié SSH, sudo, UFW, les sauvegardes, l’inactivité des unités de rollback, le noyau sélectionné par GRUB et l’absence d’activité des paquets ou de tâche systemd en cours. Deux précontrôles se sont arrêtés sans programmer de redémarrage. Le journal de l’ancien démarrage contenait six messages issus de connexions entrantes rejetées. Leur classification a permis de confirmer l’absence d’erreur du service SSH avant de poursuivre.

À 13 h 45, heure de Paris, un nouvel identifiant de démarrage, le noyau actif 6.8.0-151-generic et l’absence du marqueur reboot-required ont été vérifiés sous Ubuntu 24.04.4 LTS. La nouvelle connexion indépendante par clé ED25519 et sudo fonctionnent. La syntaxe SSH est valide. PermitRootLogin no et le mot de passe de secours ubuntu restent effectifs. UFW est actif au démarrage, avec 22/tcp autorisé en IPv4 et IPv6 et les autres entrées refusées par défaut. Aucune unité système en échec ni erreur SSH n’a été relevée au contrôle après démarrage. La console getty reste active. Les unités SSH/UFW de rollback sont inactives, aucun rollback n’apparaît dans le journal de ce démarrage et les empreintes des sauvegardes de configuration correspondent. La restauration OVHcloud ne fait pas partie de cette recette.

Ressources après démarrage. 4 vCPU, 7,6 Gio de RAM et 70 Gio disponibles sur la partition système. Le prochain lot exige un GO Docker/Compose, Coolify et QA privée. Empreinte SHA-256 du reçu c00e1aad969e3e90813904f9368019c704e435772684d1067abd20584b8af186.

### Baseline locale vérifiée

Le build de recette AOOkD9Di-kxb60jjIKUMs est présent en Linux amd64, avec contrôle de santé. Empreinte locale d30cb3ac6f7cadf0d5113fc359f41e38e5fdd639ea3c043c108bf06a7b067a1d. La configuration Compose valide avec un nom de bucket synthétique et refuse de s’interpoler lorsque l’image et le bucket sont absents. Le contrôle isolé du Compose accepte cette image qualifiée, confirme l’absence de ports hôte et de montages et refuse une copie de test dès qu’un port hôte est ajouté. La vérification locale s’effectue avec le mode --compose-only de [verify-image.mjs](../../deploy/qa/verify-image.mjs), sans démarrage de conteneur. La future CI exécute aussi ce contrôle et propage le code d’échec du test de démarrage dans le journal. L’image de clone sert de référence aux contrôles V1. L’image distante exige le backend QA et l’origine privée retenue au moment du build.

### Capacité locale et rétention

Sur C:, le sous-cache généré C:/projets/onepilot/.next/dev/cache/turbopack représente 94,10 Gio logiques. Git ignore ce chemin. Lors du relevé, aucun processus Next.js ni écoute sur 3000 n’a été observé. Pour un nettoyage autorisé, revérifier immédiatement le listener, les processus, le chemin réel et l’absence de jonctions. Cibler uniquement ce sous-cache après GO. Le premier lancement Next.js reconstruit le cache et peut prendre davantage de temps et de disque. Mesurer régulièrement le cache et l’espace libre, intervenir lors d’un créneau où le serveur est inactif et conserver les volumes et fixtures séparément. Les recettes utilisent les images déjà vérifiées quand le code concerné est identique. Aucun nettoyage automatique.

## Historique du cadrage de commande

| Choix | Valeur à confirmer dans le panier OVHcloud France |
|---|---|
| Offre | VPS‑2 2027, 4 vCore, 8 Go de RAM, 75 Go NVMe, bande passante publique jusqu’à 1 Gbit/s |
| Localisation | France et datacenter affiché par le panier |
| OS | Ubuntu 24.04 LTS x86‑64 sans panneau commercial |
| Prix public le 25 novembre 2026 | À partir de 7,21 € HT/mois, soit 8,65 € TTC/mois indiqué par OVHcloud |
| Durée et paiement | Relever le prix renouvelé, la durée, la date de renouvellement, le total TTC exigible maintenant et les frais éventuels |
| Sauvegarde | Sauvegarde automatique quotidienne affichée. Rétention et prix à confirmer sur le panier sélectionné. |
| Options | Garder le panier minimal. Exclure les licences, IP supplémentaires et options Backup/Snapshot payantes du premier panier |

Dans Chrome, ouvrir le configurateur officiel, choisir le VPS‑2 et France, vérifier Ubuntu 24.04 LTS et retirer les options précochées payantes. Comparer le tarif mensuel et la durée réellement affichés. S’arrêter au récapitulatif. Le prix public ne constitue pas un devis personnalisé. [Offre VPS France](https://www.ovhcloud.com/fr/vps/vps-france/) · [Configurateur](https://www.ovhcloud.com/fr/vps/configurator/)

### Décision Founder du 25 novembre 2026

La cible retenue pour le pilote est OVHcloud VPS-2 2027, 4 vCPU, 8 Go, 75 Go NVMe, Ubuntu 24.04 LTS, France en priorité, sans engagement ou option payante. Le Founder vérifie la disponibilité et décide de la commande. Le lot produit continue en local pendant l’attente. Après réception du serveur, le déploiement QA et les éventuelles écritures hébergées demandent leurs GO distincts.

### Observation précédente de disponibilité et de prix, archivée pour traçabilité

| Offre | État observé et ressources | Coût et conditions |
|---|---|---|
| OVHcloud VPS‑2 2027 | France, 4 vCore, 8 Go, 75 Go NVMe. Europe sans localisation dans le configurateur sans engagement. Le VPS‑3 est dans le même cas. | À partir de 7,21 € HT / 8,65 € TTC au catalogue. Prix sans engagement, activation, détails de l’IPv4 et conditions de sortie à confirmer quand le panier devient calculable. Sauvegarde quotidienne affichée. |
| OVHcloud Public Cloud d2‑8 | Gravelines ou Strasbourg au catalogue régional, 4 vCore, 8 Go, 50 Go. Quota et capacité à confirmer dans un projet Public Cloud existant. | 20,60 € HT / 24,72 € TTC de calcul au tarif mensuel affiché ou 0,0372 € HT/h à l’usage. Chiffrer séparément IPv4, 25 Go supplémentaires et sauvegarde. Aucun frais d’activation dans le tableau de calcul. Sortie à chiffrer selon le mode de facturation et les volumes ou snapshots conservés. |
| netcup VPS 1000 G12.5 | Nuremberg sélectionnable, ajout au panier actif. 4 vCore x86, 8 Go, 128 Go SSD, IPv4 et IPv6. | 16,11 € HT / 19,33 € TTC à TVA française pour 1 mois, activation 0 €. Snapshots inclus, un export hors ligne offert. Préavis général d’un mois à la fin du mois, sous réserve des conditions du contrat. Sortie à prévoir avec export et chevauchement éventuel. |

L’évaluation des autres offres ci-dessus appartient à la phase exploratoire précédente. La décision Founder en tête de section fixe la cible du pilote.

[Configurateur OVHcloud](https://www.ovhcloud.com/fr/vps/configurator/) · [Tarifs Public Cloud](https://www.ovhcloud.com/fr/public-cloud/prices/) · [Catalogue régional OVHcloud](https://docs.ovhcloud.com/fr/guides/public-cloud/containers-orchestration/managed-kubernetes/datacenters-nodes-storage-flavors) · [netcup VPS 1000](https://www.netcup.com/en/server/vps/vps-1000-g12.5-iv-24m-eu) · [Snapshots netcup](https://www.netcup.com/en/helpcenter/documentation/server/media) · [Conditions netcup](https://www.netcup.com/en/terms-and-conditions)

## Configuration et séquence QA

1. Après GO, préparer un accès SSH par clé sur une machine Linux neuve. Restreindre SSH à la source d’administration autorisée et vérifier une seconde connexion avant de retirer un accès initial. Utiliser aussi le pare-feu réseau côté fournisseur.
2. Examiner le script officiel Coolify et sa version avant installation. Initialiser la console via accès privé. Garder 8000, 6001 et 6002 hors Internet. Publier 443 pour le proxy QA après validation de la protection d’accès. 80 est réservé à la redirection ou au challenge de certificat si retenu.
3. Créer une application Coolify QA depuis le dépôt GitHub privé, répertoire racine, build pack Dockerfile, port interne 3000. Utiliser au lancement un commit qualifié et désactiver le déploiement automatique. L’image contient un contrôle local de /login et de l’en-tête noindex. Conserver les secrets serveur dans Coolify. Les trois arguments de build sont des valeurs publiques, avec l’URL et la clé publiable du backend de QA et l’origine de l’application.
4. QA utilise exclusivement des données synthétiques et un backend identifié. Renseigner les URL de retour Auth, les règles de provenance et le bucket privé de QA. Vérifier que Next.js reçoit le bon Host et le protocole HTTPS via le proxy. Mettre le contrôle d’accès en amont de Next.js et maintenir MFA dans l’application. Sans GO DNS, choisir uniquement un accès temporaire privé et TLS de confiance explicitement approuvé. Avec GO DNS, viser qa.p6one.com.
5. Conserver DEMO et le site dans leurs environnements actuels pour la première mesure. Relever CPU, mémoire résidente, disque libre, latences et 5xx sur démarrage, parcours simultanés, export et fichier GED. Coolify annonce un minimum de 2 cœurs, 2 Go de RAM et 10 Go de disque pour son propre fonctionnement. Ce minimum ne dimensionne pas les applications ni un build Next.js. Mesurer aussi un déploiement de remplacement avec ancienne et nouvelle image. Si le build gêne QA, construire via GitHub CI et déployer une image immuable par empreinte, après GO distinct.
6. Valider login AAL2, rôles, lectures et écritures, refus intertenant, F5, exports XLSX/CSV/PDF, GED, FR/EN, thèmes, mobile, reprise de session et cohérence des KPI. Recetter les domaines V1 et les vues externes dans la matrice existante. La mesure locale ne valide que le périmètre qu’elle exerce.
7. Conserver le digest et le paramétrage de l’image précédente. Revenir à ce digest si un contrôle critique échoue. Garder les journaux sans secrets avec rotation, suivre charge, espace libre et 5xx. Exporter la configuration et les sauvegardes chiffrées hors VPS, séparément des données Supabase et de Storage. Vérifier une restauration isolée avant de compter sur cette chaîne.

Documentation officielle. [Installation Coolify](https://coolify.io/docs/start-with-self-hosted) · [Pare-feu](https://coolify.io/docs/core/infrastructure/servers/firewall) · [Build Dockerfile](https://coolify.io/docs/applications/builds/dockerfile) · [Contrôles de disponibilité](https://coolify.io/docs/applications/configuration/health-checks)

## Procédure d’exécution après GO

### 1. Vérifier le VPS et l’accès privé

Confirmer d’abord la clé hôte via KVM et garder la console de secours et la session SSH initiale ouvertes. Après GO d’ajout de clé, ajouter uniquement la clé publique à la liste autorisée d’ubuntu, en conservant les entrées existantes. Ouvrir une deuxième session avec la clé dédiée et le mot de passe SSH désactivé côté client. Vérifier le compte et le nom du serveur. Pour la toute première connexion depuis Windows, utiliser StrictHostKeyChecking=ask et accepter uniquement si l’empreinte affichée correspond à celle confirmée via KVM. Revenir ensuite à la vérification stricte.

~~~powershell
$sshDir = Join-Path $env:USERPROFILE '.ssh'
$hostPin = Join-Path $sshDir 'known_hosts_p6one_ovh_qa'
$key = Join-Path $sshDir 'p6one_ovh_qa_ed25519'
ssh.exe -4 -F NUL -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$hostPin" -o GlobalKnownHostsFile=NUL -o HostKeyAlias=vps-64ce8497.vps.ovh.net -o HostKeyAlgorithms=ssh-ed25519 -o IdentitiesOnly=yes -o IdentityAgent=none -o PasswordAuthentication=no -o KbdInteractiveAuthentication=no -i $key ubuntu@51.83.45.92
~~~

L’accès d’administration emprunte exclusivement l’IPv4 51.83.45.92. Le premier essai par nom DNS a utilisé IPv6 et la connexion a été fermée par le serveur. Le fichier local known_hosts_p6one_ovh_qa contient la seule clé hôte ED25519 du serveur, vérifiée contre l’empreinte confirmée dans KVM. HostKeyAlias conserve ce contrôle tout en imposant l’adresse IPv4. Si la clé hôte change, vérifier sa nouvelle empreinte par KVM avant de modifier ce fichier local. En cas de perte de la clé privée ou de la passphrase, conserver l’accès initial par mot de passe et la console KVM. Préparer une nouvelle paire dédiée, puis demander un GO pour ajouter la nouvelle clé publique. Valider son accès avant de retirer une ancienne clé ou un mécanisme de secours.

Après GO distinct de sécurisation, limiter SSH à la source d’administration validée côté fournisseur ou au pare-feu de l’hôte selon la couverture IPv4/IPv6. Le modèle [sshd-qa.conf.example](../../deploy/qa/sshd-qa.conf.example) interdit root, limite les tentatives et préserve le mode mot de passe existant. Un GO de retrait du mot de passe reste distinct après validation de KVM et de l’accès par clé. Vérifier sudo sshd -t et les valeurs effectives de sudo sshd -T avant rechargement, puis tester une nouvelle session par clé en laissant l’accès initial ouvert. La clé d’opération de Coolify est distincte de la clé du Founder.

### 2. Installer Coolify sur le VPS

Candidats vérifiés le 28 novembre 2026 sur les sources officielles pour Ubuntu Noble amd64. Docker Engine 29.10.1, plugin Compose 5.8.1, Coolify stable 4.7.9. Confirmer ces versions et les correctifs publiés au moment du GO. Sur le VPS autorisé, configurer le dépôt APT signé de Docker pour Noble selon sa documentation. Consigner les versions candidates de docker-ce, docker-ce-cli, containerd.io, docker-buildx-plugin et docker-compose-plugin avant installation. Contrôler les versions réelles et le service Docker après installation. [Dépôt Docker Noble](https://download.docker.com/linux/ubuntu/dists/noble/pool/stable/amd64/) · [Installation Docker Ubuntu](https://docs.docker.com/engine/install/ubuntu/) · [Coolify v4.7.9](https://github.com/coollabsio/coolify/releases/tag/v4.7.9)

Après GO Coolify, télécharger l’installateur officiel dans un fichier local, l’examiner avec less, noter l’empreinte et utiliser la version validée. Avant l’exécution, vérifier la protection réseau des ports d’administration, IPv4 et IPv6 comprises.

```bash
curl --proto '=https' --tlsv1.2 --fail --show-error \
  https://cdn.coollabs.io/coolify/install.sh -o coolify-install.reviewed.sh
sha256sum coolify-install.reviewed.sh
sudo bash deploy/qa/install-reviewed-coolify.sh   NOM_HOTE_CONFIRME ./coolify-install.reviewed.sh SHA256_EXAMINE VERSION_EXAMINEE
```

Le SHA‑256 fixe les octets exécutés après examen. La version exacte empêche de choisir automatiquement la dernière version. L’origine officielle est vérifiée séparément. Initier le tableau de bord via un tunnel SSH ou le réseau privé. Les ports 8000, 6001 et 6002 restent inaccessibles depuis Internet. Garder l’interface d’administration séparée de l’URL de QA. [Installation officielle](https://coolify.io/docs/start-with-self-hosted) · [Pare-feu Coolify](https://coolify.io/docs/core/infrastructure/servers/firewall)

### Installation privée constatée le 28 novembre 2026

Docker Engine 29.10.1 et Compose 5.8.1 proviennent du dépôt APT Docker signé pour Noble amd64. Le moteur est actif au démarrage et utilise la journalisation local avec rotation. Coolify stable 4.7.9, PostgreSQL et Redis sont sains, avec deux volumes persistants et une politique restart always. Les fichiers Compose et le modèle d’environnement de la version officielle ont été contrôlés par SHA-256. L’installateur automatique officiel a été examiné. La méthode manuelle applique docker-compose.custom.yml et vérifie le modèle fusionné avant le démarrage. Elle évite le démarrage public du Compose d’origine et l’ajout automatique d’une clé au compte root.

Les sondes externes IPv4 et IPv6 atteignent le port 22. Les ports 80, 443, 3000, 6001, 6002 et 8000 ne répondent pas sur les deux familles. Les publications Docker effectives de Coolify sont limitées à 127.0.0.1 pour 8000, 6001 et 6002. PostgreSQL et Redis sont internes. La chaîne DOCKER-USER est présente en IPv4 et IPv6 avec iptables-nft. UFW reste actif avec les deux règles SSH et affiche deny pour le trafic routé après l’activation du routage Docker. SSH conserve le blocage root et son accès ubuntu.

L’administration répond sur http://127.0.0.1:8000 avec le tunnel SSH ouvert. Les requêtes de santé, d’inscription privée et de santé Reverb répondent HTTP 200. Le Founder pilote la création du compte et l’activation MFA. Pour rouvrir le tunnel depuis PowerShell, conserver la clé hôte épinglée.

~~~powershell
ssh -4 -N -o ExitOnForwardFailure=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$HOME/.ssh/known_hosts_p6one_ovh_qa" -o "HostKeyAlias=vps-64ce8497.vps.ovh.net" -o "IdentitiesOnly=yes" -i "$HOME/.ssh/p6one_ovh_qa_ed25519" -L 127.0.0.1:8000:127.0.0.1:8000 -L 127.0.0.1:6001:127.0.0.1:6001 -L 127.0.0.1:6002:127.0.0.1:6002 ubuntu@51.83.45.92
~~~

La sauvegarde initiale dans /var/backups/p6one-coolify-bootstrap-20261128 contient la configuration et la base Coolify, accessibles uniquement à root. Le SHA-256 des deux fichiers et la lecture du catalogue du dump ont réussi. Le point de restauration OVHcloud daté reste à vérifier dans le Manager. Pour arrêter la pile en conservant les volumes, se placer dans /data/coolify/source et exécuter docker compose --project-name coolify --env-file .env -f docker-compose.yml -f docker-compose.prod.yml -f docker-compose.custom.yml stop. Revalider le modèle de ports avant toute reprise ou mise à niveau. Prévoir une copie chiffrée hors VPS et une restauration d’essai isolée avant usage de la QA.

Au démarrage, le VPS utilise environ 1,2 Gio de RAM et conserve 68 Gio d’espace disque. Les trois conteneurs totalisent environ 439 Mio et 18 % CPU Docker au moment de la mesure. La configuration Compose P6ONE et l’image locale Linux amd64 ont été revérifiées. Le prochain GO couvre la validation du serveur cible dans Coolify avec une identité d’automatisation dédiée, puis l’entrée et le déploiement QA privés avec backend isolé. Aucun projet P6ONE n’a été déployé.

Empreinte SHA-256 du reçu e7d054668437792b61a8e2d1c2118fce6483eac56ef66bf819662bedd76144a0.

### Préparation du serveur Coolify et de la QA privée

**COOLIFY_SERVER = PARTIAL.** Le serveur localhost existant est le seul serveur déclaré. Son rattachement SSH n’a pas été modifié et la validation native reste en attente. La revue automatique a refusé le lot qui créait un compte de service SSH persistant avec NOPASSWD: ALL, en l’absence d’autorisation explicite pour ce privilège équivalent à root. Le prochain arbitrage doit couvrir cette identité dédiée de Coolify, une clé distincte limitée au réseau Docker 172.18.0.0/16, la clé hôte ED25519 épinglée et la validation du serveur sans démarrer de proxy public. L’accès ubuntu et PermitRootLogin no sont maintenus. La révocation doit retirer le droit sudo et l’autorisation de la clé de ce compte dédié.

Le projet P6ONE et son environnement qa ont été créés dans l’équipe d’administration existante. Le contrôle retourne zéro application et zéro service. Avant cette écriture, le dump de la base Coolify dans /var/backups/p6one-coolify-qa-metadata-20261128 a été contrôlé par SHA-256 et lecture du catalogue. Aucun backend Supabase n’a été raccordé.

Un compte Coolify possède une 2FA confirmée. Les inscriptions sont désactivées et la route /register redirige sur /login. Le tunnel SSH répond et les liaisons 8000, 6001 et 6002 restent sur 127.0.0.1. UFW conserve les deux règles SSH du port 22. SHA-256 du reçu c385fbd2bb5a1104fc789c20c1bcf2903bd3565740cc6e2cd2092a78e11e26a7.

### Validation du serveur Coolify localhost

**COOLIFY_SERVER = PASS.** Le Founder a autorisé explicitement le compte dédié coolify-p6one et son accès sudo sans mot de passe, équivalent à root, sur le seul VPS pilote. Le serveur localhost déjà présent (ID 0) a été réutilisé. La vérification native de Coolify 4.7.9 confirme qu’il est joignable, utilisable et que Docker et Compose sont valides. Le proxy reste désactivé. Aucun projet ni serveur supplémentaire et aucune application n’ont été créés.

Coolify a généré une clé ED25519 dédiée dans son stockage protégé. La clé publique est autorisée uniquement depuis le réseau Docker Coolify vérifié. Le réseau externe existant est identifié par d79f2cf7ef8a15d0c286a38ebb471d554c6ba1d45ecfa95833ac2cf1d4038b0f, avec le sous-réseau 172.18.0.0/16 et uniquement Coolify, PostgreSQL et Redis lors du contrôle. L’adresse dynamique de Coolify était 172.18.0.4 et la destination interne host.docker.internal résolvait vers 172.17.0.1. Le journal SSH a confirmé cette source et la clé dédiée. Un changement de réseau ou l’ajout d’un pair exige une requalification. Le serveur OpenSSH impose uniquement la clé pour ce compte et désactive son transfert et son pseudo-terminal. La clé hôte du VPS est épinglée dans Coolify en mode strict. La règle sudoers dédiée a été contrôlée avec visudo.

Une connexion Founder indépendante et sudo ont réussi après configuration. UFW est actif en IPv4 et IPv6. Les sondes externes n’atteignent que 22 parmi les ports testés. La 2FA de l’unique administration reste confirmée et /register redirige vers /login dans le tunnel.

Le point de reprise avant configuration se trouve dans /var/backups/p6one-coolify-server-20261128. Le dump et la configuration d’instance ont passé le contrôle SHA-256. Le script revoke-service.sh du même répertoire, vérifié syntaxiquement, permet de retirer la règle sudoers et la clé autorisée puis de désactiver le compte. Les données de Coolify et du projet qa sont conservées. Après révocation, vérifier le refus d’accès du service et la reconnexion du Founder. Le script a été préparé sans être exécuté.

Prochain GO unique pour le déploiement QA privé. Utiliser le projet P6ONE et l’environnement qa existants, une image Linux amd64 qualifiée pour le backend isolé, un accès HTTPS privé avec MFA et des tests d’isolation, de sauvegarde et de retour arrière. Empreinte SHA-256 du reçu 3197eabd297d5569e2b695711632e0e5f86b74100e8b658e1a9751899aea1501.

### Préparation du premier déploiement QA privé

**P6ONE_QA_PRIVATE = PARTIAL.** L’organisation Supabase accessible ne contient aucun projet QA isolé. ONEPILOT et P6ONE DEMO 360 occupent les deux projets actifs. Projelys et NORYSCI sont inactifs et réservés. Le quota Free est de deux projets actifs. Aucun projet créé, aucune mutation des projets existants et aucun déploiement P6ONE. [Facturation Supabase et quota Free](https://supabase.com/docs/guides/platform/billing-on-supabase)

Le dépôt local est sur 00b0152817d20b7a628b38e701a6fb3be6ecdb6e avec des changements préexistants. Le build de clone AOOkD9Di-kxb60jjIKUMs, image sha256:d30cb3ac6f7cadf0d5113fc359f41e38e5fdd639ea3c043c108bf06a7b067a1d, passe un démarrage sans réseau externe, sous 1 vCPU, 768 Mio et 192 PID. Login HTTP 200, contexte anonyme HTTP 401, 15 assets et noindex contrôlés. Le Compose ne publie aucun port hôte et aucun secret historique n’a été utilisé. Ce build a des paramètres compilés pour le clone. Le futur artefact QA doit être reconstruit sur le poste de build avec l’origine HTTPS privée, l’URL Auth/API exacte et une clé publique propres à QA.

Option sans abonnement supplémentaire à qualifier. Reprendre une version stable du Compose officiel Supabase, dans un projet Compose et un réseau dédiés au backend QA. Adapter les services indispensables à Auth avec TOTP, REST et Storage privé. Conserver les clés, les volumes, le DNS interne et les comptes distincts. Désactiver l’envoi sortant réel ainsi que les services annexes inutilisés. Dimensionner et mesurer cette pile en environnement isolé. Le VPS a 7,6 Gio de RAM et Coolify en utilise une partie. Supabase annonce 4 Go minimum et 8 Go recommandés pour la pile complète. La cohabitation reste à qualifier avec limites de ressources, vérification de la charge et un arrêt réversible avant de démarrer le backend sur le VPS. [Supabase autohébergé avec Docker](https://supabase.com/docs/guides/self-hosting/docker)

Initialiser un PostgreSQL 17 neuf. Reprendre le socle canonique et les paquets synthétiques déjà qualifiés via le dispositif p6one-demo360-apply-baseline, dont le garde d’identité est actuellement lié au clone local. Qualifier une cible QA neuve et une liste de migrations reproductible avant d’y appliquer des écritures. Vérifier les refus anon et intertenant, les comptes distincts, TOTP AAL2, la lecture et la persistance des documents dans un bucket privé. Préparer une sauvegarde distincte du PostgreSQL, des fichiers GED et des secrets avant la recette.

Conserver l’entrée HTTPS privée p6one-qa.test:8443 via le tunnel SSH. Le navigateur fait confiance uniquement à l’autorité QA approuvée et le certificat couvre les origines exactes utilisées. Une pile Supabase privée exige également une origine HTTPS d’API joignable depuis le navigateur et le serveur Next.js, avec une confiance TLS identique. Tester le certificat sans désactiver sa vérification. Contrôler les publications effectives Docker et les refus depuis l’extérieur en IPv4 et IPv6. L’authentification et le MFA de P6ONE restent à tester sur ce backend, indépendamment du MFA de Coolify.

### Faisabilité du backend QA autonome

**QA_BACKEND_FEASIBILITY = PASS pour proposer un essai VPS borné.** L’essai local utilise Supabase self-hosted v0.8.5 avec PostgreSQL 17, GoTrue, PostgREST, Storage fichier et Envoy. Les cinq images sont épinglées par digest dans [le profil QA](../../deploy/qa/supabase-qa.override.yaml). [Le garde Compose](../../deploy/qa/verify-backend-compose.mjs) vérifie les images, la topologie, les volumes, les healthchecks, les limites, les origines privées et les paramètres Auth, sans imprimer les clés. Lancer le garde avec le chemin du Compose officiel, celui du fichier privé QA et un nom de projet commençant par p6one-qa-backend. La source officielle doit être le tag v0.8.5, avec les fichiers d’amorçage PostgreSQL et Envoy associés.

Studio, Realtime, imgproxy, Edge Runtime, postgres-meta, Supavisor et les services de télémétrie sont exclus de l’aperçu initial. Une invocation Edge existe pour admin-user-lifecycle, qui reste hors recette avec ce profil. Les comptes synthétiques doivent être provisionnés par l’administration Auth. Inscription publique, utilisateurs anonymes et envoi SMTP réel sont désactivés. L’activation ou la réinitialisation par courriel doit être qualifiée séparément avec un collecteur privé. Les modules métier qui lisent les tables, les RPC et les fichiers privés passent par PostgREST et Storage. pgcrypto, uuid-ossp, moddatetime, pg_stat_statements et supabase_vault sont disponibles dans le PostgreSQL 17 de qualification. Le rejeu des migrations et des permissions P6ONE reste une étape distincte sur la future base QA vierge.

Les cinq services ont été sains sur le réseau Docker interne dédié, avec zéro port hôte. Le test via Envoy et les clés opaques a créé deux identités synthétiques et vérifié TOTP AAL2, les refus PostgREST anonymes, AAL1 et intertenant, puis le dépôt, la relecture et le refus intertenant d’un objet privé. Quarante lectures avec quatre requêtes simultanées donnent p50 198 ms et p95 400 ms sur ce banc, sans Next.js. Environ 289 Mio avant la recette et 340 Mio au relevé suivant la charge. Ces points ne sont pas des pics. Les cinq images totalisent 3,33 Gio en additionnant leurs tailles Docker. Le banc local a été arrêté en conservant ses volumes.

Mesure VPS en lecture seule. 4 vCPU, 6 662 Mio de RAM disponible et 68 Gio libres, charge 0,37, CPU inactif de 88 à 96 % sur vmstat. Coolify environ 419 Mio, PostgreSQL Coolify 38 Mio, Redis 6 Mio. Docker occupe environ 1,37 Go d’images, 73 Mo de volumes et 73 Mo d’écritures conteneur. Aucun service QA installé. Les plafonds testés du backend totalisent 2 vCPU et 2 304 Mio. Avec le SaaS borné à 1 vCPU et 768 Mio, le calcul conservateur laisse 3 590 Mio sur la mémoire disponible au relevé, et 1 vCPU de marge théorique pour Ubuntu et Coolify. Prévoir 12 Gio de travail et 12 Gio de marge pour une restauration et les sauvegardes rotatives durant le pilote. Garder les builds Next.js hors VPS.

Sauvegarder PostgreSQL et les fichiers du bucket avec les écritures suspendues, et conserver les secrets séparément. Le dump du banc est lisible par pg_restore, le restore SQL synthétique a restitué ses deux lignes après amorçage du schéma Auth, et une archive Storage restaurée hors volume a retrouvé les mêmes empreintes. Une restauration coordonnée de l’instance P6ONE reste à qualifier sur un projet QA distinct. Pour le retrait réversible de l’essai, arrêter uniquement le projet Compose QA et conserver ses volumes. Aucun reset ou nettoyage de volumes n’est nécessaire.

GO cible recommandé. Essai de 30 à 45 minutes sur le VPS avec le profil épinglé, sans SaaS, sans port publié et sans reprise automatique au reboot. Relever le repos, la charge de recette, les démarrages, les préservations Coolify, les cgroups et les sauvegardes. Arrêter la seule pile QA en cas de MemAvailable sous 2 Gio, événement OOM, disque libre sous 24 Gio ou dégradation de Coolify. Les certificats QA et la connexion HTTPS privée restent à valider sur le VPS avant toute recette Founder. L’option managée indépendante la moins chère à vérifier serait une organisation Pro séparée et un projet Micro, à partir de 25 USD par mois avant taxes et dépassements, avec crédit calcul inclus. Aucun abonnement engagé. [Tarif Supabase](https://supabase.com/pricing)

Empreinte SHA-256 du reçu 07ffa85bc16195f7c587c5aaedfb2cec78aac5b1f5bf42159af656f283ab15c8.

### Reprise du 28 novembre 2026 avec Supabase DEMO

**PREVIEW_FOUNDER = PREPARED, NOT_DEPLOYED.** La preview utilise la DEMO Free existante rstazhtzkfftspusooqc. Aucun essai Supabase autohébergé sur le VPS. Production reste prévue sur Supabase Pro après validation et GO. Les clones isolés restent la cible de la QA technique. Les procédures précédentes de backend autonome restent disponibles pour une autre décision.

Le diagnostic en lecture seule confirme ASTERIA, NEXA et ORION, 18 projets dans project_projects et 27 opportunités. La table publique projects est vide et ne sert pas de décompte canonique de cette preview. Les 104 tables public inventoriées ont RLS activée, les deux buckets GED/avatar sont privés et leur tenant et rôle restent régi par les policies et API métier. Quatre lectures REST anonymes GET ont retourné des listes vides. Les droits SQL anon sur les RPC génériques et vues doivent être interprétés avec leurs contrôles effectifs. La comparaison du catalogue ne remplace pas une recette de refus authentifiée. Un seul compte a un TOTP confirmé. Il correspond au Founder et ses memberships métier constatés sont external sur les trois tenants. Aucune ouverture du périmètre RH privé.

Sur les 56 noms RPC littéraux relevés dans le code, 24 manquent en DEMO. Les RPC du contexte et du socle métier en place permettent de préparer une preview de consultation, sous réserve d’une recette authentifiée. Exemples d’écarts à signaler dans son périmètre. Processus GED manque p6_process_read et p6_process_command. Administration sécurisée manque p6_admin_people. La source d’absences pour capacité manque p6one_hr_capacity_absences. Approbation documentaire, recrutement, souscriptions et simulations sont à exclure de la recette positive tant que leurs RPC ne sont pas activées. Aucune migration générale requise pour préparer la preview. Si une fonction devient exigée, qualifier son lot isolé, ses dépendances, les permissions, la restauration et le rollback avant GO.

Build Linux amd64 hmh1s1RJraPibsJCaWMai, image sha256:27c73c72a18cb6fb148c8e9e2b0ca9b8c1e62b52a9a96a3f4e5648822cc05745. La compilation Next.js est exécutée sans réseau à partir de l’arbre local existant sur le commit 00b0152817d20b7a628b38e701a6fb3be6ecdb6e, avec ses changements non committés. Les seules valeurs du backend intégrées sont l’URL du projet et la clé publishable. Aucun service_role, secret SMTP, Stripe, IA ou coffre historique. Bucket p6one-demo360-private au runtime. Garder la récupération MFA privilégiée et l’approbation GED désactivées. Le smoke isolé valide login 200, contexte anonyme 401, 15 assets et noindex.

Utiliser le projet P6ONE et son environnement qa existants dans Coolify. Ajouter [le Compose ingress privé](../../deploy/qa/preview-ingress.compose.yaml) au Compose app et monter [le fichier de routes](../../deploy/qa/preview-ingress.routes.yaml) en lecture seule. Le seul port publié doit être 127.0.0.1:8443, via le proxy TLS privé. Le proxy global Coolify reste arrêté. Installer uniquement le certificat feuille et sa clé sous un répertoire privé lisible par l’UID/GID de service 65532. Conserver la clé de CA hors du VPS et de tout montage de conteneur. Vérifier les bindings Docker et les refus IPv4/IPv6 depuis l’extérieur. L’accès cible est https://p6one-qa.test:8443/login via tunnel SSH et résolution locale. En local, le client a vérifié la CA, le login 200, le contexte anonyme 401 et le rejet d’un SNI différent. Le port de test était 18443 et le conteneur applicatif ne pouvait pas joindre Supabase. Aucune configuration appliquée au VPS.

### Point de reprise DEMO du 28 novembre 2026

**DEMO_RESTORE_READY = PASS** pour la restauration logique locale du périmètre vérifié. Le reçu assaini [VPS_DEMO_RESTORE_20261128.json](</C:/Users/moham/OneDrive/Documents/ChatGPT/P6ONE SaaS V18 — CANONICAL PLATFORM REFOUNDATION 2/outputs/P6ONE_DEMO360_VAGUE1_20261121/P0/VPS_DEMO_RESTORE_20261128.json>) porte l’empreinte SHA‑256 61ff33601315ec1a386ea6a1e7773dbef05c6d5e0ff55e6b50a9d8c9ba4d0395. La sauvegarde PostgreSQL/Auth a été capturée à 16 h 05 heure de Paris. Les fichiers Storage ont été lus séparément et le catalogue des objets est stable entre les deux contrôles. Il s’agit d’un point de reprise logique non atomique.

Les 13 fichiers d’archive et manifestes sont conservés sous %LOCALAPPDATA%\P6ONE\demo360-free-rstazhtzkfftspusooqc\recovery-20261128-150503Z. Les charges sensibles sont protégées par DPAPI CurrentUser et le dossier a une ACL réservée à ce compte Windows. Les empreintes ont été vérifiées après copie. Le script Restore-Preview-Final.ps1 et son reçu sont conservés avec les archives. Pour répéter, utiliser le même profil Windows et les références Docker locales. Copier les manifestes et charges chiffrées dans un répertoire privé %TEMP%\p6one-g30-sealed- suivi de 32 caractères hexadécimaux, puis appeler Restore-Preview-Final.ps1 -Manifest <chemin de postgres-auth-manifest.json> -StagingRoot <répertoire privé>. Le script réutilise les SQL de validation du dossier de travail source. Une récupération hors de ce profil Windows reste à qualifier. Les preuves OpenPGP et Storage G30 et le reçu G34 du 24 novembre à 14 h 24 UTC restent les références historiques pour leurs périmètres. G34 avait validé la restauration PostgreSQL/Auth et le rollback Export sur clone.

Le clone Docker PostgreSQL 17.12 a été restauré sans réseau, sans port publié et sans volume persistant. Vérification de 419 relations sans orphelin, des 18 projets, 27 opportunités et 104 tables publiques sous RLS. Le rôle RH NOLOGIN a été recréé avant le schéma. Les 17 comptes et 17 identités ont été importés. Trois acteurs synthétiques, un par tenant, ont obtenu AAL2 avec des facteurs nouvellement enrôlés sur le clone. Trois tests ont confirmé la lecture Projet dans le tenant et le refus intertenant. Les anciens facteurs MFA, sessions, jetons, et la configuration Auth managée sont hors archive. La reprise d’un compte exige de réenrôler son MFA. Les deux buckets privés, sept métadonnées et quinze politiques Storage ont été rétablis. Les sept téléchargements depuis Storage local correspondent aux SHA‑256, avec sept refus sans authentification. Le registre de 20 migrations et le catalogue des extensions et rôles sont capturés. La seule variation observée entre lectures de catalogue concernait pg_roles, compatible avec le renouvellement de la connexion temporaire du CLI lié. Aucune migration, écriture métier, session Auth hébergée ou écriture Storage exécutée. [Sauvegardes Supabase](https://supabase.com/docs/guides/platform/backups)

#### Classification des 24 RPC absentes

| Classe | Nombre | Dépendances et impact |
| --- | --- | --- |
| A · Connexion et navigation de base | 0 identifié | La résolution d’une simulation est conditionnée à son cookie et revient au contrôle des droits ordinaires sans simulation valide. La connexion Founder hébergée reste à recetter. |
| B · Lecture partielle | 6 | get_platform_admin_control_plane (console plateforme), list_my_applicable_retention_policies (rubrique Confidentialité), p6_admin_people (registre Admin), p6_process_read (processus GED), p6_project_launch_review (détail d’une revue de lancement), p6one_hr_capacity_absences (source absences pour la capacité RH/Projet). |
| C · Mutations indisponibles | 13 | p6_admin_command, p6_approve_invoice_document, p6_archive_planning_records, p6_process_command, p6_project_requirement_command, p6_record_pilotage_objective_measurement, p6one_hr_decide_absence, p6one_hr_recruitment_command, p6one_hr_save_absence, p6one_hr_save_onboarding, p6one_hr_save_review, p6one_hr_save_skills, submit_account_privacy_request. |
| D · Hors première preview | 5 | assign_platform_subscription, p6_subscription_foundation (catalogue indicatif prévu par le code), resolve_platform_role_simulation, start_platform_role_simulation, stop_platform_role_simulation. |

#### GO suivant · Preview Founder de consultation

Autoriser uniquement le chargement de l’image qualifiée hmh1s1RJraPibsJCaWMai dans P6ONE/qa existant et le démarrage du SaaS et du proxy privé avec binding IPv4 127.0.0.1:8443. Conserver le proxy global arrêté. Vérifier l’image chargée, le certificat privé, le login 200, le contexte anonyme 401, les refus depuis Internet en IPv4/IPv6 et les journaux. Ouvrir ensuite Chrome sur https://p6one-qa.test:8443/login via le tunnel SSH. Ce GO doit couvrir les écritures techniques de session du compte Founder existant et son MFA AAL2, avec consultation métier selon les droits réellement obtenus. Tester le périmètre disponible et les refus, sans migration ni octroi. Relever au préalable les redirections hébergées en lecture seule. La liste d’autorisation Auth hébergée reste à confirmer. Le premier accès utilise mot de passe et TOTP. Prévoir un GO Auth ciblé séparé si les fonctions de récupération ou de connexion par callback exigent de modifier la liste. [Redirections Auth Supabase](https://supabase.com/docs/guides/auth/redirect-urls)

Rollback applicatif au premier déploiement · arrêter uniquement les services de preview et leur ingress, puis revérifier la fermeture du port. Garder l’image, le point de reprise, Coolify et le tunnel d’administration. Toute restauration hébergée exige son propre GO.



Empreinte SHA-256 de la preuve f2fa4ef00a7aeda6943f53abe950ba542eaf3e726ba6866ce593af80fe828ae9.

### 3. Déployer l’image qualifiée

Utiliser [compose.yaml](../../deploy/qa/compose.yaml) comme contrat du service d’image dans Coolify. Aucun port hôte n’est publié par ce fichier. Attacher le proxy uniquement sur un réseau privé approuvé. Pour une répétition locale ou une reprise par la CLI, utiliser le fichier [qa.env.example](../../deploy/qa/qa.env.example) comme liste de variables, puis renseigner les valeurs dans un fichier hors Git lisible uniquement par son propriétaire. Le fichier d’exemple contient des noms et des valeurs inactives. Conserver séparément le fichier de variables, le commit ou l’archive exacte des sources, le reçu de build, l’empreinte de l’image et le bucket QA.

Après GO de déploiement, construire l’image avec le Dockerfile et les valeurs publiques du backend QA. Vérifier que l’URL et le bucket appartiennent à QA. Charger ou tirer l’image autorisée séparément et reporter sa référence exacte. La recette Compose utilise l’image déjà présente. En mode Coolify, injecter les valeurs non publiques au runtime. Sur le VPS, isoler la console, l’app et les autres services avec les réseaux dédiés et les règles d’accès du fournisseur. Activer la protection de l’entrée avant d’associer un nom HTTPS.

```bash
docker compose --env-file /chemin/prive/p6one-qa.env -p p6one-qa \
  -f deploy/qa/compose.yaml config --quiet
docker compose --env-file /chemin/prive/p6one-qa.env -p p6one-qa \
  -f deploy/qa/compose.yaml up -d --wait --wait-timeout 120
docker compose --env-file /chemin/prive/p6one-qa.env -p p6one-qa \
  -f deploy/qa/compose.yaml ps
```

Contrôler que le service est sain et que 3000 reste interne. Sur l’origine QA, vérifier le certificat, le refus d’un visiteur extérieur et une authentification MFA avec tenant. Confirmer la qualité et la sauvegarde de la configuration de récupération MFA avant de l’activer. Laisser l’approbation GED désactivée tant que la fonction SQL n’est pas autorisée et qualifiée sur ce backend.

### Entrée HTTPS privée sans changement de DNS public

1. Au pare-feu fournisseur, limiter le port 22 à l’adresse d’administration autorisée. Conserver les ports 80, 443, 3000, 8000, 6001 et 6002 fermés au trafic entrant Internet, en IPv4 et en IPv6. Vérifier la portée du pare-feu réseau OVHcloud pour les deux familles IP et les règles de filtrage supplémentaires sur l’hôte. Les ports publiés par Docker peuvent contourner les règles UFW. Tester les refus depuis l’extérieur avant l’initialisation de Coolify. [Pare-feu Docker](https://docs.docker.com/engine/network/packet-filtering-firewalls/) Contrôler aussi l’exposition depuis une connexion extérieure sans tunnel. Consulter la console de secours avant toute modification SSH.
2. Configurer le proxy intégré Traefik pour `https://p6one-qa.test`, port de service 3000, résolution de certificat sur **None**. Installer le certificat signé par l’autorité QA et sa clé sur le VPS via les configurations dynamiques de Traefik. Le SAN couvre `p6one-qa.test`. Garder la clé de l’autorité hors VPS, la clé du serveur en mode 0600. Le poste Founder utilise uniquement la racine QA vérifiée dans le profil de recette et une résolution locale `127.0.0.1 p6one-qa.test`.
3. Utiliser `https://p6one-qa.test:8443` comme origine publique de build et dans les redirections du seul backend Auth QA. Confirmer cette origine exacte avec le port dans la configuration de confiance. Employer une base, un bucket privé, des comptes AAL2 et des variables propres à la QA. Le build destiné au clone contient une autre origine et sert de référence. Construire le binaire cible avec les valeurs publiques du backend QA et l’origine retenue. Injecter les secrets uniquement à l’exécution. Rester sur Stripe Test et utiliser des données synthétiques.
4. Depuis le poste Founder, ouvrir le tunnel après vérification de l’empreinte de la clé hôte fournie par la console.

~~~bash
ssh -4 -N -o ExitOnForwardFailure=yes -o StrictHostKeyChecking=yes -o HostKeyAlias=vps-64ce8497.vps.ovh.net \
  -o "UserKnownHostsFile=$HOME/.ssh/known_hosts_p6one_ovh_qa" -o IdentitiesOnly=yes -i "$HOME/.ssh/p6one_ovh_qa_ed25519" \
  -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -o ConnectTimeout=10 -L 127.0.0.1:8443:127.0.0.1:8443 ubuntu@51.83.45.92

# Exécuter dans un second terminal. La CA est publique et son empreinte a été vérifiée.
curl --silent --show-error --fail --max-time 15 --cacert qa-ca.pem \
  --resolve p6one-qa.test:8443:127.0.0.1 \
  -o /dev/null -D - https://p6one-qa.test:8443/login
curl --silent --show-error --max-time 15 --cacert qa-ca.pem \
  --resolve p6one-qa.test:8443:127.0.0.1 \
  -o /dev/null -w '%{http_code}\n' https://p6one-qa.test:8443/api/ui-context
~~~

Attendre 200 avec `X-Robots-Tag: noindex, nofollow` sur le login et 401 sur le contexte anonyme. Depuis la connexion extérieure, confirmer la fermeture de l’entrée. Ouvrir ensuite une session AAL2, vérifier l’isolement intertenant avec un second compte QA, puis rejouer les séquences de sauvegarde et de rollback. En cas d’échec, garder les règles réseau privées et diagnostiquer la cause avant d’ouvrir la recette aux comptes invités. [Certificats privés Traefik](https://coolify.io/docs/core/networking/proxy/traefik/custom-ssl-certs) · [Réseaux Coolify](https://coolify.io/docs/core/networking-in-coolify)

### 4. Journaux, sauvegardes et retour arrière

Surveiller le statut du conteneur, les erreurs 5xx, la latence des parcours, le CPU, la mémoire et l’espace libre. La rotation des journaux locaux est configurée par Compose. Éviter de copier le contenu des requêtes, les cookies ou les clés dans les reçus.

Avant chaque changement, conserver l’ancienne référence d’image, les réglages QA, un export chiffré de la configuration Coolify et une sauvegarde séparée des données et fichiers privés QA. Vérifier le SHA‑256 et restaurer dans un environnement isolé. Pour revenir en arrière, choisir l’image précédente dans Coolify ou remettre sa référence dans le fichier privé, puis relancer la commande Compose. Vérifier santé, entrée privée et login MFA après le retour. Une restauration des données se prépare et se valide à part. Elle ne consiste pas simplement à relancer l’ancienne image.

Pour Coolify, activer la sauvegarde quotidienne de son instance. Conserver hors VPS le fichier `.dmp`, son SHA‑256 et la version Coolify. Protéger séparément dans le coffre de récupération la valeur `APP_KEY` et l’archive chiffrée des clés SSH de Coolify. La répétition de restauration doit utiliser une instance isolée avec le réseau sortant filtré, afin que les connexions et tâches restaurées ne ciblent aucun service actif. Une fois le tableau de bord et les secrets restaurés vérifiés, restaurer séparément les données et fichiers QA sur leurs cibles isolées. [Sauvegarder Coolify](https://coolify.io/docs/core/backup-and-recovery/instance-backup) · [Restaurer Coolify](https://coolify.io/docs/core/backup-and-recovery/instance-restore)

### Session de livraison SSH sur Windows

Le [lanceur QA SSH](../../deploy/qa/p6one-qa-ssh.sh) réutilise la clé protégée P6ONE et la clé hôte épinglée. Depuis PowerShell, lancer la commande, saisir une fois la passphrase masquée et laisser la fenêtre ouverte pendant la livraison.

~~~powershell
& 'C:\Program Files\Git\bin\bash.exe' 'C:/projets/onepilot/deploy/qa/p6one-qa-ssh.sh' session
~~~

Les commandes Codex séparées utilisent le même socket local pendant 60 minutes. Le contrôle status vérifie une signature avec la clé attendue. Le contrôle probe ouvre une nouvelle connexion. Le mode tunnel limite la liaison à 127.0.0.1:8443 aux deux extrémités. Après une interruption réseau, relancer seulement probe et tunnel tant que status réussit. Fermer la session avec Ctrl+C après la livraison pour arrêter l’agent et libérer son socket. Le transfert d’agent est désactivé.

Avant la bascule, conserver l’image active sous une référence de rollback. Après la bascule, vérifier le login TLS, le refus du contexte anonyme et un asset du build exact. En cas d’échec critique, redémarrer seulement le service applicatif avec la référence précédente. Conserver les sessions Chrome métier dans des profils locaux distincts et les preuves API AAL2 quand la session navigateur correspondante manque.

### Transfert contrôlé après GO

Avec les valeurs réelles de QA, attribuer à l’image une référence unique liée au reçu. Éviter les tags flottants. Si aucun registre privé n’est autorisé, transférer l’archive OCI/Docker par SSH dans un emplacement privé, puis vérifier son empreinte avant de la charger. Exemple à adapter avec la référence exacte et le nom du fichier du lot.

~~~bash
# Poste de build Linux, après contrôle de la référence locale.
docker image inspect "$QA_IMAGE_REF" --format '{{.Id}}'
docker image save --output p6one-qa-build.tar "$QA_IMAGE_REF"
sha256sum p6one-qa-build.tar > p6one-qa-build.tar.sha256

# VPS autorisé, après transfert des deux fichiers en mode privé.
sha256sum --check p6one-qa-build.tar.sha256
docker image load --input p6one-qa-build.tar
docker image inspect "$QA_IMAGE_REF" --format '{{.Id}}'
~~~

Comparer l’identifiant chargé au reçu avant le premier démarrage. Garder les références approuvées précédente et courante disponibles au rollback. Une image du clone ne doit pas être utilisée pour une recette connectée à un autre backend.

## Qualification de l’image avant transfert

Exécuter `node deploy/qa/verify-image.mjs IMAGE_LOCALE` après le build. Le contrôle démarre l’image autonome dans un conteneur sans réseau externe ni port publié. Le reçu JSON associe l’identifiant d’image, le BUILD_ID, le login, le refus anonyme du contexte et les assets JavaScript/CSS réellement servis. L’exécution retirera uniquement le conteneur de contrôle éphémère.

Le workflow [P6ONE QA image verification](../../.github/workflows/p6one-qa-image.yml) peut être lancé manuellement et vérifie aussi les changements applicatifs, Docker ou QA poussés sur `codex/v18-reconciliation`. Il construit Linux amd64 avec des valeurs publiques de test sous `.invalid`, contrôle le contrat Compose et lance la recette isolée du conteneur. Le workflow n’accède à aucun backend et ne publie aucune image.

Pour la QA connectée, construire depuis le commit qualifié avec les valeurs publiques QA validées. Reprendre l’identifiant d’image du reçu de construction et l’identifiant de l’image de rollback déjà conservée sur QA. Préparer l’archive dans un nouveau dossier dont le parent est privé. Le préparateur utilise la référence locale de suivi de la branche canonique, reprise après la synchronisation Git du lot.

~~~powershell
node deploy/qa/prepare-release.mjs $Commit $Image $ImageId $RollbackImageId $NouveauDossierPrive
~~~

Le préparateur vérifie le contrat Compose, la santé et les assets du build, puis écrit l’archive, son SHA‑256 et le reçu JSON. L’archive contient l’image exacte par identifiant. Après son chargement contrôlé sur le VPS, vérifier cet identifiant et lui redonner la référence `image` consignée dans le reçu avant de modifier le service QA. L’identifiant `rollbackImageId` doit toujours être présent sur le VPS avant la bascule. Vérifier ensuite HTTPS, le build exact et la recette authentifiée par le circuit existant.

La livraison connectée utilise toujours le lanceur SSH local avec la clé protégée et l’empreinte hôte épinglée. Le runner GitHub ne dispose ni du socket SSH local ni d’une entrée vers le service HTTPS privé. Une bascule autonome demanderait une identité d’exécution dédiée et autorisée, ainsi qu’un accès réseau borné à QA.


## Mise en service de demo.p6one.com

Le projet P6ONE contient désormais un environnement Coolify vide nommé `demo-public`, distinct de `qa`. GitHub App P6ONE DEMO installée sur MB94320/onepilot, avec lecture du code et des métadonnées uniquement. Webhook et autorisation OAuth utilisateur désactivés. Identifiants préremplis dans Coolify. Clé et test de connexion en attente. Utiliser le runner privé prévu pour la promotion après CI.

Les quatre DNS autoritaires sont `ns1017.ui-dns.biz`, `ns1042.ui-dns.de`, `ns1117.ui-dns.com` et `ns1059.ui-dns.org`. Le 3 décembre, DEMO et APP renvoyaient encore les mêmes A et AAAA que le site IONOS. Préserver les valeurs avant toute modification. Changer les enregistrements `demo` uniquement. Pointer l’A vers l’IPv4 OVH validée et remplacer l’AAAA par une IPv6 OVH vérifiée sur l’ingress public, ou retirer uniquement l’AAAA de DEMO tant que cette IPv6 est indisponible. Conserver `p6one.com`, `app.p6one.com` et les enregistrements de messagerie. [Gestion A et AAAA IONOS](https://www.ionos.com/help/domains/configuring-your-ip-address/changing-a-domains-ipv4/ipv6-address-a/aaaa-record/)

1. Dans Coolify, associer la GitHub App au seul dépôt `MB94320/onepilot` et sélectionner `codex/v18-reconciliation`. L’application Git Compose DEMO utilise la racine du dépôt et `/compose.coolify.yaml`. Le service `app` doit avoir le domaine `https://demo.p6one.com:3000`, avec HTTPS forcé et le certificat géré par le proxy. Désactiver les déclenchements directs sur push et les previews PR. L’ancienne ressource de preview reste liée à la boucle locale pendant la transition. [Application Git Compose](https://coolify.io/docs/docs/applications/builds/docker-compose)
2. Configurer `P6ONE_PUBLIC_RELEASE=demo`, `P6ONE_PUBLIC_ORIGIN=https://demo.p6one.com`, `NEXT_PUBLIC_SUPABASE_URL=https://rstazhtzkfftspusooqc.supabase.co`, la clé **publishable** DEMO, le bucket privé déjà validé et `P6ONE_DEMO_RECOVERY_GATE=backend-guard-v1`. Activer **Include source commit in build**. Aucun port de l’application n’est publié directement. Le proxy doit exposer le seul ingress applicatif public sur 80/443 avec redirection TLS. Garder la console et l’API Coolify, SSH et PostgreSQL dans leurs périmètres actuels. Vérifier les règles IPv4 et IPv6 avant bascule.
3. Dans Supabase DEMO, ajouter `https://demo.p6one.com/auth/callback?intent=recovery` aux redirections existantes. Vérifier les autres callbacks réellement utilisés avant d’ajouter des chemins. Conserver le callback privé pendant la transition. Une fois la recette positive, basculer le Site URL par défaut vers `https://demo.p6one.com`. Aucun wildcard sur les origines. [Redirections Supabase](https://supabase.com/docs/guides/auth/redirect-urls)
4. Effectuer une première livraison contrôlée en épinglant le commit validé. Vérifier l’empreinte DNS, HTTPS, `X-Robots-Tag`, `X-P6ONE-Release`, le login, le refus anonyme et les assets. Tester MFA, sessions, exports et Storage avec les acteurs synthétiques habituels. Le harnais Founder accepte `P6ONE_QA_BROWSER_ORIGIN=https://demo.p6one.com` et se passe alors des options de résolution privée.
5. En cas d’échec, conserver la preview privée et utiliser dans Coolify le commit/rollout précédent de la ressource concernée. Restaurer les valeurs DNS et Auth DEMO consignées si la bascule est annulée. Le retour applicatif conserve la base DEMO et ses données.

### Ingress DEMO avec le proxy Coolify en mode Custom

Le [manifeste monofichier](../../deploy/qa/caddy-demo.compose.yaml) s’utilise dans une ressource **Docker Compose Empty** de l’environnement DEMO, sur le même VPS que l’application. Conserver Coolify en mode **Custom** et laisser le domaine du composant Caddy vide dans Coolify. Caddy fixe lui-même le seul hôte `demo.p6one.com`, publie TCP 80/443, renouvelle ses certificats via Let’s Encrypt HTTP‑01 et les conserve dans son volume `/data`. La console Coolify reste accessible par le canal privé en place. [Proxy externe et réseaux](https://coolify.io/docs/core/networking/proxy/custom/overview) · [HTTPS automatique Caddy](https://caddyserver.com/docs/automatic-https)

Avant d’enregistrer la ressource, relever le réseau de **l’application Git DEMO**, dans **Configuration → General → Edit Compose File → Deployable Compose**. Identifier le réseau auquel `services.app` est attaché et la valeur effective `name` correspondante. S’il faut lever un doute sur le nom ou l’alias, copier le nom du conteneur `app` en cours et utiliser l’onglet **Terminal** de Coolify en sélectionnant **le serveur**, avec ces inspections Docker en lecture seule. [Compose source et déployable](https://coolify.io/docs/services/configuration/docker-compose) · [Terminal Coolify](https://coolify.io/docs/core/infrastructure/servers/web-terminal)

~~~bash
docker inspect --format '{{range $name,$endpoint := .NetworkSettings.Networks}}{{printf "%s\t%v\n" $name $endpoint.Aliases}}{{end}}' NOM_CONTENEUR_APP
docker network inspect --format 'name={{.Name}} internal={{.Internal}} driver={{.Driver}}' NOM_RESEAU_DEMO
~~~

Renseigner `P6ONE_DEMO_APP_NETWORK` avec le nom exact du seul bridge privé de la ressource où l’alias `app` est présent. La clé `network_mode` applique ce nom de réseau Docker et empêche le parseur Coolify d’ajouter le réseau du nouveau Service. Ne pas renseigner `host`, `bridge`, `coolify` ou un réseau APP. La résolution Docker conserve cet alias et le réseau de la ressource lors du remplacement du conteneur sous le même UUID. Après un premier redéploiement, vérifier à nouveau l’alias et le login. Si la ressource Coolify entière est remplacée ou déplacée, relever et mettre à jour le réseau avant la bascule. Le réseau doit permettre la sortie HTTPS vers l’ACME. Ne pas attacher Caddy au réseau global `coolify`.

Après saisie du Compose, vérifier sa vue **Deployable Compose** avant de démarrer. Elle doit conserver un seul service Caddy, un `network_mode` correspondant au seul bridge externe de l’application DEMO, uniquement TCP 80/443 et un seul stockage persistant `/data`. Ne pas démarrer un rendu auquel Coolify aurait ajouté un réseau ou une publication de ports. Le même manifeste peut alors être exécuté par Docker Compose autonome, après validation dans le circuit autorisé. Déployer d’abord avec `P6ONE_DEMO_ACME_ENABLED=0` et vérifier que le conteneur est sain via son GET silencieux vers `app:3000/login`, puis vérifier TCP 80/443. Le contrôle initial ne demande aucun certificat public. Après confirmation des A/AAAA autoritaires et de l’accessibilité HTTP, définir `P6ONE_DEMO_ACME_ENABLED=1` et redéployer le proxy pour activer HTTP‑01. La procédure de retour consiste à arrêter seulement ce service ingress et conserver `/data`, l’application et la preview privée. Le certificat public et le parcours authentifié restent à vérifier après activation.

### Promotion GitHub Actions sans clé personnelle

La GitHub App donne à Coolify la lecture du seul dépôt sélectionné. Une fois la qualification terminée, GitHub Actions épingle le SHA contrôlé via l’API privée, suit le déploiement et compare le SHA au domaine réellement servi. Le dashboard et l’API restent privés. [Workflow après CI](https://coolify.io/docs/applications/sources/github/actions) · [API privée Coolify](https://coolify.io/docs/api/overview)

1. Sur le VPS exclusivement DEMO, créer un compte de service Linux sans `sudo`, accès au groupe Docker ni accès à la clé Founder. Dans **MB94320/onepilot → Settings → Actions → Runners**, enregistrer un runner **Linux x64** uniquement pour ce dépôt privé, avec le label `p6one-demo`. Utiliser le paquet et le jeton d’enregistrement à usage limité générés par GitHub et exécuter la configuration sous le compte de service. Installer le service runner sous ce compte. Le workflow fournit Node 24 via `actions/setup-node` épinglée, avec le cache de paquets désactivé. Vérifier l’accès à `http://127.0.0.1:8000` dans son espace réseau. Le runner initie ses connexions vers GitHub. Aucun port entrant supplémentaire pour le runner. [Runner GitHub de dépôt](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/add-runners)
2. Dans l’environnement GitHub `p6one-demo`, limiter les déploiements à la branche canonique protégée. Définir `P6ONE_COOLIFY_DEMO_UUID` et `P6ONE_COOLIFY_DEMO_API=http://127.0.0.1:8000`. Créer deux jetons Coolify expirants dans l’autorité limitée à la seule application DEMO. `P6ONE_COOLIFY_DEMO_READ_TOKEN` porte uniquement `read` pour le contrôle. `P6ONE_COOLIFY_DEMO_DEPLOY_TOKEN` porte `read` et `deploy` pour la promotion. Le workflow de promotion utilise le `GITHUB_TOKEN` du dépôt avec `contents: read` pour attester le SHA et les règles de branche. Limiter l’API Coolify au réseau privé nécessaire. [Permissions Coolify](https://coolify.io/docs/api/permissions)
3. Laisser `P6ONE_DEMO_CD_ENABLED` désactivé. Après la première livraison manuelle de DEMO, définir la variable de dépôt `P6ONE_DEMO_CHECK_ONLY=1`. Le prochain push admissible sur la branche canonique lance le contrôle. Si le workflow est également disponible sur la branche par défaut, le lancement manuel **Check private runner and served DEMO without deploying** convient aussi. Le résultat `DEMO_RUNNER_PREFLIGHT_PASS` vérifie la lecture Coolify, l’origine HTTPS, les assets, le refus anonyme et l’égalité entre le commit configuré et le commit effectivement servi. Le contrôle utilise uniquement GET et fonctionne même si le déploiement automatique reste désactivé.
4. Garder `P6ONE_DEMO_CD_ENABLED` désactivé jusqu’à qualification des protections de la branche `codex/p6one-demo-release` sur ce dépôt privé, de l’identité de promotion et du rollback. Coolify doit suivre cette branche sur `HEAD`, avec redéploiement sur push désactivé. Les règles appliquées doivent restreindre les mises à jour et interdire la suppression et les changements non fast-forward. Vérifier depuis GitHub la liste des acteurs autorisés à contourner les règles et réserver l’écriture à l’opérateur de livraison. Avant le workflow, cet opérateur avance la branche en fast-forward sur le SHA qualifié et garde cette référence fixe jusqu’au résultat terminal de la promotion. La concurrence du workflow sérialise ses propres exécutions. [Règles de branche GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

5. Après ces preuves, désactiver `P6ONE_DEMO_CHECK_ONLY` avant d’activer `P6ONE_DEMO_CD_ENABLED=1`. Le script atteste la référence, la descendance du build servi et l’image locale du rollback avant de soumettre. Il vérifie ensuite le SHA déclaré par Coolify et le SHA servi sur HTTPS. Le rollback Coolify réutilise le SHA précédent sans reculer la branche Git. Démontrer deux promotions successives et le rollback avant de déclarer l’autonomie acquise. En cas d’écart, examiner le dernier déploiement et restaurer le point actif avant de relancer. [Retour arrière Coolify](https://coolify.io/docs/applications/deployments/rollbacks)

#### Renouvellement des jetons DEMO

Les deux promotions API et le retour arrière sont qualifiés. Le premier run 47300325377 a servi ec7c573. Le retour arrière qrxuwkrzclhg8vbddfcsp6ml a rétabli 0a7f3ee. Le run 47301834833 (job 144935892329), lancé automatiquement au push, a promu 990ac1dfb5727163aaa336ff6a85c106219da014 via Coolify (isdi658blnlt2mcnaityafge). HTTPS 200, SHA servi exact et port amont 3000. La promotion du SHA qualifié exige toujours l’avance Git de la branche protégée par un opérateur autorisé. Les deux variables ont été vérifiées à 0 pour P6ONE_DEMO_CHECK_ONLY et à 1 pour P6ONE_DEMO_CD_ENABLED.

Coolify affiche une expiration le 2 janvier 2027 pour le jeton Read et le 3 janvier 2027 pour le jeton Deploy. Renouveler les deux d’ici le 28 décembre 2026 pour éviter une coupure pendant les fêtes. Recréer chaque jeton avec le même périmètre sur la seule application DEMO et les mêmes droits, puis remplacer directement les secrets de l’environnement GitHub p6one-demo. Lancer le contrôle de portée sur les deux nouvelles références avant de révoquer les jetons arrivant à échéance. Consigner les dates dans ce dossier. Le runner, le DNS et les clés SSH ne changent pas pendant la rotation.

#### Installation initiale du runner Linux

Déposer le [script d’installation](../../deploy/qa/install-demo-runner.sh) vérifié sur le VPS exclusivement DEMO. Ouvrir une session SSH interactive avec les contrôles d’identité existants, puis lancer `sudo bash /chemin/vérifié/install-demo-runner.sh --install NOM_HOTE_OVH_DEMO`. La valeur cible doit correspondre au nom court du serveur confirmé avant l’installation. Dans GitHub, ouvrir **MB94320/onepilot → Settings → Actions → Runners → New self-hosted runner → Linux x64**. Récupérer le jeton d’inscription de ce dépôt et le saisir au prompt masqué du terminal. Ce jeton sert uniquement à l’inscription. Le secret Coolify de déploiement se configure séparément dans l’environnement GitHub `p6one-demo`. [Installation du runner GitHub](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/add-runners)

Le provisionneur vérifie et installe l’archive officielle Linux x64 v2.338.2 et active `p6one-demo-runner.service` sous un compte dédié sans shell de connexion, sans sudo et sans groupe Docker. Pour une installation déjà reconnue, il vérifie l’identité systemd et l’état du service sans réinscrire le runner. Une installation étrangère ou une inscription partielle est conservée pour vérification avant toute reprise. Le statut de sortie de sudo -l ne suffit pas lorsqu’une session root consulte les droits d’un autre compte. Le provisionneur vérifie le refus explicite de sudo et reprend un arrêt entre la création du compte dédié et l’extraction. Une permission effective ou un diagnostic indéterminé arrête la reprise. Le compte n’a besoin d’aucune clé SSH personnelle pour les livraisons. Attendre **Online** côté GitHub, vérifier le label `p6one-demo`, puis exécuter le contrôle du runner en lecture seule. [Archive et SHA-256 GitHub](https://github.com/actions/runner/releases/tag/v2.338.2) · [Service systemd GitHub](https://docs.github.com/en/actions/how-tos/manage-runners/self-hosted-runners/configure-the-application)

### APP commercial, configuration préparée

La même image source s’utilise avec `P6ONE_PUBLIC_RELEASE=app` et `P6ONE_PUBLIC_ORIGIN=https://app.p6one.com`. Le build refuse une URL DEMO et exige un autre projet Supabase. Dans une ressource Coolify APP distincte, préparer séparément Auth/Storage, configuration Stripe/Resend et sauvegardes. Laisser le domaine et le routage courants en place, le pipeline APP inactif et les paiements désactivés jusqu’au GO commercial final. Le job DEMO est limité à son UUID et ne doit recevoir aucune configuration APP.

## Supabase, décision différée

Conserver la DEMO identifiée par rstazhtzkfftspusooqc. Le compte, le nombre de projets actifs et la consommation réelle doivent être relevés dans la console autorisée avant toute décision de plan. Le tarif public Pro commence à 25 USD/mois, avec 10 USD de crédits de calcul, et indique des projets supplémentaires à partir de 10 USD/mois. Pro inclut 7 jours de sauvegardes quotidiennes. Les transferts, la taille disque, le stockage et l’usage Auth influencent le total. Prévoir QA séparée de DEMO et PROD, une copie des fichiers privés et un test de restauration. [Tarifs Supabase](https://supabase.com/pricing) · [Calcul Supabase](https://supabase.com/docs/guides/platform/manage-your-usage/compute)
