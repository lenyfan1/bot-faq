"""
FC 23 — Mode Arbitre
====================
Module Python simulant le mode arbitre de FC 23.

Fonctionnalités :
- Incarner un arbitre central lors d'un match
- Gérer les événements de jeu (fautes, hors-jeu, penalties, cartons...)
- Consulter les arbitres assistants (AR1, AR2)
- Accéder au système VAR pour réviser les décisions
- Intelligence arbitrale propulsée par Claude
"""

from .match_events import (
    MatchEvent, EventType, CardType, FieldZone,
    PlayerInfo, MatchState
)
from .assistant_referees import AssistantReferee, AssistantRefereePanel
from .var_system import VARSystem, VARDecision, VARCheckType
from .referee_engine import RefereeEngine

__all__ = [
    "MatchEvent", "EventType", "CardType", "FieldZone",
    "PlayerInfo", "MatchState",
    "AssistantReferee", "AssistantRefereePanel",
    "VARSystem", "VARDecision", "VARCheckType",
    "RefereeEngine",
]
