#!/usr/bin/env python3
"""
FC 23 — Mode Arbitre
=====================
Incarnez un arbitre de football lors d'un match de haut niveau.

Vous devrez prendre des décisions en temps réel sur :
  - Fautes et cartons
  - Hors-jeu et buts litigieux
  - Penalties et mains dans la surface
  - Violences et contestations

Outils à votre disposition :
  - Radio AR1 / AR2 : consultez vos arbitres assistants
  - VAR : demandez une revue vidéo pour les décisions éligibles

Usage :
  python fc23_referee_main.py            → Mode arbitre interactif complet
  python fc23_referee_main.py --scenario → Choisir un scénario spécifique
  python fc23_referee_main.py --demo     → Démonstration automatique (scénario 2)
"""

import sys
import os

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

try:
    from rich.console import Console
    from rich.panel import Panel
    from rich.table import Table
    from rich.text import Text
    from rich.markdown import Markdown
    from rich.rule import Rule
    RICH_AVAILABLE = True
    console = Console()
except ImportError:
    RICH_AVAILABLE = False
    console = None

from fc23_referee.match_events import (
    MatchState, MATCH_SCENARIOS, make_players,
    EventType, CardType, FieldZone
)
from fc23_referee.var_system import VARCheckType, VARVerdict
from fc23_referee.referee_engine import RefereeEngine


# ── Helpers d'affichage ───────────────────────────────────────────────────────

def print_header():
    if RICH_AVAILABLE:
        console.print(Panel.fit(
            "[bold yellow]⚽  FC 23 — MODE ARBITRE[/bold yellow]\n"
            "[dim]Propulsé par Claude · Arbitrez comme un pro[/dim]\n"
            "[dim]AR1 · AR2 · VAR · Aide à la décision en temps réel[/dim]",
            border_style="yellow"
        ))
    else:
        print("=" * 60)
        print("  ⚽ FC 23 — MODE ARBITRE")
        print("  Propulsé par Claude")
        print("=" * 60)


def print_scenario_header(scenario: dict, state: MatchState):
    if RICH_AVAILABLE:
        console.print(Rule(f"[bold cyan]INCIDENT #{scenario['id']} — {scenario['title']}[/bold cyan]"))
        console.print(
            f"[dim]⏱  {state.time_str()}  |  📊 {state.score_str()}[/dim]"
        )
    else:
        print(f"\n{'═'*60}")
        print(f"  INCIDENT #{scenario['id']} — {scenario['title']}")
        print(f"  {state.time_str()} | {state.score_str()}")
        print('═'*60)


def print_event(event):
    if RICH_AVAILABLE:
        console.print(Panel(
            f"[bold]{event.event_type.value.upper()}[/bold]  |  Zone: {event.zone.value}  |  "
            f"Gravité: {event.severity.value}\n\n{event.description}",
            title="[red]ACTION EN JEU[/red]",
            border_style="red"
        ))
    else:
        print(f"\n{'─'*50}")
        print(f"  ACTION : {event.event_type.value.upper()}")
        print(f"  Zone : {event.zone.value} | Gravité : {event.severity.value}")
        print(f"\n  {event.description}")
        print('─'*50)


def print_claude_response(title: str, text: str):
    if RICH_AVAILABLE:
        console.print(Panel(Markdown(text), title=f"[green]{title}[/green]", border_style="green"))
    else:
        print(f"\n[{title}]")
        print(text)
        print()


def print_ar_panel(formatted: str):
    if RICH_AVAILABLE:
        console.print(Panel(formatted, title="[cyan]📡 RADIO — ARBITRES ASSISTANTS[/cyan]", border_style="cyan"))
    else:
        print("\n[RADIO — ARBITRES ASSISTANTS]")
        print(formatted)


def print_var_decision(formatted: str):
    if RICH_AVAILABLE:
        console.print(Panel(formatted, title="[magenta]📹 SYSTÈME VAR[/magenta]", border_style="magenta"))
    else:
        print("\n[SYSTÈME VAR]")
        print(formatted)


def ask_user(prompt: str, choices: list[str]) -> str:
    """Demande un choix à l'utilisateur."""
    choices_str = " / ".join(f"[{c}]" for c in choices)
    if RICH_AVAILABLE:
        return console.input(f"\n[bold yellow]➤ {prompt} {choices_str} : [/bold yellow]").strip().lower()
    else:
        return input(f"\n➤ {prompt} {choices_str} : ").strip().lower()


