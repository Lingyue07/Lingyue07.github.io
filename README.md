# Linguyue Zhou

Bilingual personal homepage for Linguyue Zhou, hosted at [lingyue07.github.io](https://lingyue07.github.io/). The home page includes an interactive 3D fish. Move the pointer or touch the water to guide it. When the water has keyboard focus, use the arrow keys to steer. The scene supports pausing and reduced motion.

## Local development

With Node 24 and Yarn 4, run `yarn install --immutable` followed by `yarn dev`. Run `yarn build` for the static site in `dist/`, or `yarn preview` to serve that build locally.

## Publishing

The GitHub Actions workflow builds and publishes changes pushed to `main`. The English homepage starts at `/` and the Chinese homepage at `/zh/`.
