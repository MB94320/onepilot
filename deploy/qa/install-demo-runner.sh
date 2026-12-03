#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077
export PATH=/usr/sbin:/usr/bin:/sbin:/bin

readonly version=2.338.2
readonly digest=baebf204307bac6193480852732f0aba2ae97b6c5597c244f4d5558390147c40
readonly archive_url="https://github.com/actions/runner/releases/download/v${version}/actions-runner-linux-x64-${version}.tar.gz"
readonly account=p6one-demo-runner
readonly runner_dir=/opt/p6one-demo-runner
readonly state_dir=/var/lib/p6one-demo-runner-state
readonly service=p6one-demo-runner.service
readonly unit="/etc/systemd/system/$service"
readonly repository=https://github.com/MB94320/onepilot

fail() { printf '%s\n' "$1" >&2; exit 1; }
usage() { printf 'Usage: %s --verify-package FILE | --check-account EXPECTED_HOSTNAME | --install EXPECTED_HOSTNAME\n' "$0"; }

verify_package() {
  [[ -f $1 && ! -L $1 ]] || fail 'Runner archive is missing or is a symbolic link.'
  local actual
  actual=$(sha256sum < "$1")
  [[ ${actual%% *} == "$digest" ]] || fail 'Runner archive does not match the pinned official SHA-256.'
  printf 'P6ONE_RUNNER_ARCHIVE_VERIFIED=%s\n' "$version"
}

