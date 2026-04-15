"""
Système VAR (Video Assistant Referee) — Mode Arbitre FC 23

Le VAR peut être sollicité pour les situations suivantes (IFAB) :
  1. But / Pas-de-but
  2. Penalty / Pas-de-penalty
  3. Carton rouge direct
  4. Erreur d'identité (mauvais joueur sanctionné)

La revue VAR est propulsée par Claude pour simuler un avis VAR réaliste.
"""

from dataclasses import dataclass
from enum import Enum
from typing import Optional
import anthropic

from .match_events import MatchEvent, EventType, CardType


class VARCheckType(Enum):
    """Catégories de vérification VAR (selon règlement IFAB)."""
    GOAL_OR_NO_GOAL        = "but_ou_pas_de_but"
    PENALTY_OR_NO_PENALTY  = "penalty_ou_pas_de_penalty"
    DIRECT_RED_CARD        = "carton_rouge_direct"
    MISTAKEN_IDENTITY      = "erreur_identité"


class VARVerdict(Enum):
    """Verdict final de la VAR."""
    UPHELD   = "décision_maintenue"
    OVERTURNED = "décision_annulée"
    INCONCLUSIVE = "preuves_insuffisantes"


@dataclass
class VARDecision:
    """Résultat complet d'une revue VAR."""
    check_type: VARCheckType
    verdict: VARVerdict
    reasoning: str          # Explication VAR détaillée
    recommendation: str     # Recommandation concrète à l'arbitre central
    confidence: str         # "claire_erreur" | "marginal" | "insuffisant"
    angle_used: str = "multi-angles"
    frames_reviewed: int = 0
    var_officer: str = "VAR Officiel"


