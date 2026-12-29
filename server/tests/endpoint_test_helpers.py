import json

BASE_URL = "http://localhost:8001"
GREEN, RED, YELLOW, CYAN, BOLD, RESET = "\033[92m", "\033[91m", "\033[93m", "\033[96m", "\033[1m", "\033[0m"

passed = 0
failed = 0
results = []


def headers(token=None):
    h = {"Content-Type": "application/json"}
    if token:
        h["Authorization"] = f"Bearer {token}"
    return h


def log_test(name, method, url, status_code, expected, response_body=None, error=None):
    global passed, failed
    ok = status_code == expected
    icon = f"{GREEN}PASS{RESET}" if ok else f"{RED}FAIL{RESET}"
    passed += 1 if ok else 0
    failed += 0 if ok else 1
    results.append((name, ok))
    print(f"\n{icon}  {BOLD}{name}{RESET}")
    print(f"     {method} {url}  -> {status_code} (expected {expected})")
    if response_body:
        body_str = json.dumps(response_body, indent=2, default=str)
        if len(body_str) > 500:
            body_str = body_str[:500] + "\n     ... (truncated)"
        for line in body_str.split("\n"):
            print(f"     {line}")
    if error:
        print(f"     {RED}Error: {error}{RESET}")


def print_summary():
    print(f"\n{'=' * 70}\n{BOLD}  TEST RESULTS SUMMARY{RESET}\n{'=' * 70}")
    print(f"  {GREEN}Passed: {passed}{RESET}  |  {RED}Failed: {failed}{RESET}  |  Total: {passed + failed}\n")
    for name, ok in results:
        print(f"  {GREEN if ok else RED}{'✔' if ok else '✘'}{RESET}  {name}")
    print(f"\n{'=' * 70}\n  {GREEN if failed == 0 else YELLOW}{BOLD}{'ALL TESTS PASSED!' if failed == 0 else f'{failed} test(s) need attention.'}{RESET}\n{'=' * 70}\n")