def input_text(prompt: str) -> str:
    if RICH_AVAILABLE:
        return console.input(f"[bold blue]  ✏  {prompt} : [/bold blue]").strip()
    else:
        return input(f"  ✏  {prompt} : ").strip()


# ── Logique d'un scénario ─────────────────────────────────────────────────────

def run_scenario(scenario: dict, engine: RefereeEngine, state: MatchState, players: dict):
    """Joue un scénario complet de décision arbitrale."""

    # Construire l'événement
    event = scenario["event"](players)
    state.minute = scenario["minute"]
    ar_zone = scenario.get("ar_zone")
    var_eligible = scenario.get("var_eligible", False)

    print_scenario_header(scenario, state)
    print_event(event)

    # Analyse initiale par Claude
    if RICH_AVAILABLE:
        with console.status("[green]Analyse de la situation...[/green]"):
            analysis = engine.present_situation(event)
    else:
        print("\nAnalyse en cours...")
        analysis = engine.present_situation(event)

    print_claude_response("Conseiller Arbitral — Analyse", analysis)

    ar_opinions = None
    var_decision = None

    # Menu d'actions
    while True:
        actions = ["décider", "ar", "aide"]
        if var_eligible:
            actions.insert(2, "var")

        choice = ask_user("Votre action ?", actions)

        if choice in ("ar", "a"):
            # Consulter les AR
            if RICH_AVAILABLE:
                with console.status("[cyan]Contact radio AR1 et AR2...[/cyan]"):
                    ar_opinions, synthesis = engine.consult_assistant_referees(event, ar_zone)
            else:
                print("\nContact radio AR...")
                ar_opinions, synthesis = engine.consult_assistant_referees(event, ar_zone)

            print_ar_panel(engine.ar_panel.format_opinions(ar_opinions))
            print_claude_response("Synthèse des avis AR", synthesis)

        elif choice in ("var", "v") and var_eligible:
            # Choisir le type de vérification VAR
            var_types = {
                EventType.GOAL: VARCheckType.GOAL_OR_NO_GOAL,
                EventType.OFFSIDE_GOAL: VARCheckType.GOAL_OR_NO_GOAL,
                EventType.PENALTY_CLAIM: VARCheckType.PENALTY_OR_NO_PENALTY,
                EventType.FOUL_IN_BOX: VARCheckType.PENALTY_OR_NO_PENALTY,
                EventType.HANDBALL: VARCheckType.PENALTY_OR_NO_PENALTY,
                EventType.VIOLENT_CONDUCT: VARCheckType.DIRECT_RED_CARD,
            }
            check_type = var_types.get(event.event_type, VARCheckType.PENALTY_OR_NO_PENALTY)

            initial_decision = input_text("Quelle est votre décision initiale avant la revue VAR ?")

            if RICH_AVAILABLE:
                with console.status("[magenta]Revue VAR en cours — analyse vidéo...[/magenta]"):
                    var_decision, commentary = engine.request_var(
                        event, check_type, initial_decision, ar_opinions
                    )
            else:
                print("\nRevue VAR en cours...")
                var_decision, commentary = engine.request_var(
                    event, check_type, initial_decision, ar_opinions
                )

            print_var_decision(engine.var_system.format_decision(var_decision))
            print_claude_response("Application de la décision VAR", commentary)

        elif choice in ("aide", "h"):
            # Demander une aide supplémentaire
            question = input_text("Votre question à l'expert arbitral")
            if RICH_AVAILABLE:
                with console.status("[green]Consultation...[/green]"):
                    help_response = engine._chat(question)
            else:
                help_response = engine._chat(question)
            print_claude_response("Expert Arbitral", help_response)

        elif choice in ("décider", "d", "dec"):
            # Prendre la décision finale
            _collect_and_record_decision(engine, event, ar_opinions, var_decision)
            break

        else:
            print(f"  Choix non reconnu. Options : {', '.join(actions)}")


