# Lingyue07 · Lunar Veil

A bilingual personal site with an interactive long-tailed fish. Move the pointer or touch the water to guide the fish. Keyboard users can focus the water and use the arrow keys. The scene supports pausing and reduced motion.

## Local development

With Node 24 and Yarn 4, run `yarn install --immutable` followed by `yarn dev`. Run `yarn build` for the static site in `dist/`, or `yarn preview` to serve that build locally.

## Publishing

Select **GitHub Actions** under **Settings → Pages** in the repository. The included workflow builds and publishes changes pushed to `main`. The English site starts at `/` and the Chinese site at `/zh/`.
