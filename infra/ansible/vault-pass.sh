#!/bin/sh
# Prints the Ansible Vault password from the macOS login keychain. Store it once with:
#   security add-generic-password -a "$USER" -s coursehub-ansible-vault -w "$(openssl rand -base64 32)"
exec security find-generic-password -a "$USER" -s coursehub-ansible-vault -w
