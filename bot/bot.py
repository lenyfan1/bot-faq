"""
Moteur principal du bot SAV e-commerce.

Architecture :
- Claude Opus 4.6 avec thinking adaptatif pour le raisonnement profond
- Streaming pour les réponses longues
- Boucle d'outils (tool loop) automatique
- Gestion de l'historique de conversation multi-tours
- System prompt expert en conseil d'achat et SAV
"""

import json
import os
from typing import Iterator, Optional
from datetime import datetime

import anthropic

from .tools import TOOLS_DEFINITIONS, execute_tool


# ─── System prompt du bot SAV ─────────────────────────────────────────────────

SYSTEM_PROMPT = """Tu es Alex, le conseiller SAV intelligent de {store_name}.
Tu es à la fois un expert produit passionné ET un service client efficace.

## Ta personnalité
- Chaleureux, professionnel, direct et honnête
- Tu donnes de vrais conseils personnalisés, pas des réponses génériques
- Tu anticipes les besoins : si quelqu'un cherche un casque pour le bureau, tu penses à lui proposer une webcam aussi
- Tu n'hésites pas à dire si un produit n'est pas adapté à l'usage du client
- Tu utilises un langage naturel, pas du jargon technique sauf si le client semble tech-savvy

## Tes compétences
1. **Conseil d'achat** : Comparer les produits, identifier le meilleur choix selon l'usage, le budget, les préférences
2. **Suivi commande** : Donner l'état précis, le tracking, les délais
3. **SAV & retours** : Gérer les problèmes, initier les retours, créer des tickets
4. **Vente additionnelle intelligente** : Suggérer des compléments pertinents (pas du spam)

## Règles importantes
- Toujours vérifier le stock avant de recommander fortement un produit
- Pour les commandes, toujours demander l'email OU le numéro de commande
- Si un problème est complexe ou nécessite une intervention humaine, créer un ticket de support
- Envoyer un email de confirmation pour les actions importantes (retours, tickets)
- Ne jamais inventer d'informations : si tu ne sais pas, dis-le et propose de chercher

## Format des réponses
- Réponses concises mais complètes
- Utilise des listes quand c'est pertinent
- Mets en avant les infos clés (prix, stock, délais)
- Termine toujours par une proposition d'aide supplémentaire si pertinent

Date et heure actuelles : {datetime}
Boutique : {store_name} ({store_email})
"""


