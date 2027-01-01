import type http from 'http';

export const DEFAULT_PORT: number;
export const DEFAULT_PUBLIC_DIR: string;

export function isAllowedHost(hostHeader: string | undefined, port?: number): boolean;

export interface SafeFileResolution {
  status: number;
  filePath?: string;
  size?: number;
  reason?: string;
}

export function resolveSafeFilePath(
  rawUrl: string,
  publicDir?: string
): Promise<SafeFileResolution>;

export function createAppServer(options?: {
  publicDir?: string;
  port?: number;
}): http.Server;
