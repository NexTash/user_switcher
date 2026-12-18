// Copyright (c) 2026, NexTash (SMC-PVT) Ltd and contributors
// For license information, please see license.txt

// "Switch User" in the user menu (see user_switcher/switcher.py); Ctrl+Shift+U opens it too.
// Offered only when the server put `user_switcher` in the boot.
frappe.provide("user_switcher");

user_switcher.menu_option = () => ({
	name: "user-switcher",
	label: __("Switch User"),
	icon: "users",
	condition: () => !!frappe.boot.user_switcher,
	onclick: () => user_switcher.open(),
});

// The user menu has no hook for extra rows. Frappe 16.51 builds it inline with frappe.ui.Dropdown,
// so the menu that carries "Logout" gets our row in its first group; later versions list the rows
// in Sidebar.prototype.user_menu_options, which is wrapped instead.
user_switcher.patch_menu = function () {
	const Sidebar = frappe.ui.Sidebar;
	if (Sidebar?.prototype.user_menu_options && !Sidebar.prototype.__user_switcher) {
		const user_menu_options = Sidebar.prototype.user_menu_options;
		Sidebar.prototype.user_menu_options = function () {
			const groups = user_menu_options.call(this);
			groups[0]?.options.push(user_switcher.menu_option());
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
	if (Array.isArray(groups[0]?.options)) groups[0].options.push(user_switcher.menu_option());
};

// patched before the desk built its sidebar: the menu row is there
user_switcher.menu_ready = user_switcher.patch_menu() && !frappe.app?.sidebar;

$(document).on("app_ready", () => {
	if (!frappe.boot.user_switcher) return;
	frappe.ui.keys.add_shortcut({
		shortcut: "ctrl+shift+u",
		action: () => user_switcher.open(),
		description: __("Switch User"),
		ignore_inputs: true,
	});
	if (!user_switcher.menu_ready) user_switcher.show_button();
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

user_switcher.open = function () {
	frappe.xcall("user_switcher.switcher.get_switchable_users").then(({ current, users }) => {
		const dialog = new frappe.ui.Dialog({
			title: __("Switch User"),
			fields: [
				{ fieldtype: "Data", fieldname: "search", placeholder: __("Search by name, email or role") },
				{ fieldtype: "HTML", fieldname: "users" },
			],
		});
		const origin = frappe.boot.user_switcher?.origin;
		const esc = frappe.utils.escape_html;
		const rows = users.map((u) => {
			const is_current = u.name === current;
			const roles = u.roles.map((r) => __(r)).join(", ");
			return `
				<button class="btn btn-default btn-block text-left user-switcher-row" data-user="${esc(u.name)}"
					data-search="${esc(`${u.full_name} ${u.name} ${roles}`.toLowerCase())}" ${is_current ? "disabled" : ""}
					style="margin-bottom: var(--margin-sm); white-space: normal;">
					<div class="bold">
						${esc(u.full_name)}
						${is_current ? `<span class="indicator-pill green">${__("Current")}</span>` : ""}
						${u.name === origin ? `<span class="indicator-pill gray">${__("You")}</span>` : ""}
					</div>
					<div class="text-muted small">${esc(u.name)} &middot; ${esc(roles)}</div>
				</button>`;
		});
		const $users = dialog.fields_dict.users.$wrapper;
		$users.html(rows.join("") || `<p class="text-muted">${__("No user holds the roles picked in User Switcher Settings.")}</p>`);
		dialog.fields_dict.search.$input.on("input", (e) => {
			const term = (e.target.value || "").toLowerCase().trim();
			$users.find(".user-switcher-row").each((_i, el) => $(el).toggle(!term || el.dataset.search.includes(term)));
		});
		$users.on("click", ".user-switcher-row", (e) => {
			const user = $(e.currentTarget).attr("data-user");
			frappe.xcall("user_switcher.switcher.switch_to", { user }).then(() => (window.location.href = "/app"));
		});
		dialog.show();
	});
};
