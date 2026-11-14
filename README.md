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

Depuis un terminal VS Code ouvert dans ce dépôt, lancez `npm run recipe:founder`.

Attendez la ligne `Ready` puis ouvrez [127.0.0.1:3014](http://127.0.0.1:3014/login). Le lanceur indique le commit servi. Il extrait exclusivement ce commit avec Git et tar, puis lance `next build --webpack` et `next start` sur la boucle locale. Les artefacts restent dans l’instantané temporaire. Le port 3014 n’est ouvert qu’après un build réussi. Pour changer de version, commitez le delta, arrêtez le terminal propriétaire avec **Ctrl+C**, puis relancez la commande.

Le lanceur transmet les variables publiques Supabase de `.env.local` et, si défini, le nom du bucket GED privé. En mode compilé, P6ONE exige l’attestation serveur de récupération MFA de production pour ouvrir les parcours avec session. Le `200` de la page de connexion et les refus attendus sans session vérifient la disponibilité publique. Si l’attestation manque, la recette authentifiée est bloquée. Le mode `--dev` sert au diagnostic de développement et compile à la demande.

### Preview isolée

Le projet Vercel doit être dédié au SaaS et protégé par Vercel Authentication. Le déploiement Preview utilise un commit exact et l’en-tête `X-Robots-Tag: noindex`. Fournissez dans l’environnement Preview la référence du projet de recette approuvé (`P6ONE_PREVIEW_SUPABASE_PROJECT_REF`) et les variables de ce seul projet. Le build exige son URL canonique Supabase et refuse le projet Founder. La cible doit disposer d’une attestation de session/MFA applicable et prouvée. La procédure d’autorisation figure dans le [contrat des données de recette](docs/p6one-v18/DEMO_360_DATASET_MAP.md).

## Analyse Projet dans P6ONE Pulse

Le connecteur est désactivé par défaut. Pour le raccorder sur un poste de recette, configurez une instance Ollama locale avec un modèle déjà installé, le port 11434 en boucle locale et le mode cloud désactivé (`OLLAMA_NO_CLOUD=1` côté Ollama). Définissez ensuite `P6ONE_PULSE_LOCAL_ENABLED=1` et `P6ONE_PULSE_LOCAL_MODEL=<modèle>:<tag>` dans `.env.local`. Pour la recette isolée de l’analyse Projet, arrêtez la recette 3014 depuis son terminal puis lancez :

```powershell
npm run recipe:founder -- --pulse-local
```

Cette option garde le port 3014 et le moteur en boucle locale. Le lanceur standard laisse le moteur désactivé. Utilisez uniquement des faits dont le traitement par le moteur local est autorisé.

Dans **Documents → Automatisations → P6ONE Pulse**, choisissez une intention Projet, saisissez une référence, ouvrez la source puis lancez l’analyse. Le serveur relit les données avec les droits de la session. Le moteur reçoit la question et des faits Projet limités. Les actions proposées restent du texte. En cas de source ou de moteur indisponible, Pulse affiche l’erreur correspondante.
