# Cahier de tests — Module Communication & Notifications

**Application :** Edu_Gestion V2  
**Environnement :** http://localhost:3005  
**École démo :** `/s/cmx1beuh50001t4nwsz5mv3rj`  
**Compte test :** `admin@ecole-demo.fr` / `demo123`  
**Date :** 2026-11-29  

## Périmètre

| ID | Catégorie | Objectif |
|----|-----------|----------|
| A | Authentification & accès | Seuls les rôles admin accèdent au module |
| B | Hub Communication | Vue d’ensemble, badges intégrations, broadcast in-app |
| C | Contacts | Répertoire, filtres, recherche, états coords |
| D | Envoi | Sélection, aperçu, confirmation, file d’attente e-mail |
| E | Templates | Liste, édition, variables |
| F | Historique | Statuts, filtres, relance |
| G | Filières | CRUD + affectation classes |
| H | Autorisations enseignants | Pas d’accès coords parents |

## Cas de test détaillés

### A — Authentification & accès
| ID | Cas | Préconditions | Étapes | Résultat attendu |
|----|-----|---------------|--------|------------------|
| A1 | Login admin | App up | Login admin | Accès dashboard école |
| A2 | Accès Communication | Admin connecté | Ouvrir Communication | Hub affiché |
| A3 | Accès Envoyer | Admin | Menu Envoyer | Formulaire destinataires + message |
| A4 | Refus enseignant | Compte prof | Tenter `/communication` | Redirection espace enseignant |

### B — Hub
| ID | Cas | Résultat attendu |
|----|-----|------------------|
| B1 | Stats contacts (e-mail / WA / both / manquants) | Cartes numériques visibles |
| B2 | Badge SMTP | OK si `.env` SMTP rempli |
| B3 | Badge WhatsApp | Non configuré si tokens vides |
| B4 | Nav sous-modules | Liens Contacts / Envoyer / Templates / Historique |
| B5 | Broadcast in-app | Formulaire audience + titre + message |

### C — Contacts
| ID | Cas | Résultat attendu |
|----|-----|------------------|
| C1 | Liste contacts | Lignes étudiant/parent |
| C2 | Filtre canal e-mail | Uniquement contacts avec e-mail |
| C3 | Filtre manquants | Contacts sans canal |
| C4 | Recherche par nom | Résultats filtrés |
| C5 | Badges doublon/invalide/opt-out | Affichés si présents |
| C6 | Pagination | Navigation pages si > PAGE_SIZE |

### D — Envoi
| ID | Cas | Résultat attendu |
|----|-----|------------------|
| D1 | Filtres année/filière/classe | Liste mise à jour |
| D2 | Population parents seulement | Uniquement parents |
| D3 | Sélection individuelle | Compteur cohérent |
| D4 | Envoi groupé sans confirmation | Message d’erreur confirmation |
| D5 | Aperçu message | Sujet + corps affichés |
| D6 | Envoi e-mail 1 destinataire | Campagne enfilée, queued ≥ 1 |
| D7 | Historique après envoi | Log SENT ou FAILED/PENDING_CONFIG |
| D8 | Clés uniques parent multi-enfants | Pas d’erreur React duplicate key |

### E — Templates
| ID | Cas | Résultat attendu |
|----|-----|------------------|
| E1 | 6 templates défaut | ABSENCE, ABSENCE_REPETITIVE, THRESHOLD, GRADES, JUSTIFICATIF, ADMIN |
| E2 | Édition template | Sauvegarde OK |
| E3 | Réinstaller défauts | Templates présents |

### F — Historique
| ID | Cas | Résultat attendu |
|----|-----|------------------|
| F1 | Liste logs | Colonnes date, destinataire, canal, statut |
| F2 | Filtre statut FAILED | Uniquement échoués |
| F3 | Bouton Relancer | Visible sur FAILED / PENDING_CONFIG |

### G — Filières
| ID | Cas | Résultat attendu |
|----|-----|------------------|
| G1 | Liste filières | Sciences / Économie (seed) |
| G2 | Créer filière | Nouvelle ligne |
| G3 | Affecter classe | Classe liée |

