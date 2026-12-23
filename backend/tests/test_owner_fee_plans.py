# Regression: owner-agreed monthly fees + EMI plans (approval, add student, ledger, payments, isolation)
# Uses two isolated TEST_ tenants (created via register-owner) and purges them at the end.
import os
import sys
import uuid
import random
import concurrent.futures as cf
from datetime import date

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

sys.path.insert(0, "/app/backend")
load_dotenv("/app/backend/.env")
load_dotenv("/app/frontend/.env")

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
SUPER = {"email": "Alfez@pinsecacademy.com", "password": "Alfez@123"}
PINSEC_OWNER = {"email": "sheeba@pinsecacademy.com", "password": "Admin@123!"}
PW = "Test@1234!"

mdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


def phone():
    return f"9{random.randint(100000000, 999999999)}"


def login(email, password):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return s


def uid():
    return uuid.uuid4().hex[:8]


# ---------- tenant fixtures ----------
def make_tenant(tag):
    email = f"test_owner_{tag}_{uid()}@example.com"
    r = requests.post(f"{API}/auth/register-owner", json={
        "name": f"TEST_Owner_{tag}", "email": email, "password": PW,
        "library_name": f"TEST_Lib_{tag}", "phone": phone()})
    assert r.status_code == 200, r.text
    code = r.json()["library_code"]
    s = login(email, PW)
    lib = mdb.libraries.find_one({"code": code})
    return {"session": s, "code": code, "library_id": lib["library_id"], "email": email}


@pytest.fixture(scope="module")
def tenants():
    a, b = make_tenant("A"), make_tenant("B")
    # staff in tenant A
    for role, key in (("Manager", "mgr"), ("Guard", "guard")):
        em = f"test_{key}_{uid()}@example.com"
        r = a["session"].post(f"{API}/staff", json={"name": f"TEST_{role}", "phone": phone(), "email": em,
                                                     "password": PW, "role": role})
        assert r.status_code == 200, r.text
        a[key] = login(em, PW)
    yield {"A": a, "B": b}
    sup = login(SUPER["email"], SUPER["password"])
    for t in (a, b):
        r = sup.post(f"{API}/platform/libraries/{t['library_id']}/delete", json={"confirm": t["code"]})
        print("cleanup", t["code"], r.status_code, r.text[:200])


def register_pending(code, monthly_fee=None):
    em = f"test_stu_{uid()}@example.com"
    body = {"name": f"TEST_Student_{uid()}", "email": em, "password": PW, "phone": phone(),
            "library_code": code, "shift": "Morning"}
    if monthly_fee is not None:
        body["monthly_fee"] = monthly_fee
    r = requests.post(f"{API}/auth/register", json=body)
    assert r.status_code == 200, r.text
    return r.json()["user_id"], em


def fees_of(user_id):
    return sorted(mdb.fees.find({"user_id": user_id}, {"_id": 0}), key=lambda f: f["due_date"] or "")


EMI = {"payment_plan": "EMI", "total_fee": 1000, "installment_count": 3, "first_due_date": "2027-01-31"}


@pytest.fixture(scope="module")
def emi_student(tenants):
    a = tenants["A"]
    user_id, em = register_pending(a["code"])
    r = a["session"].post(f"{API}/students/{user_id}/approve",
                          json={"shift": "Evening", "joining_date": "2027-01-31", **EMI})
    assert r.status_code == 200, r.text
    return user_id, em, r.json()


# ---------- pure unit: schedule rounding / end-of-month / leap year ----------
class TestBuildPlan:
    def test_rounding_and_month_end(self):
        from models.fee import FeeTerms
        from core.student_fees import build_fee_plan
        plan = build_fee_plan(FeeTerms(**EMI), "o")
        assert [r["amount"] for r in plan["schedule"]] == [333.33, 333.33, 333.34]
        assert [r["due_date"] for r in plan["schedule"]] == ["2027-01-31", "2027-02-28", "2027-03-31"]
        assert round(sum(r["amount"] for r in plan["schedule"]), 2) == 1000

    def test_leap_year(self):
        from models.fee import FeeTerms
        from core.student_fees import build_fee_plan
        plan = build_fee_plan(FeeTerms(payment_plan="EMI", total_fee=100, installment_count=2,
                                       first_due_date="2028-01-31"), "o")
        assert [r["due_date"] for r in plan["schedule"]] == ["2028-01-31", "2028-02-29"]

    @pytest.mark.parametrize("bad", [
        {"payment_plan": "MONTHLY"},
        {"payment_plan": "MONTHLY", "monthly_fee": -1},
        {"payment_plan": "EMI", "installment_count": 3, "first_due_date": "2027-01-31"},
        {"payment_plan": "EMI", "total_fee": 1000, "first_due_date": "2027-01-31"},
        {**EMI, "installment_count": 1}, {**EMI, "installment_count": 61}, {**EMI, "installment_count": 2.5},
        {**EMI, "total_fee": 0.02}, {**EMI, "total_fee": -5}, {**EMI, "first_due_date": "2027-02-30"},
        {**EMI, "total_fee": 10.005},
    ])
    def test_invalid_terms_rejected(self, bad):
        from models.fee import FeeTerms
        with pytest.raises(Exception):
            FeeTerms(**bad)

    def test_float_cents_accepted(self):
        from models.fee import FeeTerms
        for v in (333.33, 1234.56, 0.07, 19.99, 1000.1):
            assert FeeTerms(payment_plan="MONTHLY", monthly_fee=v).monthly_fee == v


