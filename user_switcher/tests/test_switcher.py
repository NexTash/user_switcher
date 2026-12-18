# Copyright (c) 2026, NexTash (SMC-PVT) Ltd and contributors
# For license information, please see license.txt

import frappe
from frappe.tests import IntegrationTestCase

from user_switcher import switcher

ROLE = "User Switcher Test Role"
CLERK, BOSS = "switch.clerk@example.com", "switch.boss@example.com"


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
		make_user(CLERK, [ROLE])
		make_user(BOSS, [ROLE, "System Manager"])

	def setUp(self):
		frappe.set_user("Administrator")

	def tearDown(self):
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
		frappe.set_user(CLERK)
		self.assertTrue(switcher.can_switch())
		with self.assertRaises(frappe.PermissionError):
			switcher.switch_to(BOSS)

	def test_settings_refuse_admin_roles(self):
		with self.assertRaises(frappe.ValidationError):
			self.configure(1, ["System Manager"])
		with self.assertRaises(frappe.ValidationError):
			self.configure(1, [])
