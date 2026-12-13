#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_SITE_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

SITE_ROOT="${SITE_ROOT:-$DEFAULT_SITE_ROOT}"
ENV_FILE="${ENV_FILE:-${SITE_ROOT}/.env}"

# Muat variabel OFFSITE_* dan CONTENT_ROOT/UPLOAD_ROOT dari .env bila belum disetel di environment
if [[ -f "$ENV_FILE" ]]; then
  while IFS='=' read -r raw_key raw_val || [[ -n "${raw_key:-}" ]]; do
    key="${raw_key#"${raw_key%%[![:space:]]*}"}"
    key="${key%"${key##*[![:space:]]}"}"
    [[ -z "$key" || "${key:0:1}" == "#" ]] && continue
    case "$key" in
      CONTENT_ROOT|UPLOAD_ROOT|OFFSITE_BACKUP_MODE|OFFSITE_DRY_RUN|OFFSITE_RSYNC_DEST|OFFSITE_RSYNC_SSH_KEY|OFFSITE_RCLONE_DEST|OFFSITE_RCLONE_CONFIG)
        if [[ -z "${!key+x}" || -z "${!key}" ]]; then
          val="${raw_val%$'\r'}"
          val="${val#\"}"
          val="${val%\"}"
          val="${val#\'}"
          val="${val%\'}"
          export "$key=$val"
        fi
        ;;
    esac
  done < "$ENV_FILE"
fi

CONTENT_ROOT="${CONTENT_ROOT:-${SITE_ROOT}/content}"
UPLOAD_ROOT="${UPLOAD_ROOT:-${SITE_ROOT}/public/uploads}"
BACKUP_MODE="${OFFSITE_BACKUP_MODE:-rsync}"
DRY_RUN="${OFFSITE_DRY_RUN:-false}"

if [[ ! -d "$CONTENT_ROOT" ]]; then
  echo "[offsite-backup] ERROR: Direktori CONTENT_ROOT tidak ditemukan: $CONTENT_ROOT" >&2
  exit 1
fi

echo "[offsite-backup] Mulai pencadangan off-site ($(date -u +%Y-%m-%dT%H:%M:%SZ)) mode=$BACKUP_MODE dry_run=$DRY_RUN"

case "$BACKUP_MODE" in
  rsync)
    DEST="${OFFSITE_RSYNC_DEST:-}"
    if [[ -z "$DEST" ]]; then
      echo "[offsite-backup] ERROR: OFFSITE_RSYNC_DEST wajib diisi di environment atau .env (contoh: backup@storage.example.com:/srv/backups/ixh)." >&2
      exit 1
    fi
    if ! command -v rsync >/dev/null 2>&1; then
      echo "[offsite-backup] ERROR: Perintah 'rsync' tidak terpasang di sistem." >&2
      exit 1
    fi

    RSYNC_ARGS=(-az --delete --exclude='.staging-*' --exclude='.restore-tx-*' --exclude='.tmp-*')
    if [[ "$DRY_RUN" == "true" ]]; then
      RSYNC_ARGS+=(--dry-run --itemize-changes)
    fi

    if [[ -n "${OFFSITE_RSYNC_SSH_KEY:-}" ]]; then
      if [[ ! -f "$OFFSITE_RSYNC_SSH_KEY" ]]; then
        echo "[offsite-backup] ERROR: Berkas SSH key tidak ditemukan: $OFFSITE_RSYNC_SSH_KEY" >&2
        exit 1
      fi
      RSYNC_ARGS+=(-e "ssh -i ${OFFSITE_RSYNC_SSH_KEY} -o BatchMode=yes -o StrictHostKeyChecking=accept-new")
    fi

    # Buat subdirektori lokal jika destinasi berupa path lokal
    if [[ "$DEST" != *:* && "$DRY_RUN" != "true" ]]; then
      mkdir -p "${DEST%/}/content" "${DEST%/}/uploads"
    fi

    rsync "${RSYNC_ARGS[@]}" "${CONTENT_ROOT%/}/" "${DEST%/}/content/"
    if [[ -d "$UPLOAD_ROOT" ]]; then
      rsync "${RSYNC_ARGS[@]}" "${UPLOAD_ROOT%/}/" "${DEST%/}/uploads/"
    else
      echo "[offsite-backup] INFO: UPLOAD_ROOT tidak ditemukan ($UPLOAD_ROOT), lewati sinkronisasi media."
    fi
    ;;

  rclone)
    DEST="${OFFSITE_RCLONE_DEST:-}"
    if [[ -z "$DEST" ]]; then
      echo "[offsite-backup] ERROR: OFFSITE_RCLONE_DEST wajib diisi di environment atau .env (contoh: remote-s3:ixh-backups/prod)." >&2
      exit 1
    fi
    if ! command -v rclone >/dev/null 2>&1; then
      echo "[offsite-backup] ERROR: Perintah 'rclone' tidak terpasang di sistem." >&2
      exit 1
    fi

    RCLONE_ARGS=(--exclude '.staging-*/**' --exclude '.restore-tx-*/**' --exclude '.tmp-*/**')
    if [[ -n "${OFFSITE_RCLONE_CONFIG:-}" ]]; then
      if [[ ! -f "$OFFSITE_RCLONE_CONFIG" ]]; then
        echo "[offsite-backup] ERROR: Berkas konfigurasi rclone tidak ditemukan: $OFFSITE_RCLONE_CONFIG" >&2
        exit 1
      fi
      RCLONE_ARGS+=(--config "$OFFSITE_RCLONE_CONFIG")
    fi
    if [[ "$DRY_RUN" == "true" ]]; then
      RCLONE_ARGS+=(--dry-run)
    fi

    rclone sync "${CONTENT_ROOT%/}" "${DEST%/}/content" "${RCLONE_ARGS[@]}"
    if [[ -d "$UPLOAD_ROOT" ]]; then
      rclone sync "${UPLOAD_ROOT%/}" "${DEST%/}/uploads" "${RCLONE_ARGS[@]}"
    else
      echo "[offsite-backup] INFO: UPLOAD_ROOT tidak ditemukan ($UPLOAD_ROOT), lewati sinkronisasi media."
    fi
    ;;

  *)
    echo "[offsite-backup] ERROR: OFFSITE_BACKUP_MODE tidak dikenal: '$BACKUP_MODE' (gunakan 'rsync' atau 'rclone')." >&2
    exit 1
    ;;
esac

echo "[offsite-backup] Selesai ($(date -u +%Y-%m-%dT%H:%M:%SZ))."