# ---------- approval: monthly ----------
class TestMonthlyApproval:
    def test_self_register_fee_ignored_and_blank_rejected(self, tenants):
        a = tenants["A"]
        user_id, _ = register_pending(a["code"], monthly_fee=1)
        assert mdb.users.find_one({"user_id": user_id})["monthly_fee"] is None
        r = a["session"].post(f"{API}/students/{user_id}/approve", json={"shift": "Morning", "joining_date": "2026-12-10"})
        assert r.status_code == 422
        r = a["session"].post(f"{API}/students/{user_id}/approve",
                              json={"shift": "Morning", "joining_date": "2026-12-10", "monthly_fee": None})
        assert r.status_code == 422
        assert mdb.users.find_one({"user_id": user_id})["approval_status"] == "PENDING"
        assert fees_of(user_id) == []

    def test_monthly_approval_creates_joining_invoice_and_idempotent_generate(self, tenants):
        a = tenants["A"]
        user_id, _ = register_pending(a["code"])
        r = a["session"].post(f"{API}/students/{user_id}/approve",
                              json={"shift": "Morning", "joining_date": "2026-11-17", "monthly_fee": 950.5})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["monthly_fee"] == 950.5 and body["fee_plan"]["type"] == "MONTHLY"
        f = fees_of(user_id)
        assert len(f) == 1 and f[0]["amount"] == 950.5 and f[0]["due_date"] == "2026-11-17" and f[0]["month"] == "2026-11"
        # pre-joining month skipped; joining month & next month idempotent
        for m in ("2026-10", "2026-11", "2026-12", "2026-12"):
            r = a["session"].post(f"{API}/fees/generate-invoices", json={"month": m, "user_ids": [user_id]})
            assert r.status_code == 200
        f = fees_of(user_id)
        assert [x["month"] for x in f] == ["2026-11", "2026-12"]
        assert all(x["amount"] == 950.5 for x in f)
        # second approve -> 409
        r = a["session"].post(f"{API}/students/{user_id}/approve",
                              json={"shift": "Morning", "joining_date": "2026-11-17", "monthly_fee": 100})
        assert r.status_code == 409

    def test_zero_fee_no_invoices_and_can_leave(self, tenants):
        a = tenants["A"]
        user_id, em = register_pending(a["code"])
        r = a["session"].post(f"{API}/students/{user_id}/approve",
                              json={"shift": "Morning", "joining_date": "2026-12-01", "monthly_fee": 0})
        assert r.status_code == 200, r.text
        a["session"].post(f"{API}/fees/generate-invoices", json={"month": "2027-01", "user_ids": [user_id]})
        assert fees_of(user_id) == []
        st = login(em, PW)
        prof = st.get(f"{API}/dashboard/student")
        if prof.status_code == 200:
            print("student dashboard keys", list(prof.json().keys())[:20])


