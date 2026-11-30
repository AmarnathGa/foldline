const nextConfig = {
  webpack: (config) => {
    config.resolve.alias.canvas = false; // pdf.js optional dependency, not needed in the browser
    return config;
  },
};
export default nextConfig;
