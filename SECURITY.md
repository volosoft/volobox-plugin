# Security

## Report a vulnerability

Please do not open a public issue for a security problem. Report it privately in one of these ways:

- On GitHub, open the **Security** tab of this repository and choose **Report a vulnerability**.
- Write to info@volobox.io.

Say what you found, which version of the plugin and which AI app it concerns, and how to reproduce it. Leave out anything from a real workspace: names, messages, documents and sign-ins are not needed.

## What belongs here

This repository holds the plugin: its manifests, skills and hooks. The hooks run on your computer, so these matter most:

- a hook that runs, downloads or changes something it should not, or talks to anything but the configured Volobox address
- a way to get a Volobox call approved without the question it should ask
- workspace content or a sign-in that ends up in a file, a log or another service

A problem in Volobox itself, in its sign-in or in what a person can reach there, goes to the same address.

## Supported versions

Fixes go into the latest version. The README says how to update.