# ---------- approval: EMI ----------
class TestEmiApproval:
    def test_emi_schedule_exact(self, tenants, emi_student):
        a = tenants["A"]
        user_id, em, body = emi_student
        assert body["monthly_fee"] is None
        f = fees_of(user_id)
        assert [x["amount"] for x in f] == [333.33, 333.33, 333.34]
        assert [x["due_date"] for x in f] == ["2027-01-31", "2027-02-28", "2027-03-31"]
        assert all(x["billing_type"] == "EMI" and x["installment_count"] == 3 and x["plan_total"] == 1000 for x in f)
        # generation for schedule months and after last installment creates nothing
        for m in ("2027-01", "2027-02", "2027-04", "2027-05"):
            r = a["session"].post(f"{API}/fees/generate-invoices", json={"month": m})
            assert r.status_code == 200
        assert len(fees_of(user_id)) == 3

    def test_emi_rejects_manual_and_create_fee_and_fee_edit(self, tenants, emi_student):
        a = tenants["A"]
        user_id = emi_student[0]
        r = a["session"].post(f"{API}/fees/manual", json={"user_id": user_id, "month": "2027-06", "amount": 100})
        assert r.status_code == 400
        r = a["session"].post(f"{API}/fees", json={"user_id": user_id, "month": "2027-06", "amount": 100})
        assert r.status_code == 400
        r = a["session"].put(f"{API}/students/{user_id}", json={"monthly_fee": 500})
        assert r.status_code == 400
        sup = login(SUPER["email"], SUPER["password"])
        r = sup.put(f"{API}/platform/students/{user_id}/details", json={"monthly_fee": 500})
        assert r.status_code == 400
        # other field edits keep EMI terms
        r = a["session"].put(f"{API}/students/{user_id}", json={"name": "TEST_Renamed"})
        assert r.status_code == 200 and r.json()["fee_plan"]["type"] == "EMI"
        r = sup.put(f"{API}/platform/students/{user_id}/details", json={"name": "TEST_Renamed2"})
        assert r.status_code == 200 and r.json()["fee_plan"]["type"] == "EMI"
        assert len(fees_of(user_id)) == 3

    def test_emi_concurrent_pay_single_receipt(self, tenants, emi_student):
        a = tenants["A"]
        user_id = emi_student[0]
        fee = fees_of(user_id)[0]
        cookies = a["session"].cookies.get_dict()

        def pay(_):
            return requests.post(f"{API}/fees/{fee['fee_id']}/pay", json={"payment_method": "CASH"}, cookies=cookies).status_code
        with cf.ThreadPoolExecutor(6) as ex:
            codes = list(ex.map(pay, range(6)))
        assert codes.count(200) == 1, codes
        rows = list(mdb.ledger.find({"source_id": fee["fee_id"]}))
        assert len(rows) == 1 and rows[0]["amount"] == 333.33

    def test_emi_invalid_approvals(self, tenants):
        a = tenants["A"]
        user_id, _ = register_pending(a["code"])
        bad = [
            {**EMI, "joining_date": "2027-02-01"},  # first due before joining
            {**EMI, "joining_date": "2027-13-01"},
            {**EMI, "first_due_date": "bad", "joining_date": "2027-01-01"},
            {"payment_plan": "EMI", "installment_count": 3, "first_due_date": "2027-01-31", "joining_date": "2027-01-01"},
            {**EMI, "installment_count": 1, "joining_date": "2027-01-01"},
            {**EMI, "installment_count": 61, "joining_date": "2027-01-01"},
            {**EMI, "installment_count": 2.5, "joining_date": "2027-01-01"},
            {**EMI, "total_fee": 0.02, "joining_date": "2027-01-01"},
            {**EMI, "total_fee": -1000, "joining_date": "2027-01-01"},
            {**EMI, "total_fee": "NaN", "joining_date": "2027-01-01"},
        ]
        for b in bad:
            r = a["session"].post(f"{API}/students/{user_id}/approve", json={"shift": "Morning", **b})
            assert r.status_code == 422, (b, r.status_code, r.text)
        assert mdb.users.find_one({"user_id": user_id})["approval_status"] == "PENDING"
        assert fees_of(user_id) == []

    def test_emi_concurrent_approval_no_duplicates(self, tenants):
        a = tenants["A"]
        user_id, _ = register_pending(a["code"])
        cookies = a["session"].cookies.get_dict()
        body = {"shift": "Morning", "joining_date": "2027-01-01", **EMI}

        def approve(_):
            return requests.post(f"{API}/students/{user_id}/approve", json=body, cookies=cookies).status_code
        with cf.ThreadPoolExecutor(5) as ex:
            codes = list(ex.map(approve, range(5)))
        assert codes.count(200) == 1, codes
        assert len(fees_of(user_id)) == 3

    def test_emi_conflict_with_existing_records_409(self, tenants):
        a = tenants["A"]
        user_id, _ = register_pending(a["code"])
        # existing fee record in the EMI window (simulate reinstated student history)
        mdb.fees.insert_one({"fee_id": f"test_conflict_{uid()}", "user_id": user_id, "library_id": a["library_id"],
                             "amount": 10, "month": "2027-02", "status": "PAID", "due_date": "2027-02-05"})
        r = a["session"].post(f"{API}/students/{user_id}/approve",
                              json={"shift": "Morning", "joining_date": "2027-01-01", **EMI})
        assert r.status_code == 409
        assert mdb.users.find_one({"user_id": user_id})["approval_status"] == "PENDING"
        assert len(fees_of(user_id)) == 1


