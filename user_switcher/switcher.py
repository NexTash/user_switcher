# Copyright (c) 2026, NexTash (SMC-PVT) Ltd and contributors
# For license information, please see license.txt
"""Switch between demo and test users from the user menu, without logging out and in.

Off until User Switcher Settings is enabled. Only listed users can be reached: enabled desk users holding a role picked in the
settings and no administrative role. A listed user may switch to any other listed user; a System Manager may start a switch but
cannot be switched back to (log in again for that), so the switcher never leads to an administrator.
"""

import frappe
from frappe import _
from frappe.sessions import delete_session

SETTINGS = "User Switcher Settings"
ADMIN_ROLES = ("System Manager", "Administrator")
ORIGIN_KEY = "user_switcher_origin"


def settings():
	return frappe.get_cached_doc(SETTINGS)


def listed_roles() -> list[str]:
	doc = settings()
	return [row.role for row in doc.roles] if doc.enabled else []


def get_origin() -> str | None:
	"""The user who started switching in this browser session, if any (Frappe also keeps it as the session's audit user)."""
	data = frappe.session.data or {}
	if data.get(ORIGIN_KEY):
		return data[ORIGIN_KEY]
	audit_user = data.get("audit_user")
	return audit_user if audit_user and audit_user != frappe.session.user else None


def switchable_users() -> list[dict]:
	"""Enabled desk users holding a listed role and no administrative role, by name."""
	roles = listed_roles()
	if not roles:
		return []
	held = {}
	for row in frappe.get_all("Has Role", filters={"parenttype": "User", "role": ("in", roles + list(ADMIN_ROLES))}, fields=["parent", "role"]):
		held.setdefault(row.parent, set()).add(row.role)
	candidates = [u for u, r in held.items() if r & set(roles) and not r & set(ADMIN_ROLES) and u != "Administrator"]
	users = frappe.get_all("User", filters={"name": ("in", candidates or [""]), "enabled": 1, "user_type": "System User"}, fields=["name", "full_name"],
		order_by="full_name asc")
	return [{"name": u.name, "full_name": u.full_name or u.name, "roles": [r for r in roles if r in held[u.name]]} for u in users]


def can_switch() -> bool:
	user = frappe.session.user
	if user == "Guest" or not listed_roles():
		return False
	return "System Manager" in frappe.get_roles(user) or user in {u["name"] for u in switchable_users()}


def extend_bootinfo(bootinfo):
	if can_switch():
		bootinfo.user_switcher = {"origin": get_origin() or frappe.session.user}


def _check():
	if not can_switch():
		frappe.throw(_("Switching users is not enabled for you."), frappe.PermissionError)


@frappe.whitelist()
def get_switchable_users() -> dict:
	_check()
	return {"current": frappe.session.user, "users": switchable_users()}


@frappe.whitelist(methods=["POST"])
def switch_to(user: str):
	_check()
	if user not in {u["name"] for u in switchable_users()}:
		frappe.throw(_("You cannot switch to {0}.").format(frappe.bold(user)), frappe.PermissionError)
	origin = get_origin() or frappe.session.user
	old_sid = frappe.session.sid
	frappe.local.login_manager.login_as(user, audit_user=origin)  # the real person stays on the session's activity trail
	session = frappe.local.session_obj
	session.data.data[ORIGIN_KEY] = origin
	session.update(force=True)
	delete_session(old_sid, reason="Switched User")
