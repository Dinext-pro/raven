#!/usr/bin/env bash
# Run from the installed Raven checkout with bench, Node and Cypress available.
# Set RAVEN_UI_QA_PROJECT to the existing synthetic project for this run.
set -euo pipefail

bench_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd)"
python="$bench_root/env/bin/python"
run_id="$("$python" -c 'import secrets; print(secrets.token_hex(10))')"
export CYPRESS_dictationUser="raven-dictation-ui-$run_id@example.invalid"
export CYPRESS_dictationPassword="$("$python" -c 'import secrets; print(secrets.token_urlsafe(24))')"
export CYPRESS_dictationSubject="Raven dictation failure test $run_id"
export CYPRESS_dictationProject="${RAVEN_UI_QA_PROJECT:?Select an existing synthetic project}"
export ELECTRON_EXTRA_LAUNCH_ARGS="${ELECTRON_EXTRA_LAUNCH_ARGS:+$ELECTRON_EXTRA_LAUNCH_ARGS }--disable-gpu --disable-dev-shm-usage"

fixture() {
  (
    cd "$bench_root/sites"
    "$python" - "$1" <<'PY'
import json
import os
import sys
import time

import frappe
from frappe.utils.password import update_password
from frappe.sessions import clear_sessions

email = os.environ["CYPRESS_dictationUser"]
subject = os.environ["CYPRESS_dictationSubject"]
project_name = os.environ["CYPRESS_dictationProject"]

frappe.init("localhost")
frappe.connect()
frappe.set_user("Administrator")
try:
    if sys.argv[1] == "create":
        project = frappe.get_doc("Project", project_name)
        user = frappe.get_doc({
            "doctype": "User",
            "email": email,
            "first_name": "Raven Dictation UI",
            "language": "ru",
            "send_welcome_email": 0,
            "user_type": "System User",
            "onboarding_status": json.dumps({"Dinext Workspace Orientation": {"is_complete": True}}),
        }).insert(ignore_permissions=True)
        # Dinext_User can create Tasks; the team lead role provides the Project read permission.
        user.add_roles("System Manager", "Raven User", "Raven Admin", "Projects User", "Dinext_User", "Dinext_Team_Lead")
        frappe.get_doc({
            "doctype": "User Permission", "user": email, "allow": "Project", "for_value": project_name,
        }).insert(ignore_permissions=True)
        project.append("custom_ts_details", {
            "pt_role": "QA Engineer", "pt_participant_type": "User", "pt_participant": email,
            "allow_approval": 0, "pt_allow_pss": 0,
        }).db_insert()
        frappe.clear_document_cache("Project", project_name)
        frappe.clear_cache(user=email)
        frappe.db.set_value("Raven User", {"user": email}, "onboarded", 1)
        update_password(email, os.environ["CYPRESS_dictationPassword"])
        frappe.db.commit()
    else:
        clear_sessions(user=email, keep_current=False, force=True)
        for attempt in range(3):
            try:
                tasks = frappe.get_all(
                    "Task", filters={"subject": ["like", subject + " %"], "owner": email, "project": project_name},
                    pluck="name",
                )
                for task in tasks:
                    channels = frappe.get_all("Raven Channel", filters={
                        "linked_doctype": "Task", "linked_document": task, "owner": email, "type": "Private",
                    }, pluck="name")
                    for channel in channels:
                        frappe.delete_doc("Raven Channel", channel, force=True, ignore_permissions=True)
                    frappe.delete_doc("Task", task, force=True, ignore_permissions=True)
                frappe.db.delete("Project Team Details", {
                    "parent": project_name, "parenttype": "Project", "parentfield": "custom_ts_details",
                    "pt_participant_type": "User", "pt_participant": email,
                })
                frappe.db.delete("User Permission", {"user": email, "allow": "Project", "for_value": project_name})
                frappe.clear_document_cache("Project", project_name)
                if frappe.db.exists("User", email):
                    frappe.delete_doc("User", email, force=True, ignore_permissions=True)
                frappe.db.commit()
                break
            except frappe.QueryTimeoutError:
                frappe.db.rollback()
                if attempt == 2:
                    raise
                time.sleep(1)
finally:
    frappe.destroy()
PY
  )
}

case "${1:-all}" in
  all)
    specs=cypress/integration/dictation-failures.js,cypress/integration/dictation-desk.js
    specs="$specs,cypress/integration/message-card-mobile.js,cypress/integration/message-card-desk.js"
    ;;
  desk-card)
    specs=cypress/integration/message-card-desk.js
    ;;
  *)
    echo "Usage: $0 [all|desk-card]" >&2
    exit 2
    ;;
esac

curl --fail --location --silent --show-error --max-time 15 --output /dev/null http://localhost:8000/raven
trap 'fixture cleanup' EXIT
fixture create

cd "$bench_root"
RAVEN_CONVERSATION_TESTS=1 bench --site localhost run-ui-tests raven --headless --browser electron --spec "$specs"