# ---------- Add student ----------
class TestAddStudent:
    def test_add_blank_fee_rejected(self, tenants):
        a = tenants["A"]
        r = a["session"].post(f"{API}/students", json={"name": "TEST_Add", "email": f"test_add_{uid()}@example.com",
                                                        "password": PW, "phone": phone(), "joining_date": "2026-12-05"})
        assert r.status_code == 422

    def test_add_monthly_and_emi(self, tenants):
        a = tenants["A"]
        r = a["session"].post(f"{API}/students", json={"name": "TEST_AddM", "email": f"test_addm_{uid()}@example.com",
                                                        "password": PW, "phone": phone(), "joining_date": "2026-12-05",
                                                        "monthly_fee": 777})
        assert r.status_code == 200, r.text
        f = fees_of(r.json()["user_id"])
        assert len(f) == 1 and f[0]["amount"] == 777 and f[0]["due_date"] == "2026-12-05"
        r = a["session"].post(f"{API}/students", json={"name": "TEST_AddE", "email": f"test_adde_{uid()}@example.com",
                                                        "password": PW, "phone": phone(), "joining_date": "2026-12-05",
                                                        **EMI})
        assert r.status_code == 200, r.text
        assert [x["amount"] for x in fees_of(r.json()["user_id"])] == [333.33, 333.33, 333.34]

    def test_students_mini_returns_actual_fee(self, tenants):
        a = tenants["A"]
        r = a["mgr"].get(f"{API}/fees/students-mini")
        assert r.status_code == 200
        names = {s["name"]: s for s in r.json()}
        assert names["TEST_AddM"]["monthly_fee"] == 777
        assert names["TEST_AddE"]["fee_plan"]["type"] == "EMI"


# ---------- fee edits ----------
class TestFeeEdit:
    def test_edit_updates_only_unpaid_ordinary_rows(self, tenants):
        a = tenants["A"]
        user_id, em = register_pending(a["code"])
        a["session"].post(f"{API}/students/{user_id}/approve",
                          json={"shift": "Morning", "joining_date": "2026-10-03", "monthly_fee": 1000})
        for m in ("2026-11", "2026-12"):
            a["session"].post(f"{API}/fees/generate-invoices", json={"month": m, "user_ids": [user_id]})
        f = {x["month"]: x for x in fees_of(user_id)}
        assert a["session"].post(f"{API}/fees/{f['2026-10']['fee_id']}/pay", json={}).status_code == 200
        r = a["mgr"].post(f"{API}/fees/manual", json={"user_id": user_id, "month": "2027-01", "amount": 1000,
                                                      "record_type": "ADVANCE"})
        assert r.status_code == 200, r.text
        r = a["session"].put(f"{API}/students/{user_id}", json={"monthly_fee": 0})
        assert r.status_code == 200
        f = {x["month"]: x for x in fees_of(user_id)}
        assert f["2026-10"]["amount"] == 1000 and f["2026-10"]["status"] == "PAID"
        assert f["2027-01"]["amount"] == 1000
        assert f["2026-11"]["amount"] == 0 and f["2026-12"]["amount"] == 0
        # manager pending ledger row present for the advance
        assert mdb.ledger.find_one({"source_id": f["2027-01"]["fee_id"]})["status"] == "PENDING"
        # zero dues -> student can leave
        st = login(em, PW)
        r = st.post(f"{API}/students/me/leave")
        assert r.status_code == 200, r.text


# ---------- authorization & tenant isolation ----------
class TestAuthz:
    def test_staff_and_student_denied(self, tenants):
        a = tenants["A"]
        user_id, em = register_pending(a["code"])
        body = {"shift": "Morning", "joining_date": "2026-12-01", "monthly_fee": 1}
        for s in (a["mgr"], a["guard"], login(em, PW)):
            assert s.post(f"{API}/students/{user_id}/approve", json=body).status_code in (401, 403)
            assert s.put(f"{API}/students/{user_id}", json={"monthly_fee": 5}).status_code in (401, 403)
        assert a["guard"].post(f"{API}/fees/manual", json={"user_id": user_id, "month": "2027-01", "amount": 1}).status_code == 403
        assert mdb.users.find_one({"user_id": user_id})["approval_status"] == "PENDING"

    def test_foreign_tenant_404_no_mutation(self, tenants, emi_student):
        a, b = tenants["A"], tenants["B"]
        user_id = emi_student[0]
        fee = fees_of(user_id)[1]
        pend_id, _ = register_pending(a["code"])
        bs = b["session"]
        assert bs.post(f"{API}/students/{pend_id}/approve", json={"shift": "M", "joining_date": "2026-12-01", "monthly_fee": 1}).status_code == 404
        assert bs.get(f"{API}/students/{user_id}/detail").status_code == 404
        assert bs.put(f"{API}/students/{user_id}", json={"name": "x"}).status_code == 404
        assert bs.post(f"{API}/fees/{fee['fee_id']}/pay", json={}).status_code == 404
        assert bs.post(f"{API}/fees/manual", json={"user_id": user_id, "month": "2027-09", "amount": 5}).status_code == 404
        assert all(x["fee_id"] != fee["fee_id"] for x in bs.get(f"{API}/fees").json())
        assert mdb.fees.find_one({"fee_id": fee["fee_id"]})["status"] == "PENDING"
        assert mdb.users.find_one({"user_id": pend_id})["approval_status"] == "PENDING"

    def test_student_sees_only_own_fees(self, tenants, emi_student):
        user_id, em, _ = emi_student
        r = login(em, PW).get(f"{API}/fees")
        assert r.status_code == 200
        assert len(r.json()) == 3 and {x["user_id"] for x in r.json()} == {user_id}


