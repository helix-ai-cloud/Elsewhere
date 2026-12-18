#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null && [[ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]]; then
  set +u
  source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
  set -u
fi
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) < 22 ? 1 : 0)'; then
  echo "请先安装 Node.js 22 或更新版本。"
  exit 1
fi
url="http://127.0.0.1:${ELSE_PORT:-8794}/"
ready() {
  curl -fsS --max-time 1 "${url}mode" 2>/dev/null | grep -q '"version":'
}
if ready; then
  open "$url"
  exit
fi
if [[ ! -x keychain-helper || Keychain.swift -nt keychain-helper ]] && xcrun --find swiftc >/dev/null 2>&1; then
  swiftc Keychain.swift -o keychain-helper || echo "钥匙串不可用，仍可使用临时密钥。"
fi
node server.mjs &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..50}; do
  kill -0 "$pid" 2>/dev/null || exit 1
  if ready; then
    open "$url"
    wait "$pid"
    exit
  fi
  sleep 0.1
done
echo "服务启动超时，请检查端口。"
exit 1
