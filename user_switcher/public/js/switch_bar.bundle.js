// Copyright (c) 2026, NexTash (SMC-PVT) Ltd and contributors
// For license information, please see license.txt

// The switch bar and the Switch User picker, in plain JS so they work everywhere: the desk (app_include_js), Frappe website
// pages (web_include_js) and single-page portals that load web_include_js themselves.
// - While switched: a bar in the corner, "Viewing as <name>", with Switch user and Switch back.
// - Not switched, outside the desk: a small "Switch user" button for those allowed (the desk has its user menu row).
(function () {
	if (window.userSwitcher) return;
	const API = "/api/method/user_switcher.switcher.";
	const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
	const t = (s) => (window.__ ? window.__(s) : s);
	const inDesk = () => !!(window.frappe && window.frappe.boot && window.frappe.boot.sysdefaults);
	const csrf = () => {
		const token = (window.frappe && window.frappe.csrf_token) || window.csrf_token || "";
		return token && token !== "{{ csrf_token }}" ? token : "";
	};

	// GET without args; POST (JSON) with them.
	async function call(method, args = null) {
		const res = await fetch(API + method, {
			method: args ? "POST" : "GET",
			credentials: "same-origin",
			headers: { Accept: "application/json", "Content-Type": "application/json", "X-Frappe-CSRF-Token": csrf() },
			body: args ? JSON.stringify(args) : undefined,
		});
		const body = await res.json().catch(() => ({}));
		if (!res.ok) {
			let msg = t("Something went wrong. Please try again.");
			try {
				msg = JSON.parse(JSON.parse(body._server_messages)[0]).message.replace(/<[^>]+>/g, "");
			} catch (e) {}
			throw new Error(msg);
		}
		return body.message;
	}

	const go = (r) => (window.location.href = (r && r.redirect) || "/");
	const fail = (e) => window.alert(e.message);

	let state = null;

	function css() {
		if (document.getElementById("us-style")) return;
		const style = document.createElement("style");
		style.id = "us-style";
		style.textContent = `
			.us-bar{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:2147483000;display:flex;align-items:center;gap:6px;
				padding:6px 6px 6px 12px;border-radius:999px;background:#171717;color:#fff;font:500 13px/1.2 Inter,system-ui,sans-serif;
				box-shadow:0 8px 24px -8px rgba(0,0,0,.45)}
			.us-bar.us-solo{padding:6px}
			.us-bar b{font-weight:600}
			.us-bar button{all:unset;cursor:pointer;padding:6px 10px;border-radius:999px;background:rgba(255,255,255,.12);color:#fff;font:500 12.5px/1 Inter,system-ui,sans-serif;white-space:nowrap}
			.us-bar button:hover{background:rgba(255,255,255,.22)}
			.us-bar button.us-primary{background:#fff;color:#171717}
			.us-bar button.us-primary:hover{background:#e5e5e5}
			.us-who{max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
			@media (max-width:767px){.us-bar{bottom:calc(76px + env(safe-area-inset-bottom));right:12px;left:12px;justify-content:space-between}}
			.us-back{position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.4);display:flex;align-items:flex-start;justify-content:center;padding:10vh 16px 16px}
			.us-modal{width:100%;max-width:460px;max-height:75vh;display:flex;flex-direction:column;background:#fff;color:#171717;border-radius:12px;
				box-shadow:0 24px 60px -12px rgba(0,0,0,.35);font:14px/1.4 Inter,system-ui,sans-serif;overflow:hidden}
			.us-head{display:flex;align-items:center;justify-content:space-between;padding:16px 18px 10px}
			.us-head h3{margin:0;font-size:17px;font-weight:600}
			.us-x{all:unset;cursor:pointer;font-size:20px;line-height:1;padding:4px 8px;border-radius:6px;color:#737373}
			.us-x:hover{background:#f5f5f5}
			.us-search{margin:0 18px 10px;padding:9px 12px;border:1px solid #d4d4d4;border-radius:8px;font:inherit;outline:none}
			.us-search:focus{border-color:#171717}
			.us-list{overflow-y:auto;padding:0 10px 12px}
			.us-row{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;padding:9px 10px;border-radius:8px;cursor:pointer}
			.us-row:hover{background:#f5f5f5}
			.us-row[disabled]{cursor:default;opacity:.55;background:none}
			.us-av{flex:none;width:32px;height:32px;border-radius:50%;background:#e5e5e5;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:13px;color:#404040}
			.us-name{font-weight:500}
			.us-sub{font-size:12px;color:#737373;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
			.us-tag{margin-left:6px;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:500;background:#f5f5f5;color:#525252}
			.us-tag.us-green{background:#dcfce7;color:#166534}
			.us-empty{padding:16px 10px;color:#737373}
			.us-group{padding:10px 10px 4px;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#a3a3a3}`;
		document.head.appendChild(style);
	}

	function renderBar() {
		document.getElementById("us-bar")?.remove();
		if (!state || !state.current) return;
		const switched = !!state.origin;
		if (!switched && (!state.can_switch || inDesk())) return;
		css();
		const bar = document.createElement("div");
		bar.id = "us-bar";
		bar.className = "us-bar" + (switched ? "" : " us-solo");
		bar.innerHTML = switched
			? `<span class="us-who" title="${esc(state.current)}">${t("Viewing as")} <b>${esc(state.current_name)}</b></span>
				<span style="display:flex;gap:6px">
					${state.can_switch ? `<button type="button" data-us="open">${t("Switch user")}</button>` : ""}
					<button type="button" class="us-primary" data-us="back">${t("Switch back")}</button>
				</span>`
			: `<button type="button" data-us="open">${t("Switch user")}</button>`;
		bar.querySelector('[data-us="open"]')?.addEventListener("click", open);
		bar.querySelector('[data-us="back"]')?.addEventListener("click", back);
		document.body.appendChild(bar);
	}

	function row(u, current, origin) {
		const is_current = u.name === current;
		const initials = (u.full_name || u.name).split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
		const search = `${u.full_name} ${u.name} ${u.roles.join(" ")}`.toLowerCase();
		return `<button type="button" class="us-row" data-user="${esc(u.name)}" data-search="${esc(search)}" ${is_current ? "disabled" : ""}>
			<span class="us-av">${esc(initials)}</span>
			<span style="min-width:0;flex:1">
				<div class="us-name">${esc(u.full_name)}${is_current ? `<span class="us-tag us-green">${t("Current")}</span>` : ""}${u.name === origin ? `<span class="us-tag">${t("You")}</span>` : ""}</div>
				<div class="us-sub">${esc(u.name)} · ${esc(u.roles.join(", "))}</div>
			</span>
		</button>`;
	}

	async function open() {
		let data;
		try {
			data = await call("get_switchable_users");
		} catch (e) {
			return fail(e);
		}
		css();
		const { current, origin, users } = data;
		const desk = users.filter((u) => !u.portal);
		const portal = users.filter((u) => u.portal);
		const group = (label, list) => (list.length ? `<div class="us-group">${label}</div>` + list.map((u) => row(u, current, origin)).join("") : "");
		const back_row = origin
			? `<button type="button" class="us-row" data-back="1"><span class="us-av">↩</span><span style="flex:1"><div class="us-name">${t("Switch back to")} ${esc(state?.origin_name || origin)}</div><div class="us-sub">${esc(origin)}</div></span></button>`
			: "";
		const wrap = document.createElement("div");
		wrap.className = "us-back";
		wrap.innerHTML = `<div class="us-modal" role="dialog" aria-modal="true" aria-label="${t("Switch User")}">
			<div class="us-head"><h3>${t("Switch User")}</h3><button type="button" class="us-x" aria-label="${t("Close")}">×</button></div>
			<input class="us-search" type="search" placeholder="${t("Search by name, email or role")}">
			<div class="us-list">${back_row}${
				users.length
					? portal.length && desk.length
						? group(t("Desk users"), desk) + group(t("Portal users"), portal)
						: users.map((u) => row(u, current, origin)).join("")
					: `<div class="us-empty">${t("No user holds the roles picked in User Switcher Settings.")}</div>`
			}</div>
		</div>`;
		const close = () => {
			wrap.remove();
			document.removeEventListener("keydown", onKey);
		};
		const onKey = (e) => e.key === "Escape" && close();
		document.addEventListener("keydown", onKey);
		wrap.addEventListener("click", (e) => e.target === wrap && close());
		wrap.querySelector(".us-x").addEventListener("click", close);
		wrap.querySelector(".us-search").addEventListener("input", (e) => {
			const term = e.target.value.toLowerCase().trim();
			wrap.querySelectorAll(".us-row[data-user]").forEach((el) => (el.style.display = !term || el.dataset.search.includes(term) ? "" : "none"));
		});
		wrap.querySelector(".us-list").addEventListener("click", (e) => {
			const el = e.target.closest(".us-row");
			if (!el || el.disabled) return;
			el.disabled = true;
			if (el.dataset.back) return back();
			call("switch_to", { user: el.dataset.user }).then(go, (err) => {
				el.disabled = false;
				fail(err);
			});
		});
		document.body.appendChild(wrap);
		wrap.querySelector(".us-search").focus();
	}

	function back() {
		return call("switch_back", {}).then(go, fail);
	}

	async function init() {
		if (inDesk()) state = window.frappe.boot.user_switcher || null;
		else {
			try {
				state = await call("get_state");
			} catch (e) {
				state = null;
			}
		}
		renderBar();
	}

	window.userSwitcher = { open, back, init, get state() { return state; } };
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
	else init();
})();