# ---------- regressions / races ----------
class TestRegressionAndRaces:
    def test_manager_cash_collection_monthly(self, tenants):
        a = tenants["A"]
        user_id, _ = register_pending(a["code"])
        assert a["session"].post(f"{API}/students/{user_id}/approve",
                                 json={"shift": "Morning", "joining_date": "2026-12-01", "monthly_fee": 1200.5}).status_code == 200
        fee = fees_of(user_id)[0]
        r = a["mgr"].post(f"{API}/fees/{fee['fee_id']}/pay", json={"payment_method": "CASH"})
        assert r.status_code == 200 and r.json()["status"] == "PAID"
        row = mdb.ledger.find_one({"source_id": fee["fee_id"]})
        assert row["amount"] == 1200.5 and row["status"] == "PENDING"
        assert a["guard"].post(f"{API}/fees/{fees_of(user_id)[0]['fee_id']}/pay", json={}).status_code == 403

    def test_concurrent_monthly_generation_no_duplicates(self, tenants):
        a = tenants["A"]
        user_id, _ = register_pending(a["code"])
        a["session"].post(f"{API}/students/{user_id}/approve",
                          json={"shift": "Morning", "joining_date": "2026-12-01", "monthly_fee": 300})
        cookies = a["session"].cookies.get_dict()

        def gen(_):
            return requests.post(f"{API}/fees/generate-invoices", json={"month": "2027-02", "user_ids": [user_id]},
                                 cookies=cookies).status_code
        with cf.ThreadPoolExecutor(5) as ex:
            codes = list(ex.map(gen, range(5)))
        assert all(c == 200 for c in codes), codes
        assert [f["month"] for f in fees_of(user_id)].count("2027-02") == 1

    def test_concurrent_manual_receipt_no_duplicates(self, tenants):
        a = tenants["A"]
        user_id, _ = register_pending(a["code"])
        a["session"].post(f"{API}/students/{user_id}/approve",
                          json={"shift": "Morning", "joining_date": "2026-12-01", "monthly_fee": 300})
        cookies = a["session"].cookies.get_dict()

        def manual(_):
            return requests.post(f"{API}/fees/manual", json={"user_id": user_id, "month": "2027-05", "amount": 300,
                                                             "record_type": "ADVANCE"}, cookies=cookies).status_code
        with cf.ThreadPoolExecutor(5) as ex:
            codes = list(ex.map(manual, range(5)))
        rows = [f for f in fees_of(user_id) if f["month"] == "2027-05"]
        assert len(rows) == 1, (codes, len(rows))
        assert mdb.ledger.count_documents({"source_id": {"$in": [r["fee_id"] for r in rows]}}) == 1

    def test_student_numbers_unique_after_approvals(self, tenants):
        a = tenants["A"]
        ids = [register_pending(a["code"])[0] for _ in range(2)]  # two simultaneous pending applicants
        for i in ids:
            assert a["session"].post(f"{API}/students/{i}/approve",
                                     json={"shift": "Morning", "joining_date": "2026-12-01", "monthly_fee": 0}).status_code == 200
        nums = [u.get("student_number") for u in mdb.users.find({"library_id": a["library_id"], "role": "STUDENT",
                                                                 "student_number": {"$ne": None}})]
        assert len(nums) == len(set(nums)), sorted(nums)


class TestExistingPinsecReadOnly:
    def test_demo_student_profile_and_owner_detail(self):
        st = login("student@demo.com", "Student@123!")
        r = st.get(f"{API}/dashboard/student")
        assert r.status_code == 200
        d = r.json()
        assert "fee_plan" in d["profile"] and "can_leave" in d
        own = login(PINSEC_OWNER["email"], PINSEC_OWNER["password"])
        r = own.get(f"{API}/students/{d['profile']['user_id']}/detail")
        assert r.status_code == 200
        assert r.json()["total_pending"] == round(sum(f["amount"] for f in r.json()["fees"] if f["status"] == "PENDING"), 2)
        assert own.get(f"{API}/fees").status_code == 200


# ---------- iteration14 regressions: races, fee edits, zero-fee guard, tenant-scoped dues ----------
def _today():
    # Same Indian accounting calendar as core.student_fees.fee_today
    from datetime import datetime, timezone
    from zoneinfo import ZoneInfo
    return datetime.now(timezone.utc).astimezone(ZoneInfo("Asia/Kolkata")).date().isoformat()


