/** @type {import('next').NextConfig} */
// Served from the custom domain craftatlas.david-cells.com at the web root,
// so no basePath/subpath is needed (assets live at /_next, /thumbs, /data).
// If you ever switch back to david-cell.github.io/craftatlas/, set basePath
// and assetPrefix to '/craftatlas' and rebuild.
const isGithubPages = process.env.GITHUB_PAGES === 'true';
const basePath = isGithubPages ? '' : '';
const assetPrefix = isGithubPages ? '' : '';

const nextConfig = {
  reactStrictMode: true,
  output: 'export',
  basePath,
  assetPrefix,
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
};

export default nextConfig;
