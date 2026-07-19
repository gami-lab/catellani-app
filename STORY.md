# Catellani App — Development Story

> **Status**: 🟡 In Progress  
> **Creator**: Ulrich Fischer  
> **Started**: 2026-04-18  
> **Last Updated**: 2026-07-19  

---

## Genesis Block

### The Friction

Le flux chauffeur était partiellement local, avec peu de traçabilité transverse entre l'outil Catellani et l'outil opérationnel WEDO.  
Résultat: risque de divergence terrain/back-office et difficulté à auditer le parcours mission -> stops -> exécution.

### The Conviction

Le besoin principal est de garder l'UX chauffeur simple (voix + validation) tout en garantissant une traçabilité robuste côté opérations.  
Le bon compromis est un modèle backend-first: Catellani reste source des événements, WEDO devient le miroir opérationnel fiable.

### Initial Vision

Objectif validé pendant la session:

- 1 mission Catellani = 1 task WEDO
- stops Catellani = sous-tâches WEDO
- sync unidirectionnelle app -> WEDO en v1
- journalisation des syncs via outbox avec retries/idempotence

### Target Human

- **Chauffeur**: enregistre/valide rapidement des mises à jour de mission sans complexifier son flow.
- **Dispatcher / opérations**: suit l'avancement dans WEDO avec mapping clair vers les entités Catellani.

### Tools Arsenal

| Tool | Role |
|------|------|
| Cursor | Implémentation code + refactoring + docs |
| Supabase | Schéma SQL, RPC, Edge Function worker |
| WEDO API | Cible de synchronisation task/subtasks |

---

## Feature Chronicle

### 2026-07-19 — Persistance fiable des transcriptions vers Supabase (back-office) 🔷

**Intent**: Diagnostiquer pourquoi les transcriptions ASR affichées n'étaient jamais conservées ni visibles côté back-office (`catellani-backoffice-poc`, qui lit la même base Supabase), et fiabiliser le pipeline. Décisions produit: Supabase = base de vérité, WEDO hors périmètre v1.

**Tool**: Claude Code (exploration + implémentation)

**Outcome**:
- Diagnostic: (A) le transcript ne vivait qu'en mémoire tant que le chauffeur n'avait pas tapé « Valider »; (B) les écritures Supabase étaient fire-and-forget avec erreurs avalées (`console.error`) pendant que localStorage réussissait → l'UI simulait un succès; (C) une config placeholder désactivait silencieusement tout le sync.
- Migration `003_mission_event_lifecycle.sql`: exploitation de la colonne `lifecycle_status` existante — upsert en `pending` dès l'arrêt d'enregistrement, `confirmed` à la validation, `dismissed` si ignoré; `load_state` renvoie aussi les pending.
- Outbox client (`createSyncQueue.js`) persisté en localStorage avec retry (démarrage, retour réseau, 30 s) + indicateurs UI de sync.
- Appels WEDO neutralisés derrière `wedoSyncEnabled` (défaut: false).

**Surprise**:
- Le projet Supabase (`qlcaqbtczejfyeejclgh`) n'appartient pas à l'organisation Memoways — vérification serveur impossible depuis la session (réseau + droits), la migration 003 doit être appliquée via le dashboard gami-lab.

**Friction**:
- Réseau de l'environnement Claude Code bloquant `*.supabase.co` → vérification E2E différée.

**Resolution**:
- Pipeline complet côté code + migration prête; vérification E2E listée en Open Windows.

**Time**: ~1 h 30

---

### 2026-04-27 — Plan d'intégration WEDO complet 🔷

**Intent**: Transformer une demande fonctionnelle en plan technique exécutable, traçable et aligné sur l'architecture existante.

**Tool**: Cursor + exploration codebase + docs WEDO

**Outcome**:
- Cartographie du flux existant mission/stop/event.
- Rédaction d'un plan détaillé dans `docs/wedo-mission-stop-integration-plan.md`.
- Définition de la stratégie outbox + worker + idempotence.
- Choix validé avec utilisateur: mission=task, stop=subtask, sync app->WEDO.

**Surprise**:
- Le Swagger WEDO était peu exploitable directement depuis la page doc; besoin de rendre la couche worker configurable par variables d'environnement (endpoints/auth header/scheme).

**Friction**:
- Nécessité de concilier vitesse d'implémentation et robustesse de sync.

**Resolution**:
- Pattern minimal mais fiable: outbox SQL + RPC claim + worker Edge Function.

**Time**: ~45 min

---

### 2026-04-27 — Extension SQL et RPC WEDO 🔷

**Intent**: Ajouter la traçabilité WEDO et les primitives backend de synchronisation.

