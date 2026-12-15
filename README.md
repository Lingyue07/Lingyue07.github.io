# Linguyue Zhou

Bilingual personal homepage for Linguyue Zhou, hosted at [lingyue07.github.io](https://lingyue07.github.io/). A circular moon window frames a sunlit or starry lake. Tap the lake, click the sky, or use the arrow keys or Enter while the lake is focused. The fish lights a lantern, then stays nearby and gently fans its tail. Pause the animation with the control below the window. With reduced motion enabled, lanterns light immediately.

The earlier versions are preserved on [archive/lunar-veil](https://github.com/Lingyue07/Lingyue07.github.io/tree/archive/lunar-veil) and [archive/3d-fish](https://github.com/Lingyue07/Lingyue07.github.io/tree/archive/3d-fish).

## Local development

With Node 24 and Yarn 4, run `yarn install --immutable` followed by `yarn dev`. Run `yarn build` for the static site in `dist/`, or `yarn preview` to serve that build locally.

## Publishing

The GitHub Actions workflow builds and publishes changes pushed to `main`. The English homepage starts at `/` and the Chinese homepage at `/zh/`.
