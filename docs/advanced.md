# Advanced features

## Preview, devices, live transfers
- Tap a file to open a full-screen preview: photos (swipe or arrow keys), video, audio, PDF and text.
  Use the `...` button on a row for download / share / copy / keep / delete.
- Every file shows **which device sent it**. The name defaults to something like "Android phone";
  tap *This device* at the bottom of the inbox to rename it. It travels in a small `<name>.pdinfo`
  file next to the upload (hidden in the app, removed with the file).
- While another device is uploading, an **Incoming now** strip shows its file name, device and
  progress (the app polls every 2 s during a transfer).
- **Add a device:** the QR button in the header shows a code for the address you opened PiterDrop at.
  Scan it with the phone camera (the phone must be on the same Tailscale).

## Keep (survive the 36 h expiry)
The drop folder lives in RAM and expires. An optional second volume on the SD card gives you a
*Kept* tab and a **Keep** button that moves a file there:

```sh
mkdir -p data/keep                              # next to docker-compose.yml
# docker-compose.yml: uncomment   - ./data/keep:/w/keep
# cfg/copyparty.conf: uncomment the [/keep] section (limits: df 2g free, 3 GB, 14 days)
docker compose up -d
```
The tab appears by itself when `/keep` exists and you can write to it. Kept files are written to the
SD card, so keep the limits sensible.

## Notifications (ntfy)
A copyparty hook (`cfg/hooks/ntfy.py`, enabled in the example config) posts one notification per
**finished** file - not per chunk - to [ntfy](https://ntfy.sh), including the sending device. The
travel compose in the Cyberdeck repo already runs a self-hosted ntfy; the ntfy phone app then gives
you real push on a locked screen.

```sh
cp cfg/ntfy.url.example cfg/ntfy.url            # then edit: url=..., optional click=, token=, names=0
docker compose restart copyparty
```
File names are sent to the ntfy server. On a server you do not run (ntfy.sh) use a hard-to-guess
topic and `names=0`. Add the line `xar: f,j,/cfg/hooks/ntfy.py` to the `[/drop]` flags of an older
`cfg/copyparty.conf` to enable the hook there.

## Resumable command-line clients
`clients/piterdrop-send.sh` and the Windows *Send to* script upload in 4 MiB chunks like the app. If
the network drops, **run the same command again**: it asks the server how much it already has and
continues. They also record the sending device (`PD_DEVICE` in `~/.config/piterdrop.conf`, or the
name asked during `Install-PiterDrop.ps1`).
