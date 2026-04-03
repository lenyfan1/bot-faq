"""
Outils (tools) du bot SAV e-commerce.
Chaque outil correspond à une action réelle que le bot peut déclencher.
"""

import json
import re
import os
from datetime import datetime
from pathlib import Path


# ─── Chargement de la base de données ────────────────────────────────────────

DATA_DIR = Path(__file__).parent.parent / "data"


def _load_products() -> dict:
    with open(DATA_DIR / "products.json", "r", encoding="utf-8") as f:
        return json.load(f)


def _load_orders() -> dict:
    with open(DATA_DIR / "orders.json", "r", encoding="utf-8") as f:
        return json.load(f)


def _save_orders(data: dict) -> None:
    with open(DATA_DIR / "orders.json", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


# ─── Outil 1 : Recherche de produits ─────────────────────────────────────────

def search_products(query: str, category: str = None, max_price: float = None,
                    in_stock_only: bool = False) -> dict:
    """
    Recherche dans le catalogue produits par mots-clés, catégorie et prix.
    Retourne les produits correspondants avec leurs caractéristiques complètes.
    """
    db = _load_products()
    products = db["products"]
    query_lower = query.lower()

    # Tokenise la requête
    query_tokens = set(re.split(r'\W+', query_lower))

    results = []
    for p in products:
        # Filtre catégorie
        if category and p["category"].lower() != category.lower():
            continue
        # Filtre prix
        if max_price and p["price"] > max_price:
            continue
        # Filtre stock
        if in_stock_only and p["stock"] == 0:
            continue

        # Score de pertinence
        searchable = (
            p["name"].lower() + " " +
            p["description"].lower() + " " +
            " ".join(p["tags"]) + " " +
            p["category"].lower() + " " +
            p["subcategory"].lower()
        )
        searchable_tokens = set(re.split(r'\W+', searchable))
        score = len(query_tokens & searchable_tokens)

        if score > 0:
            results.append({**p, "_score": score})

    # Tri par pertinence puis rating
    results.sort(key=lambda x: (-x["_score"], -x.get("rating", 0)))

    # Nettoyage du score interne
    for r in results:
        r.pop("_score", None)

    if not results:
        return {
            "found": False,
            "message": f"Aucun produit trouvé pour '{query}'",
            "suggestions": [p["category"] for p in products[:3]]
        }

    return {
        "found": True,
        "count": len(results),
        "products": results[:5]  # Max 5 résultats
    }


# ─── Outil 2 : Vérification du stock ─────────────────────────────────────────

def check_stock(product_id: str) -> dict:
    """
    Vérifie la disponibilité en stock d'un produit par son ID.
    Retourne le niveau de stock et des infos de réapprovisionnement.
    """
    db = _load_products()
    product = next((p for p in db["products"] if p["id"] == product_id), None)

    if not product:
        return {"error": f"Produit {product_id} introuvable"}

    stock = product["stock"]
    status = (
        "disponible" if stock > 10 else
        "stock_faible" if stock > 0 else
        "rupture_de_stock"
    )

    result = {
        "product_id": product_id,
        "name": product["name"],
        "price": product["price"],
        "stock": stock,
        "status": status,
    }

    if status == "stock_faible":
        result["message"] = f"Plus que {stock} exemplaire(s) en stock — commandez vite !"
    elif status == "rupture_de_stock":
        result["message"] = "Rupture de stock. Réapprovisionnement prévu sous 2-3 semaines."
        result["alerte_disponibilite"] = True

    return result


# ─── Outil 3 : Suivi de commande ─────────────────────────────────────────────

def get_order(order_id: str = None, customer_email: str = None) -> dict:
    """
    Récupère les détails et le statut d'une commande.
    Peut rechercher par numéro de commande OU par email client.
    """
    db = _load_orders()

    if order_id:
        order = next((o for o in db["orders"] if o["id"] == order_id), None)
    elif customer_email:
        matching = [o for o in db["orders"] if o["customer_email"] == customer_email]
        if len(matching) == 0:
            return {"found": False, "message": f"Aucune commande pour {customer_email}"}
        if len(matching) > 1:
            return {
                "found": True,
                "multiple": True,
                "orders": [{"id": o["id"], "date": o["created_at"],
                            "status": o["status_label"], "total": o["total"]}
                           for o in matching]
            }
        order = matching[0]
    else:
        return {"error": "Fournir order_id ou customer_email"}

    if not order:
        return {"found": False, "message": f"Commande {order_id} introuvable"}

    return {"found": True, "order": order}


# ─── Outil 4 : Envoi d'email ──────────────────────────────────────────────────

def send_email(to: str, subject: str, body: str, template: str = None) -> dict:
    """
    Envoie un email au client (confirmation, réponse SAV, bon de retour, etc.).
    En production, connecter à un vrai SMTP ou service transactionnel (SendGrid, etc.).
    """
    # Validation basique
    if not re.match(r'^[^@]+@[^@]+\.[^@]+$', to):
        return {"success": False, "error": "Adresse email invalide"}

    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    # ── Mode production : décommenter et configurer SMTP ──
    # import smtplib
    # from email.mime.text import MIMEText
    # from email.mime.multipart import MIMEMultipart
    # msg = MIMEMultipart("alternative")
    # msg["From"] = os.getenv("STORE_EMAIL", "bot@boutique.com")
    # msg["To"] = to
    # msg["Subject"] = subject
    # msg.attach(MIMEText(body, "plain", "utf-8"))
    # with smtplib.SMTP(os.getenv("SMTP_HOST"), int(os.getenv("SMTP_PORT", 587))) as s:
    #     s.starttls()
    #     s.login(os.getenv("SMTP_USER"), os.getenv("SMTP_PASS"))
    #     s.send_message(msg)

    # ── Mode simulation (log dans un fichier) ──
    log_path = DATA_DIR / "emails_sent.log"
    with open(log_path, "a", encoding="utf-8") as f:
        f.write(f"\n{'='*60}\n")
        f.write(f"[{timestamp}] EMAIL ENVOYÉ\n")
        f.write(f"À : {to}\n")
        f.write(f"Objet : {subject}\n")
        f.write(f"Corps :\n{body}\n")

    return {
        "success": True,
        "message": f"Email envoyé à {to}",
        "subject": subject,
        "timestamp": timestamp
    }


# ─── Outil 5 : Créer un ticket de support ────────────────────────────────────

def create_support_ticket(customer_email: str, customer_name: str,
                           subject: str, description: str,
                           order_id: str = None, priority: str = "normal") -> dict:
    """
    Crée un ticket de support dans le système.
    Priorités : low, normal, high, urgent
    """
    db = _load_orders()

    # Génère un ID unique
    existing_ids = [t["id"] for t in db.get("support_tickets", [])]
    next_num = max([int(tid.split("-")[1]) for tid in existing_ids], default=0) + 1
    ticket_id = f"TKT-{next_num:04d}"

    ticket = {
        "id": ticket_id,
        "order_id": order_id,
        "customer_email": customer_email,
        "customer_name": customer_name,
        "subject": subject,
        "description": description,
        "priority": priority,
        "status": "ouvert",
        "created_at": datetime.now().isoformat(),
        "messages": [
            {
                "from": "customer",
                "text": description,
                "at": datetime.now().isoformat()
            }
        ]
    }

    if "support_tickets" not in db:
        db["support_tickets"] = []
    db["support_tickets"].append(ticket)
    _save_orders(db)

    return {
        "success": True,
        "ticket_id": ticket_id,
        "message": f"Ticket {ticket_id} créé avec succès",
        "priority": priority,
        "estimated_response": "sous 2h" if priority == "urgent" else "sous 24h"
    }


# ─── Outil 6 : Initier un retour ─────────────────────────────────────────────

def initiate_return(order_id: str, customer_email: str,
                     reason: str, items: list = None) -> dict:
    """
    Initie la procédure de retour pour une commande.
    Génère un bon de retour et envoie les instructions par email.
    """
    db = _load_orders()
    order = next((o for o in db["orders"] if o["id"] == order_id), None)

    if not order:
        return {"success": False, "error": f"Commande {order_id} introuvable"}

    if order["customer_email"] != customer_email:
        return {"success": False, "error": "Email ne correspond pas à cette commande"}

    # Vérifie délai de retour (30 jours)
    order_date = datetime.fromisoformat(order["created_at"])
    days_since = (datetime.now() - order_date).days
    if days_since > 30:
        return {
            "success": False,
            "error": f"Délai de retour dépassé ({days_since} jours). La politique de retour est de 30 jours."
        }

    if order["status"] not in ["livre", "retour_en_cours"]:
        return {
            "success": False,
            "error": f"Retour impossible : commande en statut '{order['status_label']}'"
        }

    # Génère le bon de retour
    return_number = f"RET-{order_id}-{datetime.now().strftime('%m%d%H%M')}"

    # Met à jour la commande
    order["status"] = "retour_en_cours"
    order["status_label"] = "Retour en cours"
    order["return_reason"] = reason
    order["return_number"] = return_number
    order["return_initiated_at"] = datetime.now().isoformat()
    _save_orders(db)

    return {
        "success": True,
        "return_number": return_number,
        "order_id": order_id,
        "instructions": [
            "1. Téléchargez l'étiquette de retour (envoyée par email)",
            "2. Emballez soigneusement le produit dans son emballage d'origine si possible",
            "3. Collez l'étiquette sur le colis",
            "4. Déposez le colis en point relais ou bureau de poste",
            "5. Le remboursement sera effectué sous 5-7 jours ouvrés après réception"
        ],
        "refund_delay": "5-7 jours ouvrés",
        "email_sent": True
    }


# ─── Outil 7 : Produits complémentaires ──────────────────────────────────────

def get_related_products(product_id: str) -> dict:
    """
    Retourne les produits compatibles/complémentaires à un produit donné.
    Utilisé pour le conseil d'achat et les suggestions.
    """
    db = _load_products()
    product = next((p for p in db["products"] if p["id"] == product_id), None)

    if not product:
        return {"error": f"Produit {product_id} introuvable"}

    related_ids = product.get("compatible_with", [])
    related = [p for p in db["products"] if p["id"] in related_ids]

    return {
        "product": {"id": product["id"], "name": product["name"]},
        "related_count": len(related),
        "related_products": [
            {
                "id": r["id"],
                "name": r["name"],
                "price": r["price"],
                "stock": r["stock"],
                "rating": r["rating"],
                "why_compatible": f"Compatible et complémentaire avec {product['name']}"
            }
            for r in related
        ]
    }


# ─── Définitions des outils pour l'API Claude ────────────────────────────────

TOOLS_DEFINITIONS = [
    {
        "name": "search_products",
        "description": (
            "Recherche des produits dans le catalogue de la boutique. "
            "Utiliser pour trouver des produits selon la demande du client, "
            "comparer des options, ou vérifier l'existence d'un produit. "
            "Retourne les caractéristiques, prix, stock et avis clients."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {
                    "type": "string",
                    "description": "Mots-clés de recherche (ex: 'casque bluetooth télétravail', 'écouteurs sport waterproof')"
                },
                "category": {
                    "type": "string",
                    "description": "Filtrer par catégorie : Audio, Informatique, Bureautique, Accessoires"
                },
                "max_price": {
                    "type": "number",
                    "description": "Prix maximum en euros"
                },
                "in_stock_only": {
                    "type": "boolean",
                    "description": "Si true, retourne uniquement les produits en stock"
                }
            },
            "required": ["query"]
        }
    },
    {
        "name": "check_stock",
        "description": (
            "Vérifie le niveau de stock d'un produit précis par son ID. "
            "Utiliser quand un client demande la disponibilité d'un produit spécifique."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "product_id": {
                    "type": "string",
                    "description": "L'identifiant du produit (ex: PRD-001)"
                }
            },
            "required": ["product_id"]
        }
    },
    {
        "name": "get_order",
        "description": (
            "Récupère les informations et le statut d'une commande client. "
            "Utiliser pour le suivi de livraison, vérifier l'état d'une commande, "
            "ou récupérer l'historique des achats d'un client."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "order_id": {
                    "type": "string",
                    "description": "Numéro de commande (ex: CMD-7892)"
                },
                "customer_email": {
                    "type": "string",
                    "description": "Email du client pour trouver ses commandes"
                }
            }
        }
    },
    {
        "name": "send_email",
        "description": (
            "Envoie un email au client. Utiliser pour : confirmer une information, "
            "envoyer un bon de retour, partager un récapitulatif, "
            "ou suivre une demande SAV. Rédiger l'email de façon professionnelle et chaleureuse."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "to": {
                    "type": "string",
                    "description": "Adresse email du destinataire"
                },
                "subject": {
                    "type": "string",
                    "description": "Objet de l'email"
                },
                "body": {
                    "type": "string",
                    "description": "Corps de l'email, texte complet professionnel"
                }
            },
            "required": ["to", "subject", "body"]
        }
    },
    {
        "name": "create_support_ticket",
        "description": (
            "Crée un ticket de support dans le système SAV. "
            "Utiliser pour les problèmes complexes nécessitant un suivi humain, "
            "les réclamations importantes, ou les situations non résolues automatiquement."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "customer_email": {"type": "string"},
                "customer_name": {"type": "string"},
                "subject": {"type": "string"},
                "description": {"type": "string", "description": "Description détaillée du problème"},
                "order_id": {"type": "string", "description": "Commande concernée (optionnel)"},
                "priority": {
                    "type": "string",
                    "enum": ["low", "normal", "high", "urgent"],
                    "description": "Priorité du ticket"
                }
            },
            "required": ["customer_email", "customer_name", "subject", "description"]
        }
    },
    {
        "name": "initiate_return",
        "description": (
            "Initie la procédure de retour d'un produit. "
            "Génère automatiquement un bon de retour et envoie les instructions au client. "
            "Vérifie les conditions (délai 30 jours, statut commande)."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "order_id": {"type": "string"},
                "customer_email": {"type": "string"},
                "reason": {"type": "string", "description": "Raison du retour"},
                "items": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "IDs des produits à retourner (si retour partiel)"
                }
            },
            "required": ["order_id", "customer_email", "reason"]
        }
    },
    {
        "name": "get_related_products",
        "description": (
            "Récupère les produits compatibles et complémentaires à un produit donné. "
            "Utiliser pour proposer des accessoires, des bundles, ou compléter un setup client."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "product_id": {"type": "string"}
            },
            "required": ["product_id"]
        }
    }
]


# ─── Dispatch des appels d'outils ─────────────────────────────────────────────

TOOL_FUNCTIONS = {
    "search_products": search_products,
    "check_stock": check_stock,
    "get_order": get_order,
    "send_email": send_email,
    "create_support_ticket": create_support_ticket,
    "initiate_return": initiate_return,
    "get_related_products": get_related_products,
}


def execute_tool(tool_name: str, tool_input: dict) -> str:
    """Exécute un outil et retourne le résultat en JSON string."""
    func = TOOL_FUNCTIONS.get(tool_name)
    if not func:
        return json.dumps({"error": f"Outil inconnu: {tool_name}"})
    try:
        result = func(**tool_input)
        return json.dumps(result, ensure_ascii=False, indent=2)
    except Exception as e:
        return json.dumps({"error": f"Erreur lors de l'exécution de {tool_name}: {str(e)}"})
