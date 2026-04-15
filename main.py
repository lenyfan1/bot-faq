#!/usr/bin/env python3
"""
Bot SAV e-commerce intelligent — Interface principale

Modes d'utilisation :
  python main.py chat          → Interface chat interactive
  python main.py demo          → Démonstration des scénarios
  python main.py email         → Test du traitement emails
  python main.py tools         → Test des outils directement
"""

import sys
import os
import json
import time

# Charger les variables d'environnement
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

try:
    from rich.console import Console
    from rich.panel import Panel
    from rich.text import Text
    from rich.table import Table
    from rich.markdown import Markdown
    from rich.spinner import Spinner
    from rich.live import Live
    from rich import print as rprint
    RICH_AVAILABLE = True
except ImportError:
    RICH_AVAILABLE = False

from bot.bot import CustomerServiceBot
from bot.email_handler import EmailHandler
from bot.tools import (
    search_products, check_stock, get_order,
    create_support_ticket, initiate_return, get_related_products
)
from bot.investment_simulator import run_interactive as run_investment_simulator

console = Console() if RICH_AVAILABLE else None


def print_header():
    if RICH_AVAILABLE:
        console.print(Panel.fit(
            "[bold cyan]🤖 Bot SAV e-commerce Intelligent[/bold cyan]\n"
            "[dim]Propulsé par Claude Opus 4.6 avec thinking adaptatif[/dim]\n"
            "[dim]Outils : recherche produits · suivi commande · retours · email · tickets[/dim]",
            border_style="cyan"
        ))
    else:
        print("=" * 60)
        print("  Bot SAV e-commerce Intelligent")
        print("  Propulsé par Claude Opus 4.6")
        print("=" * 60)


def print_bot_response(text: str, actions: list = None):
    if RICH_AVAILABLE:
        console.print("\n[bold green]🤖 Alex :[/bold green]")
        console.print(Markdown(text))
        if actions:
            console.print(f"\n[dim]⚡ Actions effectuées : {', '.join(a['tool'] for a in actions)}[/dim]")
    else:
        print(f"\n🤖 Alex : {text}")
        if actions:
            print(f"⚡ Actions : {', '.join(a['tool'] for a in actions)}")


def print_user_message(text: str):
    if RICH_AVAILABLE:
        console.print(f"\n[bold blue]👤 Client :[/bold blue] {text}")
    else:
        print(f"\n👤 Client : {text}")


def run_chat():
    """Mode chat interactif."""
    print_header()

    if RICH_AVAILABLE:
        console.print("\n[yellow]Mode chat interactif. Tapez 'quit' pour quitter, 'reset' pour nouvelle conversation.[/yellow]\n")
    else:
        print("\nMode chat interactif. Tapez 'quit' pour quitter.\n")

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        if RICH_AVAILABLE:
            console.print("[red]❌ ANTHROPIC_API_KEY non définie. Créez un fichier .env[/red]")
        else:
            print("❌ ANTHROPIC_API_KEY non définie")
        sys.exit(1)

    bot = CustomerServiceBot(
        store_name="TechShop",
        store_email="contact@techshop.fr"
    )

    while True:
        try:
            if RICH_AVAILABLE:
                user_input = console.input("[bold blue]👤 Vous :[/bold blue] ").strip()
            else:
                user_input = input("👤 Vous : ").strip()

            if not user_input:
                continue
            if user_input.lower() in ("quit", "exit", "q"):
                print("Au revoir !")
                break
            if user_input.lower() == "reset":
                bot.reset_conversation()
                print("Conversation réinitialisée.")
                continue

            # Streamer la réponse avec les vrais events
            if RICH_AVAILABLE:
                console.print("\n[bold green]🤖 Alex :[/bold green]", end=" ")
            else:
                print("\n🤖 Alex : ", end="", flush=True)

            full_response = ""
            tools_used = []

            for event in bot.stream_response_real(user_input):
                if event["type"] == "text":
                    print(event["text"], end="", flush=True)
                    full_response += event["text"]
                elif event["type"] == "tool_start":
                    tool_name = event["tool"]
                    tools_used.append(tool_name)
                    if RICH_AVAILABLE:
                        console.print(f"\n[dim]⚙ Recherche en cours ({tool_name})...[/dim]", end="")
                    else:
                        print(f"\n[{tool_name}...]", end="", flush=True)
                elif event["type"] == "tool_end":
                    pass
                elif event["type"] == "done":
                    if tools_used and RICH_AVAILABLE:
                        console.print(f"\n[dim]⚡ Outils utilisés : {', '.join(set(tools_used))}[/dim]")

            print()  # Nouvelle ligne après la réponse

        except KeyboardInterrupt:
            print("\n\nInterruption. Au revoir !")
            break
        except Exception as e:
            if RICH_AVAILABLE:
                console.print(f"\n[red]Erreur : {e}[/red]")
            else:
                print(f"\nErreur : {e}")


