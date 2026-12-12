import re
import math
from typing import Dict, Any, Optional

# ASME B16.34 Cold Working Pressure (CWP @ 100F / 38C) in PSI by Class & Material Group
# Group 1.1: Carbon Steel (ASTM A216 WCB, A105)
# Group 1.9: Alloy Steel (WC6, F11)
# Group 2.2: Austenitic Stainless (CF8M, SS316)
ASME_CWP_TABLE = {
    "GROUP_1_1_WCB": {
        150: 285,
        300: 740,
        400: 990,
        600: 1480,
        900: 2220,
        1500: 3705,
        2500: 6170,
    },
    "GROUP_1_9_ALLOY": {
        150: 290,
        300: 750,
        400: 1000,
        600: 1500,
        900: 2250,
        1500: 3750,
        2500: 6250,
    },
    "GROUP_2_2_SS316": {
        150: 275,
        300: 720,
        400: 960,
        600: 1440,
        900: 2160,
        1500: 3600,
        2500: 6000,
    },
}


def parse_nps_inches(size_str: Optional[str]) -> float:
    """Parse valve nominal pipe size (e.g. '4\"', '6 inch', 'DN100', '1/2') into inches."""
    if not size_str:
        return 4.0
    s = str(size_str).strip().upper()
    if "DN" in s:
        m_dn = re.search(r"DN\s*(\d+)", s)
        if m_dn:
            return round(float(m_dn.group(1)) / 25.0, 2)
    m_frac = re.search(r"(\d+)\s*/\s*(\d+)", s)
    if m_frac and int(m_frac.group(2)) > 0:
        return round(float(m_frac.group(1)) / float(m_frac.group(2)), 2)
    m_num = re.search(r"(\d+(?:\.\d+)?)", s)
    if m_num:
        return float(m_num.group(1))
    return 4.0


def parse_pressure_class(rating_str: Optional[str]) -> int:
    """Parse ANSI Class rating (e.g. '300#', 'Class 600', '1500') into integer ANSI class."""
    if not rating_str:
        return 300
    s = str(rating_str).upper()
    for cls in [2500, 1500, 900, 600, 400, 300, 150]:
        if str(cls) in s:
            return cls
    m = re.search(r"(\d{3,4})", s)
    if m:
        val = int(m.group(1))
        nearest = min([150, 300, 400, 600, 900, 1500, 2500], key=lambda c: abs(c - val))
        return nearest
    return 300


def resolve_material_group(material_str: Optional[str]) -> str:
    """Map valve metallurgy string to ASME B16.34 material group."""
    if not material_str:
        return "GROUP_1_1_WCB"
    m = material_str.upper()
    if any(k in m for k in ["SS", "316", "304", "CF8", "CF3", "STAINLESS", "DUPLEX", "INCONEL", "MONEL"]):
        return "GROUP_2_2_SS316"
    if any(k in m for k in ["WC6", "WC9", "F11", "F22", "ALLOY", "CHROME", "MOLY"]):
        return "GROUP_1_9_ALLOY"
    return "GROUP_1_1_WCB"


def _round_up_25(val: float) -> float:
    return float(math.ceil(val / 25.0) * 25.0)


def convert_to_psi(pressure: float, unit: str) -> float:
    u = (unit or "PSI").strip().upper()
    if u == "BAR":
        return pressure * 14.5038
    if u in ("KG/CM2", "KG/CM²", "KSC"):
        return pressure * 14.2233
    if u == "MPA":
        return pressure * 145.038
    return pressure