def _collect_and_record_decision(engine, event, ar_opinions, var_decision):
    """Collecte la décision du joueur et l'enregistre."""
    if RICH_AVAILABLE:
        console.print(Rule("[bold yellow]VOTRE DÉCISION[/bold yellow]"))
    else:
        print("\n── VOTRE DÉCISION ──")

    action = input_text("Décrivez votre décision (ex: 'Coup franc, carton jaune Carvajal')")

    # Carton ?
    card_choice = ask_user("Carton ?", ["non", "jaune", "rouge", "2ème jaune"])
    card_map = {
        "jaune": CardType.YELLOW,
        "rouge": CardType.RED,
        "2ème jaune": CardType.SECOND_YELLOW,
        "2eme jaune": CardType.SECOND_YELLOW,
    }
    card = card_map.get(card_choice, CardType.NONE)
    player_carded = event.player_responsible if card != CardType.NONE else None

    # Penalty ?
    penalty = False
    if event.event_type in (EventType.PENALTY_CLAIM, EventType.HANDBALL, EventType.FOUL_IN_BOX):
        p_choice = ask_user("Penalty accordé ?", ["oui", "non"])
        penalty = p_choice in ("oui", "o")

    # But valide/invalide ?
    goal_allowed = False
    goal_disallowed = False
    if event.event_type in (EventType.GOAL, EventType.OFFSIDE_GOAL):
        g_choice = ask_user("But valide ?", ["oui", "non"])
        goal_allowed = g_choice in ("oui", "o")
        goal_disallowed = not goal_allowed

    explanation = input_text("Justification (optionnel)")

    # Enregistrement
    if RICH_AVAILABLE:
        with console.status("[green]Enregistrement de la décision...[/green]"):
            evaluation = engine.record_decision(
                event=event,
                action=action,
                card=card,
                player_carded=player_carded,
                penalty_awarded=penalty,
                goal_allowed=goal_allowed,
                goal_disallowed=goal_disallowed,
                var_consulted=var_decision is not None,
                ar_consulted=ar_opinions is not None,
                explanation=explanation,
            )
    else:
        evaluation = engine.record_decision(
            event=event,
            action=action,
            card=card,
            player_carded=player_carded,
            penalty_awarded=penalty,
            goal_allowed=goal_allowed,
            goal_disallowed=goal_disallowed,
            var_consulted=var_decision is not None,
            ar_consulted=ar_opinions is not None,
            explanation=explanation,
        )

    print_claude_response("Évaluation de votre décision", evaluation)


# ── Points d'entrée ───────────────────────────────────────────────────────────

def run_full_match():
    """Mode match complet : enchaîne tous les scénarios."""
    print_header()

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        if RICH_AVAILABLE:
            console.print("[red]❌ ANTHROPIC_API_KEY non définie. Créez un fichier .env[/red]")
        else:
            print("❌ ANTHROPIC_API_KEY non définie.")
        sys.exit(1)

    state = MatchState(home_team="PSG", away_team="Real Madrid")
    players = make_players()

    engine = RefereeEngine(match_state=state, api_key=api_key)

    if RICH_AVAILABLE:
        console.print(
            f"\n[bold]Match :[/bold] [cyan]{state.home_team}[/cyan] vs "
            f"[magenta]{state.away_team}[/magenta]\n"
            "[dim]6 incidents à arbitrer — Utilisez AR et VAR à votre disposition[/dim]\n"
        )
    else:
        print(f"\nMatch : {state.home_team} vs {state.away_team}")
        print("6 incidents à arbitrer\n")

    for i, scenario in enumerate(MATCH_SCENARIOS, 1):
        try:
            run_scenario(scenario, engine, state, players)
        except KeyboardInterrupt:
            print("\n\nMatch interrompu.")
            break

        if i < len(MATCH_SCENARIOS):
            cont = ask_user("Scénario suivant ?", ["oui", "quitter"])
            if cont not in ("oui", "o"):
                break
            engine.reset_conversation()

    # Bilan final
    if RICH_AVAILABLE:
        console.print(Rule("[bold yellow]FIN DE MATCH — BILAN ARBITRAL[/bold yellow]"))
        with console.status("[green]Calcul du bilan arbitral...[/green]"):
            summary = engine.get_match_summary()
    else:
        print("\n── FIN DE MATCH ──")
        summary = engine.get_match_summary()

    print_claude_response("Bilan de votre prestation arbitrale", summary)


