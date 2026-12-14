#!/bin/sh
set -e
exec 3<> /dev/tty
printf '%s\n' 'TERMINAL_PROMPT' >&3
IFS= read -r answer <&3
printf 'TERMINAL_ARGUMENT %s\n' "$1"
printf 'TERMINAL_ENV %s\n' "$BRUTX_TERMINAL_NODE"
printf 'TERMINAL_ANSWER %s\n' "$answer"