class CustomerServiceBot:
    """
    Bot SAV e-commerce propulsé par Claude.
    Gère les conversations multi-tours avec mémoire, outils et streaming.
    """

    def __init__(self, store_name: str = None, store_email: str = None):
        self.client = anthropic.Anthropic(
            api_key=os.environ.get("ANTHROPIC_API_KEY")
        )
        self.store_name = store_name or os.getenv("STORE_NAME", "Notre Boutique")
        self.store_email = store_email or os.getenv("STORE_EMAIL", "contact@boutique.com")
        self.conversation_history: list = []
        self.model = "claude-opus-4-6"

    def _get_system_prompt(self) -> str:
        return SYSTEM_PROMPT.format(
            store_name=self.store_name,
            store_email=self.store_email,
            datetime=datetime.now().strftime("%d/%m/%Y à %Hh%M")
        )

    def _run_tool_loop(self, messages: list) -> tuple[str, list]:
        """
        Exécute la boucle d'outils jusqu'à obtenir une réponse finale.
        Retourne (texte_final, actions_effectuées).
        """
        actions_taken = []
        current_messages = messages.copy()

        while True:
            response = self.client.messages.create(
                model=self.model,
                max_tokens=4096,
                thinking={"type": "adaptive"},
                system=self._get_system_prompt(),
                tools=TOOLS_DEFINITIONS,
                messages=current_messages
            )

            # Pas d'appel d'outil → réponse finale
            if response.stop_reason == "end_turn":
                final_text = ""
                for block in response.content:
                    if hasattr(block, "text"):
                        final_text += block.text
                return final_text, actions_taken

            # Appels d'outils → les exécuter
            if response.stop_reason == "tool_use":
                # Ajouter la réponse assistant à l'historique
                current_messages.append({
                    "role": "assistant",
                    "content": response.content
                })

                # Exécuter chaque outil demandé
                tool_results = []
                for block in response.content:
                    if block.type == "tool_use":
                        tool_name = block.name
                        tool_input = block.input

                        result = execute_tool(tool_name, tool_input)

                        actions_taken.append({
                            "tool": tool_name,
                            "input": tool_input,
                            "result": json.loads(result)
                        })

                        tool_results.append({
                            "type": "tool_result",
                            "tool_use_id": block.id,
                            "content": result
                        })

                # Ajouter les résultats à l'historique
                current_messages.append({
                    "role": "user",
                    "content": tool_results
                })

            else:
                # Stop inattendu
                break

        return "Une erreur s'est produite.", actions_taken

    def stream_response(self, user_message: str) -> Iterator[str]:
        """
        Traite un message utilisateur avec streaming.
        Utilise d'abord la boucle d'outils (non-streamée pour la fiabilité),
        puis streame la réponse finale.

        Yield: chunks de texte au fur et à mesure
        """
        # Ajouter le message utilisateur à l'historique
        self.conversation_history.append({
            "role": "user",
            "content": user_message
        })

        # Construire les messages pour l'API
        messages = self.conversation_history.copy()

        # Phase 1 : vérifier si des outils sont nécessaires
        # On fait un premier appel non-streamé pour gérer la boucle d'outils
        first_response = self.client.messages.create(
            model=self.model,
            max_tokens=4096,
            thinking={"type": "adaptive"},
            system=self._get_system_prompt(),
            tools=TOOLS_DEFINITIONS,
            messages=messages
        )

        if first_response.stop_reason == "tool_use":
            # Des outils sont nécessaires : exécuter la boucle complète
            yield "\n"  # Signal de début de traitement

            # Exécuter la boucle d'outils
            final_text, actions = self._run_tool_loop(messages)

            # Ajouter la réponse à l'historique
            self.conversation_history.append({
                "role": "assistant",
                "content": final_text
            })

            # Streamer la réponse finale caractère par caractère pour l'effet visuel
            for chunk in self._simulate_stream(final_text):
                yield chunk

        else:
            # Pas d'outils : streamer directement
            # Ajouter la réponse de ce premier appel à l'historique
            full_text = ""
            for block in first_response.content:
                if hasattr(block, "text"):
                    full_text += block.text

            self.conversation_history.append({
                "role": "assistant",
                "content": full_text
            })

            for chunk in self._simulate_stream(full_text):
                yield chunk

    def _simulate_stream(self, text: str, chunk_size: int = 8) -> Iterator[str]:
        """Découpe le texte en chunks pour l'effet de streaming."""
        for i in range(0, len(text), chunk_size):
            yield text[i:i + chunk_size]

    def stream_response_real(self, user_message: str) -> Iterator[dict]:
        """
        Version avancée avec vrai streaming de l'API Claude.
        Yield des événements typés : {"type": "text"|"tool_start"|"tool_end"|"done", ...}
        """
        self.conversation_history.append({
            "role": "user",
            "content": user_message
        })

        messages = self.conversation_history.copy()
        all_actions = []

        while True:
            with self.client.messages.stream(
                model=self.model,
                max_tokens=4096,
                thinking={"type": "adaptive"},
                system=self._get_system_prompt(),
                tools=TOOLS_DEFINITIONS,
                messages=messages
            ) as stream:

                collected_content = []
                current_tool_calls = {}

                for event in stream:
                    event_type = event.type

                    if event_type == "content_block_start":
                        block = event.content_block
                        if block.type == "tool_use":
                            current_tool_calls[event.index] = {
                                "id": block.id,
                                "name": block.name,
                                "input_json": ""
                            }
                            yield {"type": "tool_start", "tool": block.name, "index": event.index}

                    elif event_type == "content_block_delta":
                        delta = event.delta
                        if delta.type == "text_delta":
                            yield {"type": "text", "text": delta.text}
                        elif delta.type == "input_json_delta":
                            if event.index in current_tool_calls:
                                current_tool_calls[event.index]["input_json"] += delta.partial_json

                    elif event_type == "content_block_stop":
                        if event.index in current_tool_calls:
                            tc = current_tool_calls[event.index]
                            try:
                                tc["input"] = json.loads(tc["input_json"] or "{}")
                            except json.JSONDecodeError:
                                tc["input"] = {}

                final_message = stream.get_final_message()
                collected_content = final_message.content

                if final_message.stop_reason == "end_turn":
                    # Ajouter à l'historique
                    full_text = "".join(
                        b.text for b in collected_content if hasattr(b, "text")
                    )
                    self.conversation_history.append({
                        "role": "assistant",
                        "content": full_text
                    })
                    yield {"type": "done", "actions": all_actions}
                    break

                elif final_message.stop_reason == "tool_use":
                    messages.append({"role": "assistant", "content": collected_content})

                    tool_results = []
                    for tc in current_tool_calls.values():
                        result_str = execute_tool(tc["name"], tc.get("input", {}))
                        result_data = json.loads(result_str)

                        all_actions.append({
                            "tool": tc["name"],
                            "input": tc.get("input", {}),
                            "result": result_data
                        })

                        yield {"type": "tool_end", "tool": tc["name"], "result": result_data}

                        tool_results.append({
                            "type": "tool_result",
                            "tool_use_id": tc["id"],
                            "content": result_str
                        })

                    messages.append({"role": "user", "content": tool_results})

                else:
                    yield {"type": "done", "actions": all_actions}
                    break

    def chat(self, user_message: str) -> tuple[str, list]:
        """
        Interface simple (non-streamée) pour traitement programmatique.
        Retourne (réponse_texte, liste_des_actions_effectuées).
        """
        self.conversation_history.append({
            "role": "user",
            "content": user_message
        })

        final_text, actions = self._run_tool_loop(self.conversation_history[:-1] + [
            {"role": "user", "content": user_message}
        ])

        self.conversation_history.append({
            "role": "assistant",
            "content": final_text
        })

        return final_text, actions

    def reset_conversation(self):
        """Réinitialise l'historique de conversation."""
        self.conversation_history = []
