# Public CDN Worker

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-orange?logo=cloudflare)](#go-online)
[![Storage: public HTTPS](https://img.shields.io/badge/Storage-Public_HTTPS-007ec6)](#1-check-one-file)
[![Tested with Node.js 22 and 24](https://img.shields.io/badge/Node.js-22_%7C_24-43853d?logo=nodedotjs&logoColor=white)](#development)
[![Wrangler 4](https://img.shields.io/badge/Wrangler-4-f48120)](package.json)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)

Serve **images, videos and public files** from your own domain with Cloudflare Workers. Keep your files where they are. The Worker reads them from storage and can reuse a cached copy for the next visitor.

For example, a photo stored at `https://storage.example.com/files/images/lake.jpg` becomes available at `https://cdn.example.com/images/lake.jpg`.

[Try the demo](#try-the-demo) · [Connect your storage](#go-online) · [Show media on a website](#show-media-on-a-website) · [Settings](#optional-settings) · [Troubleshooting](#troubleshooting)

![Public CDN Worker with optional media access rules](./slymb-public-cdn-worker.webp)

## Try the demo

1. On GitHub, choose **Code → Download ZIP** and extract the archive.
2. Open the **dist** folder and double-click **demo.html**.
3. Choose **EN** or **FR**. Start with the image and click **Test the cache**. The second request uses the cached copy.

Select **Video** to play a short clip, **Document** to read a text file or **Domain access** to compare two websites requesting the same image. You can also try resuming a ZIP download or refreshing an update feed.

The demo runs the Worker in your browser with local sample files and a simulated cache. No account, installation or internet connection is needed after extraction. The displayed addresses are examples.

## Go online

You need a Cloudflare account, a domain managed by Cloudflare, Node.js 22 or 24 and a public HTTPS storage folder. **Only use a folder containing files anyone may download.** Check your provider's pricing before deploying.

### 1. Check one file

Put a small text file named `test.txt` in your storage. Write `CDN OK` inside. Open its public link in a private browser window. You should see those words without signing in.

| If your file opens here | Use this value for B2_ENDPOINT |
| --- | --- |
| `https://storage.example.com/files/test.txt` | `https://storage.example.com/files` |

Replace the example with your own address. Leave off the filename and the final slash. Use the storage address, never the address of the Worker itself.

### 2. Prepare the Worker

Open a terminal in the extracted folder containing `package.json`. Run these commands one at a time.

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

## Show media on a website

Put an image and a video in your storage folder. Use their paths in your HTML, replacing the example domain with yours.

```html
<img src="https://cdn.example.com/images/lake.jpg" alt="Mountain lake">
<video src="https://cdn.example.com/videos/sunset.mp4" controls></video>
<a href="https://cdn.example.com/docs/guide.pdf">Read the guide</a>
```

With only `B2_ENDPOINT` configured, the Worker serves media and files without a domain allowlist or signed links. Keep the same folders and filenames, including hyphens. Successful files can stay cached for seven days. Give a replacement file a new name if visitors need to see it immediately.

## Optional settings

Start with the single secret above. Add settings only as you need them. [See the examples](.env.example). Keep real values out of Git.

| Goal | Setting |
| --- | --- |
| Limit which websites can embed media | Set `ALLOWED_DOMAINS` to hostnames separated by commas, without `https://`. Test from a page on your site. |
| Resize images | Set `MAX_WIDTH` in pixels and `IMAGE_QUALITY` from 1 to 100. Image transformations depend on your Cloudflare setup. |
| Remove a folder from incoming paths | `CDN_PREFIX=/media` maps `/media/lake.jpg` to `/lake.jpg`. It leaves `/media-hd/lake.jpg` alone. |
| Display media on its own page | Set `USE_MEDIA_WRAPPER=true` to show a viewer for direct visits. |
| Ask search engines to skip media | Set `BLOCK_MEDIA_INDEXING=true`. |
| Customize errors | Set `SITE_NAME`, `SITE_URL`, `ERROR_TITLE` or `ERROR_MESSAGE`. |

Media filters discourage unwanted embedding. They cannot prevent copying or make downloads private. Direct storage links remain accessible.

<details>
<summary>Signed media links for developers</summary>

Enable `REQUIRE_SIGNED_URLS=true` only after your server can generate the links. Store `SIGNING_SECRET` as a separate secret. Never put it in browser code.

Sign the pathname and sorted query string including `exp` (expiry in Unix seconds) and excluding `sig`. Use HMAC-SHA256 and append its hexadecimal digest as `sig`. For example, the input could be `/images/photo.jpg?exp=1893456000&w=1200`. These links apply to images and videos.

</details>

<details>
<summary>Downloads and application updates</summary>

Downloads can resume when storage supports a single byte range. Supported extensions are ZIP, DMG, PKG, APK, MSI, EXE, AppImage, DEB, RPM and TAR.GZ. Requests for multiple ranges on these files return HTTP 400.

For application updates, upload a signed file with a unique name. Verify the download before publishing the feed that points to it. Your updater handles signing and installation.

The Worker reads `appcast.xml`, `appcast-*.xml`, `latest.yml` and `latest-*.yml` directly from storage on each request. Other filenames use normal caching.

</details>

## Troubleshooting

| What you see | First thing to check |
| --- | --- |
| `npm` is missing | Install Node.js, then reopen the terminal. |
| `package.json` is missing | Open the unzipped folder that contains that file. |
| No public URL | Check that the custom domain is active on the correct Worker. |
| 404 or 502 | Open the original file link. Check spelling, capitalization and the storage address. |
| 403 on a photo | Try `test.txt` first. Media rules may block a direct visit. |
| Old image or file | Use a new filename and update the link on your site. |
| Demo missing | From the source folder, run `npm run demo` with Node.js 22 or 24. |

## Development

Run `npm test` to check the Worker locally. Run `npm run demo` after changing the Worker, sample files or template. Include the updated `dist/demo.html` in your changes.

By [Slym B.](https://github.com/slymb) · [Bluesky](https://bsky.app/profile/slymb.fr) · [LinkedIn](https://linkedin.com/in/slym)

[Report a problem](https://github.com/slymb/public-cdn-worker/issues) · [Sponsor](https://github.com/sponsors/slymb) · [Buy Me a Coffee](https://buymeacoffee.com/slym) · [Apache 2.0](./LICENSE)
