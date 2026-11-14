# P6ONE SaaS

## Démarrer le serveur Founder depuis VS Code

Dans un terminal PowerShell ouvert dans le dépôt, avec Node.js, les dépendances npm et le fichier `.env.local` Founder déjà en place :

```powershell
Set-Location -LiteralPath 'C:\projets\onepilot'
npm run dev:founder -- --webpack
```

Si la stratégie PowerShell de votre poste bloque le lanceur `npm.ps1`, utilisez la même commande via `npm.cmd`.

Après `Ready`, ouvrez [P6ONE sur localhost:3000](http://localhost:3000/login) dans Chrome. Gardez le terminal ouvert. Pour arrêter le serveur, appuyez sur **Ctrl+C** dans ce terminal. Pour le redémarrer, relancez la même commande après l’arrêt.

## Vérifier le serveur

Exécutez ces contrôles dans un deuxième terminal PowerShell.

```powershell
curl.exe --noproxy localhost --silent --show-error --max-time 30 --output NUL --write-out "HTTP %{http_code}\n" http://localhost:3000/login
Get-NetTCPConnection -State Listen -LocalPort 3000 -ErrorAction SilentlyContinue |
  Select-Object LocalAddress, LocalPort, OwningProcess
```

`/login` doit répondre **HTTP 200**. Les entrées IPv4 et IPv6 peuvent partager le même PID. Si le port est déjà occupé, arrêtez l’instance Founder depuis son terminal avant de relancer. Si vous ne reconnaissez pas le PID, identifiez son propriétaire avant toute action.

Le lanceur réserve le port 3000 et conserve la découverte des routes V18. Les artefacts Founder se trouvent dans `.next-founder-dev/dev` et le cache de compilation Webpack est en mémoire. Les builds ordinaires utilisent `.next`, tandis que les profils QA utilisent leurs propres répertoires. Le premier chargement après un démarrage peut prendre plus d’une minute si plusieurs routes doivent être compilées.

Lancez `npm run typecheck:founder` depuis un autre terminal pour vérifier les sources, les tests et les types du serveur Founder. Cette commande ignore les validateurs d’anciens builds et ne génère aucun fichier dans les sorties Founder.

En cas de HTTP 500 après une modification, relevez l’URL, l’heure et le chemin d’artefact dans le terminal ou dans `.next-founder-dev/dev/logs/next-development.log`. Un arrêt et redémarrage depuis le terminal propriétaire conserve les caches locaux et les sources.

## Recette locale isolée

Si localhost:3000 renvoie HTTP 500 après une recompilation, ouvrez un second terminal dans le dépôt et lancez :

```powershell
npm run recipe:founder
```

Ouvrez [la recette sur 127.0.0.1:3014](http://127.0.0.1:3014/login). Utilisez la connexion normale pour les parcours protégés. Cette adresse utilise le contexte de session reconnu par le navigateur. Depuis la vue plateforme, ouvrez l’organisation voulue. Respectez les autorisations de l’environnement connecté.

Le lanceur extrait les sources et ressources du commit Git courant dans un répertoire temporaire avec Git et tar, disponibles sur Windows. Il utilise les dépendances déjà installées et les trois variables publiques Supabase de `.env.local`. Pour la recette du maître GED, il accepte aussi `P6ONE_DOCUMENT_PRIVATE_BUCKET`, un nom de bucket existant transmis au serveur uniquement. La session authentifiée et les règles Storage de ce bucket restent requises. Next.js écrit les types et les artefacts dans le dossier .next-founder-dev de l’instantané. Le cache Webpack en mémoire et la protection Windows des manifestes s’appliquent à cet instantané. Pour intégrer un changement de source, créez le commit local, arrêtez la recette avec **Ctrl+C**, puis relancez la commande. Le processus VS Code sur 3000 reste indépendant.

Pour servir des pages déjà compilées et éviter la compilation à la demande de la recette, arrêtez l’instance 3014 depuis son terminal et utilisez :

```powershell
npm run recipe:founder -- --compiled
```

Le lanceur exécute `next build --webpack` puis `next start`, sur un seul instantané Git. Attendez la fin du build puis `Ready`. Le port 3014 reste fermé si la compilation échoue. Les sorties `.next` de cet instantané sont distinctes de celles du dépôt et du mode recette à la demande.

Le mode précompilé active les contrôles de production de Next.js et de P6ONE. Avec la configuration locale limitée aux variables publiques, vérifiez la compilation, les pages publiques, les ressources statiques et les redirections sans session. Une session authentifiée peut recevoir HTTP 503 si la politique serveur de récupération MFA de production est indisponible. Pour la recette métier locale avec la session Founder, utilisez `npm run recipe:founder` après avoir arrêté 3014 depuis son terminal.


```powershell
curl.exe --noproxy 127.0.0.1 --silent --show-error --max-time 90 --output NUL --write-out "HTTP %{http_code}\n" http://127.0.0.1:3014/login
```

## Analyse Projet dans P6ONE Pulse

Le connecteur est désactivé par défaut. Pour le raccorder sur un poste de recette, configurez une instance Ollama locale avec un modèle déjà installé, le port 11434 en boucle locale et le mode cloud désactivé (`OLLAMA_NO_CLOUD=1` côté Ollama). Définissez ensuite `P6ONE_PULSE_LOCAL_ENABLED=1` et `P6ONE_PULSE_LOCAL_MODEL=<modèle>:<tag>` dans `.env.local`. Pour la recette isolée de l’analyse Projet, arrêtez la recette 3014 depuis son terminal puis lancez :

```powershell
npm run recipe:founder -- --pulse-local
```

Cette option garde le port 3014 et le moteur en boucle locale. Le lanceur standard laisse le moteur désactivé. Utilisez uniquement des faits dont le traitement par le moteur local est autorisé.

Dans **Documents → Automatisations → P6ONE Pulse**, choisissez une intention Projet, saisissez une référence, ouvrez la source puis lancez l’analyse. Le serveur relit les données avec les droits de la session. Le moteur reçoit la question et des faits Projet limités. Les actions proposées restent du texte. En cas de source ou de moteur indisponible, Pulse affiche l’erreur correspondante.