### H — Sécurité
| ID | Cas | Résultat attendu |
|----|-----|------------------|
| H1 | Prof sans nav Communication | Lien absent ou redirect |
| H2 | SMTP secrets | Non exposés dans le HTML client |

---

## Résultats d’exécution (live UI — 2026-11-29)

**Base URL :** http://localhost:3005  
**Comptes :** `admin@ecole-demo.fr` / `demo123` · `prof@ecole-demo.fr` / `demo123`  
**Campagne QA :** `cmx1d8i0g000rt4egi091d8el` (1 destinataire parent Sophie → SENT)  
**Filière QA :** `QA Test Track` (`QA`) id `cmx1d948x001nt4egpf6zrilq`

| ID | Statut | Observation |
|----|--------|-------------|
| A1 | PASS | Login admin → dashboard École Démo |
| A2 | PASS | Hub Communication accessible |
| A3 | PASS | Page Envoyer : sélection + message |
| A4 | PASS | Prof → `/communication*` redirige vers `/teacher` |
| B1 | PASS | Stats : 453 / 5 / 5 / 0 (e-mail / WA / both / manquants) |
| B2 | PASS | Badge SMTP = OK |
| B3 | PASS | WhatsApp = non configuré |
| B4 | PASS | Nav Contacts / Envoyer / Templates / Historique |
| B5 | PASS | Formulaire broadcast in-app présent |
| C1 | PASS | Liste contacts élèves/parents |
| C2 | PASS | Filtre e-mail → 4 contacts (Sophie) |
| C3 | N/A | Peu/pas de manquants (0 manquants hub) |
| C4 | PASS | Recherche Sophie OK |
| C5 | PASS | Pas de badges doublon/invalide sur échantillon |
| C6 | PASS | Pagination présente |
| D1 | PASS | Filtres année/filière/classe |
| D2 | PASS | Population parents |
| D3 | PASS | Sélection individuelle (compteur) |
| D4 | PASS | Confirmation requise avant envoi groupé |
| D5 | PASS | Aperçu sujet/corps |
| D6 | PASS | Campagne enfilée (1 queued puis worker) |
| D7 | PASS | Historique : 3 logs Sophie **SENT** |
| D8 | PASS | Clés uniques parent×enfant (plus de duplicate key) |
| E1 | PASS | 6 templates défaut listés |
| E2 | PASS | Renommé « Absence répétitive (QA) » sauvegardé |
| E3 | PASS | Réinstaller défauts écrase les 6 clés seed (QA name restauré) |
| F1 | PASS | Liste 1–3 sur 3, Sophie / EMAIL / SENT |
| F2 | PASS | Filtre FAILED → log QA visible |
| F3 | PASS | Relancer sur FAILED → nouveau log SENT |
| G1 | PASS | Sciences + Économie seed |
| G2 | PASS | Création « QA Test Track » |
| G3 | PASS | Classe affectée à QA Test Track (persisté) |
| H1 | PASS | Nav prof sans Communication + redirect |
| H2 | PASS | Pas de secrets SMTP/worker dans HTML client |

### Synthèse
- **PASS :** 32  
- **SKIP / N/A :** 2 (C3, C5 contexte données)  
- **FAIL :** 0  

### Correctifs appliqués (post-QA)
1. **Hydration** — `ConfirmSubmit` / `CompactModeToggle` / `school-nav` : localStorage & `window.confirm` après mount ; `formatDate` + notif times en `Europe/Paris` ; textareas templates normalisées.
2. **WhatsApp** — badge « optionnel » + consignes `.env` ; sans tokens → `PENDING_CONFIG` (comportement attendu).
3. **E3** — `ensureDefaultTemplates({ reset: true })` depuis « Réinstaller défauts ».
4. **F3** — Relancer vérifié : FAILED → nouveau log **SENT**.

### Preuves clés
- Envoi réel SMTP → statut **SENT** dans l’historique.
- Worker interne `/api/internal/comms-worker` : file drainée (0 restants après traitement).
- Isolation rôle enseignant confirmée (pas d’accès coords parents).
