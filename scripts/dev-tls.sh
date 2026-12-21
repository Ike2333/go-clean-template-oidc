#!/bin/sh
# Generate a private development chain once. Only the leaf key is retained.
set -eu
dir=$1
if [ -s "$dir/dev-ca.crt" ] && [ -s "$dir/dev-server.key" ] && [ -s "$dir/dev-server.crt" ]; then
    exit 0
fi
if [ "$dir" != "./.local-tls" ] && [ "$dir" != ".local-tls" ]; then
    echo "Supply dev-ca.crt, dev-server.crt and dev-server.key in $dir" >&2
    exit 1
fi
umask 077
mkdir -p "$dir"
for file in dev-ca.crt dev-server.crt dev-server.key; do
    if [ -e "$dir/$file" ]; then
        echo "Incomplete TLS configuration in $dir. Move the existing files before regenerating." >&2
        exit 1
    fi
done

work=$(mktemp -d)
trap 'rm -f "$work/ca.key" "$work/request" "$work/extensions" "$work/dev-ca.crt" "$work/dev-server.crt" "$work/dev-server.key"; rmdir "$work"' EXIT
openssl req -new -x509 -nodes -newkey ec -pkeyopt ec_paramgen_curve:P-256 \
    -keyout "$work/ca.key" -out "$work/dev-ca.crt" -days 397 \
    -subj "/CN=go-clean-template Local CA $(openssl rand -hex 6)" \
    -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
    -addext "keyUsage=critical,keyCertSign,cRLSign"
openssl req -new -nodes -newkey ec -pkeyopt ec_paramgen_curve:P-256 \
    -keyout "$work/dev-server.key" -out "$work/request" -subj /CN=web.127.0.0.1.nip.io
cat >"$work/extensions" <<'EOF'
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature
extendedKeyUsage=serverAuth
subjectAltName=DNS:web.127.0.0.1.nip.io,DNS:api.127.0.0.1.nip.io,DNS:s3.127.0.0.1.nip.io,DNS:127.0.0.1.nip.io,DNS:localhost,DNS:rustfs,IP:127.0.0.1,IP:::1
EOF
openssl x509 -req -in "$work/request" -CA "$work/dev-ca.crt" -CAkey "$work/ca.key" \
    -set_serial "0x$(openssl rand -hex 16)" -days 365 -extfile "$work/extensions" -out "$work/dev-server.crt"
openssl verify -CAfile "$work/dev-ca.crt" "$work/dev-server.crt"
# The private directory restricts host access. Non-root containers bind the files individually.
install -m 644 "$work/dev-ca.crt" "$work/dev-server.crt" "$work/dev-server.key" "$dir/"
echo "Local development CA created at $dir/dev-ca.crt"
