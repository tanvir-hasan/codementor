import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Recovery callbacks carry one-time hashes; auth actions carry passwords.
  // Next 16 development logging otherwise includes request URLs/action args.
  logging: {
    incomingRequests: { ignore: [/^\/auth\/confirm(?:[/?]|$)/] },
    serverFunctions: false,
  },
  // This development environment blocks build-worker child processes.
  // Keep Next's type checking and prerendering enabled using bounded threads.
  experimental: {
    workerThreads: true,
    cpus: 2,
    useTypeScriptCli: false,
  },
};

export default nextConfig;
