"""
Événements et structures de données du match — Mode Arbitre FC 23
"""

from dataclasses import dataclass, field
from enum import Enum, auto
from typing import Optional
import uuid
import random


class EventType(Enum):
    """Types d'événements pouvant survenir pendant un match."""
    FOUL              = "faute"
    OFFSIDE           = "hors-jeu"
    PENALTY_CLAIM     = "demande_penalty"
    HANDBALL          = "main"
    GOAL              = "but"
    DANGEROUS_PLAY    = "jeu_dangereux"
    SIMULATION        = "simulation"
    DISSENT           = "contestation"
    VIOLENT_CONDUCT   = "conduite_violente"
    TIME_WASTING      = "perte_de_temps"
    OFFSIDE_GOAL      = "but_hors_jeu"
    FOUL_IN_BOX       = "faute_dans_surface"


class CardType(Enum):
    """Types de cartons."""
    NONE   = "aucun"
    YELLOW = "jaune"
    RED    = "rouge"
    SECOND_YELLOW = "deuxième_jaune_puis_rouge"


class FieldZone(Enum):
    """Zones du terrain."""
    OWN_HALF       = "propre_moitié"
    MIDFIELD       = "milieu_de_terrain"
    ATTACKING_HALF = "moitié_adverse"
    PENALTY_BOX    = "surface_de_réparation"
    SIX_YARD_BOX   = "surface_de_but"


class Severity(Enum):
    """Gravité d'une faute."""
    MINOR    = "légère"
    MODERATE = "modérée"
    SERIOUS  = "sérieuse"
    VIOLENT  = "violente"


@dataclass
class PlayerInfo:
    """Informations sur un joueur."""
    name: str
    number: int
    team: str
    position: str
    yellow_cards: int = 0
    is_captain: bool = False

    def __str__(self):
        return f"#{self.number} {self.name} ({self.team})"


@dataclass
class MatchEvent:
    """Représente un événement survenant pendant le match."""
    event_type: EventType
    description: str
    player_fouled: Optional[PlayerInfo] = None
    player_responsible: Optional[PlayerInfo] = None
    zone: FieldZone = FieldZone.MIDFIELD
    severity: Severity = Severity.MODERATE
    is_clear_offside: Optional[bool] = None    # None = ambigu
    contact_made: bool = True
    intentional: bool = False
    minute: int = 0
    event_id: str = field(default_factory=lambda: str(uuid.uuid4())[:8])

    def __str__(self):
        resp = str(self.player_responsible) if self.player_responsible else "Inconnu"
        victim = str(self.player_fouled) if self.player_fouled else "Inconnu"
        return (
            f"[{self.minute}'] {self.event_type.value.upper()} | "
            f"Zone: {self.zone.value} | "
            f"Responsable: {resp} → Victime: {victim} | "
            f"Gravité: {self.severity.value}"
        )


@dataclass
class MatchState:
    """État courant du match."""
    home_team: str = "Équipe Domicile"
    away_team: str = "Équipe Visiteur"
    home_score: int = 0
    away_score: int = 0
    minute: int = 0
    stoppage_time: int = 0
    half: int = 1
    events_history: list = field(default_factory=list)
    cards_issued: list = field(default_factory=list)

    def score_str(self) -> str:
        return f"{self.home_team} {self.home_score} - {self.away_score} {self.away_team}"

    def time_str(self) -> str:
        if self.stoppage_time > 0:
            return f"{self.minute}+{self.stoppage_time}'"
        return f"{self.minute}'"

    def add_goal(self, team: str):
        if team == self.home_team:
            self.home_score += 1
        else:
            self.away_score += 1

    def add_card(self, player: PlayerInfo, card: CardType):
        self.cards_issued.append({
            "player": player,
            "card": card,
            "minute": self.minute
        })
        if card in (CardType.YELLOW, CardType.SECOND_YELLOW):
            player.yellow_cards += 1


# ── Scénarios de match pré-définis ──────────────────────────────────────────

def make_players() -> dict:
    """Crée un ensemble de joueurs pour une simulation."""
    home = [
        PlayerInfo("Mbappé", 10, "PSG", "Attaquant"),
        PlayerInfo("Verratti", 6, "PSG", "Milieu", is_captain=True),
        PlayerInfo("Marquinhos", 5, "PSG", "Défenseur", yellow_cards=1),
        PlayerInfo("Donnarumma", 99, "PSG", "Gardien"),
        PlayerInfo("Hakimi", 2, "PSG", "Défenseur"),
    ]
    away = [
        PlayerInfo("Benzema", 9, "Real Madrid", "Attaquant"),
        PlayerInfo("Modric", 10, "Real Madrid", "Milieu", is_captain=True),
        PlayerInfo("Militao", 3, "Real Madrid", "Défenseur"),
        PlayerInfo("Courtois", 1, "Real Madrid", "Gardien"),
        PlayerInfo("Carvajal", 2, "Real Madrid", "Défenseur", yellow_cards=1),
    ]
    return {"home": home, "away": away}


