"""
Simulateur d'investissement — Fais fructifier ton argent.

Stratégies disponibles :
  - Livret A          : 3 % annuel garanti (capital protégé)
  - ETF Monde (MSCI)  : 8 % annuel moyen (marché actions mondiales)
  - ETF S&P 500       : 10 % annuel moyen (actions américaines)
  - Dividendes        : 5 % rendement + réinvestissement
  - DCA mensuel       : versements réguliers sur ETF

Formules :
  Capitalisation simple : V = C × (1 + r)^n
  DCA mensuel          : V = P × [(1+r/12)^(12n) - 1] / (r/12) + C × (1+r)^n
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Iterator


# ─── Stratégies d'investissement ─────────────────────────────────────────────

@dataclass
class Strategy:
    name: str
    annual_rate: float          # Taux annuel (ex: 0.08 pour 8 %)
    description: str
    risk_level: str             # "Faible", "Modéré", "Élevé"
    risk_color: str             # Pour l'affichage Rich
    note: str = ""


STRATEGIES: list[Strategy] = [
    Strategy(
        name="Livret A",
        annual_rate=0.03,
        description="Épargne réglementée, capital garanti, disponible à tout moment",
        risk_level="Faible",
        risk_color="green",
        note="Taux officiel 2024 : 3 % nets d'impôts",
    ),
    Strategy(
        name="ETF Monde (MSCI World)",
        annual_rate=0.08,
        description="Panier d'actions des 1 500 plus grandes entreprises mondiales",
        risk_level="Modéré",
        risk_color="yellow",
        note="Rendement moyen historique sur 30 ans",
    ),
    Strategy(
        name="ETF S&P 500",
        annual_rate=0.10,
        description="500 plus grandes entreprises américaines (Apple, Microsoft, Amazon…)",
        risk_level="Modéré",
        risk_color="yellow",
        note="Rendement annualisé moyen depuis 1957 : ~10 %",
    ),
    Strategy(
        name="Actions à dividendes",
        annual_rate=0.072,
        description="Dividendes (~4 %) + hausse du cours (~3,2 %) réinvestis",
        risk_level="Modéré",
        risk_color="yellow",
        note="Exemple : ETF dividendes européens ou REITs",
    ),
]


# ─── Calculs de simulation ────────────────────────────────────────────────────

def compound(capital: float, annual_rate: float, years: int) -> float:
    """Intérêts composés simples : V = C × (1 + r)^n"""
    return capital * (1 + annual_rate) ** years


def dca_value(
    initial: float,
    monthly_addition: float,
    annual_rate: float,
    years: int,
) -> float:
    """
    Valeur finale avec versements mensuels réguliers (Dollar-Cost Averaging).

    V = initial × (1 + r_annuel)^n
      + mensuel × [(1 + r_mensuel)^(12n) - 1] / r_mensuel
    """
    r_monthly = annual_rate / 12
    n_months = years * 12
    capital_part = compound(initial, annual_rate, years)
    if r_monthly == 0:
        dca_part = monthly_addition * n_months
    else:
        dca_part = monthly_addition * ((1 + r_monthly) ** n_months - 1) / r_monthly
    return capital_part + dca_part


def total_invested(initial: float, monthly: float, years: int) -> float:
    return initial + monthly * years * 12


def gain(final_value: float, invested: float) -> float:
    return final_value - invested


def gain_pct(final_value: float, invested: float) -> float:
    if invested == 0:
        return 0.0
    return (final_value / invested - 1) * 100


# ─── Générateur de résultats par palier ───────────────────────────────────────

MILESTONES = [1, 2, 5, 10, 20, 30]


@dataclass
class SimulationResult:
    strategy: Strategy
    initial: float
    monthly: float
    years: int
    final_value: float
    total_invested: float
    total_gain: float
    gain_percent: float


def simulate(
    initial: float,
    monthly: float,
    strategies: list[Strategy] | None = None,
    milestones: list[int] | None = None,
) -> Iterator[SimulationResult]:
    """
    Génère les résultats de simulation pour chaque stratégie × chaque palier temporel.
    """
    strategies = strategies or STRATEGIES
    milestones = milestones or MILESTONES

    for strategy in strategies:
        for years in milestones:
            fv = dca_value(initial, monthly, strategy.annual_rate, years)
            invested = total_invested(initial, monthly, years)
            yield SimulationResult(
                strategy=strategy,
                initial=initial,
                monthly=monthly,
                years=years,
                final_value=fv,
                total_invested=invested,
                total_gain=gain(fv, invested),
                gain_percent=gain_pct(fv, invested),
            )


# ─── Affichage Rich (tableau + résumé) ───────────────────────────────────────

def run_interactive(initial: float = 50.0, monthly: float = 0.0) -> None:
    """
    Lance le simulateur en mode interactif dans le terminal.
    Utilise Rich si disponible, sinon affichage texte simple.
    """
    try:
        from rich.console import Console
        from rich.table import Table
        from rich.panel import Panel
        from rich.text import Text
        from rich import box
        rich_available = True
        console = Console()
    except ImportError:
        rich_available = False
        console = None

    def _header():
        if rich_available:
            console.print(Panel.fit(
                f"[bold cyan]💰 Simulateur d'Investissement[/bold cyan]\n"
                f"[dim]Capital de départ : [bold]{initial:.2f} €[/bold]"
                + (f"  |  Versement mensuel : [bold]{monthly:.2f} €[/bold]" if monthly > 0 else "")
                + "[/dim]",
                border_style="cyan"
            ))
        else:
            print("=" * 62)
            print(f"  Simulateur d'Investissement — Départ : {initial:.2f} €")
            if monthly > 0:
                print(f"  Versement mensuel : {monthly:.2f} €")
            print("=" * 62)

    def _table_rich():
        for strategy in STRATEGIES:
            table = Table(
                title=f"[bold]{strategy.name}[/bold]  —  {strategy.annual_rate*100:.1f} %/an"
                      f"  [{strategy.risk_color}]Risque {strategy.risk_level}[/{strategy.risk_color}]",
                box=box.ROUNDED,
                border_style="cyan",
                header_style="bold white on #1e3a5f",
                show_lines=True,
            )
            table.add_column("Horizon", justify="center", style="bold", min_width=10)
            table.add_column("Capital investi", justify="right", min_width=16)
            table.add_column("Valeur finale", justify="right", style="bold green", min_width=14)
            table.add_column("Gain net", justify="right", style="cyan", min_width=12)
            table.add_column("Rendement", justify="right", style="magenta", min_width=11)

            for years in MILESTONES:
                fv = dca_value(initial, monthly, strategy.annual_rate, years)
                invested = total_invested(initial, monthly, years)
                g = gain(fv, invested)
                gp = gain_pct(fv, invested)

                gain_style = "bold green" if g >= 0 else "bold red"
                console.print() if years == MILESTONES[0] else None

                table.add_row(
                    f"{years} an{'s' if years > 1 else ''}",
                    f"{invested:,.2f} €".replace(",", " "),
                    f"{fv:,.2f} €".replace(",", " "),
                    f"[{gain_style}]+{g:,.2f} €[/{gain_style}]".replace(",", " "),
                    f"{gp:.1f} %",
                )

            console.print(table)
            console.print(f"  [dim italic]{strategy.description}[/dim italic]")
            if strategy.note:
                console.print(f"  [dim]ℹ {strategy.note}[/dim]")
            console.print()

    def _table_plain():
        for strategy in STRATEGIES:
            print(f"\n{'─'*62}")
            print(f"  {strategy.name}  —  {strategy.annual_rate*100:.1f} %/an  |  Risque: {strategy.risk_level}")
            print(f"  {strategy.description}")
            print(f"{'─'*62}")
            print(f"  {'Horizon':<10} {'Investi':>14} {'Valeur':>14} {'Gain':>12} {'Rendement':>10}")
            print(f"  {'─'*58}")
            for years in MILESTONES:
                fv = dca_value(initial, monthly, strategy.annual_rate, years)
                invested = total_invested(initial, monthly, years)
                g = gain(fv, invested)
                gp = gain_pct(fv, invested)
                label = f"{years} an{'s' if years > 1 else ''}"
                print(
                    f"  {label:<10}"
                    f"  {invested:>10.2f} €"
                    f"  {fv:>10.2f} €"
                    f"  +{g:>8.2f} €"
                    f"  {gp:>7.1f} %"
                )

    def _disclaimer():
        msg = (
            "Les rendements passés ne garantissent pas les rendements futurs. "
            "Les projections sont indicatives et basées sur des moyennes historiques. "
            "Investir comporte des risques, dont la perte partielle ou totale du capital."
        )
        if rich_available:
            console.print(Panel(
                f"[dim italic]{msg}[/dim italic]",
                title="[yellow]⚠ Avertissement[/yellow]",
                border_style="yellow",
                padding=(0, 2),
            ))
        else:
            print(f"\n⚠  {msg}\n")

    # ── Lancement ──
    _header()
    if rich_available:
        _table_rich()
    else:
        _table_plain()
    _disclaimer()