def run_demo():
    """Démonstration automatique du mode arbitre (scénario penalty)."""
    print_header()

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        print("❌ ANTHROPIC_API_KEY non définie.")
        sys.exit(1)

    if RICH_AVAILABLE:
        console.print("\n[bold yellow]═══ DÉMONSTRATION MODE ARBITRE ═══[/bold yellow]")
        console.print("[dim]Scénario : Penalty ou simulation ? (scénario 2)[/dim]\n")

    state = MatchState(home_team="PSG", away_team="Real Madrid", minute=38)
    players = make_players()
    engine = RefereeEngine(match_state=state, api_key=api_key)

    scenario = MATCH_SCENARIOS[1]  # Penalty ou simulation
    event = scenario["event"](players)

    print_scenario_header(scenario, state)
    print_event(event)

    if RICH_AVAILABLE:
        with console.status("[green]Analyse...[/green]"):
            analysis = engine.present_situation(event)
    else:
        analysis = engine.present_situation(event)
    print_claude_response("Conseiller Arbitral", analysis)

    # Consulter AR
    if RICH_AVAILABLE:
        with console.status("[cyan]Contact AR...[/cyan]"):
            ar_opinions, synthesis = engine.consult_assistant_referees(event, scenario["ar_zone"])
    else:
        ar_opinions, synthesis = engine.consult_assistant_referees(event, scenario["ar_zone"])
    print_ar_panel(engine.ar_panel.format_opinions(ar_opinions))
    print_claude_response("Synthèse AR", synthesis)

    # Consulter VAR
    if RICH_AVAILABLE:
        with console.status("[magenta]Revue VAR...[/magenta]"):
            var_decision, commentary = engine.request_var(
                event,
                VARCheckType.PENALTY_OR_NO_PENALTY,
                "Hésitation — possible penalty ou simulation",
                ar_opinions,
            )
    else:
        var_decision, commentary = engine.request_var(
            event,
            VARCheckType.PENALTY_OR_NO_PENALTY,
            "Hésitation — possible penalty ou simulation",
            ar_opinions,
        )
    print_var_decision(engine.var_system.format_decision(var_decision))
    print_claude_response("Application VAR", commentary)

    # Décision automatique basée sur la VAR
    if var_decision.verdict == VARVerdict.OVERTURNED:
        action = "Penalty accordé après revue VAR"
        penalty = True
    else:
        action = "Simulation — carton jaune, coup franc indirect"
        penalty = False

    evaluation = engine.record_decision(
        event=event,
        action=action,
        card=CardType.YELLOW if not penalty else CardType.NONE,
        player_carded=event.player_fouled if not penalty else None,
        penalty_awarded=penalty,
        var_consulted=True,
        ar_consulted=True,
        explanation="Décision prise suite à la revue VAR et aux avis AR",
    )
    print_claude_response("Évaluation finale", evaluation)


def show_help():
    if RICH_AVAILABLE:
        table = Table(title="FC 23 — Mode Arbitre", border_style="yellow")
        table.add_column("Commande", style="bold yellow")
        table.add_column("Description")
        table.add_row(
            "python fc23_referee_main.py",
            "Match complet — 6 scénarios à arbitrer"
        )
        table.add_row(
            "python fc23_referee_main.py --demo",
            "Démonstration automatique (scénario penalty)"
        )
        table.add_row(
            "python fc23_referee_main.py --help",
            "Afficher cette aide"
        )
        console.print(table)

        console.print("\n[bold]En jeu, vos commandes :[/bold]")
        console.print("  [cyan]ar[/cyan]      → Consulter AR1 et AR2 via radio")
        console.print("  [magenta]var[/magenta]     → Lancer une revue VAR (si éligible)")
        console.print("  [green]aide[/green]    → Poser une question à l'expert arbitral")
        console.print("  [yellow]décider[/yellow] → Rendre votre verdict final\n")
    else:
        print("\nUsage:")
        print("  python fc23_referee_main.py        - Match complet")
        print("  python fc23_referee_main.py --demo - Démonstration")
        print("\nCommandes en jeu: ar / var / aide / décider")


if __name__ == "__main__":
    args = sys.argv[1:]
    if "--demo" in args:
        run_demo()
    elif "--help" in args or "-h" in args:
        show_help()
    else:
        try:
            run_full_match()
        except KeyboardInterrupt:
            print("\n\nSortie du mode arbitre. À bientôt !")
