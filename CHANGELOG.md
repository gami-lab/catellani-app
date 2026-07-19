# Changelog

Toutes les modifications notables de ce projet sont documentées ici.

Format basé sur [Keep a Changelog](https://keepachangelog.com/fr/1.0.0/).

## [Non publié]

### Ajouté (2026-07-19 — persistance des transcriptions)
- Migration `supabase/sql/003_mission_event_lifecycle.sql`: `catellani_app_upsert_event` accepte `lifecycleStatus` (`pending`/`confirmed`/`dismissed`, sans rétrogradation d'un événement confirmé) et `catellani_app_load_state` renvoie aussi les `pendingMissionEvents`.
- Persistance immédiate: chaque transcription est envoyée à Supabase en `pending` dès l'arrêt de l'enregistrement, puis passe à `confirmed` (validation chauffeur) ou `dismissed` (ignoré). Le back-office lit la même base Supabase.
- Outbox client `createSyncQueue.js`: toutes les écritures Supabase (upsert/suppression d'événement) sont persistées en localStorage et rejouées automatiquement (démarrage, retour du réseau, toutes les 30 s) — plus aucune erreur avalée silencieusement.
- Les événements en attente survivent au rechargement (localStorage + réhydratation Supabase fusionnée, les modifications locales non synchronisées priment).
- Indicateurs UI: pastille `Synchronisation en attente (N)` / `Hors ligne : configuration Supabase manquante`, et chips `Sync en attente` / `Sync en échec` sur les cartes d'événements.

### Modifié (2026-07-19)
- WEDO hors périmètre v1: les RPC d'enqueue WEDO ne sont plus appelées (flag `wedoSyncEnabled`, désactivé par défaut, réactivable via `window.GAMILAB_DEBUG_CONFIG.catellaniApp.wedoSyncEnabled`). Schéma, RPC et Edge Function WEDO restent en place, inertes.
- `createSupabaseSync`: `syncConfirmedMissionEvent` renommé `syncMissionEvent` (transporte `lifecycleStatus`).
- Le rejet d'un événement (« Ignorer ») est désormais tracé en base (`dismissed`) au lieu d'être perdu.

### Ajouté
- Plan d'intégration WEDO détaillé dans `docs/wedo-mission-stop-integration-plan.md` (mapping mission->task, stop->subtask, outbox, idempotence, schéma Mermaid).
- Nouvelle table `wedo_sync_jobs` pour orchestrer la synchronisation sortante vers WEDO avec statut, tentatives, erreurs et clé d'idempotence.
- Nouveaux champs de traçabilité WEDO:
  - `missions`: `wedo_task_id`, `wedo_workspace_id`, `wedo_sync_status`, `wedo_last_sync_at`, `wedo_sync_error`
  - `mission_steps`: `wedo_subtask_id`, `wedo_sync_status`, `wedo_last_sync_at`, `wedo_sync_error`
  - `mission_events`: `wedo_event_ref`
- Nouvelles RPC Supabase:
  - `catellani_app_enqueue_wedo_mission_sync`
  - `catellani_app_enqueue_wedo_step_completion`
  - `catellani_app_mark_wedo_job_result`
  - `catellani_app_claim_wedo_jobs`
- Edge Function `supabase/functions/wedo-sync-worker/index.ts` pour consommer `wedo_sync_jobs` et synchroniser mission/task + stops/subtasks vers WEDO.
- Documentation Edge Functions dans `supabase/functions/README.md`.

### Modifié
- Mapping WEDO aligné sur la décision produit: **stops = sous-tâches** (et non checklist).
- Payload de `catellani_app_load_state` enrichi avec les champs WEDO mission/stop/event.
- `createSupabaseSync` enrichi pour normaliser les champs WEDO et déclencher les RPC d'enqueue WEDO.
- `missionEventQueue` enrichi pour enqueuer les sync WEDO après confirmation d'événement et complétion de stop.
- `docs/README.md`, `docs/supabase-schema.md` et `supabase/README.md` mis à jour pour refléter l'architecture de sync WEDO.

### Corrigé
- Alignement de nommage `wedo_checklist_item_id` -> `wedo_subtask_id` dans SQL/RPC/frontend/doc afin d'éviter toute ambiguïté d'intégration.
- Vérification build frontend après modifications (`npm run build`).

---

## [0.1.0] - YYYY-MM-DD

### Ajouté
- Setup initial du projet
- [Fonctionnalité principale]

---

<!-- 
GUIDE RAPIDE:
- "Ajouté" pour les nouvelles fonctionnalités
- "Modifié" pour les changements de fonctionnalités existantes  
- "Déprécié" pour les fonctionnalités qui seront supprimées
- "Supprimé" pour les fonctionnalités supprimées
- "Corrigé" pour les corrections de bugs
- "Sécurité" pour les vulnérabilités corrigées

VERSIONING:
- 0.x.x = prototype/dev
- 1.0.0 = première release stable
- x.Y.x = nouvelle fonctionnalité
- x.x.Z = correction de bug
-->
