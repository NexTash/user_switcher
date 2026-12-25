// Copyright (c) 2026, NexTash (SMC-PVT) Ltd and contributors
// For license information, please see license.txt

// "Switch User" in the user menu (see user_switcher/switcher.py; the picker is in switch_bar.bundle.js); Ctrl+Shift+U opens it too.
// Offered only when the server put `user_switcher` in the boot. While switched, the bar from switch_bar.bundle.js shows too.
frappe.provide("user_switcher");

// Rows for the user menu: Switch User for those allowed, Switch back while switched.
user_switcher.menu_options = () => [
	{
		name: "user-switcher",
		label: __("Switch User"),
		icon: "users",
		condition: () => !!frappe.boot.user_switcher?.can_switch,
		onclick: () => user_switcher.open(),
	},
	{
		name: "user-switcher-back",
		label: __("Switch back to {0}", [frappe.boot.user_switcher?.origin_name || ""]),
		icon: "undo-2",
		condition: () => !!frappe.boot.user_switcher?.origin,
		onclick: () => window.userSwitcher.back(),
	},
];

// The user menu has no hook for extra rows. Frappe 16.51 builds it inline with frappe.ui.Dropdown,
// so the menu that carries "Logout" gets our row in its first group; later versions list the rows
// in Sidebar.prototype.user_menu_options, which is wrapped instead.
user_switcher.patch_menu = function () {
	const Sidebar = frappe.ui.Sidebar;
	if (Sidebar?.prototype.user_menu_options && !Sidebar.prototype.__user_switcher) {
		const user_menu_options = Sidebar.prototype.user_menu_options;
		Sidebar.prototype.user_menu_options = function () {
			const groups = user_menu_options.call(this);
			groups[0]?.options.push(...user_switcher.menu_options());
			return groups;
		};
		Sidebar.prototype.__user_switcher = true;
		return true;
	}
	const Dropdown = frappe.ui.Dropdown;
	if (Dropdown && !Dropdown.__user_switcher) {
		frappe.ui.Dropdown = class extends Dropdown {
			constructor(opts = {}) {
				try {
					user_switcher.add_to_user_menu(opts?.options);
				} catch (e) {
					console.error("User Switcher: could not add the menu row", e); // never break a menu
				}
				super(opts);
			}
		};
		frappe.ui.Dropdown.__user_switcher = true;
		return true;
	}
	return false;
};

// Options may also be a function (menus built on open); only the user menu's plain list of groups is touched.
user_switcher.add_to_user_menu = function (groups) {
	if (!Array.isArray(groups)) return;
	const names = (g) => (Array.isArray(g?.options) ? g.options.map((o) => o?.name) : []);
	if (!groups.some((g) => names(g).includes("logout"))) return;
	if (groups.some((g) => names(g).includes("user-switcher"))) return;
	if (Array.isArray(groups[0]?.options)) groups[0].options.push(...user_switcher.menu_options());
};

// patched before the desk built its sidebar: the menu row is there
user_switcher.menu_ready = user_switcher.patch_menu() && !frappe.app?.sidebar;

$(document).on("app_ready", () => {
	if (!frappe.boot.user_switcher?.can_switch) return;
	frappe.ui.keys.add_shortcut({
		shortcut: "ctrl+shift+u",
		action: () => user_switcher.open(),
		description: __("Switch User"),
		ignore_inputs: true,
	});
	// the switch bar already offers Switch user while switched
	if (!user_switcher.menu_ready && !frappe.boot.user_switcher.origin) user_switcher.show_button();
});

user_switcher.show_button = function () {
	if (document.getElementById("user-switcher-button")) return;
	$(`<button id="user-switcher-button" class="btn btn-sm btn-default"
			style="position: fixed; right: 16px; bottom: 16px; z-index: 1030; box-shadow: var(--shadow-md);">
			${frappe.utils.icon("users", "sm")} ${__("Switch User")}
		</button>`)
		.on("click", () => user_switcher.open())
		.appendTo(document.body);
};

// The picker lives in switch_bar.bundle.js, shared with the portal and website pages.
user_switcher.open = () => window.userSwitcher.open();
