"""Comprehensive API test script for Outpass System (requires running server on :8001)."""
import sys
from datetime import datetime, timedelta

import requests
from endpoint_test_helpers import BASE_URL, CYAN, RESET, YELLOW, headers, log_test, print_summary


def run_warden_suite(warden_token, student_token, outpass_id, student_info):
    try:
        r = requests.get(f"{BASE_URL}/outpasses/pending", headers=headers(warden_token))
        body = r.json()
        log_test("Get Pending Requests (Warden)", "GET", "/outpasses/pending", r.status_code, 200, {"count": len(body), "first_item": body[0] if body else None})
    except Exception as e:
        log_test("Get Pending Requests", "GET", "/outpasses/pending", 0, 200, error=str(e))

    if outpass_id:
        for label, url, method, tok, payload in [
            (f"Approve Outpass #{outpass_id}", f"/outpasses/{outpass_id}/status", "PATCH", warden_token, {"status": "approved", "warden_notes": "Approved via API test"}),
            (f"Activate Outpass #{outpass_id}", f"/outpasses/{outpass_id}/status", "PATCH", student_token, {"status": "active"}),
            (f"Submit Location #{outpass_id}", f"/location/{outpass_id}", "POST", student_token, {"latitude": 12.9716, "longitude": 77.5946, "accuracy": 10.5, "battery_level": 85}),
            (f"Get Location Logs #{outpass_id}", f"/location/{outpass_id}/logs", "GET", student_token, None),
            ("Get Active Student Locations", "/location/active-students", "GET", warden_token, None),
            (f"Close Outpass #{outpass_id}", f"/outpasses/{outpass_id}/status", "PATCH", student_token, {"status": "closed"}),
        ]:
            try:
                fn = getattr(requests, method.lower())
                r = fn(f"{BASE_URL}{url}", headers=headers(tok), **({"json": payload} if payload is not None else {}))
                log_test(label, method, url, r.status_code, 200, r.json())
            except Exception as e:
                log_test(label, method, url, 0, 200, error=str(e))

    for label, method, url in [
        ("Get Active Outpasses", "GET", "/outpasses/active"),
        ("Expire Overdue Outpasses", "POST", "/outpasses/expire-overdue"),
        ("Warden Analytics", "GET", "/analytics/warden"),
    ]:
        try:
            r = getattr(requests, method.lower())(f"{BASE_URL}{url}", headers=headers(warden_token))
            log_test(label, method, url, r.status_code, 200, r.json())
        except Exception as e:
            log_test(label, method, url, 0, 200, error=str(e))

    bulk_ids = []
    for i in range(2):
        r = requests.post(f"{BASE_URL}/outpasses/request", headers=headers(student_token), json={
            "destination": f"Bulk Test Location {i + 1}",
            "reason": f"Bulk test reason number {i + 1} for testing purposes",
            "departure_time": (datetime.utcnow() + timedelta(hours=1)).isoformat(),
            "expected_return_time": (datetime.utcnow() + timedelta(hours=6)).isoformat(),
        })
        if r.status_code == 200:
            bulk_ids.append(r.json()["id"])
    if bulk_ids:
        r = requests.post(f"{BASE_URL}/outpasses/bulk-action", headers=headers(warden_token), json={"ids": bulk_ids, "action": "approved", "warden_notes": "Bulk approved via test"})
        log_test(f"Bulk Approve {bulk_ids}", "POST", "/outpasses/bulk-action", r.status_code, 200, r.json())

    r = requests.post(f"{BASE_URL}/outpasses/request", headers=headers(student_token), json={
        "destination": "Reject Test Destination",
        "reason": "This outpass will be rejected as part of the test suite",
        "departure_time": (datetime.utcnow() + timedelta(hours=1)).isoformat(),
        "expected_return_time": (datetime.utcnow() + timedelta(hours=6)).isoformat(),
    })
    if r.status_code == 200:
        rid = r.json()["id"]
        r2 = requests.patch(f"{BASE_URL}/outpasses/{rid}/status", headers=headers(warden_token), json={"status": "rejected", "rejection_reason": "Test rejection reason", "warden_notes": "Rejected via API test"})
        log_test(f"Reject Outpass #{rid}", "PATCH", f"/outpasses/{rid}/status", r2.status_code, 200, r2.json())

    r = requests.get(f"{BASE_URL}/outpasses/export-csv", headers=headers(warden_token))
    log_test("Export CSV", "GET", "/outpasses/export-csv", r.status_code, 200, {"content_type": r.headers.get("content-type", ""), "preview": r.text[:300]})

    if student_info:
        sid = student_info.get("id", 1)
        r = requests.get(f"{BASE_URL}/location/student/{sid}", headers=headers(warden_token))
        log_test(f"Get Student #{sid} Track", "GET", f"/location/student/{sid}", r.status_code, r.status_code, r.json())


