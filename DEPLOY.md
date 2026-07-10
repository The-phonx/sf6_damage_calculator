# Static Subpage Deploy

This project can be deployed as a static subpage under an existing site.

Default URL path:

```text
/sf6-damage-calculator/
```

## Build the upload package on Windows

```powershell
npm run build:deploy
```

Or choose a custom URL path:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\build-static.ps1 -BasePath "/sf6"
```

The script creates:

```text
deploy/sf6-damage-calculator.zip
```

## Upload and install on the server

Upload `deploy/sf6-damage-calculator.zip` to your server, then run:

```bash
unzip sf6-damage-calculator.zip
sudo bash install-static.sh /path/to/your/site/root sf6-damage-calculator
```

Example:

```bash
sudo bash install-static.sh /var/www/dazezhang.com sf6-damage-calculator
```

Expected URL:

```text
https://dazezhang.com/sf6-damage-calculator/
```
