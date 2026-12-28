# Public CDN Worker

Serve files from your own domain with Cloudflare Workers. A visitor opens a link like `https://cdn.example.com/photo.jpg`. The Worker retrieves the file from your storage and can cache it for the next visitor.

Use it for images, videos or app downloads. You still need somewhere to store the files. **Only use a folder or bucket containing files anyone may download.**

[Try it locally](#try-it-locally) · [Go online](#go-online) · [Share an app](#share-an-app) · [Troubleshooting](#troubleshooting)

![Public CDN Worker](./slymb-public-cdn-worker.webp)

## Try it locally

**Interactive demo · English / Français**

If your ZIP includes `dist/demo.html`, open it directly in your browser. Select **FR** or **EN**, choose an update feed and test resuming a download. The demo uses the package version at build time. Storage is simulated. No Cloudflare account or credentials are required.

To generate the same demo from source, follow these steps.

1. Install [Node.js](https://nodejs.org/) 22 or 24. It includes npm.
2. On GitHub, choose **Code → Download ZIP** and unzip the file.
3. Open a terminal in the folder containing `package.json`. Run this command.

```sh
npm run demo
```

Open `dist/demo.html`. The [demo](demo/) uses the current Worker and runs offline. To run the automated tests too, use the following command.

```sh
npm test
```

Look for **fail 0** near the end. The tests use sample files in memory. Nothing is published.

## Go online

You need a Cloudflare account, a domain managed by Cloudflare and a public HTTPS folder. Check your provider's pricing before deploying.

### 1. Check one file

Put a small text file named `test.txt` in your storage. Write `CDN OK` inside. Open its public link in a private browser window. You should see those words without signing in.

| If your file opens here | Use this value for B2_ENDPOINT |
| --- | --- |
| `https://storage.example.com/files/test.txt` | `https://storage.example.com/files` |

Replace the example with your own address. Leave off the filename and the final slash. Use the storage address, never the address of the Worker itself.

### 2. Prepare the Worker

In the same terminal, run these two commands, one at a time.

```sh
npm ci
npm run check
```

The first installs the project tools. The second checks the build without deploying it. Look for `--dry-run: exiting now`.

### 3. Deploy to your account

Open `wrangler.toml` and give `name` a unique value. Reusing an existing Worker name can replace that Worker. Keep the other settings.

When you are ready to publish, sign in and check the account shown by Wrangler.

```sh
npx wrangler login
npx wrangler whoami
```

If the account is correct, deploy the Worker.

```sh
npm run deploy
```

### 4. Connect your storage and domain

In Cloudflare, open **Workers & Pages**, select your Worker and open **Settings**.

1. Under **Variables and Secrets**, add a **Secret** named `B2_ENDPOINT`. Paste the storage address from step 1 and deploy the change. [Cloudflare secret guide](https://developers.cloudflare.com/workers/configuration/secrets/)
2. Under **Domains & Routes**, choose **Add → Custom Domain**. Enter an unused subdomain such as `cdn.example.com` and confirm. This project disables the default `workers.dev` address. [Cloudflare domain guide](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
3. Once the domain is active, open `https://cdn.example.com/test.txt` using your subdomain. Seeing **CDN OK** confirms the complete path works.

Other files now use the same path as in storage. For example, `images/photo.jpg` becomes `https://cdn.example.com/images/photo.jpg`.

## Share an app

1. Upload a signed build with a unique filename, such as `My-App-<version>-arm64-mac.zip`. Never replace an existing build under the same name. Full downloads may stay cached for seven days.
2. Download it from your CDN and verify the signature. Point the feed only to the current build.
3. Use your updater's tools to generate the update feed. This small file tells the app which version to download. Check that the download link points to your CDN, then upload the feed **last**.

The Worker asks storage for a fresh copy of `appcast.xml`, `appcast-*.xml`, `latest.yml` and `latest-*.yml` on each request. Other names may be cached. Your updater handles signing and installation.

Downloads can resume when storage supports a single byte range. Supported extensions are ZIP, DMG, PKG, APK, MSI, EXE, AppImage, DEB, RPM and TAR.GZ. Requests for multiple ranges return HTTP 400.

## Optional settings

Start with the single secret above. Add settings only as you need them. [See the examples](.env.example). Keep real values out of Git.

| Goal | Setting |
| --- | --- |
| Limit which websites can embed media | Set `ALLOWED_DOMAINS` to hostnames separated by commas, without `https://`. Test from a page on your site. |
| Resize images | Set `MAX_WIDTH` in pixels and `IMAGE_QUALITY` from 1 to 100. Image transformations depend on your Cloudflare setup. |
| Remove a folder from incoming paths | `CDN_PREFIX=/app` maps `/app/file.zip` to `/file.zip`. It leaves `/app-beta/file.zip` alone. |
| Customize errors | Set `SITE_NAME`, `SITE_URL`, `ERROR_TITLE` or `ERROR_MESSAGE`. |

Media filters discourage unwanted embedding. They cannot prevent copying or make downloads private. Direct storage links remain accessible.

<details>
<summary>Signed media links for developers</summary>

Enable `REQUIRE_SIGNED_URLS=true` only after your server can generate the links. Store `SIGNING_SECRET` as a separate secret. Never put it in browser code.

Sign the pathname and sorted query string including `exp` (expiry in Unix seconds) and excluding `sig`. Use HMAC-SHA256 and append its hexadecimal digest as `sig`. For example, the input could be `/images/photo.jpg?exp=1893456000&w=1200`. These links apply to media, not installers.

</details>

## Troubleshooting

| What you see | First thing to check |
| --- | --- |
| `npm` is missing | Install Node.js, then reopen the terminal. |
| `package.json` is missing | Open the unzipped folder that contains that file. |
| No public URL | Check that the custom domain is active on the correct Worker. |
| 404 or 502 | Open the original file link. Check spelling, capitalization and the storage address. |
| 403 on a photo | Try `test.txt` first. Media rules may block a direct visit. |
| An older build | Check the feed name and use a new filename for each build. |

By [Slym B.](https://github.com/slymb) · [Bluesky](https://bsky.app/profile/slymb.fr) · [LinkedIn](https://linkedin.com/in/slym)

[Report a problem](https://github.com/slymb/public-cdn-worker/issues) · [Sponsor](https://github.com/sponsors/slymb) · [Buy Me a Coffee](https://buymeacoffee.com/slym) · [Apache 2.0](./LICENSE)