case "${1:-}" in
  --help) usage; exit 0 ;;
  --verify-package) (($# == 2)) || { usage; exit 64; }; verify_package "$2"; exit 0 ;;
  --install|--check-account) (($# == 2)) || { usage; exit 64; } ;;
  *) usage; exit 64 ;;
esac

[[ $EUID -eq 0 ]] || fail 'Run initial provisioning as root; the runner itself will be unprivileged.'
[[ $(uname -s) == Linux && $(uname -m) == x86_64 ]] || fail 'Linux x64 is required.'
source /etc/os-release
[[ ${ID:-} == debian || ${ID:-} == ubuntu ]] || fail 'Debian or Ubuntu is required.'
[[ -d /run/systemd/system ]] || fail 'An active systemd host is required.'
[[ $2 =~ ^[a-zA-Z0-9][a-zA-Z0-9-]*$ && $2 == "$(hostname -s)" ]] || fail 'Host does not match the explicit DEMO target.'
for command in curl tar sha256sum runuser useradd systemctl flock; do
  command -v "$command" >/dev/null || fail "Required command missing: $command."
done

private_api_status() {
  curl --noproxy '*' --silent --show-error --output /dev/null --write-out '%{http_code}' \
    --connect-timeout 5 --max-time 10 http://127.0.0.1:8000/api/v1/version
}
verify_account() {
  [[ $(id -u "$account") -ne 0 && $(id -Gn "$account") == "$account" ]] || fail 'Runner account has unexpected group membership.'
  local login home shell
  IFS=: read -r login _ _ _ _ home shell < <(getent passwd "$account")
  [[ $login == "$account" && $home == "$runner_dir" && $shell == /usr/sbin/nologin ]] || fail 'Existing runner account does not match the dedicated account.'
  if command -v sudo >/dev/null; then
    local policy='' status=0
    policy=$(LC_ALL=C sudo -n -l -U "$account" 2>&1) || status=$?
    if [[ $status == 0 || $status == 1 ]] &&
       [[ $policy =~ ^User\ $account\ is\ not\ allowed\ to\ run\ sudo\ on\ [A-Za-z0-9._-]+\.$ ]]; then
      printf 'P6ONE_RUNNER_SUDO_POLICY=DENIED (sudo -l exit %s)\n' "$status"
    elif [[ $status == 0 ]]; then
      fail 'Sudo lists privileges for the dedicated runner account. Review its effective sudo policy before continuing.'
    else
      fail "Could not verify the dedicated runner sudo policy (sudo -l exit $status)."
    fi
  fi
}

if [[ $1 == --check-account ]]; then
  verify_account
  exit 0
fi

exec 9>/run/p6one-demo-runner-install.lock
flock -n 9 || fail 'Another DEMO runner provisioning process is active.'

if [[ -e $unit || -L $unit ]]; then
  [[ -f $state_dir/registered && ! -L $unit && -x $runner_dir/runsvc.sh ]] || fail 'An existing runner service is not managed by this installer.'
  verify_account
  systemctl daemon-reload
  [[ $(systemctl show -p User --value "$service") == "$account" &&
     $(systemctl show -p WorkingDirectory --value "$service") == "$runner_dir" &&
     $(systemctl show -p FragmentPath --value "$service") == "$unit" ]] || fail 'Existing systemd service has a different identity or location.'
  if ! systemctl is-enabled --quiet "$service" || ! systemctl is-active --quiet "$service"; then
    systemctl enable --now "$service"
  fi
  printf 'P6ONE_DEMO_RUNNER_SERVICE_ACTIVE=%s\n' "$service"
  exit 0
fi

[[ -t 0 && -t 1 ]] || fail 'Use an interactive DEMO terminal for the masked GitHub registration token.'
[[ $(private_api_status) == 401 ]] || fail 'The private Coolify API did not return the expected anonymous HTTP 401 on loopback.'
archive=''
unit_tmp=''
trap 'unset registration_token; [[ -z $archive ]] || rm -f -- "$archive"; [[ -z $unit_tmp ]] || rm -f -- "$unit_tmp"' EXIT

start_fresh=false
resume_account=false
if [[ ! -e $runner_dir && ! -L $runner_dir ]]; then
  if [[ ! -e $state_dir && ! -L $state_dir ]] && ! getent passwd "$account" >/dev/null; then
    start_fresh=true
  elif [[ -d $state_dir && ! -L $state_dir && $(stat -c '%u:%g:%a' -- "$state_dir") == 0:0:700 &&
          -z $(find "$state_dir" -mindepth 1 -maxdepth 1 -print -quit) ]] && getent passwd "$account" >/dev/null; then
    verify_account
    resume_account=true
    printf 'P6ONE_RUNNER_RESUME=ACCOUNT_CREATED\n'
  fi
fi

if $start_fresh || $resume_account; then
  archive=$(mktemp /var/tmp/p6one-demo-runner.XXXXXXXX.tar.gz)
  curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    --tlsv1.2 --connect-timeout 10 --max-time 300 --retry 2 --output "$archive" "$archive_url"
  verify_package "$archive"
  if $start_fresh; then
    install -d -m 0700 "$state_dir"
    useradd --system --user-group --home-dir "$runner_dir" --no-create-home --shell /usr/sbin/nologin "$account"
    verify_account
  fi
  install -d -m 0700 -o "$account" -g "$account" "$runner_dir"
  runuser -u "$account" -- tar -xzf - --no-same-owner --no-same-permissions -C "$runner_dir" < "$archive"
  runuser -u "$account" -- install -m 0755 "$runner_dir/bin/runsvc.sh" "$runner_dir/runsvc.sh"
  printf '%s\n' "$digest" > "$state_dir/package-sha256"
else
  [[ ! -L $state_dir && ! -L $runner_dir && -f $state_dir/package-sha256 &&
     $(cat "$state_dir/package-sha256") == "$digest" && -x $runner_dir/runsvc.sh ]] ||
    fail 'Existing installation or partial extraction needs review. No files have been overwritten.'
  verify_account
fi

if [[ ! -f $state_dir/registered ]]; then
  [[ ! -e $runner_dir/.runner && ! -e $runner_dir/.credentials ]] || fail 'An existing GitHub registration needs review. No runner will be replaced.'
  IFS= read -r -s -p 'Jeton temporaire GitHub Actions du dépôt MB94320/onepilot : ' registration_token </dev/tty
  printf '\n'
  [[ $registration_token =~ ^[[:graph:]]+$ ]] || fail 'The registration token is empty or malformed.'
  cd "$runner_dir"
  printf '%s\n' "$registration_token" | runuser -u "$account" -- env -i HOME="$runner_dir" PATH="$PATH" LANG=C.UTF-8 \
    /bin/bash -c '
      IFS= read -r ACTIONS_RUNNER_INPUT_TOKEN
      export ACTIONS_RUNNER_INPUT_TOKEN
      exec "$@"
    ' runner ./config.sh --unattended --url "$repository" --name p6one-demo --labels p6one-demo --work _work
  unset registration_token
  [[ -s $runner_dir/.runner && -s $runner_dir/.credentials ]] || fail 'GitHub did not persist the runner configuration.'
  touch "$state_dir/registered"
fi

unit_tmp=$(mktemp /etc/systemd/system/.p6one-demo-runner.XXXXXXXX)
cat > "$unit_tmp" <<'UNIT'
[Unit]
Description=P6ONE DEMO GitHub Actions Runner
After=network-online.target
Wants=network-online.target

[Service]
User=p6one-demo-runner
Group=p6one-demo-runner
WorkingDirectory=/opt/p6one-demo-runner
ExecStart=/opt/p6one-demo-runner/runsvc.sh
KillMode=process
TimeoutStopSec=5min
Restart=on-failure
RestartSec=10s
UMask=0077
NoNewPrivileges=true
CapabilityBoundingSet=
PrivateTmp=true
ProtectHome=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
UNIT
chmod 0644 "$unit_tmp"
ln -T "$unit_tmp" "$unit"
systemctl daemon-reload
systemctl enable --now "$service"
systemctl is-active --quiet "$service"
printf 'P6ONE_DEMO_RUNNER_SERVICE_ACTIVE=%s\n' "$service"
