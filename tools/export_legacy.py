"""Eksport istniejących fikcyjnych scenariuszy; bez rejestrów i generowania identyfikatorów."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "serwer"))
from persony import PERSONY

KEYS = ["miasto", "urzad", "skrzynka", "naleznosci", "mandaty", "punkty", "szpital",
        "drugi_rodzic", "nazwisko_dziecka", "zameldowanie_krotko", "usc", "konto", "partnerzy_kdr"]
data = {owner: {key: profile.get(key) for key in KEYS} for owner, profile in PERSONY.items()}
(ROOT / "mockup" / "legacy-profiles.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
