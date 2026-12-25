# Copyright (c) 2026, NexTash (SMC-PVT) Ltd and contributors
# For license information, please see license.txt

import frappe
from frappe.tests import IntegrationTestCase

from user_switcher import switcher

ROLE = "User Switcher Test Role"
PORTAL_ROLE = "User Switcher Portal Test Role"  # no desk access: its holders are website (portal) users
CLERK, BOSS = "switch.clerk@example.com", "switch.boss@example.com"
PORTAL, PORTAL_2 = "switch.portal@example.com", "switch.portal2@example.com"


def make_user(email: str, roles: list[str]):
	if not frappe.db.exists("User", email):
		frappe.get_doc({"doctype": "User", "email": email, "first_name": email.split("@")[0], "send_welcome_email": 0,
			"roles": [{"role": r} for r in roles]}).insert(ignore_permissions=True)


class TestUserSwitcher(IntegrationTestCase):
	@classmethod
	def setUpClass(cls):
		super().setUpClass()
		if not frappe.db.exists("Role", ROLE):
			frappe.get_doc({"doctype": "Role", "role_name": ROLE, "desk_access": 1}).insert(ignore_permissions=True)
		if not frappe.db.exists("Role", PORTAL_ROLE):
			frappe.get_doc({"doctype": "Role", "role_name": PORTAL_ROLE, "desk_access": 0}).insert(ignore_permissions=True)
		make_user(CLERK, [ROLE])
		make_user(BOSS, [ROLE, "System Manager"])
		make_user(PORTAL, [PORTAL_ROLE])
		make_user(PORTAL_2, [PORTAL_ROLE])

	def setUp(self):
		frappe.set_user("Administrator")

	def tearDown(self):
		frappe.session.data.pop(switcher.ORIGIN_KEY, None)
		frappe.set_user("Administrator")

	def configure(self, enabled: int, roles: list[str]):
		doc = frappe.get_doc(switcher.SETTINGS)
		doc.enabled = enabled
		doc.set("roles", [{"role": r} for r in roles])
		doc.save()

	def test_off_until_enabled(self):
		self.configure(0, [])
		self.assertEqual(switcher.switchable_users(), [])
		frappe.set_user(CLERK)
		self.assertFalse(switcher.can_switch())
		with self.assertRaises(frappe.PermissionError):
			switcher.get_switchable_users()

	def test_lists_role_holders_never_administrators(self):
		self.configure(1, [ROLE])
		names = {u["name"] for u in switcher.switchable_users()}
		self.assertIn(CLERK, names)
		self.assertNotIn(BOSS, names)
		self.assertNotIn("Administrator", names)
		frappe.set_user(BOSS)
		self.assertTrue(switcher.can_switch())
		with self.assertRaises(frappe.PermissionError):
			switcher.switch_to("Administrator")

	def test_listed_desk_user_never_starts_a_switch(self):
		"""A listed role decides who can be reached, not who may switch: an employee cannot become HR."""
		self.configure(1, [ROLE])
		frappe.set_user(CLERK)
		self.assertFalse(switcher.can_switch())
		with self.assertRaises(frappe.PermissionError):
			switcher.get_switchable_users()
		with self.assertRaises(frappe.PermissionError):
			switcher.switch_to(BOSS)

	def test_settings_refuse_admin_roles(self):
		with self.assertRaises(frappe.ValidationError):
			self.configure(1, ["System Manager"])
		with self.assertRaises(frappe.ValidationError):
			self.configure(1, [])

	def test_portal_users_listed(self):
		self.configure(1, [ROLE, PORTAL_ROLE])
		self.assertEqual(frappe.db.get_value("User", PORTAL, "user_type"), "Website User")
		self.assertIn(PORTAL, {u["name"] for u in switcher.switchable_users()})

	def test_portal_user_never_starts_a_switch(self):
		self.configure(1, [ROLE, PORTAL_ROLE])
		frappe.set_user(PORTAL)
		self.assertFalse(switcher.can_switch())
		with self.assertRaises(frappe.PermissionError):
			switcher.get_switchable_users()
		with self.assertRaises(frappe.PermissionError):
			switcher.switch_to(PORTAL_2)

	def test_origin_decides_while_switched(self):
		"""Switched from a System Manager to a portal user: still allowed to switch on and to go back."""
		self.configure(1, [ROLE, PORTAL_ROLE])
		frappe.set_user(PORTAL)
		frappe.session.data[switcher.ORIGIN_KEY] = BOSS
		self.assertEqual(switcher.real_user(), BOSS)
		self.assertTrue(switcher.can_switch())
		self.assertIn(PORTAL_2, {u["name"] for u in switcher.get_switchable_users()["users"]})
		state = switcher.get_state()
		self.assertEqual((state["current"], state["origin"]), (PORTAL, BOSS))

	def test_switch_back_needs_a_switch(self):
		self.configure(1, [ROLE])
		frappe.set_user(BOSS)
		with self.assertRaises(frappe.ValidationError):
			switcher.switch_back()
