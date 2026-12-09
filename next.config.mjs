// Static export retained (no server, no authentication). trailingSlash gives each route its own
// folder (athletes/index.html) so any static host serves deep links and refreshes.
const config = { output: 'export', images: { unoptimized: true }, trailingSlash: true };
export default config;
