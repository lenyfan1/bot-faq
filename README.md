# Bot SAV e-commerce Intelligent

Un bot de service client e-commerce intelligent propulsé par **Claude Opus 4.6** avec thinking adaptatif. Va bien au-delà d'une FAQ : il conseille, agit et déclenche des actions réelles.

## Ce que le bot sait faire

| Capacité | Description |
|---|---|
| **Conseil d'achat** | Analyse le besoin du client, compare les produits, recommande le meilleur choix selon l'usage et le budget |
| **Suivi commande** | Récupère l'état exact, le transporteur, le numéro de tracking |
| **Gestion des retours** | Vérifie les conditions, génère un bon de retour, envoie les instructions |
| **Tickets SAV** | Crée automatiquement des tickets prioritisés pour les cas complexes |
| **Email automatique** | Traite les emails entrants, analyse l'intention, répond et agit |
| **Vente complémentaire** | Suggère des accessoires pertinents en contexte |

## Architecture

```
bot-faq/
├── main.py              # Interface CLI (chat / démo / email / tools)
├── bot/
│   ├── bot.py           # Moteur Claude : tool loop + streaming + historique
│   ├── tools.py         # 7 outils : search, stock, orders, email, tickets, retours
│   └── email_handler.py # Traitement des emails entrants
├── data/
│   ├── products.json    # Catalogue : 10 produits avec specs, stock, compatibilités
│   └── orders.json      # Commandes + tickets de support
└── requirements.txt
```

## Fonctionnement technique

```
Client → Message → Claude Opus 4.6
                   ├── Thinking adaptatif (raisonne sur la demande)
                   ├── Sélectionne les outils nécessaires
                   │   ├── search_products(query, category, max_price)
                   │   ├── check_stock(product_id)
                   │   ├── get_order(order_id | email)
                   │   ├── send_email(to, subject, body)
                   │   ├── create_support_ticket(...)
                   │   ├── initiate_return(order_id, reason)
                   │   └── get_related_products(product_id)
                   └── Génère réponse finale → Streaming
```

Claude décide **lui-même** quels outils utiliser, dans quel ordre, et combien de fois — boucle d'outils automatique.

## Installation

```bash
git clone <repo>
cd bot-faq
pip install -r requirements.txt
cp .env.example .env
# Éditer .env et renseigner ANTHROPIC_API_KEY
```

## Utilisation

```bash
# Chat interactif
python main.py chat

# Démonstration de 4 scénarios
python main.py demo

# Test traitement emails
python main.py email

# Test outils sans API (validation rapide)
python main.py tools
```

## Exemples de conversations

**Conseil d'achat complexe :**
> "J'ai un budget de 300€ pour mon télétravail, des réunions Teams toute la journée et besoin de me concentrer. Que recommandez-vous ?"

Le bot va : rechercher les produits pertinents → vérifier les stocks → comparer → proposer un bundle cohérent avec les produits complémentaires.

**Suivi commande :**
> "Où est ma commande CMD-7892 ?"

Le bot va : récupérer la commande → afficher le statut exact + numéro de tracking Colissimo.

**Retour produit :**
> "Ma webcam ne fonctionne pas, commande CMD-7654, jean.martin@gmail.com"

Le bot va : vérifier la commande → valider les conditions → initier le retour → envoyer les instructions.

## Personnalisation

### Connecter une vraie base de données
Modifier `bot/tools.py` : remplacer les fonctions `_load_products()` et `_load_orders()` par des appels à votre BDD (PostgreSQL, MongoDB, Shopify API, etc.).

### Activer l'envoi d'emails réels
Dans `bot/tools.py`, fonction `send_email()` : décommenter le bloc SMTP et configurer `.env`.

### Ajouter des outils
1. Écrire la fonction dans `bot/tools.py`
2. Ajouter sa définition JSON dans `TOOLS_DEFINITIONS`
3. L'ajouter dans `TOOL_FUNCTIONS`

Claude l'utilisera automatiquement quand pertinent.

## Variables d'environnement

| Variable | Description |
|---|---|
| `ANTHROPIC_API_KEY` | Clé API Anthropic (obligatoire) |
| `STORE_NAME` | Nom de la boutique |
| `STORE_EMAIL` | Email de la boutique |
| `SMTP_HOST` | Serveur SMTP (optionnel) |
| `SMTP_PORT` | Port SMTP (défaut: 587) |
| `SMTP_USER` | Identifiant SMTP |
| `SMTP_PASS` | Mot de passe SMTP |
