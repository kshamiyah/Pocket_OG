# PocketSuite: iOS and TestFlight

The ward board app is Capacitor-ready (`capacitor.config.json`). Run these steps on a Mac with Xcode, from the repo root, with an active **Apple Developer** account (`com.drshamiyah.pocketsuite`).

Prerequisites:

- Xcode (Mac App Store) and `xcode-select --install` if prompted
- CocoaPods: `brew install cocoapods` or `sudo gem install cocoapods`
- `npm install` at the repo root

## 1. Generate or refresh the iOS project

```bash
npm run cap:sync -w apps/ward-manager
```

First time only, if `ios/` is missing:

```bash
npm run cap:add:ios -w apps/ward-manager
npm run cap:sync -w apps/ward-manager
```

Bundle ID is **`com.drshamiyah.pocketsuite`**. Display name **PocketSuite**.

## 2. App Store Connect (one-time)

The bundle ID is usually registered automatically. You still need an **app record** once (API upload keys often cannot create apps via API):

1. [App Store Connect](https://appstoreconnect.apple.com) → **Apps** → **+** → **New App**.
2. Platform **iOS**, name **PocketSuite**, bundle ID **com.drshamiyah.pocketsuite**, SKU `pocketsuite-ward`.
3. You do not need a full store listing for **TestFlight**; you need the app record and compliance questions.

## Automated build and upload (on this Mac)

```bash
npm run ios:release -w apps/ward-manager   # sync, ensure ASC app, archive, upload
npm run ios:upload -w apps/ward-manager    # upload existing IPA only
```

Requires `~/.appstoreconnect/handover.env` with your App Store Connect API key (same as Handover).

## 3. Xcode signing and Info.plist

Open (Capacitor opens the Xcode project for you):

```bash
npm run cap:open -w apps/ward-manager
```

If you open it manually, use `apps/ward-manager/ios/App/App.xcodeproj`.

- **App** target → **Signing & Capabilities** → Automatically manage signing → your team.
- **General** → Display Name: **PocketSuite**.
- **Info** should already include `ITSAppUsesNonExemptEncryption` = **NO** (no custom encryption).

PocketSuite does not use the camera; no camera usage string is required.

## 4. Run on a device

Plug in an iPhone, choose it in Xcode, **Run**. Test offline (airplane mode): the board is local-only.

## 5. TestFlight

1. In Xcode: **Product** → **Archive** (device must be **Any iOS Device**, not a simulator).
2. **Distribute App** → **App Store Connect** → upload.
3. In App Store Connect → your app → **TestFlight**: wait for processing, answer export compliance if asked (standard HTTPS only → no exempt encryption).
4. Add **Internal** testers (your Apple ID team) or **External** group after beta review.

Build and version numbers follow **ios/App/App.xcodeproj** (Marketing Version / Current Project Version). Bump them before each upload.

## After web changes

```bash
npm run cap:sync -w apps/ward-manager
```

Rebuild or archive in Xcode.

## Icons

`npm run cap:icons -w apps/ward-manager` builds `public/icon-1024.png` from `public/icon-512.png` and copies it into the Xcode asset catalog (also runs as part of `cap:sync`).

Replace `public/icon-512.png` with a final PocketSuite icon when you have one.