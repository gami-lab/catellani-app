# CLAUDE.md — Catellani App (Voice-to-Data Chauffeurs)

> Lis d'abord : STORY.md, README.md
> Contexte Gamilab : ~/CodeProjects/_shared/agent-context/00-memoways-context.md

## Contexte projet

Application voice-to-data pour chauffeurs Catellani. Pipeline : enregistrement vocal → validation → sync vers WEDO (outil opérationnel). Objectif : traçabilité mission→stops sans complexifier l'UX chauffeur.

- Statut : 🟡 En cours (dernière session 2026-04-27)
- Équipe : Ulrich Fischer (Gamilab / Memoways)
- Client : Catellani
- Démarré : 2026-04-18

## Stack

- Outil principal : Cursor (implémentation + refactoring)
- Backend : Supabase (schéma SQL, RPC, Edge Function worker)
- Intégration : WEDO API (cible de sync task/subtasks)
- Pattern : outbox avec retries/idempotence pour la sync

## Architecture clé

- 1 mission Catellani = 1 task WEDO
- Stops Catellani = sous-tâches WEDO
- Sync unidirectionnelle app → WEDO (v1)
- Journalisation des syncs via pattern outbox
- Backend-first : Catellani est source des événements, WEDO est le miroir opérationnel

## Règles projet

- Le pattern outbox est critique pour l'idempotence — ne pas contourner avec des appels WEDO directs
- Toute modification du schéma Supabase nécessite une migration explicite (jamais de changement en live)
- L'UX chauffeur doit rester simple : voix + validation, pas plus
- Voir STORY.md §Feature Chronicle pour l'historique des décisions d'architecture
- Coordonner avec Ulrich avant toute évolution du contrat API WEDO