def run_demo():
    """Démonstration avec scénarios réels."""
    print_header()

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        print("❌ ANTHROPIC_API_KEY non définie. Mode démo sans API (outils seuls).")
        run_tools_demo()
        return

    if RICH_AVAILABLE:
        console.print("\n[bold yellow]═══ DÉMONSTRATION BOT SAV ═══[/bold yellow]\n")
    else:
        print("\n═══ DÉMONSTRATION BOT SAV ═══\n")

    bot = CustomerServiceBot(store_name="TechShop", store_email="contact@techshop.fr")

    scenarios = [
        {
            "title": "Scénario 1 : Conseil d'achat complexe",
            "message": (
                "Bonjour, je travaille en télétravail 5 jours/semaine et j'ai un budget de 300€. "
                "J'ai besoin d'améliorer mon setup : j'ai des réunions Teams toute la journée, "
                "et je dois aussi me concentrer. Qu'est-ce que vous recommandez ?"
            )
        },
        {
            "title": "Scénario 2 : Suivi de commande",
            "message": "Bonjour, je voudrais savoir où en est ma commande CMD-7892"
        },
        {
            "title": "Scénario 3 : Demande de retour",
            "message": (
                "J'ai reçu ma commande CMD-7654 il y a quelques jours "
                "mais la webcam ne fonctionne pas bien. "
                "Je voudrais faire un retour. Mon email : jean.martin@gmail.com"
            )
        },
        {
            "title": "Scénario 4 : Question stock + alternative",
            "message": "Le clavier TactileK75 est-il disponible ? Si non, avez-vous une alternative ?"
        }
    ]

    for i, scenario in enumerate(scenarios, 1):
        if RICH_AVAILABLE:
            console.print(f"\n[bold cyan]{'─'*50}[/bold cyan]")
            console.print(f"[bold yellow]{scenario['title']}[/bold yellow]")
            console.print(f"[bold cyan]{'─'*50}[/bold cyan]")
        else:
            print(f"\n{'─'*50}")
            print(scenario["title"])
            print('─'*50)

        print_user_message(scenario["message"])

        if RICH_AVAILABLE:
            console.print("\n[bold green]🤖 Alex :[/bold green]", end=" ")
        else:
            print("\n🤖 Alex : ", end="", flush=True)

        tools_used = []
        for event in bot.stream_response_real(scenario["message"]):
            if event["type"] == "text":
                print(event["text"], end="", flush=True)
            elif event["type"] == "tool_start":
                tools_used.append(event["tool"])
            elif event["type"] == "done":
                if tools_used:
                    print(f"\n  [Outils : {', '.join(set(tools_used))}]")

        print()
        bot.reset_conversation()

        if i < len(scenarios):
            time.sleep(1)

    if RICH_AVAILABLE:
        console.print(f"\n[bold cyan]{'═'*50}[/bold cyan]")
        console.print("[bold green]✅ Démonstration terminée ![/bold green]")


def run_email_demo():
    """Démonstration du traitement d'emails."""
    print_header()

    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        print("❌ ANTHROPIC_API_KEY non définie.")
        return

    if RICH_AVAILABLE:
        console.print("\n[bold yellow]═══ DÉMONSTRATION TRAITEMENT EMAILS ═══[/bold yellow]\n")

    handler = EmailHandler(store_name="TechShop", store_email="contact@techshop.fr")

    test_emails = [
        {
            "from": "marie.dupont@email.fr",
            "subject": "Où est ma commande ?",
            "body": (
                "Bonjour,\n\n"
                "J'ai passé la commande CMD-7892 il y a quelques jours mais je n'ai toujours rien reçu. "
                "Pouvez-vous me dire où en est ma livraison ?\n\n"
                "Cordialement,\nMarie Dupont"
            )
        },
        {
            "from": "paul.roux@gmail.com",
            "subject": "Conseil achat casque",
            "body": (
                "Bonjour,\n\n"
                "Je cherche un casque sans fil pour travailler depuis chez moi. "
                "Mon budget est de 200€ maximum. Je fais beaucoup de visioconférences. "
                "Que recommandez-vous ?\n\n"
                "Merci,\nPaul"
            )
        }
    ]

    for email in test_emails:
        if RICH_AVAILABLE:
            console.print(f"\n[cyan]📧 Email reçu de : {email['from']}[/cyan]")
            console.print(f"[cyan]   Objet : {email['subject']}[/cyan]")
        else:
            print(f"\n📧 Email de : {email['from']} | Objet : {email['subject']}")

        result = handler.process_email(email)

        if RICH_AVAILABLE:
            console.print(f"\n[green]✅ Analyse : {result['analysis']['intent']} | "
                         f"Urgence : {result['analysis']['urgency']}[/green]")
            if result["actions_taken"]:
                console.print(f"[green]⚡ Actions : {', '.join(a['action'] for a in result['actions_taken'])}[/green]")
            console.print(f"\n[bold]📤 Réponse générée :[/bold]")
            console.print(f"[italic]Objet : {result['response_subject']}[/italic]")
            console.print(Panel(result["response_body"], border_style="green"))
        else:
            print(f"\n✅ Analyse : {result['analysis']['intent']}")
            print(f"📤 Réponse - Objet : {result['response_subject']}")
            print(result["response_body"])