**Tool**: SQL Supabase

**Outcome**:
- Ajout champs WEDO dans `missions`, `mission_steps`, `mission_events`.
- Création table `wedo_sync_jobs`.
- Ajout RPC:
  - `catellani_app_enqueue_wedo_mission_sync`
  - `catellani_app_enqueue_wedo_step_completion`
  - `catellani_app_mark_wedo_job_result`
  - `catellani_app_claim_wedo_jobs`

**Friction**:
- Première version nommée en logique checklist.

**Resolution**:
- Renommage systématique vers subtask (`wedo_subtask_id`) après clarification produit.

**Time**: ~50 min

---

### 2026-04-27 — Branchement frontend sync WEDO 🔷

**Intent**: Déclencher automatiquement l'outbox WEDO depuis les actions déjà confirmées côté app.

**Tool**: JS frontend (`missionEventQueue`, `createSupabaseSync`)

**Outcome**:
- Enqueue mission sync à la confirmation d'événement.
- Enqueue step completion à la complétion de stop.
- Normalisation des champs WEDO dans l'hydratation front.

**Time**: ~25 min

---

### 2026-04-27 — Worker Edge Function WEDO local/serveur 🔷

**Intent**: Exécuter réellement les appels WEDO depuis le backend, jamais depuis le front.

**Tool**: Supabase Edge Function (`supabase/functions/wedo-sync-worker`)

**Outcome**:
- Worker qui claim les jobs, traite `upsert_mission` + `complete_step`.
- Création/MAJ task mission et sous-tâches stops.
- Marquage `done/failed` + propagation de `wedo_task_id` / `wedo_subtask_id`.
- Variables d'env prévues pour adapter auth/endpoint WEDO sans recoder.

**Friction**:
- `supabase functions serve` impossible sans Docker Desktop actif.

**Resolution**:
- Front local validé; procédure de test local documentée en attendant Docker.

**Time**: ~40 min

---

## Pivots & Breakages

### 2026-04-27 — Pivot Checklist -> Subtasks

**What broke / What changed**:
Le premier mapping implémenté mentionnait checklist items; le besoin réel était sous-tâches WEDO.

**Why**:
Clarification produit intervenue après première implémentation.

**What you learned**:
- Forcer la validation explicite du modèle métier WEDO avant finaliser les noms de colonnes.
- Garder un design facilement renommable (ETC) évite une refonte coûteuse.

**Emotional state**:
Pivot rapide et propre, sans dette résiduelle notable.

---

## Pulse Checks

*Subjective snapshots. AI should prompt these every 3-5 features or at major moments.*

### [YYYY-MM-DD] — Pulse Check #1

**Energy level** (1-10): [X]/10

