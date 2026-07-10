#!/usr/bin/env bash
set -euo pipefail

SITE_ROOT="${1:-}"
SUBDIR="${2:-sf6-damage-calculator}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="${3:-"$SCRIPT_DIR/sf6-damage-calculator"}"

if [[ -z "$SITE_ROOT" ]]; then
  echo "Usage: sudo bash install-static.sh /path/to/site/root [subdir] [source_dir]"
  echo "Example: sudo bash install-static.sh /var/www/dazezhang.com sf6-damage-calculator"
  exit 1
fi

SUBDIR="${SUBDIR#/}"
SUBDIR="${SUBDIR%/}"

if [[ -z "$SUBDIR" || "$SUBDIR" == "." || "$SUBDIR" == ".." ]]; then
  echo "Invalid subdir: $SUBDIR"
  exit 1
fi

if [[ ! -d "$SOURCE_DIR" ]]; then
  echo "Static source directory not found: $SOURCE_DIR"
  exit 1
fi

mkdir -p "$SITE_ROOT"

SITE_ROOT="$(cd "$SITE_ROOT" && pwd)"
TARGET_DIR="$SITE_ROOT/$SUBDIR"

case "$TARGET_DIR" in
  "$SITE_ROOT"/*) ;;
  *)
    echo "Refusing to deploy outside site root."
    exit 1
    ;;
esac

TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="$TARGET_DIR.backup.$TIMESTAMP"

if [[ -e "$TARGET_DIR" ]]; then
  mv "$TARGET_DIR" "$BACKUP_DIR"
  echo "Previous deploy moved to: $BACKUP_DIR"
fi

mkdir -p "$TARGET_DIR"
cp -a "$SOURCE_DIR"/. "$TARGET_DIR"/

find "$TARGET_DIR" -type d -exec chmod 755 {} \;
find "$TARGET_DIR" -type f -exec chmod 644 {} \;

echo "Deploy complete:"
echo "  $TARGET_DIR"
echo ""
echo "Expected URL:"
echo "  https://dazezhang.com/$SUBDIR/"
