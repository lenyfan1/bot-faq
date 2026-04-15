"""
Moteur Arbitre Central — Mode Arbitre FC 23

L'arbitre central (le joueur) est assisté par Claude pour :
- Analyser les événements de jeu
- Recevoir une aide à la décision (sans imposer la décision)
- Gérer les interactions avec AR1, AR2 et la VAR
- Suivre la cohérence des décisions sur l'ensemble du match
"""

from dataclasses import dataclass
from typing import Optional
import anthropic

from .match_events import MatchEvent, EventType, CardType, MatchState, PlayerInfo
from .assistant_referees import AssistantRefereePanel, AROpinion
from .var_system import VARSystem, VARCheckType, VARDecision, VARVerdict


@dataclass
class RefereeDecision:
    """Décision prise par l'arbitre central (le joueur)."""
    event: MatchEvent
    action: str                        # Description de la décision
    card_issued: CardType = CardType.NONE
    player_carded: Optional[PlayerInfo] = None
    penalty_awarded: bool = False
    goal_allowed: bool = False
    goal_disallowed: bool = False
    var_consulted: bool = False
    ar_consulted: bool = False
    explanation: str = ""


class RefereeEngine:
    """
    Moteur principal du mode arbitre.

    Orchestre l'ensemble du mode : événements de match, consultation AR,
    revue VAR, aide à la décision via Claude, et historique des décisions.
    """

    SYSTEM_PROMPT = """Tu es un expert en arbitrage football de haut niveau,
connaissant parfaitement les Lois du Jeu IFAB. Tu assistes un arbitre central
(le joueur) dans le jeu FC 23 Mode Arbitre.

Ton rôle :
- Analyser objectivement chaque situation de jeu
- Expliquer les règles applicables de façon claire et concise
- Présenter les différentes options de décision avec leurs conséquences
- Ne PAS décider à la place du joueur — tu es son conseiller, pas son remplaçant
- Tenir compte du contexte du match (score, minute, cartons existants)
- Utiliser un vocabulaire d'arbitrage professionnel

Tu t'exprimes toujours en français, de façon concise et structurée.
"""

    def __init__(self, match_state: MatchState, api_key: Optional[str] = None):
        self.match_state = match_state
        self.client = anthropic.Anthropic(api_key=api_key) if api_key else anthropic.Anthropic()
        self.ar_panel = AssistantRefereePanel()
        self.var_system = VARSystem(api_key=api_key)
        self.decisions_history: list[RefereeDecision] = []
        self.conversation_history: list[dict] = []

    # ── API publique ──────────────────────────────────────────────────────────

    def present_situation(self, event: MatchEvent) -> str:
        """
        Présente une situation à l'arbitre (joueur) et fournit
        une analyse initiale ainsi que les options disponibles.
        """
        context = self._build_match_context(event)
        user_msg = f"""Situation à {event.minute}' :

{event.description}

{context}

Analysez cette situation et présentez-moi :
1. Les règles applicables
2. Les options de décision disponibles (avec leur justification)
3. Les éléments clés à considérer
4. Si la consultation AR ou VAR serait utile

Soyez concis et professionnel."""

        response = self._chat(user_msg)
        return response

    def consult_assistant_referees(
        self, event: MatchEvent, ar_zone: Optional[str]
    ) -> tuple[dict[str, AROpinion], str]:
        """
        Consulte AR1 et AR2 via radio et retourne leurs avis + synthèse Claude.
        """
        opinions = self.ar_panel.consult(event, ar_zone)
        formatted = self.ar_panel.format_opinions(opinions)

        synthesis_msg = f"""Les arbitres assistants ont donné les avis suivants :

{formatted}

Faites une synthèse de ces avis en 2-3 phrases et indiquez comment ils
influencent les options de décision."""

        synthesis = self._chat(synthesis_msg)
        return opinions, synthesis

    def request_var(
        self,
        event: MatchEvent,
        check_type: VARCheckType,
        referee_initial_decision: str,
        ar_opinions: Optional[dict] = None,
    ) -> tuple[VARDecision, str]:
        """
        Initie une revue VAR et retourne la décision + commentaire Claude.
        """
        var_decision = self.var_system.request_review(
            event, check_type, referee_initial_decision, ar_opinions
        )
        formatted_var = self.var_system.format_decision(var_decision)

        var_msg = f"""La revue VAR vient de se terminer :

{formatted_var}

En tant que conseiller arbitral, expliquez-moi :
1. Ce que le VAR recommande concrètement
2. Comment appliquer cette recommandation sur le terrain
3. Ce que je dois annoncer aux joueurs et équipes"""

        commentary = self._chat(var_msg)
        return var_decision, commentary

    def record_decision(
        self,
        event: MatchEvent,
        action: str,
        card: CardType = CardType.NONE,
        player_carded: Optional[PlayerInfo] = None,
        penalty_awarded: bool = False,
        goal_allowed: bool = False,
        goal_disallowed: bool = False,
        var_consulted: bool = False,
        ar_consulted: bool = False,
        explanation: str = "",
    ) -> str:
        """
        Enregistre la décision finale de l'arbitre (joueur) et
        demande à Claude une évaluation de cette décision.
        """
        decision = RefereeDecision(
            event=event,
            action=action,
            card_issued=card,
            player_carded=player_carded,
            penalty_awarded=penalty_awarded,
            goal_allowed=goal_allowed,
            goal_disallowed=goal_disallowed,
            var_consulted=var_consulted,
            ar_consulted=ar_consulted,
            explanation=explanation,
        )
        self.decisions_history.append(decision)

        # Appliquer les effets en jeu
        if player_carded and card != CardType.NONE:
            self.match_state.add_card(player_carded, card)
        if goal_allowed and event.player_responsible:
            team = event.player_responsible.team
            self.match_state.add_goal(team)

        eval_msg = f"""L'arbitre central (le joueur) vient de prendre la décision suivante :

ACTION : {action}
{f"Carton : {card.value} → {player_carded}" if card != CardType.NONE else ""}
{f"Penalty accordé" if penalty_awarded else ""}
{f"But validé" if goal_allowed else ""}
{f"But annulé" if goal_disallowed else ""}
Explication du joueur : {explanation or "(aucune)"}

Évaluez cette décision en 2-3 phrases : était-elle correcte selon les Lois du Jeu ?
Quels points positifs ou améliorations éventuelles ?
Terminez par un encouragement pour la suite du match."""

        evaluation = self._chat(eval_msg)
        return evaluation

    def get_match_summary(self) -> str:
        """Retourne un résumé de fin de match avec évaluation arbitrale."""
        cards_summary = "\n".join(
            f"  - {c['card'].value} → {c['player']} ({c['minute']}')"
            for c in self.match_state.cards_issued
        ) or "  Aucun carton"

        decisions_summary = "\n".join(
            f"  - {d.event.minute}' | {d.event.event_type.value} | {d.action}"
            for d in self.decisions_history
        ) or "  Aucune décision majeure"

        summary_msg = f"""Le match est terminé. Voici le bilan :

SCORE : {self.match_state.score_str()}

CARTONS DISTRIBUÉS :
{cards_summary}

DÉCISIONS MAJEURES ({len(self.decisions_history)}) :
{decisions_summary}

VAR consultée : {len(self.var_system.reviews_history)} fois
AR consultés : {sum(1 for d in self.decisions_history if d.ar_consulted)} fois

Faites une évaluation complète de la prestation arbitrale :
1. Note globale sur 10
2. Points forts
3. Points à améliorer
4. Commentaire final"""

        return self._chat(summary_msg)

    # ── Méthodes internes ─────────────────────────────────────────────────────

    def _build_match_context(self, event: MatchEvent) -> str:
        """Construit le contexte de match pour Claude."""
        cards_str = ""
        if self.match_state.cards_issued:
            cards_str = "Cartons précédents : " + ", ".join(
                f"{c['card'].value}→{c['player'].name}" for c in self.match_state.cards_issued
            )

        return (
            f"Contexte : {self.match_state.score_str()} | "
            f"Temps : {self.match_state.time_str()} | "
            f"Mi-temps : {self.match_state.half}\n"
            f"{cards_str}"
        )

    def _chat(self, user_message: str) -> str:
        """Envoie un message à Claude en maintenant l'historique de conversation."""
        self.conversation_history.append({"role": "user", "content": user_message})

        response = self.client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=800,
            system=self.SYSTEM_PROMPT,
            messages=self.conversation_history,
        )

        assistant_msg = response.content[0].text
        self.conversation_history.append({"role": "assistant", "content": assistant_msg})
        return assistant_msg

    def reset_conversation(self):
        """Réinitialise l'historique de conversation (nouveau match ou scénario)."""
        self.conversation_history = []
