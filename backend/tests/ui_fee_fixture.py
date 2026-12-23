# Helper for UI testing of fee plans: `python ui_fee_fixture.py setup|cleanup` (isolated TEST_ tenant)
import json
import sys
import os
sys.path.insert(0, os.path.dirname(__file__))
from test_owner_fee_plans import make_tenant, register_pending, login, API, PW, SUPER, phone, uid  # noqa

STATE = "/tmp/ui_fee_fixture.json"

if sys.argv[1] == "setup":
    t = make_tenant("UI")
    students = [register_pending(t["code"]) for _ in range(3)]
    mgr_email = f"test_mgr_{uid()}@example.com"
    t["session"].post(f"{API}/staff", json={"name": "TEST_Manager", "phone": phone(), "email": mgr_email,
                                            "password": PW, "role": "Manager"})
    json.dump({"code": t["code"], "library_id": t["library_id"], "owner": t["email"], "manager": mgr_email,
               "password": PW, "pending": [{"user_id": u, "email": e} for u, e in students]}, open(STATE, "w"), indent=1)
    print(open(STATE).read())
else:
    st = json.load(open(STATE))
    r = login(SUPER["email"], SUPER["password"]).post(f"{API}/platform/libraries/{st['library_id']}/delete",
                                                       json={"confirm": st["code"]})
    print(r.status_code, r.text)
