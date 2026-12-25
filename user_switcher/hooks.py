app_name = "user_switcher"
app_title = "User Switcher"
app_publisher = "NexTash (SMC-PVT) Ltd"
app_description = "Switch between desk and portal users, and back, without logging out"
app_email = "support@nextash.com"
app_license = "mit"

# "Switch User" in the user menu (and Ctrl+Shift+U), offered only when User Switcher Settings is enabled.
app_include_js = ["switch_bar.bundle.js", "user_switcher.bundle.js"]
# website pages, and portals that load web_include_js (the switch bar finds out over the API whether to show).
# Bundles get hashed file names from bench build, so no cache serves an old copy.
web_include_js = ["switch_bar.bundle.js"]
extend_bootinfo = "user_switcher.switcher.extend_bootinfo"
