# Instagram profile photo (@pitwall.dash)

`pitwall-profile-1080.png` is the profile photo set on 6 December 2026. It is drawn from `profile.svg`: the logo bars from `public/icons/icon.svg` on a background that fills the whole square, because Instagram crops the photo to a circle and the app icon's rounded square showed as a separate block inside it.

To change it, edit `profile.svg`, then redraw the PNG from the repository root:

```bash
node instagram/profile/render.cjs
```
