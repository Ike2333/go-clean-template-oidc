#!/bin/sh
# Generate a local private CA (public cert only retained) and a TLS leaf certificate
# covering loopback, Docker internal service host (example-web) and any requested IPs/hosts.
set -eu

usage() {
    cat <<'EOF'
Usage: sh scripts/dev-tls.sh [--force] [--dir DIR] [--days DAYS] [IP_OR_HOST ...]

Options:
  -f, --force       Overwrite existing certificates in DIR
  -d, --dir DIR     Output directory (default: $DEV_TLS_DIR or ./.local-tls)
      --days DAYS   Leaf certificate validity in days (default: 365)
  -h, --help        Show this help message

Environment:
  DEV_TLS_DIR       Default output directory (./.local-tls)
  WEB_HOST          Primary IP or hostname added to SAN and used as CN
  TRAEFIK_HOST      Base domain for Traefik mode (adds *.TRAEFIK_HOST to SAN)
  TLS_EXTRA_SANS    Additional comma- or space-separated IPs or DNS names
EOF
}

force=0
dir="${DEV_TLS_DIR:-./.local-tls}"
days=365

while [ $# -gt 0 ]; do
    case "$1" in
        -f|--force)
            force=1
            shift
            ;;
        -d|--dir)
            if [ $# -lt 2 ]; then
                echo "Missing value for $1" >&2
                exit 1
            fi
            dir=$2
            shift 2
            ;;
        --days)
            if [ $# -lt 2 ]; then
                echo "Missing value for $1" >&2
                exit 1
            fi
            days=$2
            shift 2
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        --)
            shift
            break
            ;;
        -*)
            echo "Unknown option: $1" >&2
            usage >&2
            exit 1
            ;;
        *)
            break
            ;;
    esac
done

case "$days" in
    ''|*[!0-9]*)
        echo "Invalid --days value: $days" >&2
        exit 1
        ;;
esac

if [ "$force" -eq 0 ] && [ -s "$dir/dev-ca.crt" ] && [ -s "$dir/dev-server.crt" ] && [ -s "$dir/dev-server.key" ]; then
    echo "TLS certificates already exist in $dir (pass --force to regenerate)."
    exit 0
fi

if [ "$force" -eq 0 ]; then
    for file in dev-ca.crt dev-server.crt dev-server.key; do
        if [ -e "$dir/$file" ]; then
            echo "Incomplete TLS files in $dir. Pass --force or clean up existing files before regenerating." >&2
            exit 1
        fi
    done
fi

san_list=""
add_san() {
    raw=$1
    [ -n "$raw" ] || return 0

    case "$raw" in
        IP:*|DNS:*)
            entry=$raw
            ;;
        *)
            # Strip optional brackets around IPv6 addresses.
            cleaned=$(printf '%s' "$raw" | sed 's/^\[//; s/\]$//')
            if printf '%s\n' "$cleaned" | grep -Eq '^([0-9]{1,3}\.){3}[0-9]{1,3}$'; then
                entry="IP:$cleaned"
            elif printf '%s' "$cleaned" | grep -q ':'; then
                entry="IP:$cleaned"
            else
                entry="DNS:$cleaned"
            fi
            ;;
    esac

    case ",$san_list," in
        *",$entry,"*) ;;
        *)
            if [ -z "$san_list" ]; then
                san_list=$entry
            else
                san_list="$san_list,$entry"
            fi
            ;;
    esac
}

# Always cover loopback and the internal Compose Web proxy hostname (for integration tests).
add_san "IP:127.0.0.1"
add_san "IP:::1"
add_san "DNS:localhost"
add_san "DNS:example-web"

cn=""
if [ -n "${WEB_HOST:-}" ]; then
    cn=$WEB_HOST
    add_san "$WEB_HOST"
fi

if [ -n "${TRAEFIK_HOST:-}" ]; then
    add_san "DNS:*.${TRAEFIK_HOST}"
fi

if [ -n "${TLS_EXTRA_SANS:-}" ]; then
    old_ifs=$IFS
    IFS=', '
    for item in $TLS_EXTRA_SANS; do
        add_san "$item"
    done
    IFS=$old_ifs
fi

for arg in "$@"; do
    old_ifs=$IFS
    IFS=','
    for item in $arg; do
        [ -n "$item" ] || continue
        if [ -z "$cn" ]; then
            cn=$(printf '%s' "$item" | sed 's/^IP://; s/^DNS://; s/^\[//; s/\]$//')
        fi
        add_san "$item"
    done
    IFS=$old_ifs
done

if [ -z "$cn" ]; then
    cn="127.0.0.1"
fi

ca_days=$((days + 32))
if [ "$ca_days" -lt 397 ]; then
    ca_days=397
fi

umask 077
mkdir -p "$dir"
chmod 700 "$dir" 2>/dev/null || true

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

openssl req -new -x509 -nodes -newkey ec -pkeyopt ec_paramgen_curve:P-256 \
    -keyout "$work/ca.key" -out "$work/dev-ca.crt" -days "$ca_days" \
    -subj "/CN=go-clean-template Local CA $(openssl rand -hex 6)" \
    -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
    -addext "keyUsage=critical,keyCertSign,cRLSign"

openssl req -new -nodes -newkey ec -pkeyopt ec_paramgen_curve:P-256 \
    -keyout "$work/dev-server.key" -out "$work/request.csr" \
    -subj "/CN=$cn"

cat >"$work/extensions.cnf" <<EOF
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature
extendedKeyUsage=serverAuth
subjectAltName=$san_list
EOF

openssl x509 -req -in "$work/request.csr" \
    -CA "$work/dev-ca.crt" -CAkey "$work/ca.key" \
    -set_serial "0x$(openssl rand -hex 16)" \
    -days "$days" \
    -extfile "$work/extensions.cnf" \
    -out "$work/dev-server.crt"

openssl verify -CAfile "$work/dev-ca.crt" "$work/dev-server.crt"

# The private directory restricts host access. Containers bind individual files.
install -m 644 "$work/dev-ca.crt" "$dir/dev-ca.crt"
install -m 644 "$work/dev-server.crt" "$dir/dev-server.crt"
install -m 644 "$work/dev-server.key" "$dir/dev-server.key"

echo "Generated local TLS certificates in $dir"
echo "  CN:   $cn"
echo "  SANs: $san_list"
echo "  Trust cert: $dir/dev-ca.crt"
