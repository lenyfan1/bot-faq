"""
Traitement des emails entrants par le bot SAV.

Ce module analyse les emails reçus des clients et les traite automatiquement :
- Extraction des infos clés (numéro de commande, email, intention)
- Catégorisation de la demande
- Déclenchement des actions appropriées
- Génération de la réponse email

Usage:
    handler = EmailHandler(bot)
    response = handler.process_email(email_data)
"""

import json
import os
from typing import Optional
from datetime import datetime

import anthropic

from .tools import TOOLS_DEFINITIONS, execute_tool


# Prompt spécialisé pour l'analyse d'emails
EMAIL_ANALYSIS_PROMPT = """Tu es un système d'analyse d'emails SAV.
Analyse cet email client et extrait les informations clés.

Retourne un JSON avec :
{
  "intent": "suivi_commande|retour|probleme_produit|conseil_achat|information|autre",
  "urgency": "low|normal|high|urgent",
  "order_id": "CMD-XXXX ou null",
  "customer_name": "nom ou null",
  "customer_email": "email ou null",
  "summary": "résumé en 1 phrase de la demande"
}

Email à analyser :
"""

EMAIL_RESPONSE_PROMPT = """Tu es Alex, le conseiller SAV de {store_name}.
Tu dois rédiger une réponse professionnelle et personnalisée à cet email client.

Contexte de l'email :
{context}

Actions déjà effectuées :
{actions}

Règles pour la réponse :
- Commence par une salutation personnalisée
- Réponds directement à la demande
- Mentionne les actions que tu as effectuées (suivi créé, retour initié, etc.)
- Sois chaleureux mais professionnel
- Termine avec une invitation à recontacter si besoin
- Signe : "Alex, Service Client {store_name}"

Rédige l'email de réponse complet (objet + corps) :
"""