class VARSystem:
    """
    Système VAR utilisant Claude pour simuler les revues vidéo.

    Simule l'analyse VAR avec des revues d'angles multiples et
    génère des recommandations réalistes à l'arbitre central.
    """

    # Types d'événements éligibles à la VAR par catégorie
    VAR_ELIGIBILITY = {
        VARCheckType.GOAL_OR_NO_GOAL: [
            EventType.GOAL, EventType.OFFSIDE_GOAL
        ],
        VARCheckType.PENALTY_OR_NO_PENALTY: [
            EventType.PENALTY_CLAIM, EventType.FOUL_IN_BOX,
            EventType.HANDBALL
        ],
        VARCheckType.DIRECT_RED_CARD: [
            EventType.VIOLENT_CONDUCT, EventType.DANGEROUS_PLAY,
            EventType.FOUL
        ],
        VARCheckType.MISTAKEN_IDENTITY: [
            EventType.DISSENT, EventType.FOUL, EventType.VIOLENT_CONDUCT
        ],
    }

    def __init__(self, api_key: Optional[str] = None):
        self.client = anthropic.Anthropic(api_key=api_key) if api_key else anthropic.Anthropic()
        self.reviews_history: list[VARDecision] = []
        self.var_officer = "Christophe Bréard"

    def is_var_eligible(self, event: MatchEvent) -> tuple[bool, list[VARCheckType]]:
        """Détermine si un événement est éligible à la VAR."""
        eligible_checks = []
        for check_type, event_types in self.VAR_ELIGIBILITY.items():
            if event.event_type in event_types:
                eligible_checks.append(check_type)
        return len(eligible_checks) > 0, eligible_checks

    def request_review(
        self,
        event: MatchEvent,
        check_type: VARCheckType,
        referee_initial_decision: str,
        ar_opinions: Optional[dict] = None,
    ) -> VARDecision:
        """
        Demande une revue VAR pour un événement donné.

        Args:
            event                    : L'événement de jeu à analyser
            check_type               : Le type de vérification VAR demandé
            referee_initial_decision : La décision initiale prise par l'arbitre
            ar_opinions              : Les avis des arbitres assistants (optionnel)
        """
        ar_context = ""
        if ar_opinions:
            ar_lines = []
            for key, op in ar_opinions.items():
                flag = "Drapeau levé" if op.flag_raised else "Pas de drapeau"
                ar_lines.append(
                    f"  - {key} ({op.ar_name}, côté {op.ar_position}): {flag} | "
                    f"Confiance: {op.confidence} | {op.opinion}"
                )
            ar_context = "Avis des arbitres assistants:\n" + "\n".join(ar_lines)

        prompt = self._build_var_prompt(event, check_type, referee_initial_decision, ar_context)
        response_text = self._call_claude(prompt)
        decision = self._parse_var_response(response_text, check_type)
        self.reviews_history.append(decision)
        return decision

    def _build_var_prompt(
        self,
        event: MatchEvent,
        check_type: VARCheckType,
        referee_initial_decision: str,
        ar_context: str,
    ) -> str:
        return f"""Tu es le VAR (Video Assistant Referee) officiel d'un match de football FC 23 / FIFA.
Tu travailles dans la salle VAR et tu analyses les images vidéo depuis plusieurs angles.

CONTEXTE DU MATCH :
- Minute : {event.minute}'
- Zone : {event.zone.value}
- Type d'incident : {event.event_type.value}
- Description : {event.description}
- Joueur responsable : {event.player_responsible or "Non identifié"}
- Joueur victime : {event.player_fouled or "Non identifié"}
- Gravité : {event.severity.value}
- Contact physique : {"Oui" if event.contact_made else "Non"}
- Intentionnel : {"Oui" if event.intentional else "Non / Ambigu"}

DÉCISION INITIALE DE L'ARBITRE CENTRAL :
{referee_initial_decision}

TYPE DE VÉRIFICATION VAR DEMANDÉ :
{check_type.value.replace("_", " ").upper()}

{ar_context}

En tant que VAR, tu dois :
1. Analyser objectivement la situation depuis tes images vidéo multi-angles
2. Appliquer le protocole IFAB : tu n'interviens que s'il y a une "erreur manifeste"
3. Donner un verdict clair : MAINTENU / ANNULÉ / PREUVES INSUFFISANTES
4. Expliquer ton raisonnement de façon concise et professionnelle
5. Formuler une recommandation claire à l'arbitre central

Réponds en format structuré :
VERDICT: [MAINTENU / ANNULÉ / PREUVES INSUFFISANTES]
CONFIANCE: [claire_erreur / marginal / insuffisant]
ANGLES UTILISÉS: [décrire brièvement]
NOMBRE DE FRAMES: [estimation]
ANALYSE: [ton raisonnement détaillé, 2-3 phrases]
RECOMMANDATION: [ta recommandation concrète à l'arbitre central, 1-2 phrases]
"""

    def _call_claude(self, prompt: str) -> str:
        """Appelle Claude pour obtenir l'analyse VAR."""
        message = self.client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=600,
            messages=[{"role": "user", "content": prompt}],
        )
        return message.content[0].text

    def _parse_var_response(self, response: str, check_type: VARCheckType) -> VARDecision:
        """Parse la réponse structurée de Claude pour créer un VARDecision."""
        lines = response.strip().split("\n")
        verdict_str = VARVerdict.INCONCLUSIVE
        confidence = "insuffisant"
        angle_used = "multi-angles"
        frames_reviewed = 0
        analysis_lines = []
        recommendation = ""
        in_analysis = False

        for line in lines:
            line = line.strip()
            if line.startswith("VERDICT:"):
                val = line.split(":", 1)[1].strip().upper()
                if "MAINTENU" in val:
                    verdict_str = VARVerdict.UPHELD
                elif "ANNULÉ" in val or "ANNULE" in val:
                    verdict_str = VARVerdict.OVERTURNED
                else:
                    verdict_str = VARVerdict.INCONCLUSIVE
            elif line.startswith("CONFIANCE:"):
                confidence = line.split(":", 1)[1].strip()
            elif line.startswith("ANGLES"):
                angle_used = line.split(":", 1)[1].strip() if ":" in line else "multi-angles"
            elif line.startswith("NOMBRE DE FRAMES"):
                try:
                    frames_reviewed = int("".join(filter(str.isdigit, line.split(":", 1)[1])))
                except Exception:
                    frames_reviewed = 0
            elif line.startswith("ANALYSE:"):
                in_analysis = True
                val = line.split(":", 1)[1].strip()
                if val:
                    analysis_lines.append(val)
            elif line.startswith("RECOMMANDATION:"):
                in_analysis = False
                recommendation = line.split(":", 1)[1].strip()
            elif in_analysis and line:
                analysis_lines.append(line)

        reasoning = " ".join(analysis_lines) if analysis_lines else response[:300]
        if not recommendation:
            recommendation = "Décision finale laissée à l'appréciation de l'arbitre central."

        return VARDecision(
            check_type=check_type,
            verdict=verdict_str,
            reasoning=reasoning,
            recommendation=recommendation,
            confidence=confidence,
            angle_used=angle_used,
            frames_reviewed=frames_reviewed,
            var_officer=self.var_officer,
        )

    def format_decision(self, decision: VARDecision) -> str:
        """Formate une décision VAR pour affichage console."""
        verdict_icons = {
            VARVerdict.UPHELD: "✅ DÉCISION MAINTENUE",
            VARVerdict.OVERTURNED: "❌ DÉCISION ANNULÉE",
            VARVerdict.INCONCLUSIVE: "⚠️  PREUVES INSUFFISANTES",
        }
        verdict_display = verdict_icons.get(decision.verdict, "❓ INCONNU")
        frames_str = f"{decision.frames_reviewed} frames" if decision.frames_reviewed else "N/A"

        return (
            f"\n{'═'*55}\n"
            f"  📹 REVUE VAR — {decision.check_type.value.replace('_', ' ').upper()}\n"
            f"  Officier VAR : {decision.var_officer}\n"
            f"{'─'*55}\n"
            f"  Angles utilisés : {decision.angle_used}\n"
            f"  Frames analysées : {frames_str}\n"
            f"  Confiance : {decision.confidence}\n"
            f"{'─'*55}\n"
            f"  ANALYSE :\n  {decision.reasoning}\n"
            f"{'─'*55}\n"
            f"  VERDICT : {verdict_display}\n"
            f"  RECOMMANDATION : {decision.recommendation}\n"
            f"{'═'*55}\n"
        )