def main():
    print(f"\n{CYAN}=== OUTPASS SYSTEM — FULL API TEST SUITE ({BASE_URL}) ==={RESET}")
    try:
        r = requests.get(f"{BASE_URL}/health")
        log_test("Health Check", "GET", "/health", r.status_code, 200, r.json())
    except Exception as e:
        log_test("Health Check", "GET", "/health", 0, 200, error=str(e))
        sys.exit(1)

    ts = int(datetime.now().timestamp())
    student_data = {
        "email": f"teststudent_{ts}@test.com", "username": f"teststudent_{ts}",
        "first_name": "Test", "last_name": "Student", "password": "TestPassword123!",
        "student_id": f"STU{ts}", "phone_number": "1234567890", "gender": "Male",
        "dorm_name": "Hostel A", "room_number": "101", "parent_contact": "9876543210", "enrollment_year": 2024,
    }
    r = requests.post(f"{BASE_URL}/auth/register-student", json=student_data)
    log_test("Register Student", "POST", "/auth/register-student", r.status_code, 200, r.json())
    student_info = r.json() if r.status_code == 200 else None

    r = requests.post(f"{BASE_URL}/auth/login", json={"email": student_data["email"], "password": student_data["password"]})
    log_test("Login as Student", "POST", "/auth/login", r.status_code, 200, r.json())
    student_token = r.json().get("access_token") if r.status_code == 200 else None

    r = requests.post(f"{BASE_URL}/auth/login", json={"email": student_data["email"], "password": "WrongPassword123!"})
    log_test("Login Wrong Password", "POST", "/auth/login", r.status_code, 401, r.json())
    r = requests.get(f"{BASE_URL}/auth/me", headers=headers(student_token))
    log_test("Get Current User", "GET", "/auth/me", r.status_code, 200, r.json())
    r = requests.get(f"{BASE_URL}/auth/me")
    log_test("Get Current User No Token", "GET", "/auth/me", r.status_code, 401, r.json())

    r = requests.post(f"{BASE_URL}/outpasses/request", headers=headers(student_token), json={
        "destination": "City Center Mall", "destination_latitude": 12.9716, "destination_longitude": 77.5946,
        "reason": "Shopping and meeting friends downtown for the weekend",
        "departure_time": (datetime.utcnow() - timedelta(hours=1)).isoformat(),
        "expected_return_time": (datetime.utcnow() + timedelta(hours=5)).isoformat(),
    })
    log_test("Create Outpass Request", "POST", "/outpasses/request", r.status_code, 200, r.json())
    outpass_id = r.json().get("id") if r.status_code == 200 else None

    for label, path, expected in [
        ("Get My Requests", "/outpasses/my-requests", 200),
        ("Student -> Pending (403)", "/outpasses/pending", 403),
        ("Student -> Active (403)", "/outpasses/active", 403),
        ("Student -> Analytics (403)", "/analytics/warden", 403),
    ]:
        r = requests.get(f"{BASE_URL}{path}", headers=headers(student_token))
        log_test(label, "GET", path, r.status_code, expected, r.json())

    warden_token = None
    for email, pwd in [("warden@test.com", "TestPassword123!"), ("warden@srm.com", "Warden@123"), ("warden1@college.edu", "warden12345")]:
        r = requests.post(f"{BASE_URL}/auth/login", json={"email": email, "password": pwd})
        if r.status_code == 200:
            warden_token = r.json()["access_token"]
            log_test(f"Warden Login ({email})", "POST", "/auth/login", 200, 200, r.json())
            break
    if not warden_token:
        reg_w_email = "new_warden@test.com"
        r = requests.post(f"{BASE_URL}/auth/register-warden", json={
            "email": reg_w_email, "username": "newwarden", "password": "Password123!",
            "first_name": "New", "last_name": "Warden", "phone_number": "1234567890",
            "warden_id": "W001", "department": "CSE", "assigned_dorms": ["Block A"],
        })
        if r.status_code == 200:
            r_login = requests.post(f"{BASE_URL}/auth/login", json={"email": reg_w_email, "password": "Password123!"})
            warden_token = r_login.json().get("access_token")
            log_test("Register & Login Warden", "POST", "/auth/register-warden", 200, 200)

    if warden_token:
        run_warden_suite(warden_token, student_token, outpass_id, student_info)
    else:
        print(f"{YELLOW}Skipped warden suite — no warden token available.{RESET}")
    print_summary()


if __name__ == "__main__":
    main()
