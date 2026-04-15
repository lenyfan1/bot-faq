"""
Arbitres Assistants (AR1 & AR2) — Mode Arbitre FC 23

AR1 : Arbitre assistant côté gauche (surveille attaque domicile / défense visiteur)
AR2 : Arbitre assistant côté droit  (surveille attaque visiteur / défense domicile)

Ils gèrent :
- Les décisions de hors-jeu
- Les signalements de fautes sur leur ligne de touche
- Les incidents hors du champ de vision de l'arbitre central
- La communication radio avec l'arbitre central
"""

from dataclasses import dataclass
from typing import Optional
from .match_events import MatchEvent, EventType, FieldZone, Severity


@dataclass
class AROpinion:
    """Avis d'un arbitre assistant sur un événement."""
    ar_name: str
    ar_position: str       # "Gauche" ou "Droit"
    opinion: str           # Description textuelle de l'avis
    flag_raised: bool      # A-t-il levé son drapeau ?
    offside_call: Optional[bool] = None   # True=hors-jeu, False=pas hors-jeu, None=pas concerné
    confidence: str = "élevée"           # "élevée", "modérée", "faible"
    additional_info: str = ""


class AssistantReferee:
    """
    Représente un arbitre assistant.
    Simule ses observations et donne un avis sur les événements de jeu.
    """

    def __init__(self, name: str, position: str, side: str):
        """
        Args:
            name     : Nom de l'arbitre assistant
            position : "Gauche" ou "Droit"
            side     : "home" ou "away" (côté de l'attaque qu'il surveille)
        """
        self.name = name
        self.position = position
        self.side = side

    def evaluate_event(self, event: MatchEvent, ar_zone: Optional[str]) -> AROpinion:
        """
        Évalue un événement et retourne l'avis de l'AR.

        L'AR ne donne un avis pertinent que si l'action se passe sur son côté.
        """
        # Si l'AR n'est pas du bon côté pour cet événement
        if ar_zone and ar_zone != self.side:
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"Je n'avais pas une bonne vue sur cette action, "
                    f"elle se déroulait du côté opposé à ma position."
                ),
                flag_raised=False,
                confidence="faible",
            )

        return self._analyze_event(event)

    def _analyze_event(self, event: MatchEvent) -> AROpinion:
        """Logique d'analyse selon le type d'événement."""

        if event.event_type == EventType.OFFSIDE_GOAL:
            return self._evaluate_offside(event)

        if event.event_type in (EventType.PENALTY_CLAIM, EventType.FOUL_IN_BOX):
            return self._evaluate_penalty_area(event)

        if event.event_type == EventType.HANDBALL:
            return self._evaluate_handball(event)

        if event.event_type == EventType.VIOLENT_CONDUCT:
            return self._evaluate_violent_conduct(event)

        if event.event_type == EventType.FOUL:
            return self._evaluate_foul(event)

        # Événement sans implication directe de l'AR
        return AROpinion(
            ar_name=self.name,
            ar_position=self.position,
            opinion="Je confirme avoir observé l'action. Pas d'élément supplémentaire à signaler.",
            flag_raised=False,
            confidence="modérée",
        )

    def _evaluate_offside(self, event: MatchEvent) -> AROpinion:
        is_offside = event.is_clear_offside
        if is_offside is True:
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"J'ai clairement observé une position de hors-jeu au moment "
                    f"du dernier ballon joué. Le joueur attaquant était devant le "
                    f"dernier défenseur. J'aurais dû lever mon drapeau mais j'ai "
                    f"appliqué la règle du bénéfice du doute pour attendre le but."
                ),
                flag_raised=True,
                offside_call=True,
                confidence="élevée",
                additional_info="Position de hors-jeu confirmée. Recommande l'annulation du but.",
            )
        elif is_offside is False:
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"De ma position, le joueur attaquant était en position régulière "
                    f"au moment du dernier ballon joué. Il y avait au minimum deux "
                    f"défenseurs entre lui et le but. Le but me semble valide."
                ),
                flag_raised=False,
                offside_call=False,
                confidence="élevée",
                additional_info="Pas de hors-jeu. But régulier selon mon observation.",
            )
        else:
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"L'action était très serrée. De ma position sur la ligne, "
                    f"le joueur semblait dans une position marginale — à la limite "
                    f"du hors-jeu. Je ne peux pas être catégorique. "
                    f"Je recommande de consulter la VAR pour une décision définitive."
                ),
                flag_raised=False,
                offside_call=None,
                confidence="faible",
                additional_info="Action litigieuse. Consultation VAR recommandée.",
            )

    def _evaluate_penalty_area(self, event: MatchEvent) -> AROpinion:
        if event.severity == Severity.MINOR and not event.contact_made:
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"J'étais bien placé sur la ligne de surface. "
                    f"De ma vue, il y a eu très peu de contact, voire pas de contact réel. "
                    f"Le joueur attaquant a semblé anticiper et se laisser tomber."
                ),
                flag_raised=False,
                confidence="modérée",
                additional_info="Possible simulation. Contact non confirmé.",
            )
        elif event.severity in (Severity.MODERATE, Severity.SERIOUS):
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"J'avais une bonne vue sur l'action dans la surface. "
                    f"Il y a eu un contact clairement irrégulier du défenseur "
                    f"sur le joueur attaquant à l'intérieur de la surface de réparation. "
                    f"Cela mérite examen."
                ),
                flag_raised=True,
                confidence="élevée",
                additional_info="Contact dans la surface confirmé. Penalty possible.",
            )
        else:
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"La situation était complexe. Il y a eu contact mais c'est difficile "
                    f"à qualifier clairement depuis ma position. La VAR pourrait apporter "
                    f"de la clarté."
                ),
                flag_raised=False,
                confidence="modérée",
                additional_info="Situation ambiguë. Consultation VAR suggérée.",
            )

    def _evaluate_handball(self, event: MatchEvent) -> AROpinion:
        if event.intentional:
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"J'ai clairement vu le ballon toucher le bras du joueur, "
                    f"et le bras était dans une position anormale, écarté du corps. "
                    f"Cela ressemble à un geste délibéré pour arrêter le ballon."
                ),
                flag_raised=True,
                confidence="élevée",
                additional_info="Main volontaire selon mon observation. Penalty recommandé.",
            )
        else:
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"Le ballon a bien touché le bras, mais le joueur était en train "
                    f"de tomber et le bras semblait dans une position naturelle pour "
                    f"se rééquilibrer. La notion d'intentionnalité est discutable."
                ),
                flag_raised=False,
                confidence="modérée",
                additional_info=(
                    "Main non intentionnelle probable. Selon les nouvelles règles, "
                    "vérifier si le bras agrandissait la surface du corps."
                ),
            )

    def _evaluate_violent_conduct(self, event: MatchEvent) -> AROpinion:
        return AROpinion(
            ar_name=self.name,
            ar_position=self.position,
            opinion=(
                f"J'ai clairement vu l'incident. Le joueur a porté un coup "
                f"délibéré à son adversaire alors que le ballon n'était pas "
                f"dans le jeu immédiat. C'est un geste de violence caractérisé "
                f"qui nécessite une sanction exemplaire."
            ),
            flag_raised=True,
            confidence="élevée",
            additional_info="Conduite violente confirmée. Carton rouge direct recommandé.",
        )

    def _evaluate_foul(self, event: MatchEvent) -> AROpinion:
        if event.severity == Severity.VIOLENT:
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"Le tacle était dangereux, pied décollé et crampon en avant. "
                    f"La jambe d'appui du joueur fouetté était en danger. "
                    f"C'est une faute grave qui dépasse la simple faute ordinaire."
                ),
                flag_raised=True,
                confidence="élevée",
                additional_info="Faute grave. Carton rouge à envisager.",
            )
        elif event.severity == Severity.SERIOUS:
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"Le tacle était tardif et excessif. Il y a eu contact sur l'adversaire "
                    f"avant de toucher le ballon. C'est clairement une faute, "
                    f"potentiellement passible d'un carton jaune."
                ),
                flag_raised=True,
                confidence="élevée",
                additional_info="Faute sérieuse. Carton jaune recommandé.",
            )
        else:
            return AROpinion(
                ar_name=self.name,
                ar_position=self.position,
                opinion=(
                    f"Il y a eu un contact, c'est une faute simple. "
                    f"Le joueur a touché l'adversaire mais pas de manière excessive. "
                    f"Un coup franc suffit probablement."
                ),
                flag_raised=False,
                confidence="modérée",
                additional_info="Faute simple. Coup franc recommandé, pas de carton nécessaire.",
            )


