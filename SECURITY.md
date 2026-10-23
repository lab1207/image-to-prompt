# Security policy

## The short version

Image to Prompt is local. Every image read happens in the browser canvas. There is no upload endpoint, no server-side image processing, no account, and no third-party AI call. The app does not store images.

## Supported versions

The `main` branch is the supported version. Cloudflare Pages deployments are built from it.

## Reporting a vulnerability

Please **do not** open a public issue for a security problem.

Use GitHub's private vulnerability reporting:

1. Go to the repository's **Security** tab.
2. Choose **Report a vulnerability**.
3. Include a description, reproduction steps, affected files, and the impact you believe is possible.

You can also open the form directly at <https://github.com/lab1207/image-to-prompt/security/advisories/new>.

Please redact tokens, cookies, file contents, and personal data from logs or screenshots. A minimal reproduction with a synthetic image is more useful than a live secret.

This is a small project maintained on a best-effort basis. I aim to acknowledge a report within seven days and will coordinate disclosure after a fix is available.

## Scope

- image handling and output encoding in the browser
- accidental disclosure of a local image or generated prompt
- dependency or build issues with a security impact
- misleading privacy claims in the interface or documentation

## Out of scope

- the visual accuracy or quality of the generated prompt
- the behavior of third-party design tools or image models where a prompt is pasted
- reports that require attaching a private or client image

## Safe testing

- Use a local or test deployment.
- Never test with another person's token, account, files, or private links.
- Do not run denial-of-service, spam, or resource-exhaustion tests against the live deployment.
- Stop testing if you encounter real personal data and report the exposure instead of collecting it.
