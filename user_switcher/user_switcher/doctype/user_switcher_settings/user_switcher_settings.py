# Copyright (c) 2026, NexTash (SMC-PVT) Ltd and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document

from user_switcher.switcher import ADMIN_ROLES


class UserSwitcherSettings(Document):
	def validate(self):
		seen = set()
		for row in self.roles:
			if row.role in ADMIN_ROLES:
				frappe.throw(_("{0} cannot be listed: switching would give its powers to any listed user.").format(frappe.bold(row.role)))
			if row.role in seen:
				frappe.throw(_("{0} is listed twice.").format(frappe.bold(row.role)))
			seen.add(row.role)
		if self.enabled and not self.roles:
			frappe.throw(_("Pick at least one role to show in Switch User."))
