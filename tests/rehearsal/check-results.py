"""Verify outputs from one complete, isolated Chromium run on paired fixture 9."""
import sys
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

if not __debug__:
    raise SystemExit("Verification requires Python assertions")
root = Path(sys.argv[1] if len(sys.argv) > 1 else "test-results/rehearsal")
for kind in ("balance", "approval", "welcome", "reset", "reversal"):
    for width in (320, 1280):
        for theme in ("light", "dark"):
            filename = f"mail-{kind}-{width}-{theme}.png"
            assert any(p.stat().st_size > 0 for p in root.rglob(filename)), filename


def read(name, sheet, pane, area, points_column, copies=1):
    files = list(root.rglob(name))
    assert len(files) == copies, (name, len(files))
    # Analyst and Admin review identical all-user balances at the same fixture time.
    # Creation metadata may vary across requests.
    for duplicate in files[1:]:
        with ZipFile(files[0]) as first, ZipFile(duplicate) as second:
            assert sorted(first.namelist()) == sorted(second.namelist())
            for key in first.namelist():
                if key != "docProps/core.xml":
                    assert first.read(key) == second.read(key), key
    with ZipFile(files[0]) as archive:
        def xml(entry):
            return ElementTree.fromstring(archive.read("xl/" + entry + ".xml"))

        sheets = xml("workbook").findall(".//{*}sheet")
        assert [s.get("name") for s in sheets] == [sheet]
        data = xml("worksheets/sheet1")
        frozen = data.find(".//{*}pane")
        assert frozen.get("state") == "frozen" and frozen.get("topLeftCell") == pane
        table = xml("tables/table1")
        assert table.get("ref") == table.find("{*}autoFilter").get("ref") == area
        assert data.find(".//{*}f") is None
        rows = data.findall(".//{*}row")
        for row in rows[1:]:
            assert row[points_column].get("t") == "n"
            assert row[-1].get("t") == "inlineStr"
        return [[("".join(c.itertext()) or "") for c in row] for row in rows]


balances = read("User-balances-all-users-2026-12-25_120000-ET.xlsx", "Users", "A2", "A1:E12", 2, copies=2)
assert balances[0] == ["Last Name", "First Name", "Points", "Manager", "User ID"]
assert balances[1:] == [
    [last, first, str(float(points)), manager, str(account)]
    for account, last, first, points, manager in [
        (1, "Account", "Test", 0, "Test Account"),
        (4, "Brooks", "Morgan", 0, "Test Account"),
        (2, "Doe", "Jane", 0, "Test Account"),
        (3, "Doe", "John", 0, "Test Account"),
        (9, "Kim", "Alex", 7, "Morgan Brooks"),
        (10, "Kim", "Alex", 0, "Robin Patel"),
        (7, "Morris", "Sid", 0, "Test Account"),
        (5, "Patel", "Robin", 0, "Test Account"),
        (11, "Reed", "Jo", 0, "Robin Patel"),
        (8, "Test", "Ray", 4, "Morgan Brooks"),
        (6, "Watson", "Sam", 0, "Test Account"),
    ]
]

events = read("DPMs-all-users-created-2026-11-26_to_2026-12-25.xlsx", "DPMs", "C2", "A1:O15", 8)
assert events[0] == [
    "First Name", "Last Name", "Block", "Location", "Start Time", "End Time", "Date", "Type",
    "Points", "Notes", "Status", "Created", "Created By", "Driver ID", "Submitter ID",
]
clinic = "Voluntary Clinic/Road Test Passed"
expected = [
    ["Alex", "Kim", f"HX{10+n}", "N/A", "1000", "1300", "11/02/2026", clinic, "2.0", "",
     "Approved", f"12/{25-n}/2026 11:45", "Robin Patel", "10", "5"]
    for n in range(12)
]
expected[1:1] = [
    ["Ray", "Test", block, "N/A", "2300", "0015", "12/24/2026", title, points, "",
     status, "12/25/2026 00:30", "Morgan Brooks", "8", "4"]
    for block, title, points, status in [
        ("EB2", "1-5 Minutes Late to OFF", "-1.0", "Not looked at"),
        ("EB1", clinic, "2.0", "Approved"),
    ]
]
assert events[1:] == expected
service = read("DPMs-all-users-service-2026-11-26_to_2026-12-25.xlsx", "DPMs", "C2", "A1:O3", 8)
assert service == [events[0], events[2], events[3]]
after_transfer = read("User-balances-my-drivers-2026-12-25_120000-ET.xlsx", "Users", "A2", "A1:E2", 2)
assert after_transfer == [balances[0], balances[5]]
print("20 mail renders and 5 workbook downloads match paired fixture 9")
