# Send to PiterDrop from every platform

"Share" / "Send to" menus are provided by each operating system, so PiterDrop plugs into each one
the way that system allows. Replace `http://pa` with your address if it differs.

| Platform | How | Setup |
|---|---|---|
| **Android** (Chrome, Edge), **ChromeOS** | Share sheet -> *PiterDrop* (installed PWA, Web Share Target) | Open `https://pa.<tailnet>.ts.net`, *Install app* (needs the HTTPS overlay) |
| **iPhone / iPad / Mac** | Share sheet -> *PiterDrop* (Apple Shortcut) | Build the shortcut below (2 min) |
| **Windows** | Right-click -> *Send to* -> *PiterDrop* | `clients\windows\Install-PiterDrop.ps1` |
| **Linux** | Dolphin: right-click -> *Send to PiterDrop*; Nautilus: *Scripts* menu; or the command line | `clients/piterdrop-send.sh` + config |
| **macOS / WSL / any shell** | `piterdrop-send.sh FILE...` | `clients/piterdrop-send.sh` + config |

Safari and iOS do not support Web Share Target, so Apple devices need the Shortcut; there is no way
around that for a web app.

## Windows

```powershell
cd clients\windows
.\Install-PiterDrop.ps1          # asks for the address and password
```

It copies the script to `%APPDATA%\PiterDrop`, stores the password protected with Windows DPAPI
(only readable by your Windows account) and adds `PiterDrop` to the *Send to* menu. Needs the
`curl.exe` that ships with Windows 10/11. Remove with `.\Install-PiterDrop.ps1 -Uninstall`.

## Linux / macOS / shell

```sh
install -m 755 clients/piterdrop-send.sh ~/.local/bin/
printf 'PD_URL=http://pa\nPD_PASSWORD=your-password\n' > ~/.config/piterdrop.conf
chmod 600 ~/.config/piterdrop.conf
piterdrop-send.sh photo.jpg report.pdf
```

- **Dolphin (KDE):** `cp clients/linux/piterdrop-send.desktop ~/.local/share/kio/servicemenus/`
- **Nautilus (GNOME):** `ln -s ~/.local/bin/piterdrop-send.sh ~/.local/share/nautilus/scripts/"Send to PiterDrop"`
- **macOS Finder:** Automator -> *Quick Action* (files, Finder) -> *Run Shell Script* with
  `~/.local/bin/piterdrop-send.sh "$@"` (arguments: *as arguments*); or use the Shortcut below.

Uploads are chunked and resumable (run the same command again after a dropped connection). If a name is already taken, the script adds a time stamp instead of overwriting.

## iPhone, iPad and Mac (Shortcuts)

Not covered by automated tests - built from how the Shortcuts app works.

1. *Shortcuts* -> **+** -> name it `PiterDrop`.
2. Shortcut details (i) -> enable **Show in Share Sheet** and **Receive** images, media, files, PDFs.
3. Add **Repeat with Each** over *Shortcut Input*.
4. Inside: **Get Contents of URL**
   - URL: `http://pa/drop/` followed by the variable *Repeat Item -> Name*
   - Show More -> Method **PUT**, Headers: `PW` = your password, Request Body **File** = *Repeat Item*
5. After the loop: **Show Notification** "Sent to PiterDrop".

The same shortcut appears in the Mac Share menu and Quick Actions (macOS 12+).
