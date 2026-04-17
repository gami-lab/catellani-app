# Architecture technique — Catellani POC

## WEDO + Supabase + Audiogami + Dynamics 365

> **Memoways × Catellani SA — POC Mars 2026**
> Draft v1.1 — Document de travail, à affiner avec Catellani

***

## Sommaire

1. [Vue d'ensemble — 4 couches](#1-vue-densemble--4-couches)
2. [Analyse du planning Excel actuel](#2-analyse-du-planning-excel-actuel)
3. [Ce que WEDO gère (back-office)](#3-ce-que-wedo-gère-back-office)
4. [Ce que Supabase gère (base de données custom)](#4-ce-que-supabase-gère-base-de-données-custom)
5. [Intégration voix Audiogami](#5-intégration-voix-audiogami)
6. [Flux d'intégration WEDO ↔ Supabase](#6-flux-dintégration-wedo--supabase)
7. [Connexion Dynamics 365 Business Central](#7-connexion-dynamics-365-business-central)
8. [Applications à vibe-coder](#8-applications-à-vibe-coder)
9. [Journée type d'un chauffeur](#9-journée-type-dun-chauffeur)
10. [Questions ouvertes et prochaines étapes](#10-questions-ouvertes-et-prochaines-étapes)

***

## 1. Vue d'ensemble — 4 couches

L'architecture repose sur 4 outils complémentaires, chacun avec un rôle précis. Deux applications seront vibe-codées par-dessus ce socle.

| Couche                       | Outil                     | Rôle principal                                      |
| ---------------------------- | ------------------------- | --------------------------------------------------- |
| **Back-office opérationnel** | WEDO                      | Tâches, checklists, statuts, gouvernance            |
| **Base de données**          | Supabase                  | Données métier structurées, historique, facturation |
| **Interface terrain**        | Audiogami                 | Voix → JSON structuré pour les chauffeurs           |
| **ERP / Comptabilité**       | Dynamics 365 BC (BS-Team) | Facturation, comptabilité, clients/fournisseurs     |

### WEDO — Back-office opérationnel

* Tâches opérationnelles (1 tâche = 1 mission chauffeur)

* Checklists de mission avec cases cochées automatiquement

* Suivi statut en temps réel pour l'admin

* Templates récurrents par type de mission

* Réunions & gouvernance (phase 2)

* Hébergement Suisse, SOC2 Type 2

### Supabase — Base de données

* Référentiels : clients, véhicules, matériaux, sites

* Planning journalier structuré

* Missions et stops détaillés (les "puis")

* Événements terrain horodatés (captures voix)

* Données facturables consolidées

* Historique & analytics

* Lien croisé avec WEDO via IDs

### Audiogami — Interface voix (intégrée dans la PWA chauffeur)

* Voix naturelle → JSON structuré (sans entraînement requis)

* Arrivée sur site, confirmation chargement, livraison, incident

* Pas de stockage des données côté Audiogami

* Multi-langues, API ouverte

### Dynamics 365 Business Central — ERP (via BS-Team SA)

* Logiciel comptable actuel de Catellani (partenaire : [BS-Team SA](https://www.bs-team.ch/business-applications/dynamics-365-business-central/))

* Gestion des clients/fournisseurs, devis, factures, comptabilité

* API REST v2.0 OData disponible (activée par défaut en mode SaaS)

* Recevra les `billing_items` depuis Supabase pour génération des factures

### Les 2 applications vibe-codées

| App                   | Utilisateurs       | Stack recommandée                               | Audiogami |
| --------------------- | ------------------ | ----------------------------------------------- | --------- |
| **PWA Chauffeur**     | Chauffeurs terrain | Lovable ou Cursor (React PWA) + Supabase        | ✅ Intégré |
| **Back-office Admin** | Dispatchers, admin | Lovable ou Cursor (React) + WEDO API + Supabase | —         |

### Flux simplifié

```
Admin  →  Back-office app (vibe-codée)  →  WEDO (tâche créée via API)
                                        →  Supabase (données stockées)

Chauffeur  →  PWA (vibe-codée)
              └─ Audiogami (parle → JSON)  →  Supabase (événement)
                                           →  WEDO (checklist cochée)

Admin  ←  WEDO (statut temps réel)
       ←  Back-office app (vue détaillée depuis Supabase)
       →  Dynamics 365 BC (export billing_items → factures)
```

***

## 2. Analyse du planning Excel actuel

L'analyse du fichier Excel (semaine du 16 au 23 mars 2026) révèle la structure de données réelle à numériser. Chaque onglet = un jour, chaque ligne = un chauffeur.

### Structure d'une ligne

| Colonne              | Exemple                                                                                        | Entité cible                 | Stockage             |
| -------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------- | -------------------- |
| Nom chauffeur        | PAUCHARD                                                                                       | `drivers.name`               | Supabase             |
| Code camion          | C38                                                                                            | `vehicles.code`              | Supabase             |
| Plaque               | VD 182289                                                                                      | `vehicles.license_plate`     | Supabase             |
| Instructions mission | `MINOTERIE : Matran p. Granges Moulin (75876 / 244 to) 2/3 puis TRANSCIM : Replan (1x Optimo)` | `mission_stops` (décomposé)  | Supabase + WEDO Task |
| Code RS/RD           | RSL, RD4, RSB…                                                                                 | `missions.rs_code`           | Supabase             |
| Vacances / congé     | VAUCHER, QUARROZ (cours)                                                                       | `daily_absences`             | Supabase             |
| Service hivernal     | BASTARD, BOTELHO                                                                               | `daily_absences.type`        | Supabase             |
| Info du jour         | VARO : Livraison diesel                                                                        | `planning_days.info_du_jour` | Supabase             |

### Anatomie d'une instruction de mission

```
"MINOTERIE : Matran p. Granges Moulin ( 75876 / 244 to ) 2/3
 puis TRANSCIM : Replan ( 1x Optimo )"
```

Décomposé en 2 stops dans `mission_stops` :

**Stop 1**

* `client` → MINOTERIE

* `site_from` → Matran

* `site_to` → Granges Moulin

* `order_number` → 75876

* `quantity` → 244, `unit` → tonnes

* `progress` → 2/3 (mission étalée sur 3 jours)

**Stop 2**

* `client` → TRANSCIM

* `site_to` → Replan

* `material` → Optimo, `quantity` → 1

> Chaque **"puis"** = un stop séparé dans `mission_stops`. C'est l'unité minimale pour la traçabilité et la facturation.

***

## 3. Ce que WEDO gère (back-office)

> **Principe clé :** WEDO est le tableau de bord de l'administration. Il montre ce qui est planifié, en cours, terminé. Il ne stocke **pas** les données métier détaillées — c'est le rôle de Supabase.

### Workspaces proposés

| Workspace                  | Utilisation                                 | Membres                   |
| -------------------------- | ------------------------------------------- | ------------------------- |
| **Transport – Opérations** | Une tâche par mission journalière chauffeur | Dispatchers, Admin        |
| **Bennes**                 | Suivi des bennes en location (phase 2)      | Admin, Commercial         |
| **Incidents & Anomalies**  | Tout ce qui sort de l'ordinaire             | Admin, Chauffeurs pilotes |
| **Direction**              | Réunions, PV, décisions (phase 2)           | Direction                 |

### Tâche WEDO = une mission chauffeur (1 jour)

Chaque tâche WEDO représente l'ensemble de la journée de travail d'un chauffeur. Les champs custom affichent les infos clés directement dans WEDO.

| Champ custom WEDO      | Type WEDO        | Exemple                              |
| ---------------------- | ---------------- | ------------------------------------ |
| Chauffeur              | Assignee (natif) | PAUCHARD                             |
| Date                   | Date             | 18.03.2026                           |
| Camion                 | Texte court      | C38 / VD 182289                      |
| Statut mission         | Menu déroulant   | Planifié / En cours / Livré / Validé |
| Nb de stops            | Nombre           | 3                                    |
| Client(s)              | Texte court      | MINOTERIE, TRANSCIM                  |
| Code RS                | Texte court      | RSL                                  |
| ID Supabase            | Texte court      | uuid (lien vers Supabase)            |
| Données facturables OK | Menu déroulant   | Non / Partiel / Oui                  |

### Checklist WEDO par mission (template)

```
[ ] Planning reçu et confirmé              ← ADMIN
[✓] Départ du dépôt confirmé
[🎙] Arrivée sur site de chargement        ← VOIX (Audiogami)
[🎙] Chargement effectué (quantité)        ← VOIX
[ ] Livraison effectuée                    ← VOIX
[ ] Bon de livraison signé / photo
[ ] Données facturables complètes          ← ADMIN
[ ] Mission validée admin                  ← ADMIN
```

> Les cases 🎙 **VOIX** sont cochées automatiquement via l'API WEDO quand Audiogami capture l'événement. Les cases **ADMIN** sont manuelles.

### Templates de mission

| Template                 | Description                        | Spécificité checklist      |
| ------------------------ | ---------------------------------- | -------------------------- |
| Livraison matériaux      | Transport de gravier, sable, béton | + confirmation tonnage     |
| Évacuation déblais       | Chargement sur chantier → décharge | + numéro bordereau         |
| Transport spécial (solo) | Semi-remorque, chargement unique   | + heure départ obligatoire |
| STOBAG tournée           | Livraisons multiples en tournée    | Checklist par arrêt        |
| Service BENNES           | Chauffeur affecté aux bennes       | Checklist bennes (phase 2) |

### Ce que WEDO ne peut PAS faire → Supabase obligatoire

| Besoin                          | Pourquoi WEDO ne suffit pas                                                                        |
| ------------------------------- | -------------------------------------------------------------------------------------------------- |
| Référentiel clients             | WEDO n'est pas un CRM — pas de fiche client avec adresses, codes, historique, infos de facturation |
| Catalogue véhicules             | Pas de table véhicules avec codes (C02, C04…), plaques, capacités                                  |
| Catalogue matériaux             | Pas de référentiel matières (SL 0/2, BA 0/16…) avec unités                                         |
| Décomposition des stops "puis"  | Une tâche WEDO ne peut pas modéliser 5 stops avec clients/sites/quantités différents               |
| Données facturables structurées | WEDO ne peut pas agréger les quantités livrées par client                                          |
| Missions multi-jours (1/3, 2/3) | Le compteur de progression doit être géré en base                                                  |
| Historique et analytics         | WEDO n'est pas conçu pour des requêtes analytiques                                                 |
| Transcriptions voix             | Les verbatims et JSON Audiogami doivent être stockés en base                                       |
| Vue planning type Excel         | L'interface de dispatch nécessite une app custom par-dessus Supabase                               |

***

## 4. Ce que Supabase gère (base de données custom)

> **Principe clé :** Supabase est la "source de vérité" de toutes les données métier. Chaque entité WEDO (tâche) a un `supabase_id` et chaque enregistrement Supabase (mission) a un `wedo_task_id`.

### Schéma de la base de données

***

#### Table `drivers` — Chauffeurs

| Colonne        | Type         | Notes                                                         |
| -------------- | ------------ | ------------------------------------------------------------- |
| `id`           | UUID PK      | Identifiant unique                                            |
| `name`         | VARCHAR(100) | Nom (ex: PAUCHARD)                                            |
| `first_name`   | VARCHAR(100) | Prénom                                                        |
| `phone`        | VARCHAR(20)  | Numéro mobile terrain                                         |
| `license_type` | VARCHAR(20)  | CE, C, BE, B…                                                 |
| `status`       | ENUM         | active / inactive / leave                                     |
| `wedo_user_id` | VARCHAR(100) | ID utilisateur WEDO (pour assignation automatique des tâches) |

***

#### Table `vehicles` — Parc de camions

| Colonne           | Type               | Notes                                              |
| ----------------- | ------------------ | -------------------------------------------------- |
| `id`              | UUID PK            | <br />                                             |
| `code`            | VARCHAR(10) UNIQUE | C02, C04, C06… C41                                 |
| `license_plate`   | VARCHAR(20)        | VD 182289, FR 220533…                              |
| `vehicle_type`    | VARCHAR(50)        | semi\_3\_essieux, camion\_5\_essieux, benne, grue… |
| `capacity_m3`     | DECIMAL            | Capacité volumique                                 |
| `capacity_tonnes` | DECIMAL            | Capacité en poids                                  |
| `status`          | ENUM               | available / in\_use / maintenance / PD (en garage) |

***

#### Table `clients` — Référentiel clients

| Colonne               | Type               | Notes                                                  |
| --------------------- | ------------------ | ------------------------------------------------------ |
| `id`                  | UUID PK            | <br />                                                 |
| `code`                | VARCHAR(50) UNIQUE | Abréviation planning : MINOTERIE, GONON, ORLLATI, HSP… |
| `name`                | VARCHAR(200)       | Raison sociale complète                                |
| `address`             | TEXT               | <br />                                                 |
| `city`                | VARCHAR(100)       | <br />                                                 |
| `phone`               | VARCHAR(20)        | <br />                                                 |
| `email`               | VARCHAR(200)       | <br />                                                 |
| `billing_ref`         | VARCHAR(100)       | Référence dans le logiciel comptable (Abacus / Crésus) |
| `default_material_id` | FK → materials     | Matériau habituel pour ce client                       |

***

#### Table `sites` — Lieux / chantiers / dépôts

| Colonne              | Type         | Notes                                                           |
| -------------------- | ------------ | --------------------------------------------------------------- |
| `id`                 | UUID PK      | <br />                                                          |
| `name`               | VARCHAR(200) | Ex: "Matran", "Granges Moulin", "Replan", "Hermenches"          |
| `client_id`          | FK → clients | Client propriétaire du chantier (nullable pour sites Catellani) |
| `address`            | TEXT         | <br />                                                          |
| `city`               | VARCHAR(100) | <br />                                                          |
| `site_type`          | ENUM         | chantier / depot / graviere / centrale\_beton / decharge        |
| `is_catellani_owned` | BOOLEAN      | Sites Catellani : Replan, Granges dépôt, etc.                   |
| `notes`              | TEXT         | Instructions d'accès, contacts sur place                        |

***

#### Table `materials` — Catalogue matériaux

| Colonne    | Type               | Notes                                                                        |
| ---------- | ------------------ | ---------------------------------------------------------------------------- |
| `id`       | UUID PK            | <br />                                                                       |
| `code`     | VARCHAR(50) UNIQUE | SL 0/2, SL 0/4, BA 0/16, BA 0/32, grav II 0/45, CP250 0/16, Optimo, Susteno… |
| `name`     | VARCHAR(200)       | Nom complet                                                                  |
| `category` | VARCHAR(100)       | sable / gravier / béton / remblai / déblais / produit\_fini                  |
| `unit`     | ENUM               | m3 / tonnes / pal / complet / unité                                          |

***

#### Table `planning_days` — Journées de planning

| Colonne         | Type         | Notes                                                  |
| --------------- | ------------ | ------------------------------------------------------ |
| `id`            | UUID PK      | <br />                                                 |
| `date`          | DATE UNIQUE  | La date du jour de planning                            |
| `info_du_jour`  | TEXT         | Informations générales (ex: "VARO : Livraison diesel") |
| `special_notes` | TEXT         | Jours fériés partiels, événements spéciaux             |
| `created_by`    | FK → drivers | Qui a créé le planning                                 |
| `published_at`  | TIMESTAMPTZ  | Quand le planning a été diffusé aux chauffeurs         |

***

#### Table `daily_absences` — Absences et services spéciaux

| Colonne           | Type                | Notes                                                   |
| ----------------- | ------------------- | ------------------------------------------------------- |
| `id`              | UUID PK             | <br />                                                  |
| `planning_day_id` | FK → planning\_days | <br />                                                  |
| `driver_id`       | FK → drivers        | <br />                                                  |
| `absence_type`    | ENUM                | vacation / service\_hivernal / course / maladie / autre |
| `notes`           | TEXT                | Ex: "QUARROZ (cours)", "RUDAZ (cours)"                  |

***

#### Table `missions` — Mission journalière (1 chauffeur + 1 camion + 1 jour)

| Colonne             | Type                | Notes                                                       |
| ------------------- | ------------------- | ----------------------------------------------------------- |
| `id`                | UUID PK             | <br />                                                      |
| `planning_day_id`   | FK → planning\_days | <br />                                                      |
| `driver_id`         | FK → drivers        | Chauffeur assigné                                           |
| `vehicle_id`        | FK → vehicles       | Camion assigné                                              |
| `wedo_task_id`      | VARCHAR(100)        | **Lien vers la tâche WEDO** (créée automatiquement via API) |
| `wedo_checklist_id` | VARCHAR(100)        | Lien vers la checklist WEDO associée                        |
| `status`            | ENUM                | planned / in\_progress / completed / cancelled / no\_show   |
| `rs_code`           | VARCHAR(10)         | Code RSP, RSJ, RSL, RD4… (signification à confirmer)        |
| `raw_instruction`   | TEXT                | Texte brut original de la cellule Excel (traçabilité)       |
| `scheduled_start`   | TIME                | Heure de départ planifiée                                   |
| `actual_start`      | TIMESTAMPTZ         | Heure de départ réelle                                      |
| `actual_end`        | TIMESTAMPTZ         | Fin de mission                                              |
| `billing_status`    | ENUM                | pending / data\_complete / invoiced                         |

***

#### Table `mission_stops` — Un stop/trajet dans une mission (les "puis")

| Colonne                | Type           | Notes                                                                  |
| ---------------------- | -------------- | ---------------------------------------------------------------------- |
| `id`                   | UUID PK        | <br />                                                                 |
| `mission_id`           | FK → missions  | <br />                                                                 |
| `stop_order`           | INTEGER        | 1, 2, 3… (ordre dans la journée)                                       |
| `client_id`            | FK → clients   | Client de ce stop                                                      |
| `site_from_id`         | FK → sites     | Site de départ / chargement (nullable)                                 |
| `site_to_id`           | FK → sites     | Site d'arrivée / livraison                                             |
| `material_id`          | FK → materials | Matériau transporté (nullable)                                         |
| `planned_quantity`     | DECIMAL        | Quantité planifiée (ex: 244 tonnes)                                    |
| `actual_quantity`      | DECIMAL        | Quantité réelle confirmée (par la voix)                                |
| `quantity_unit`        | VARCHAR(20)    | m3 / tonnes / pal / complet / unité                                    |
| `order_number`         | VARCHAR(100)   | N° commande client : 75876, VD1.252094.1, 11450539…                    |
| `progress_current`     | INTEGER        | Pour les "2/3" : valeur actuelle                                       |
| `progress_total`       | INTEGER        | Pour les "2/3" : total prévu                                           |
| `scheduled_time`       | TIME           | Heure planifiée (ex: "07:30")                                          |
| `status`               | ENUM           | pending / en\_route / arrived / loading / delivering / done / incident |
| `actual_arrival`       | TIMESTAMPTZ    | Heure d'arrivée réelle (voix)                                          |
| `actual_delivery`      | TIMESTAMPTZ    | Heure de livraison réelle (voix)                                       |
| `special_instructions` | TEXT           | Ex: "solo", "complet", "navette", "évac déblais sur place"             |
| `raw_text`             | TEXT           | Texte brut du stop extrait du planning Excel                           |
| `is_billable`          | BOOLEAN        | À facturer ou non                                                      |

***

#### Table `mission_events` — Événements terrain (captures voix + manuelles)

| Colonne                  | Type                | Notes                                                                                                       |
| ------------------------ | ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `id`                     | UUID PK             | <br />                                                                                                      |
| `mission_stop_id`        | FK → mission\_stops | <br />                                                                                                      |
| `driver_id`              | FK → drivers        | Qui a déclenché l'événement                                                                                 |
| `event_type`             | ENUM                | departure / arrival\_site / loading\_start / loading\_done / delivery / signature / incident / note / photo |
| `timestamp`              | TIMESTAMPTZ         | Moment exact de l'événement                                                                                 |
| `source`                 | ENUM                | voice / manual / photo / system                                                                             |
| `voice_transcript`       | TEXT                | Transcription verbatim du message vocal                                                                     |
| `structured_data`        | JSONB               | JSON structuré retourné par Audiogami                                                                       |
| `photo_url`              | TEXT                | URL Supabase Storage (bon de livraison, photo incident)                                                     |
| `notes`                  | TEXT                | Notes complémentaires                                                                                       |
| `wedo_checklist_item_id` | VARCHAR(100)        | Item de checklist WEDO coché automatiquement suite à cet événement                                          |

***

#### Table `billing_items` — Données facturables consolidées

| Colonne           | Type                | Notes                                                  |
| ----------------- | ------------------- | ------------------------------------------------------ |
| `id`              | UUID PK             | <br />                                                 |
| `mission_stop_id` | FK → mission\_stops | Source de la donnée facturable                         |
| `client_id`       | FK → clients        | Client à facturer                                      |
| `billing_date`    | DATE                | Date de la prestation                                  |
| `material_id`     | FK → materials      | <br />                                                 |
| `quantity`        | DECIMAL             | Quantité réelle confirmée                              |
| `unit`            | VARCHAR(20)         | <br />                                                 |
| `order_number`    | VARCHAR(100)        | Référence commande client                              |
| `billing_status`  | ENUM                | pending / ready / invoiced / paid                      |
| `invoice_number`  | VARCHAR(100)        | Référence facture comptable (rempli après facturation) |
| `driver_id`       | FK → drivers        | Chauffeur qui a effectué la prestation                 |
| `vehicle_id`      | FK → vehicles       | Camion utilisé                                         |

***

### Relations entre tables

```
planning_days
    ├── daily_absences (driver_id)
    └── missions
            ├── mission_stops
            │       └── mission_events
            │       └── billing_items
            ├── driver_id → drivers
            └── vehicle_id → vehicles

clients → sites (client_id)
clients → billing_items (client_id)
materials → mission_stops (material_id)
materials → billing_items (material_id)
```

> **Note importante :** Ne pas créer de référence `billing_line_id` dans `mission_stops` — cela créerait une dépendance circulaire. Pour retrouver les lignes de facturation d'un stop : `SELECT * FROM billing_items WHERE mission_stop_id = 'x'`.

***

## 5. Intégration voix Audiogami

> **Principe :** Le chauffeur parle naturellement. Audiogami convertit la voix en JSON structuré selon un schéma défini. Ce JSON est envoyé à Supabase (création d'un `mission_event`), puis l'API WEDO est appelée pour cocher la case de checklist correspondante.

### Moment 1 — Arrivée sur site de chargement

**Le chauffeur dit :**

> "Arrivé chez Buhler à Marin, je charge 1 palette de SL 0/4"

**JSON Audiogami →**

```json
{
  "event_type": "arrival_site",
  "mission_stop_id": "uuid",
  "site": "Marin",
  "client": "BUHLER",
  "material": "SL 0/4",
  "quantity": 1,
  "unit": "pal",
  "timestamp": "2026-03-18T08:15:00Z"
}
```

**Actions déclenchées :**

* Supabase : `mission_stop.status = "arrived"`, `mission_event` créé

* WEDO : case "Arrivée chargement" cochée via API

***

### Moment 2 — Chargement effectué

**Le chauffeur dit :**

> "Chargement terminé, 12 mètres cubes de SL 0/4, on part vers Villeneuve"

**JSON Audiogami →**

```json
{
  "event_type": "loading_done",
  "material": "SL 0/4",
  "quantity": 12,
  "unit": "m3",
  "destination": "Villeneuve",
  "timestamp": "2026-03-18T08:45:00Z"
}
```

**Actions déclenchées :**

* Supabase : `mission_stop.actual_quantity = 12`, `status = "delivering"`

* WEDO : case "Chargement confirmé" cochée

***

### Moment 3 — Livraison effectuée

**Le chauffeur dit :**

> "Livraison effectuée chez MFP Villeneuve, bon signé, 1 palette déposée"

**JSON Audiogami →**

```json
{
  "event_type": "delivery",
  "client": "MFP",
  "site": "Villeneuve",
  "signature": true,
  "quantity": 1,
  "unit": "pal",
  "timestamp": "2026-03-18T09:30:00Z"
}
```

**Actions déclenchées :**

* Supabase : `mission_stop.status = "done"`, `actual_delivery` horodaté, `billing_item` créé automatiquement

* WEDO : cases "Livraison effectuée" + "Bon signé" cochées

***

### Moment 4 — Incident terrain

**Le chauffeur dit :**

> "Problème sur le chantier Hermenches, route coupée, j'attends les instructions"

**JSON Audiogami →**

```json
{
  "event_type": "incident",
  "site": "Hermenches",
  "description": "Route coupée, attente instructions",
  "severity": "blocking",
  "timestamp": "2026-03-18T07:35:00Z"
}
```

**Actions déclenchées :**

* Supabase : `mission_stop.status = "incident"`, `mission_event` avec description

* WEDO : tâche marquée "bloquée", notification admin déclenchée

***

> **Schémas JSON Audiogami :** Pour le POC, 3 schémas JSON seront définis dans Audiogami (arrival, delivery, incident). La flexibilité de la voix naturelle permet au chauffeur de ne pas suivre un script rigide.

***

## 6. Flux d'intégration WEDO ↔ Supabase

### Création d'une mission (côté admin)

```
// 1. L'admin encode le planning dans l'app custom
//    → Création dans Supabase
POST /rest/v1/missions
{ "planning_day_id": "...", "driver_id": "...", "vehicle_id": "...", ... }

// 2. Création de la tâche dans WEDO via API
POST https://api.wedo.app/tasks
{
  "name": "PAUCHARD – C38 – 18.03.2026",
  "assignee_id": "wedo_user_id_pauchard",
  "workspace_id": "transport_operations_workspace",
  "custom_fields": {
    "camion": "C38 / VD 182289",
    "clients": "MINOTERIE, TRANSCIM",
    "supabase_id": "uuid-mission"
  }
}
// → Retourne wedo_task_id → stocké dans missions.wedo_task_id

// 3. Création de la checklist depuis template
POST https://api.wedo.app/checklists
{ "template_id": "livraison_materiaux", "task_id": "wedo_task_id" }
```

### Mise à jour depuis la voix (événement terrain)

```
// 1. Audiogami reçoit la voix → retourne JSON structuré
// 2. L'app mobile envoie l'événement à Supabase
POST /rest/v1/mission_events
{ "event_type": "delivery", "mission_stop_id": "...", "structured_data": {...}, ... }

// 3. Une Edge Function Supabase met à jour le statut du stop
PATCH /rest/v1/mission_stops?id=eq.{stop_id}
{ "status": "done", "actual_delivery": "2026-03-18T09:30:00Z", "actual_quantity": 1 }

// 4. La même fonction coche la case de checklist dans WEDO
PATCH https://api.wedo.app/checklist-items/{item_id}
{ "status": "done", "completed_at": "2026-03-18T09:30:00Z" }

// 5. Si toutes les cases sont cochées → WEDO task marquée "complétée"
PATCH https://api.wedo.app/tasks/{task_id}
{ "status": "completed" }
```

***

## 7. Connexion Dynamics 365 Business Central

> **Contexte :** Catellani utilise Microsoft Dynamics 365 Business Central via le partenaire suisse [BS-Team SA](https://www.bs-team.ch/business-applications/dynamics-365-business-central/). C'est le logiciel de comptabilité et de facturation existant. L'objectif n'est pas de le remplacer mais de l'alimenter automatiquement depuis Supabase.

### Ce que propose l'API Dynamics 365 BC

Dynamics 365 Business Central expose une **API REST v2.0 basée sur OData**, activée par défaut en mode SaaS. Elle permet de lire et créer des entités comptables directement depuis une application externe.

| Entité API BC       | Utilité pour Catellani                                 | Sens du flux                |
| ------------------- | ------------------------------------------------------ | --------------------------- |
| `customers`         | Vérifier/synchroniser les clients entre Supabase et BC | BC → Supabase (référentiel) |
| `salesOrders`       | Créer une commande de vente depuis un `billing_item`   | Supabase → BC               |
| `salesInvoices`     | Créer une facture directement                          | Supabase → BC               |
| `salesInvoiceLines` | Détail des lignes (matériau, quantité, prix)           | Supabase → BC               |
| `items`             | Catalogue articles/matériaux                           | BC → Supabase (référentiel) |

### Stratégie d'intégration

```
Supabase (billing_items.status = "ready")
    │
    ▼
Edge Function Supabase  [déclenchée manuellement ou automatiquement]
    │
    ├─ POST https://api.businesscentral.dynamics.com/v2.0/{tenant}/api/v2.0/salesInvoices
    │    { customerNumber, invoiceDate, salesInvoiceLines: [...] }
    │
    └─ PATCH billing_items SET status = "invoiced", invoice_number = "BC-XXXXX"
```

### Options de connexion (du plus simple au plus robuste)

| Option                     | Description                                              | Pour le POC            |
| -------------------------- | -------------------------------------------------------- | ---------------------- |
| **n8n / Make**             | Workflow no-code entre Supabase et BC via webhooks       | ✅ Recommandé POC       |
| **Edge Function Supabase** | Appel direct API BC depuis Supabase (TypeScript)         | ✅ Phase 2              |
| **Power Automate**         | Connecteur natif Microsoft entre BC et systèmes externes | Option si déjà utilisé |

> **Pour le POC :** l'export reste manuel (CSV → import BC) ou via un workflow n8n simple. L'intégration API complète est planifiée en phase 2, après validation du POC.

### Point à vérifier avec BS-Team

* Quelle version de BC utilise Catellani ? (SaaS cloud ou on-premises ?)

* Les API sont-elles activées sur leur tenant ?

* Existe-t-il des personnalisations BS-Team qui nécessitent des endpoints custom ?

* Y a-t-il déjà un connecteur Power Automate en place ?

***

## 8. Applications à vibe-coder

Les deux applications sont construites avec des outils de vibe-coding (Lovable, Cursor, Claude Code) sur le socle technique Supabase + WEDO API. Pas de framework custom, pas de backend séparé — tout passe par les APIs existantes.

### App 1 — PWA Chauffeur (mobile first)

**Objectif :** Interface ultra-simple pour que le chauffeur voie son planning du jour et déclenche les mises à jour par la voix.

**Stack :**

```
Lovable (génération initiale)  →  Cursor (ajustements fins)
    ├─ React PWA (installable sur Android/iOS)
    ├─ Supabase JS client (lecture des missions/stops)
    ├─ Audiogami SDK (widget voix intégré)
    └─ Supabase Auth (login chauffeur par téléphone/email simple)
```

**Écrans :**

| Écran                | Contenu                                                   | Action           |
| -------------------- | --------------------------------------------------------- | ---------------- |
| **Accueil**          | Mes missions du jour (liste des stops avec client + lieu) | —                |
| **Mission en cours** | Stop actif avec instructions                              | Bouton 🎙 PARLER |
| **Historique**       | Missions des 7 derniers jours                             | Lecture seule    |
| **Incident**         | Formulaire rapide ou voix                                 | 🎙 SIGNALER      |

**Règles UX critiques pour chauffeurs :**

* Textes larges, boutons énormes (utilisation avec gants)

* Fonctionne hors-ligne (cache des missions du jour)

* Pas de saisie clavier — tout par la voix ou tap simple

* Une seule action principale par écran

**Audiogami dans la PWA :**

* Le widget Audiogami est appelé via leur API/SDK

* Le JSON retourné est envoyé directement à Supabase via un Edge Function

* Le schéma JSON est défini une fois côté Audiogami (3 schémas : arrival, delivery, incident)

***

### App 2 — Back-office Admin (desktop first)

**Objectif :** Remplacer l'Excel de planning + offrir une vue temps réel des missions. Posé par-dessus WEDO (qui reste le système de tâches) et Supabase (source des données).

**Stack :**

```
Lovable (génération initiale)  →  Cursor (logique métier)
    ├─ React (web app, optimisée desktop)
    ├─ Supabase JS client (lecture/écriture planning, missions, stops)
    ├─ WEDO API (création automatique des tâches + lecture statuts)
    └─ Supabase Auth (login admin sécurisé)
```

**Modules :**

| Module                  | Fonctionnalité                                   | Source des données                 |
| ----------------------- | ------------------------------------------------ | ---------------------------------- |
| **Planning journalier** | Vue type Excel (chauffeurs × camions × missions) | Supabase                           |
| **Saisie mission**      | Formulaire de création d'une mission avec stops  | Supabase + WEDO API                |
| **Tableau de bord**     | Statut temps réel de toutes les missions du jour | WEDO (tâches) + Supabase (détails) |
| **Données facturables** | Liste des `billing_items` prêts à facturer       | Supabase                           |
| **Export comptable**    | Export CSV ou push vers Dynamics 365 BC          | Supabase → BC API                  |
| **Référentiels**        | Gestion clients, véhicules, matériaux            | Supabase                           |

**Relation WEDO ↔ Back-office Admin :**

L'admin n'a pas besoin d'ouvrir WEDO directement pour les opérations courantes. Le back-office custom crée les tâches WEDO automatiquement et affiche les statuts. WEDO reste accessible pour la gouvernance, les réunions, et comme vue de contrôle alternative.

***

### Approche vibe-coding recommandée

```
Semaine 1-2 : Lovable
    → Générer la structure initiale des 2 apps (pages, composants, routing)
    → Connecter Supabase (auth + requêtes de base)
    → Valider avec Catellani : "est-ce que ça ressemble à ce qu'on veut ?"

Semaine 3-4 : Cursor + Claude Code
    → Intégrer Audiogami dans la PWA
    → Implémenter la logique WEDO API (création tâches, mise à jour checklist)
    → Logique métier : décomposition des "puis", gestion multi-jours
    → Edge Functions Supabase (triggers automatiques)

Semaine 5-8 : Tests terrain
    → 2-3 chauffeurs pilotes avec la PWA
    → Ajustements UX voix (prompts Audiogami)
    → Stabilisation + préparation export Dynamics 365
```

## 9. Journée type d'un chauffeur

**Exemple : PAUCHARD – C38 – Mercredi 18 mars 2026**

| Moment          | Action                                              | WEDO                                                 | Supabase                                                  |
| --------------- | --------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------- |
| **J-1 soir**    | Admin encode le planning dans l'app                 | Tâche créée, checklist attachée, assignée à PAUCHARD | `planning_day` + `mission` + 3 `mission_stops` créés      |
| **07:00**       | PAUCHARD consulte son planning sur mobile           | Tâche visible dans WEDO                              | Lecture `mission` + `stops` via Supabase                  |
| **07:15**       | 🎙 "En route pour Marin, chargement Buhler"         | ✅ Case "Départ confirmé" cochée                      | `mission.actual_start`, event "departure" créé            |
| **08:00**       | 🎙 "Arrivé chez Buhler, je charge SL 0/4"           | ✅ Case "Arrivée chargement" cochée                   | `stop.status = arrived`, event "arrival\_site"            |
| **08:30**       | 🎙 "Chargé, 12 m3 SL 0/4, direction MFP Villeneuve" | ✅ Case "Chargement confirmé" cochée                  | `stop.actual_quantity = 12`, `status = delivering`        |
| **09:30**       | 🎙 "Livraison MFP Villeneuve effectuée, bon signé"  | ✅ "Livraison" + "Bon signé" cochés                   | `stop.status = done`, `billing_item` créé automatiquement |
| **Fin journée** | Admin valide les données facturables                | Tâche WEDO = complétée ✅                             | `billing_items.status = ready` → export comptable         |

***

## 10. Questions ouvertes et prochaines étapes

### ✅ Clarifié

| Point              | Réponse                                                                     |
| ------------------ | --------------------------------------------------------------------------- |
| Logiciel comptable | **Dynamics 365 Business Central** via BS-Team SA — API REST v2.0 disponible |
| App chauffeur      | **PWA vibe-codée** (Lovable + Cursor) avec Audiogami intégré                |
| Back-office admin  | **App web vibe-codée** (Lovable + Cursor) par-dessus WEDO + Supabase        |

***

### ❓ Codes RS / RD — à clarifier impérativement

L'Excel contient des codes **RSP, RSJ, RSB, RSA, RSL, RSF, RST, RD3, RD4** associés à certaines missions. Leur signification exacte détermine s'il faut une table `rs_codes` dédiée avec une logique métier spécifique.

Hypothèses à valider avec Catellani :

* Codes routes récurrentes (RS = Route Standard ?)

* Rapports de service liés à un chauffeur (RS + initiale ?)

* Références de facturation spécifiques dans BC

* Codes de type de contrat client

**→ À poser en priorité au prochain point avec Catellani.**

***

### ❓ Dynamics 365 BC — configuration côté BS-Team

Avant d'intégrer, vérifier avec BS-Team :

* Version BC utilisée : SaaS cloud ou on-premises ?

* API activées sur le tenant Catellani ?

* Personnalisations BS-Team qui nécessitent des endpoints custom ?

* Déjà un connecteur Power Automate en place ?

* Mapping des codes matériaux (SL 0/2, BA 0/16…) vers les articles BC existants

***

### ❓ Comptes WEDO et smartphones chauffeurs

* Pour le POC : 2-3 chauffeurs pilotes + 1 référent admin

* Les chauffeurs ont-ils des **smartphones Android ou iOS** ?

* Accès données mobiles sur le terrain (zones blanches ?) → impact sur le mode offline de la PWA

* Le compte WEDO sera créé et configuré par Memoways en semaine 1

***

### 🚀 Prochaines étapes concrètes

**Semaine 1 — Socle technique**

1. Créer le projet Supabase + migrations SQL (tables `drivers`, `vehicles`, `clients`, `planning_days`, `missions`, `mission_stops`)
2. Configurer le workspace WEDO "Transport – Opérations" + 1 tâche de test
3. Valider le flux bout-en-bout : tâche créée dans WEDO via API depuis Supabase
4. Générer la structure initiale des 2 apps dans Lovable

**Semaine 2 — PWA Chauffeur**

1. Intégrer Audiogami SDK dans la PWA
2. Définir les 3 schémas JSON (arrival, delivery, incident)
3. Tester avec 1 chauffeur pilote sur une mission réelle

**Semaine 3-4 — Back-office Admin**

1. Vue planning journalier (remplace l'Excel)
2. Création de mission → création automatique tâche WEDO
3. Tableau de bord statuts temps réel

**Phase 2 (post-POC)**

* Intégration API complète Supabase → Dynamics 365 BC

* Déploiement à tous les chauffeurs

* Module bennes

* Gouvernance WEDO (réunions, PV, décisions)

***

*Memoways – Architecture Catellani POC v1.1 — Mars 2026 — Document de travail confidentiel*