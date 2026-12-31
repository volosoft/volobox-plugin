: << 'CMDBLOCK'
@echo off
REM Starts a Volobox hook on every operating system: run-hook.cmd <host> <event>
REM Windows runs this half; a Unix shell skips to the half below CMDBLOCK.
REM Without Node there is nothing to run, so both halves end quietly with 0.
REM where.exe is called by full path with $PATH: so nothing is taken from the current folder.
setlocal
set "NODE_EXE="
if defined SystemRoot for /f "delims=" %%N in ('"%SystemRoot%\System32\where.exe" $PATH:node.exe 2^>nul') do if not defined NODE_EXE set "NODE_EXE=%%N"
if not defined NODE_EXE if defined ProgramFiles if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE exit /b 0
"%NODE_EXE%" "%~dp0hook.mjs" %1 %2 2>nul
exit /b 0
CMDBLOCK

# Unix, and Git Bash on Windows. No dirname, cat or subshell: a session can start with a broken PATH.
case "$0" in
  */*|*\\*) here="${0%[/\\]*}" ;;
  *) here="." ;;
esac
node_bin=""
if command -v node >/dev/null 2>&1; then
  node_bin="node"
else
  # An app started from the desktop often misses the folders a terminal has.
  for candidate in /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node; do
    if [ -x "$candidate" ]; then
      node_bin="$candidate"
      break
    fi
  done
fi
[ -n "$node_bin" ] || exit 0
"$node_bin" "$here/hook.mjs" "$1" "$2" 2>/dev/null
exit 0