MATCH_SCENARIOS: list[dict] = [
    {
        "id": 1,
        "title": "Tacle rugueux au milieu",
        "minute": 23,
        "event": lambda p: MatchEvent(
            event_type=EventType.FOUL,
            description=(
                "Carvajal effectue un tacle par derrière sur Mbappé "
                "en plein milieu de terrain. Il touche le ballon mais aussi "
                "la cheville de l'attaquant. Mbappé reste au sol."
            ),
            player_responsible=p["away"][4],  # Carvajal
            player_fouled=p["home"][0],        # Mbappé
            zone=FieldZone.MIDFIELD,
            severity=Severity.MODERATE,
            contact_made=True,
            intentional=False,
            minute=23,
        ),
        "ar_zone": "away",
        "var_eligible": False,
    },
    {
        "id": 2,
        "title": "Penalty ou simulation ?",
        "minute": 38,
        "event": lambda p: MatchEvent(
            event_type=EventType.PENALTY_CLAIM,
            description=(
                "Mbappé entre dans la surface adverse et croise Militao. "
                "Le défenseur étend le bras, contact léger. Mbappé s'effondre "
                "spectaculairement et réclame un penalty. Difficile à juger en direct."
            ),
            player_responsible=p["away"][2],  # Militao
            player_fouled=p["home"][0],        # Mbappé
            zone=FieldZone.PENALTY_BOX,
            severity=Severity.MINOR,
            contact_made=True,
            intentional=False,
            minute=38,
        ),
        "ar_zone": "home",
        "var_eligible": True,
    },
    {
        "id": 3,
        "title": "But : hors-jeu litigieux",
        "minute": 55,
        "event": lambda p: MatchEvent(
            event_type=EventType.OFFSIDE_GOAL,
            description=(
                "Benzema reprend un centre de Carvajal et marque du plat du pied. "
                "L'AR1 n'a pas levé son drapeau mais Benzema semblait légèrement "
                "en position de hors-jeu au départ de l'action. "
                "Décision à prendre : valider le but ou consulter la VAR."
            ),
            player_responsible=p["away"][0],  # Benzema
            player_fouled=None,
            zone=FieldZone.SIX_YARD_BOX,
            severity=Severity.MINOR,
            is_clear_offside=False,
            contact_made=False,
            intentional=False,
            minute=55,
        ),
        "ar_zone": "home",
        "var_eligible": True,
    },
    {
        "id": 4,
        "title": "Main dans la surface",
        "minute": 67,
        "event": lambda p: MatchEvent(
            event_type=EventType.HANDBALL,
            description=(
                "Sur un corner du PSG, le ballon frappe le bras de Modric "
                "dans la surface du Real Madrid. Le bras est légèrement écarté "
                "du corps mais le défenseur ne semblait pas l'avoir intentionnellement "
                "positionné. Les joueurs du PSG réclament un penalty."
            ),
            player_responsible=p["away"][1],  # Modric
            player_fouled=None,
            zone=FieldZone.PENALTY_BOX,
            severity=Severity.MODERATE,
            contact_made=True,
            intentional=False,
            minute=67,
        ),
        "ar_zone": "home",
        "var_eligible": True,
    },
    {
        "id": 5,
        "title": "Agression — carton direct ?",
        "minute": 78,
        "event": lambda p: MatchEvent(
            event_type=EventType.VIOLENT_CONDUCT,
            description=(
                "Après un duel aérien, Marquinhos donne un coup de coude "
                "délibéré à Benzema alors que le jeu s'éloignait. "
                "L'attaquant tombe et se plaint de douleur à la mâchoire. "
                "L'arbitre assistant AR2 a bien vu l'action. "
                "Marquinhos a déjà un carton jaune."
            ),
            player_responsible=p["home"][2],  # Marquinhos
            player_fouled=p["away"][0],        # Benzema
            zone=FieldZone.ATTACKING_HALF,
            severity=Severity.VIOLENT,
            contact_made=True,
            intentional=True,
            minute=78,
        ),
        "ar_zone": "away",
        "var_eligible": True,
    },
    {
        "id": 6,
        "title": "Contestation — risque de carton",
        "minute": 85,
        "event": lambda p: MatchEvent(
            event_type=EventType.DISSENT,
            description=(
                "Après une décision de l'arbitre, Verratti (capitaine du PSG) "
                "s'approche et conteste vivement la décision en gestes et en paroles. "
                "Plusieurs joueurs des deux équipes s'accumulent autour de l'arbitre. "
                "L'ambiance est tendue, il faut gérer la situation."
            ),
            player_responsible=p["home"][1],  # Verratti
            player_fouled=None,
            zone=FieldZone.MIDFIELD,
            severity=Severity.MODERATE,
            contact_made=False,
            intentional=True,
            minute=85,
        ),
        "ar_zone": None,
        "var_eligible": False,
    },
]


def get_random_scenario() -> dict:
    return random.choice(MATCH_SCENARIOS)


def get_scenario_by_id(scenario_id: int) -> Optional[dict]:
    for s in MATCH_SCENARIOS:
        if s["id"] == scenario_id:
            return s
    return None
