---
name: workspace-setup
description: Use when an administrator sets up their company's Volobox workspace for the first time or finishes that setup, such as "we just installed Volobox, what now", "what is left to set up" or "help me with the setup checklist". It covers the workspace for everyone, such as models, email, teammates and integrations. To connect this AI app to Volobox or repair its sign-in, use setup instead. For everyday work, use the use-volobox skill.
---

# Set up the Volobox workspace

1. Call `volobox_get_connection`. If there is no such tool, or it fails, this app is not connected yet: use the setup skill first, then come back here.
2. Call `volobox_get_guide` with the name `workspace-setup`, and follow it. The guide knows the setup steps of this Volobox version, so do not list steps from memory. The rules of the use-volobox skill still hold.
3. If that guide is not available, say so. Give the person the link in `instance.url` from `volobox_get_connection`, and tell them that administrators find the setup checklist there, in the admin settings under **Setup**. Someone who does not see it needs to ask an administrator.