def run_tools_demo():
    """Démonstration directe des outils (sans API Claude)."""
    print_header()

    if RICH_AVAILABLE:
        console.print("\n[bold yellow]═══ DÉMONSTRATION DES OUTILS ═══[/bold yellow]\n")
        console.print("[dim](Mode sans API — test direct des outils)[/dim]\n")
    else:
        print("\n═══ DÉMONSTRATION DES OUTILS ═══\n")

    # Test 1 : Recherche produits
    print("\n[Outil 1] Recherche : 'casque télétravail bluetooth'")
    result = search_products("casque télétravail bluetooth", in_stock_only=True)
    if result["found"]:
        for p in result["products"][:2]:
            print(f"  → {p['name']} | {p['price']}€ | Stock: {p['stock']} | ⭐{p['rating']}")

    # Test 2 : Vérification stock
    print("\n[Outil 2] Stock du clavier TactileK75 (PRD-006)")
    result = check_stock("PRD-006")
    print(f"  → Statut: {result['status']} | Stock: {result['stock']} | {result.get('message', '')}")

    # Test 3 : Suivi commande
    print("\n[Outil 3] Suivi commande CMD-7892")
    result = get_order("CMD-7892")
    if result["found"]:
        o = result["order"]
        print(f"  → {o['status_label']} | Transporteur: {o.get('carrier', 'N/A')} | Tracking: {o.get('tracking_number', 'N/A')}")

    # Test 4 : Produits complémentaires
    print("\n[Outil 4] Produits complémentaires du casque PRD-001")
    result = get_related_products("PRD-001")
    for p in result.get("related_products", []):
        print(f"  → {p['name']} | {p['price']}€")

    # Test 5 : Créer un ticket
    print("\n[Outil 5] Création ticket de support")
    result = create_support_ticket(
        customer_email="test@example.com",
        customer_name="Test Client",
        subject="Test ticket",
        description="Ceci est un test du système de tickets.",
        priority="normal"
    )
    print(f"  → Ticket créé : {result['ticket_id']} | Réponse : {result['estimated_response']}")

    if RICH_AVAILABLE:
        console.print("\n[bold green]✅ Tous les outils fonctionnent correctement ![/bold green]")
    else:
        print("\n✅ Tous les outils fonctionnent !")


def run_invest():
    """Simulateur d'investissement interactif."""
    print_header()

    # Lecture du capital de départ
    try:
        if RICH_AVAILABLE:
            raw = console.input(
                "\n[bold yellow]💰 Capital de départ (€)[/bold yellow] "
                "[dim](Entrée = 50 €)[/dim] : "
            ).strip()
        else:
            raw = input("\nCapital de départ en € (Entrée = 50) : ").strip()
        initial = float(raw) if raw else 50.0
        if initial <= 0:
            raise ValueError
    except ValueError:
        initial = 50.0

    # Lecture du versement mensuel optionnel
    try:
        if RICH_AVAILABLE:
            raw2 = console.input(
                "[bold yellow]📅 Versement mensuel (€)[/bold yellow] "
                "[dim](Entrée = 0 — pas de versement régulier)[/dim] : "
            ).strip()
        else:
            raw2 = input("Versement mensuel en € (Entrée = 0) : ").strip()
        monthly = float(raw2) if raw2 else 0.0
        if monthly < 0:
            raise ValueError
    except ValueError:
        monthly = 0.0

    print()
    run_investment_simulator(initial=initial, monthly=monthly)


def show_help():
    if RICH_AVAILABLE:
        table = Table(title="Modes d'utilisation", border_style="cyan")
        table.add_column("Commande", style="bold yellow")
        table.add_column("Description")
        table.add_row("python main.py chat", "Interface chat interactive avec le bot SAV")
        table.add_row("python main.py demo", "Démonstration de 4 scénarios clients réels")
        table.add_row("python main.py email", "Test du traitement automatique d'emails")
        table.add_row("python main.py tools", "Test des outils sans API (vérification rapide)")
        table.add_row("python main.py invest", "Simulateur d'investissement (fais fructifier ton argent !)")
        console.print(table)

        console.print("\n[bold]Configuration :[/bold]")
        console.print("  Copier .env.example → .env et renseigner ANTHROPIC_API_KEY")
        console.print("  pip install -r requirements.txt\n")
    else:
        print("\nUsage:")
        print("  python main.py chat   - Chat interactif")
        print("  python main.py demo   - Démonstration")
        print("  python main.py email  - Test emails")
        print("  python main.py tools  - Test outils")
        print("  python main.py invest - Simulateur d'investissement")
        print("\nConfig: Créer .env avec ANTHROPIC_API_KEY=votre_clé")


if __name__ == "__main__":
    args = sys.argv[1:]
    mode = args[0].lower() if args else "help"

    if mode == "chat":
        run_chat()
    elif mode == "demo":
        run_demo()
    elif mode == "email":
        run_email_demo()
    elif mode == "tools":
        run_tools_demo()
    elif mode == "invest":
        run_invest()
    else:
        show_help()