def _approved(a, fee, joining=None):
    user_id, em = register_pending(a["code"])
    r = a["session"].post(f"{API}/students/{user_id}/approve",
                          json={"shift": "Morning", "joining_date": joining or _today()[:8] + "01", "monthly_fee": fee})
    assert r.status_code == 200, r.text
    return user_id, em


class TestIteration14:
    def test_concurrent_manual_receipts_single_fee_and_income(self, tenants):
        a = tenants["A"]
        user_id, _ = _approved(a, 300)
        cookies = a["session"].cookies.get_dict()

        def manual(_):
            return requests.post(f"{API}/fees/manual", json={"user_id": user_id, "month": "2027-07", "amount": 300,
                                                             "record_type": "RECEIPT"}, cookies=cookies).status_code
        with cf.ThreadPoolExecutor(8) as ex:
            codes = list(ex.map(manual, range(8)))
        assert codes.count(200) == 1 and all(c in (200, 400) for c in codes), codes
        rows = [f for f in fees_of(user_id) if f["month"] == "2027-07"]
        assert len(rows) == 1 and rows[0]["status"] == "PAID" and rows[0]["fee_id"] == f"monthly_{user_id}_2027-07"
        assert mdb.ledger.count_documents({"source_id": rows[0]["fee_id"]}) == 1

    def test_concurrent_manual_vs_generated_same_month(self, tenants):
        a = tenants["A"]
        cookies = a["session"].cookies.get_dict()
        for _ in range(3):
            user_id, _ = _approved(a, 400)

            def manual(_):
                return ("m", requests.post(f"{API}/fees/manual", json={"user_id": user_id, "month": "2027-08", "amount": 400,
                                                                       "record_type": "ADVANCE"}, cookies=cookies).status_code)

            def gen(_):
                return ("g", requests.post(f"{API}/fees/generate-invoices", json={"month": "2027-08", "user_ids": [user_id]},
                                           cookies=cookies).status_code)
            with cf.ThreadPoolExecutor(8) as ex:
                futs = [ex.submit(manual if i % 2 else gen, i) for i in range(8)]
                codes = [f.result() for f in futs]
            assert all(c in (200, 400) for _, c in codes), codes
            rows = [f for f in fees_of(user_id) if f["month"] == "2027-08"]
            assert len(rows) == 1, (codes, rows)
            n_income = mdb.ledger.count_documents({"source_id": rows[0]["fee_id"]})
            if rows[0].get("record_type") == "ADVANCE":
                assert rows[0]["status"] == "PAID" and n_income == 1
                assert [c for k, c in codes if k == "m"].count(200) == 1
            else:
                assert rows[0]["status"] == "PENDING" and n_income == 0
                assert [c for k, c in codes if k == "m"].count(200) == 0

    def test_student_numbers_unique_concurrent_add_and_approvals(self, tenants):
        a = tenants["A"]
        cookies = a["session"].cookies.get_dict()
        pend = [register_pending(a["code"])[0] for _ in range(4)]

        def add(i):
            return requests.post(f"{API}/students", cookies=cookies, json={
                "name": f"TEST_Conc_{i}", "email": f"test_conc_{uid()}@example.com", "password": PW,
                "phone": phone(), "joining_date": _today(), "monthly_fee": 0}).status_code

        def approve(u):
            return requests.post(f"{API}/students/{u}/approve", cookies=cookies,
                                 json={"shift": "Morning", "joining_date": _today(), "monthly_fee": 0}).status_code
        with cf.ThreadPoolExecutor(10) as ex:
            futs = [ex.submit(add, i) for i in range(6)] + [ex.submit(approve, u) for u in pend]
            codes = [f.result() for f in futs]
        assert all(c == 200 for c in codes), codes
        nums = [u["student_number"] for u in mdb.users.find({"library_id": a["library_id"], "role": "STUDENT",
                                                            "student_number": {"$ne": None}})]
        assert len(nums) == len(set(nums)), sorted(nums)

    def test_self_supplied_student_number_ignored(self, tenants):
        a = tenants["A"]
        em = f"test_stu_{uid()}@example.com"
        r = requests.post(f"{API}/auth/register", json={"name": "TEST_SN", "email": em, "password": PW, "phone": phone(),
                                                        "library_code": a["code"], "shift": "Morning",
                                                        "student_number": "LIB-1001"})
        assert r.status_code == 200
        assert mdb.users.find_one({"user_id": r.json()["user_id"]}).get("student_number") is None

    @pytest.mark.parametrize("who", ["owner", "super"])
    def test_zero_to_positive_creates_current_invoice(self, tenants, who):
        a = tenants["A"]
        user_id, _ = _approved(a, 0)
        assert fees_of(user_id) == []
        s = a["session"] if who == "owner" else login(SUPER["email"], SUPER["password"])
        url = f"{API}/students/{user_id}" if who == "owner" else f"{API}/platform/students/{user_id}/details"
        r = s.put(url, json={"monthly_fee": 650.25})
        assert r.status_code == 200, r.text
        f = fees_of(user_id)
        assert len(f) == 1 and f[0]["amount"] == 650.25 and f[0]["month"] == _today()[:7] and f[0]["status"] == "PENDING"

    @pytest.mark.parametrize("who", ["owner", "super"])
    def test_correction_to_zero_cannot_be_paid(self, tenants, who):
        a = tenants["A"]
        user_id, _ = _approved(a, 500)
        s = a["session"] if who == "owner" else login(SUPER["email"], SUPER["password"])
        url = f"{API}/students/{user_id}" if who == "owner" else f"{API}/platform/students/{user_id}/details"
        assert s.put(url, json={"monthly_fee": 0}).status_code == 200
        fee = fees_of(user_id)[0]
        assert fee["amount"] == 0
        r = a["session"].post(f"{API}/fees/{fee['fee_id']}/pay", json={"payment_method": "CASH"})
        assert r.status_code == 400, r.text
        r = a["mgr"].post(f"{API}/fees/{fee['fee_id']}/pay", json={"payment_method": "CASH"})
        assert r.status_code == 400
        assert mdb.fees.find_one({"fee_id": fee["fee_id"]})["status"] == "PENDING"
        assert mdb.fees.find_one({"fee_id": fee["fee_id"]}).get("receipt_number") is None
        assert mdb.ledger.count_documents({"source_id": fee["fee_id"]}) == 0

    @pytest.mark.parametrize("who", ["owner", "super"])
    def test_unchanged_or_non_fee_edits_keep_legacy_amounts(self, tenants, who):
        a = tenants["A"]
        user_id, _ = _approved(a, 500)
        fee = fees_of(user_id)[0]
        mdb.fees.update_one({"fee_id": fee["fee_id"]}, {"$set": {"amount": 450}})  # legacy differing unpaid amount
        s = a["session"] if who == "owner" else login(SUPER["email"], SUPER["password"])
        url = f"{API}/students/{user_id}" if who == "owner" else f"{API}/platform/students/{user_id}/details"
        for body in ({"phone": phone()}, {"name": "TEST_Renamed_L"}, {"monthly_fee": 500},
                     {"name": "TEST_R2", "monthly_fee": 500}):
            r = s.put(url, json=body)
            assert r.status_code == 200, (body, r.text)
        assert mdb.fees.find_one({"fee_id": fee["fee_id"]})["amount"] == 450
        assert len(fees_of(user_id)) == 1
        u = mdb.users.find_one({"user_id": user_id})
        assert u["monthly_fee"] == 500 and u["fee_plan"]["type"] == "MONTHLY"

    def test_legacy_null_fee_phone_edit_no_fee_required(self, tenants):
        a = tenants["A"]
        user_id, _ = _approved(a, 200)
        mdb.users.update_one({"user_id": user_id}, {"$set": {"monthly_fee": None}, "$unset": {"fee_plan": ""}})
        r = a["session"].put(f"{API}/students/{user_id}", json={"phone": phone(), "purpose": "TEST_purpose"})
        assert r.status_code == 200, r.text
        assert r.json()["monthly_fee"] is None
        assert [f["amount"] for f in fees_of(user_id)] == [200]

    def test_pending_dues_scoped_to_tenant(self, tenants):
        a, b = tenants["A"], tenants["B"]
        user_id, _ = _approved(a, 120)
        mdb.fees.insert_one({"fee_id": f"test_foreign_{uid()}", "user_id": user_id, "library_id": b["library_id"],
                             "amount": 9999, "month": "2027-11", "status": "PENDING", "due_date": "2027-11-05"})
        rows = {s["user_id"]: s for s in a["session"].get(f"{API}/students").json()}
        assert rows[user_id]["pending_dues"] == 120
        r = a["session"].get(f"{API}/students/{user_id}/detail")
        assert r.status_code == 200
        assert r.json()["total_pending"] == 120

    def test_concurrent_generate_and_create_fee_never_500(self, tenants):
        a = tenants["A"]
        cookies = a["session"].cookies.get_dict()
        user_id, _ = _approved(a, 300)

        def gen(_):
            return requests.post(f"{API}/fees/generate-invoices", json={"month": "2027-09", "user_ids": [user_id]},
                                 cookies=cookies).status_code

        def create(_):
            return requests.post(f"{API}/fees", json={"user_id": user_id, "month": "2027-09", "amount": 300},
                                 cookies=cookies).status_code
        with cf.ThreadPoolExecutor(12) as ex:
            futs = [ex.submit(gen if i % 2 else create, i) for i in range(12)]
            codes = [f.result() for f in futs]
        assert 500 not in codes, codes
        assert [f["month"] for f in fees_of(user_id)].count("2027-09") == 1