def get_api598_standards(
    size: Optional[str],
    pressure_rating: Optional[str],
    valve_material: Optional[str] = None,
    valve_type: Optional[str] = None,
) -> Dict[str, Any]:
    """Calculate exact ASME B16.34 CWP and API 598 hydrostatic/pneumatic test requirements."""
    nps = parse_nps_inches(size)
    ansi_class = parse_pressure_class(pressure_rating)
    mat_group = resolve_material_group(valve_material)

    cwp_psi = ASME_CWP_TABLE[mat_group].get(ansi_class, 740)
    # API 598: Shell test = 1.5 x 100F rating rounded to next higher 25 psi increment
    shell_test_psi = _round_up_25(cwp_psi * 1.5)
    # API 598: High-pressure hydraulic closure (seat) test = 1.1 x 100F rating rounded to next 25 psi
    seat_hydro_psi = _round_up_25(cwp_psi * 1.1)
    # API 598: Low-pressure pneumatic seat test = 80 to 100 PSI (nominal 90 PSI)
    seat_pneumatic_psi = 90.0

    # API 598 Table 4 Minimum Hold Duration (converted to integer minutes for integer column, plus seconds detail)
    if nps <= 2.0:
        shell_sec, seat_sec, min_minutes = 15, 15, 1
    elif nps <= 6.0:
        shell_sec, seat_sec, min_minutes = 60, 60, 1
    elif nps <= 12.0:
        shell_sec, seat_sec, min_minutes = 120, 120, 2
    else:
        shell_sec, seat_sec, min_minutes = 300, 120, 5

    vtype = (valve_type or "Gate").lower()
    is_bi_directional = any(k in vtype for k in ["gate", "ball", "butterfly", "plug"])

    return {
        "standard": "ASME B16.34 / API 598 (8th Ed.)",
        "nps_inches": nps,
        "ansi_class": ansi_class,
        "material_group": mat_group,
        "cwp_rating_psi": cwp_psi,
        "required_body_shell_psi": shell_test_psi,
        "required_seat_hydro_psi": seat_hydro_psi,
        "required_seat_pneumatic_psi": seat_pneumatic_psi,
        "min_shell_duration_seconds": shell_sec,
        "min_seat_duration_seconds": seat_sec,
        "required_min_duration_minutes": min_minutes,
        "bi_directional_seat_test_required": is_bi_directional,
        "zero_shell_leakage_required": True,
    }


def evaluate_pressure_test(
    size: Optional[str],
    pressure_rating: Optional[str],
    valve_material: Optional[str],
    valve_type: Optional[str],
    test_category: str,
    test_method: str,
    test_pressure: float,
    pressure_unit: str = "PSI",
    test_duration_minutes: Optional[int] = None,
    measured_pressure_drop_psi: Optional[float] = 0.0,
    submitted_result: str = "PENDING",
) -> Dict[str, Any]:
    """Validate recorded pressure test against ASME B16.34 / API 598 and compute compliance status."""
    std = get_api598_standards(size, pressure_rating, valve_material, valve_type)
    cat = (test_category or "BODY_TEST").upper()
    method = (test_method or "HYDRAULIC").upper()

    if cat == "BODY_TEST":
        req_psi = std["required_body_shell_psi"]
    elif method == "PNEUMATIC":
        req_psi = std["required_seat_pneumatic_psi"]
    else:
        req_psi = std["required_seat_hydro_psi"]

    req_min_dur = std["required_min_duration_minutes"]
    actual_psi = round(convert_to_psi(float(test_pressure or 0), pressure_unit), 2)
    drop_psi = float(measured_pressure_drop_psi or 0.0)

    failures = []
    warnings = []
    req_mode = (submitted_result or "PENDING").upper()

    if actual_psi < req_psi:
        msg = f"Under-pressurized: {actual_psi:.0f} PSI is below {std['standard']} target of {req_psi:.0f} PSI for Class {std['ansi_class']}#"
        if req_mode == "AUTO":
            failures.append(msg)
        else:
            warnings.append(msg)
    if drop_psi > 0.5:
        failures.append(
            f"Pressure decay detected: {drop_psi:.1f} PSI drop exceeds allowable zero-leakage shell/seal tolerance"
        )
    if test_duration_minutes is not None and test_duration_minutes < req_min_dur:
        msg = f"Insufficient hold time: {test_duration_minutes} min < API 598 minimum {req_min_dur} min"
        if req_mode == "AUTO":
            failures.append(msg)
        else:
            warnings.append(msg)
    if req_mode == "FAIL":
        failures.append("Inspector recorded FAIL observation")

    if req_mode in ("PENDING", "NOT_PERFORMED") and not failures:
        compliance_status = "PENDING"
        computed_result = req_mode
        notes = f"Target per {std['standard']}: {req_psi:.0f} PSI for >= {req_min_dur} min."
    elif failures:
        compliance_status = "NON_COMPLIANT_FAIL"
        computed_result = "FAIL"
        notes = " | ".join(failures)
    elif warnings:
        compliance_status = "BELOW_ASME_TARGET"
        computed_result = "PASS"
        notes = " | ".join(warnings)
    else:
        compliance_status = "COMPLIANT_PASS"
        computed_result = "PASS"
        notes = (
            f"Verified compliant with {std['standard']}: "
            f"{actual_psi:.0f} PSI >= {req_psi:.0f} PSI target, pressure drop {drop_psi:.1f} PSI."
        )

    return {
        "required_standard_pressure": req_psi,
        "required_min_duration_minutes": req_min_dur,
        "actual_pressure_psi": actual_psi,
        "compliance_status": compliance_status,
        "computed_result": computed_result,
        "compliance_notes": notes,
        "standards": std,
    }
