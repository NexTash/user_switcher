# Copyright (c) 2026, NexTash (SMC-PVT) Ltd and contributors
# For license information, please see license.txt
"""Switch between users without logging out and in, and switch back.

Off until User Switcher Settings is enabled. Only listed users can be reached: enabled users holding a role picked in the
settings and no administrative role. Desk users and portal (website) users can both be listed.

Who decides is the person who started switching in this browser session (the origin), not whoever is signed in now:
- a System Manager may switch to any listed user, desk or portal;
- a listed desk user may switch to other listed desk users (demo and test accounts), never to a portal user;
- a portal user never starts a switch.
While switched, "Switch back" returns to the origin, a System Manager too, and only from the session that started it.
"""

import frappe
from frappe import _
from frappe.sessions import delete_session

SETTINGS = "User Switcher Settings"
ADMIN_ROLES = ("System Manager", "Administrator")
ORIGIN_KEY = "user_switcher_origin"
USER_TYPES = ("System User", "Website User")


def settings():
	return frappe.get_cached_doc(SETTINGS)


def listed_roles() -> list[str]:
	doc = settings()
	return [row.role for row in doc.roles] if doc.enabled else []


def get_origin() -> str | None:
	"""The user who started switching in this browser session, if any (Frappe also keeps it as the session's audit user)."""
	data = frappe.session.data or {}
	if ORIGIN_KEY in data:
		return data[ORIGIN_KEY] or None
	audit_user = data.get("audit_user")
	return audit_user if audit_user and audit_user != frappe.session.user else None


def real_user() -> str:
	"""The person at the keyboard: the origin while switched, else the signed-in user."""
	return get_origin() or frappe.session.user


def is_admin(user: str) -> bool:
	return user == "Administrator" or "System Manager" in frappe.get_roles(user)


def switchable_users(for_user: str | None = None) -> list[dict]:
	"""Enabled users holding a listed role and no administrative role, by name.

	With `for_user`, only those that user may reach: portal users only for a System Manager."""
	roles = listed_roles()
	if not roles:
		return []
	user_types = list(USER_TYPES) if for_user is None or is_admin(for_user) else ["System User"]
	held = {}
	for row in frappe.get_all("Has Role", filters={"parenttype": "User", "role": ("in", roles + list(ADMIN_ROLES))}, fields=["parent", "role"]):
		held.setdefault(row.parent, set()).add(row.role)
	candidates = [u for u, r in held.items() if r & set(roles) and not r & set(ADMIN_ROLES) and u not in ("Administrator", "Guest")]
	users = frappe.get_all("User", filters={"name": ("in", candidates or [""]), "enabled": 1, "user_type": ("in", user_types)},
		fields=["name", "full_name", "user_type"], order_by="full_name asc")
	return [
		{"name": u.name, "full_name": u.full_name or u.name, "portal": u.user_type == "Website User", "roles": [r for r in roles if r in held[u.name]]}
		for u in users
	]


def can_switch() -> bool:
	"""May the person at the keyboard open Switch User?"""
	user = real_user()
	if user == "Guest" or not listed_roles():
		return False
	if is_admin(user):
		return True
	return frappe.get_cached_value("User", user, "user_type") == "System User" and user in {u["name"] for u in switchable_users(user)}


def state() -> dict:
	origin = get_origin()
	return {
		"can_switch": can_switch(),
		"current": frappe.session.user,
		"current_name": frappe.utils.get_fullname(frappe.session.user),
		"origin": origin,
		"origin_name": frappe.utils.get_fullname(origin) if origin else None,
	}


def extend_bootinfo(bootinfo):
	s = state()
	if s["can_switch"] or s["origin"]:
		bootinfo.user_switcher = s


def _check():
	if not can_switch():
		frappe.throw(_("Switching users is not enabled for you."), frappe.PermissionError)


@frappe.whitelist(allow_guest=True)
def get_state() -> dict:
	"""For pages without the desk boot (the portal and other website pages)."""
	if frappe.session.user == "Guest":
		return {}
	return state()


@frappe.whitelist()
def get_switchable_users() -> dict:
	_check()
	return {"current": frappe.session.user, "origin": get_origin(), "users": switchable_users(real_user())}


def _login(user: str, origin: str | None) -> str:
	"""Sign this browser in as `user`, remembering `origin` (None ends switching). Returns where to go next."""
	old_sid = frappe.session.sid
	frappe.local.login_manager.login_as(user, audit_user=origin)  # the real person stays on the session's activity trail
	session = frappe.local.session_obj
	session.data.data[ORIGIN_KEY] = origin
	session.update(force=True)
	delete_session(old_sid, reason="Switched User")
	home = frappe.local.response.get("home_page") or "/"
	return home if home.startswith(("/", "http")) else "/" + home  # Frappe may answer "app/people"


@frappe.whitelist(methods=["POST"])
def switch_to(user: str) -> dict:
	_check()
	origin = real_user()
	if user == origin:
		return switch_back()
	if user not in {u["name"] for u in switchable_users(origin)}:
		frappe.throw(_("You cannot switch to {0}.").format(frappe.bold(user)), frappe.PermissionError)
	return {"redirect": _login(user, origin)}


@frappe.whitelist(methods=["POST"])
def switch_back() -> dict:
	origin = get_origin()
	if not origin:
		frappe.throw(_("You have not switched to another user."))
	if not frappe.db.get_value("User", origin, "enabled"):
		frappe.throw(_("{0} is disabled; log in again.").format(frappe.bold(origin)), frappe.PermissionError)
	return {"redirect": _login(origin, None)}