# ---------- iteration15: IST fee calendar, manual receipt due dates, tenant-scoped detail/dashboard/leave ----------
class TestIteration15:
    def test_fee_today_ist_boundary(self):
        from datetime import datetime, timezone
        from core.student_fees import fee_today
        assert fee_today(datetime(2026, 12, 31, 20, 30, tzinfo=timezone.utc)) == date(2027, 1, 1)
        assert fee_today(datetime(2026, 12, 31, 18, 29, tzinfo=timezone.utc)) == date(2026, 12, 31)
        assert fee_today(datetime(2026, 12, 31, 18, 30, tzinfo=timezone.utc)) == date(2027, 1, 1)
        assert fee_today().isoformat() == _today()

    def test_owner_student_create_default_joining_is_ist_today(self, tenants):
        from api.students import OwnerStudentCreate
        m = OwnerStudentCreate(name="TEST_x", email="test_x@example.com", password=PW, phone=phone(), monthly_fee=1)
        assert m.joining_date.isoformat() == _today()
        a = tenants["A"]
        r = a["session"].post(f"{API}/students", json={"name": "TEST_DefJoin", "email": f"test_dj_{uid()}@example.com",
                                                        "password": PW, "phone": phone(), "monthly_fee": 321})
        assert r.status_code == 200, r.text
        assert r.json()["joining_date"] == _today()
        f = fees_of(r.json()["user_id"])
        assert len(f) == 1 and f[0]["month"] == _today()[:7] and f[0]["due_date"] == _today()

    def test_manual_receipt_joining_month_due_not_before_joining(self, tenants):
        a = tenants["A"]
        user_id, _ = _approved(a, 0, joining="2027-03-20")
        assert fees_of(user_id) == []
        r = a["session"].post(f"{API}/fees/manual", json={"user_id": user_id, "month": "2027-03", "amount": 250,
                                                          "record_type": "RECEIPT"})
        assert r.status_code == 200, r.text
        assert r.json()["due_date"] == "2027-03-20"
        # backdated earlier month intentionally allowed
        r = a["session"].post(f"{API}/fees/manual", json={"user_id": user_id, "month": "2027-02", "amount": 250,
                                                          "record_type": "RECEIPT"})
        assert r.status_code == 200, r.text
        assert r.json()["due_date"] == "2027-02-05"
        due = {f["month"]: f["due_date"] for f in fees_of(user_id)}
        assert due == {"2027-02": "2027-02-05", "2027-03": "2027-03-20"}

    def test_manual_receipt_after_deleting_auto_joining_fee(self, tenants):
        a = tenants["A"]
        user_id, _ = _approved(a, 400, joining="2027-04-02")
        auto = fees_of(user_id)
        assert len(auto) == 1 and auto[0]["due_date"] == "2027-04-02"
        mdb.fees.delete_one({"fee_id": auto[0]["fee_id"], "user_id": user_id})
        r = a["session"].post(f"{API}/fees/manual", json={"user_id": user_id, "month": "2027-04", "amount": 400,
                                                          "record_type": "RECEIPT"})
        assert r.status_code == 200, r.text
        assert r.json()["due_date"] == "2027-04-05"  # joining before the 5th -> regular due day

    def test_foreign_fee_excluded_from_detail_dashboard_leave(self, tenants):
        a, b = tenants["A"], tenants["B"]
        user_id, em = _approved(a, 0)
        user_id2, em2 = _approved(a, 120)
        for u in (user_id, user_id2):
            mdb.fees.insert_one({"fee_id": f"test_foreign_{uid()}", "user_id": u, "library_id": b["library_id"],
                                 "amount": 9999, "month": "2027-11", "status": "PENDING", "due_date": "2027-11-05"})
            mdb.fees.insert_one({"fee_id": f"test_foreign_paid_{uid()}", "user_id": u, "library_id": b["library_id"],
                                 "amount": 5555, "month": "2027-10", "status": "PAID", "due_date": "2027-10-05"})
        d = a["session"].get(f"{API}/students/{user_id2}/detail").json()
        assert d["total_pending"] == 120 and d["total_paid"] == 0
        assert all(f["library_id"] == a["library_id"] for f in d["fees"])
        st2 = login(em2, PW)
        dash = st2.get(f"{API}/dashboard/student").json()
        assert dash["pending_amount"] == 120 and dash["fees_pending_count"] == 1 and dash["fees_paid_count"] == 0
        assert all(f.get("library_id") == a["library_id"] for f in dash["fees"])
        assert st2.post(f"{API}/students/me/leave").status_code == 400
        st = login(em, PW)
        dash = st.get(f"{API}/dashboard/student").json()
        assert dash["pending_amount"] == 0 and dash["fees"] == []
        assert a["session"].get(f"{API}/students/{user_id}/detail").json()["total_pending"] == 0
        r = st.post(f"{API}/students/me/leave")
        assert r.status_code == 200, r.text