class EmailHandler:
    """
    Gère le traitement automatique des emails entrants.
    Analyse, catégorise et traite les demandes client par email.
    """

    def __init__(self, store_name: str = None, store_email: str = None):
        self.client = anthropic.Anthropic(
            api_key=os.environ.get("ANTHROPIC_API_KEY")
        )
        self.store_name = store_name or os.getenv("STORE_NAME", "Notre Boutique")
        self.store_email = store_email or os.getenv("STORE_EMAIL", "contact@boutique.com")
        self.model = "claude-opus-4-6"

    def analyze_email(self, email_content: str) -> dict:
        """
        Analyse un email entrant et extrait les informations structurées.
        Utilise Claude avec thinking adaptatif pour bien comprendre l'intention.
        """
        response = self.client.messages.create(
            model=self.model,
            max_tokens=1024,
            thinking={"type": "adaptive"},
            messages=[{
                "role": "user",
                "content": EMAIL_ANALYSIS_PROMPT + email_content
            }]
        )

        # Extraire le JSON de la réponse
        text = ""
        for block in response.content:
            if hasattr(block, "text"):
                text += block.text

        # Parser le JSON
        import re
        json_match = re.search(r'\{.*\}', text, re.DOTALL)
        if json_match:
            try:
                return json.loads(json_match.group())
            except json.JSONDecodeError:
                pass

        # Fallback si parsing échoue
        return {
            "intent": "autre",
            "urgency": "normal",
            "order_id": None,
            "customer_name": None,
            "customer_email": None,
            "summary": "Email reçu - analyse manuelle requise"
        }

    def process_email(self, email_data: dict) -> dict:
        """
        Traite un email entrant de bout en bout.

        Args:
            email_data: {
                "from": "client@email.com",
                "subject": "...",
                "body": "...",
                "received_at": "2024-01-09T..."  # optionnel
            }

        Returns:
            {
                "analysis": {...},
                "actions_taken": [...],
                "response_subject": "...",
                "response_body": "...",
                "should_send": True/False
            }
        """
        from_email = email_data.get("from", "")
        subject = email_data.get("subject", "")
        body = email_data.get("body", "")
        full_email = f"De : {from_email}\nObjet : {subject}\n\n{body}"

        # Étape 1 : Analyser l'email
        analysis = self.analyze_email(full_email)
        # Utiliser l'email de l'en-tête si non extrait
        if not analysis.get("customer_email") and from_email:
            analysis["customer_email"] = from_email

        actions_taken = []
        context_parts = [f"Demande client : {analysis['summary']}"]

        # Étape 2 : Traiter selon l'intention
        intent = analysis.get("intent", "autre")

        if intent == "suivi_commande":
            actions_taken.extend(
                self._handle_order_tracking(analysis, context_parts)
            )

        elif intent == "retour":
            actions_taken.extend(
                self._handle_return_request(analysis, full_email, context_parts)
            )

        elif intent == "conseil_achat":
            actions_taken.extend(
                self._handle_purchase_advice(full_email, context_parts)
            )

        elif intent == "probleme_produit":
            actions_taken.extend(
                self._handle_product_issue(analysis, full_email, context_parts)
            )

        else:
            # Créer un ticket pour traitement humain
            if analysis.get("customer_email") and analysis.get("customer_name"):
                from .tools import create_support_ticket
                result = create_support_ticket(
                    customer_email=analysis["customer_email"],
                    customer_name=analysis.get("customer_name", "Client"),
                    subject=subject or "Demande générale",
                    description=body,
                    order_id=analysis.get("order_id"),
                    priority=analysis.get("urgency", "normal")
                )
                actions_taken.append({"action": "ticket_created", "result": result})
                context_parts.append(f"Ticket créé : {result.get('ticket_id')}")

        # Étape 3 : Générer la réponse email
        response_subject, response_body = self._generate_email_response(
            analysis, actions_taken, context_parts, subject
        )

        return {
            "analysis": analysis,
            "actions_taken": actions_taken,
            "response_subject": response_subject,
            "response_body": response_body,
            "should_send": True,
            "processed_at": datetime.now().isoformat()
        }

    def _handle_order_tracking(self, analysis: dict, context_parts: list) -> list:
        """Gère les demandes de suivi de commande."""
        actions = []
        from .tools import get_order

        order_id = analysis.get("order_id")
        customer_email = analysis.get("customer_email")

        result = get_order(
            order_id=order_id,
            customer_email=customer_email if not order_id else None
        )

        if result.get("found"):
            order = result.get("order", {})
            context_parts.append(
                f"Commande {order.get('id')} : {order.get('status_label')}, "
                f"total {order.get('total')}€"
            )
            if order.get("tracking_number"):
                context_parts.append(f"Numéro de suivi : {order['tracking_number']}")
        else:
            context_parts.append("Commande non trouvée dans le système")

        actions.append({"action": "order_lookup", "result": result})
        return actions

    def _handle_return_request(self, analysis: dict, full_email: str,
                                context_parts: list) -> list:
        """Gère les demandes de retour produit."""
        actions = []
        from .tools import initiate_return

        order_id = analysis.get("order_id")
        customer_email = analysis.get("customer_email")

        if order_id and customer_email:
            result = initiate_return(
                order_id=order_id,
                customer_email=customer_email,
                reason="Retour demandé par email"
            )
            if result.get("success"):
                context_parts.append(
                    f"Retour initié : {result.get('return_number')}. "
                    f"Remboursement sous {result.get('refund_delay')}."
                )
            else:
                context_parts.append(f"Retour impossible : {result.get('error')}")
            actions.append({"action": "return_initiated", "result": result})
        else:
            context_parts.append(
                "Retour demandé mais numéro de commande manquant. "
                "Ticket créé pour traitement manuel."
            )
            if customer_email:
                from .tools import create_support_ticket
                ticket_result = create_support_ticket(
                    customer_email=customer_email,
                    customer_name=analysis.get("customer_name", "Client"),
                    subject="Demande de retour",
                    description=full_email,
                    priority="normal"
                )
                actions.append({"action": "ticket_created", "result": ticket_result})

        return actions

    def _handle_purchase_advice(self, full_email: str, context_parts: list) -> list:
        """Gère les demandes de conseil d'achat en cherchant des produits."""
        actions = []
        from .tools import search_products

        # Faire une recherche basée sur le contenu de l'email
        result = search_products(query=full_email[:200], in_stock_only=True)

        if result.get("found"):
            products = result.get("products", [])
            context_parts.append(
                f"{len(products)} produit(s) trouvé(s) en stock correspondant à la demande"
            )
            for p in products[:3]:
                context_parts.append(f"- {p['name']} : {p['price']}€ (note: {p['rating']}/5)")
        else:
            context_parts.append("Aucun produit en stock correspondant exactement")

        actions.append({"action": "product_search", "result": result})
        return actions

    def _handle_product_issue(self, analysis: dict, full_email: str,
                               context_parts: list) -> list:
        """Gère les problèmes produit."""
        actions = []
        from .tools import create_support_ticket

        urgency = analysis.get("urgency", "normal")
        # Problème produit = priorité haute par défaut
        priority = "high" if urgency in ["normal", "low"] else urgency

        if analysis.get("customer_email"):
            result = create_support_ticket(
                customer_email=analysis["customer_email"],
                customer_name=analysis.get("customer_name", "Client"),
                subject="Problème produit",
                description=full_email,
                order_id=analysis.get("order_id"),
                priority=priority
            )
            context_parts.append(
                f"Ticket créé : {result.get('ticket_id')} "
                f"(priorité {priority}, réponse {result.get('estimated_response')})"
            )
            actions.append({"action": "ticket_created", "result": result})

        return actions

    def _generate_email_response(self, analysis: dict, actions: list,
                                   context_parts: list, original_subject: str) -> tuple[str, str]:
        """Génère la réponse email en utilisant Claude."""
        context_str = "\n".join(f"• {c}" for c in context_parts)
        actions_str = json.dumps(
            [{"action": a["action"], "success": a["result"].get("success", a["result"].get("found", True))}
             for a in actions],
            ensure_ascii=False
        ) if actions else "Aucune action automatique"

        prompt = EMAIL_RESPONSE_PROMPT.format(
            store_name=self.store_name,
            context=context_str,
            actions=actions_str
        )

        response = self.client.messages.create(
            model=self.model,
            max_tokens=2048,
            messages=[{
                "role": "user",
                "content": prompt
            }]
        )

        full_response = ""
        for block in response.content:
            if hasattr(block, "text"):
                full_response += block.text

        # Extraire objet et corps
        lines = full_response.strip().split("\n")
        subject_line = lines[0] if lines else ""
        body = "\n".join(lines[1:]).strip() if len(lines) > 1 else full_response

        # Nettoyer l'objet
        subject_line = subject_line.replace("Objet :", "").replace("Sujet :", "").strip()
        if not subject_line:
            prefix = "Re: " if not original_subject.startswith("Re:") else ""
            subject_line = f"{prefix}{original_subject}"

        return subject_line, body