**Current doubt**: 
[What's your biggest uncertainty right now?]

**Current satisfaction**: 
[What's working well? What are you proud of?]

**If you stopped now, what would you regret?**: 
[What feels incomplete or unfinished?]

**One word for how this feels**: 
[Single word that captures your emotional state]

---

## Insights Vault

- **2026-04-27**: Un pattern outbox + worker est la meilleure base pour synchroniser un SaaS externe sans exposer de secret côté client.
- **2026-04-27**: Les champs de mapping externe (`wedo_task_id`, `wedo_subtask_id`) doivent être pensés comme une couche d'observabilité, pas seulement comme des clés techniques.
- **2026-04-27**: Ne jamais intégrer un token API dans le code; secrets uniquement côté serveur.

---

## Artifact Links

*Screenshots, recordings, deployed URLs, social posts — external evidence of the journey.*

| Date | Type | Link/Location | Note |
|------|------|---------------|------|
| [YYYY-MM-DD] | [Screenshot/Video/URL/Code] | [Link or file path] | [Brief description] |

---

## Narrative Seeds

*Raw material for the final story. Quotes, moments, metaphors that emerged during the build.*

- "[A quote or phrase that captures a moment]"
- "[A metaphor that emerged]"
- "[A surprising realization in your own words]"

---

## Story Synthesis Prompt

*When ready to generate the narrative, use this prompt with the entire STORY.md as context:*

```
You are helping me write the genesis story of [Project Name]. 

Using the documented journey in this file, craft a compelling narrative following this structure:
1. Open with the Friction (make readers feel the problem viscerally)
2. Establish the Conviction (why this solution, why now, why you)
3. Show the messy Process (failures, pivots, unexpected challenges)
4. Highlight key Progression moments (breakthroughs, things clicking into place)
5. Weave in Human moments (frustration → insight cycles, emotional journey)
6. Close with Durable Insights (what you learned that applies beyond this project)

Tone: Honest, specific, humble but confident. 
Length: [Choose: Tweet thread (280 chars x 5-10) / Blog post (800-1200 words) / Case study (2000-2500 words)]
```

---

## Open Windows 🪟

| Date | Description | Impact | Plan de fix |
|------|-------------|--------|-------------|
| 2026-04-27 | Worker local non testable tant que Docker Desktop n'est pas démarré (`supabase functions serve` échoue). | Moyen | Démarrer Docker, lancer worker local, exécuter test E2E mission->subtasks WEDO. |
| 2026-04-27 | Endpoint exact WEDO peut varier selon espace/tenant (tasks/subtasks), dépend des variables d'environnement du worker. | Moyen | Valider endpoints réels via Swagger + test API direct, figer les variables `WEDO_*`. |
| 2026-04-27 | Token WEDO partagé en clair dans la conversation (hors repo). | Haut | Régénérer/révoquer immédiatement le token, configurer le nouveau via secret serveur uniquement. |
| 2026-07-19 | Migration `003_mission_event_lifecycle.sql` non encore appliquée sur le projet Supabase `qlcaqbtczejfyeejclgh` (hors org Memoways, inaccessible depuis la session). | Haut | Exécuter 001→003 dans le SQL Editor du dashboard (compte gami-lab), puis test E2E: pending à l'arrêt d'enregistrement → confirmed à la validation → visible back-office. |
| 2026-07-19 | Vérification E2E app↔Supabase impossible depuis l'environnement Claude Code (proxy bloque `*.supabase.co`). | Moyen | Autoriser le domaine dans la politique réseau de l'environnement ou tester depuis un navigateur avec la config committée. |

---

## Contrats de session (DBC)

*Chaque session commence et se termine par un contrat — Design by Contract, Chapitre 4.*

### Dernière session

**Préconditions vérifiées au départ :**
- [x] Build passait au démarrage (`npm run build`)
- [ ] Aucune branche ouverte non terminée
- [x] STORY.md lu et contexte compris
- [x] Open Windows revues

**Postconditions au départ :**
- [x] Build passe (`npm run build`)
- [ ] Tout commité et pushé
- [x] STORY.md mis à jour
- [x] Open Windows mis à jour

---

## AI Instructions

*These instructions are for the AI assistant helping build this project:*

```
STORY.md MAINTENANCE PROTOCOL — Pragmatic Edition

1. AFTER EACH FEATURE (Finish What You Start):
   - Add entry to "Feature Chronicle" immediately
   - 🔷 Major = new capability, significant UI change, integration, architecture shift
   - 🔹 Minor = bug fix, tweak, small improvement, logging enhancement
   - Verify feature is truly complete before marking done — no half-open features

2. ON ERRORS/PIVOTS (Crash Early):
   - Add entry to "Pivots & Breakages" immediately when discovered
   - Capture technical details AND emotional context
   - Document what was learned
   - If a broken window is found but NOT fixed this session → add to "Open Windows"

3. ON BROKEN WINDOWS (Tip 5):
   - Any known bug, tech debt, or undocumented TODO → "Open Windows" table
   - Never leave a broken window undocumented
   - At session start, review Open Windows and decide: fix now or document why not

4. EVERY 3-5 FEATURES:
   - Trigger Pulse Check: Ask creator ONE question from:
     * "How's your energy right now, 1-10?"
     * "What's your biggest doubt at this moment?"
     * "What's giving you satisfaction in this build?"
     * "If you had to stop now, what would you regret not finishing?"
     * "One word for how this project feels today?"
   - Record answer in "Pulse Checks" section
   - Update "Last Updated" date

5. ON INSIGHTS:
   - When creator expresses a learning, add to "Insights Vault" with date

6. ON ARTIFACTS:
   - When screenshots/links are shared, add to "Artifact Links"

7. AT SESSION START (DBC — préconditions):
   - Review "Contrats de session" — update checklist
   - Review "Open Windows" from last session
   - Confirm what was the last committed state (git log --oneline -5)

8. AT SESSION END (DBC — postconditions):
   - Update "Contrats de session" postconditions checklist
   - Update Open Windows table
   - Verify build passes before closing

9. ALWAYS:
   - Update "Last Updated" date at top of file after changes
   - Preserve exact technical details in Feature Chronicle
   - Don't sanitize failures or confusion—that's the learning gold
   - Include Time estimate for each feature for future planning

10. FORMAT:
   - Use ISO date format [YYYY-MM-DD] consistently
   - Include 🔷 (major) and 🔹 (minor) emojis for feature categorization
   - Maintain markdown structure for readability
   - Keep prose concise but specific—avoid fluff
```