class AssistantRefereePanel:
    """
    Panneau des deux arbitres assistants.
    Permet de consulter AR1 et AR2 simultanément ou individuellement.
    """

    def __init__(self):
        self.ar1 = AssistantReferee(
            name="Thomas Diquemarre",
            position="Gauche",
            side="home",
        )
        self.ar2 = AssistantReferee(
            name="Julien Pacifique",
            position="Droit",
            side="away",
        )

    def consult(self, event: MatchEvent, ar_zone: Optional[str]) -> dict[str, AROpinion]:
        """Consulte les deux arbitres assistants et retourne leurs avis."""
        return {
            "AR1": self.ar1.evaluate_event(event, ar_zone),
            "AR2": self.ar2.evaluate_event(event, ar_zone),
        }

    def format_opinions(self, opinions: dict[str, AROpinion]) -> str:
        """Formate les avis des AR pour affichage."""
        lines = []
        for key, op in opinions.items():
            flag_str = "🚩 DRAPEAU LEVÉ" if op.flag_raised else "✋ Pas de drapeau"
            offside_str = ""
            if op.offside_call is True:
                offside_str = " | HORS-JEU CONFIRMÉ"
            elif op.offside_call is False:
                offside_str = " | Position régulière"
            lines.append(
                f"\n  [{key} — AR {op.ar_position} — {op.ar_name}] {flag_str}{offside_str}\n"
                f"  Confiance : {op.confidence}\n"
                f"  → {op.opinion}\n"
                f"  ℹ  {op.additional_info}" if op.additional_info else
                f"\n  [{key} — AR {op.ar_position} — {op.ar_name}] {flag_str}{offside_str}\n"
                f"  Confiance : {op.confidence}\n"
                f"  → {op.opinion}"
            )
        return "\n".join(lines)
