# User Switcher

Switch between demo and test users from the user menu, without logging out and in. Useful for walking a client through a process
role by role.

## Use

1. Install: `bench --site <site> install-app user_switcher`
2. Open **User Switcher Settings**, tick **Enable User Switcher** and pick the roles whose users should be listed.
3. Log in as a System Manager (only they can switch). Open the user menu and click **Switch User** (or press Ctrl+Shift+U).

## Rules

- Only a System Manager can switch. Enabled desk and portal users holding a picked role are listed as targets; holding a
  picked role never lets a user switch.
- Users with System Manager are never listed, and System Manager cannot be picked as a role: the switcher never leads to an
  administrator. A System Manager can start switching but cannot be switched back to; log in again for that.
- The person who started switching is kept as the session's audit user.

Turn it off (untick **Enable User Switcher**) on a live site.

## License

MIT
