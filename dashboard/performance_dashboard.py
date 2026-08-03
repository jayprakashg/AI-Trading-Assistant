"""Generate an HTML performance dashboard from the trade journal."""

from __future__ import annotations

import html
from pathlib import Path

from data.trade_journal import TradeJournal


class PerformanceDashboard:
    """Render a simple HTML dashboard for recent trading results."""

    def __init__(self, journal: TradeJournal) -> None:
        """Store the journal used to build the report."""
        self.journal = journal

    def _safe_value(self, value: object) -> str:
        """Convert values into a safe string for HTML rendering."""
        if value is None:
            return "-"
        if isinstance(value, float):
            return f"{value:.2f}"
        return html.escape(str(value))

    def render(self, output_path: str | Path | None = None) -> str:
        """Render an HTML report and return the generated markup."""
        summary = self.journal.get_summary()
        trades = self.journal.get_trades(limit=20)
        output_path = Path(output_path or Path(__file__).resolve().parents[1] / "reports" / "performance_dashboard.html")
        output_path.parent.mkdir(parents=True, exist_ok=True)

        rows = "".join(
            "<tr>"
            f"<td>{self._safe_value(trade['symbol'])}</td>"
            f"<td>{self._safe_value(trade['direction'])}</td>"
            f"<td>{self._safe_value(trade['entry_price'])}</td>"
            f"<td>{self._safe_value(trade.get('exit_price'))}</td>"
            f"<td>{self._safe_value(trade.get('pnl'))}</td>"
            f"<td>{self._safe_value(trade['status'])}</td>"
            "</tr>"
            for trade in trades
        )
        html_markup = f"""<!DOCTYPE html>
<html lang=\"en\">
<head>
    <meta charset=\"utf-8\">
    <title>AI Trading Assistant Dashboard</title>
    <style>body{{font-family:Arial,sans-serif; margin:2rem;}} table{{border-collapse:collapse; width:100%;}} th, td{{border:1px solid #ccc; padding:0.5rem; text-align:left;}} .metric{{margin-bottom:1rem;}}</style>
</head>
<body>
    <h1>AI Trading Assistant Performance Dashboard</h1>
    <div class=\"metric\"><strong>Total trades:</strong> {summary['total_trades']}</div>
    <div class=\"metric\"><strong>Total PnL:</strong> {summary['total_pnl']:.2f}</div>
    <div class=\"metric\"><strong>Average PnL:</strong> {summary['average_pnl']:.2f}</div>
    <div class=\"metric\"><strong>Best trade:</strong> {summary['best_trade']:.2f}</div>
    <div class=\"metric\"><strong>Worst trade:</strong> {summary['worst_trade']:.2f}</div>
    <table>
        <thead><tr><th>Symbol</th><th>Direction</th><th>Entry</th><th>Exit</th><th>PnL</th><th>Status</th></tr></thead>
        <tbody>{rows}</tbody>
    </table>
</body>
</html>"""
        output_path.write_text(html_markup, encoding="utf-8")
        return html_markup
