import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * Build-time settings on top of app.json. EAS Build sets EAS_BUILD_PROFILE (development, preview or production)
 * and loads the EAS environment variables of that profile (see eas.json "environment"), including
 * EXPO_PUBLIC_API_URL. Nothing secret lives here: signing keys stay on EAS (credentialsSource "remote").
 * See docs/runbooks/app-store-submission.md.
 */

/** Profiles whose app is handed to real users: they must talk to the live server over HTTPS. */
const RELEASE_PROFILES = new Set(["preview", "production"]);

export type BuildEnvironment = {
  EAS_BUILD_PROFILE?: string;
  EXPO_PUBLIC_API_URL?: string;
  EAS_PROJECT_ID?: string;
};

/**
 * Returns the API address the app is built with. Release builds refuse to build without an https:// address,
 * so a store build can never fall back to http://localhost:8080 (the development default in src/api.ts).
 */
export function releaseApiUrl(env: BuildEnvironment): string | undefined {
  const profile = env.EAS_BUILD_PROFILE;
  const apiUrl = env.EXPO_PUBLIC_API_URL?.trim();
  if (profile === undefined || !RELEASE_PROFILES.has(profile)) {
    return apiUrl || undefined;
  }
  if (!apiUrl) {
    throw new Error(
      `EXPO_PUBLIC_API_URL is not set for the EAS "${profile}" environment. ` +
        `Set it with: eas env:create --environment ${profile} --name EXPO_PUBLIC_API_URL --value https://api.<your-domain>`,
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(apiUrl);
  } catch {
    throw new Error(`EXPO_PUBLIC_API_URL is not a valid address: ${apiUrl}`);
  }
  if (parsed.protocol !== "https:" || ["localhost", "127.0.0.1", "10.0.2.2"].includes(parsed.hostname)) {
    throw new Error(`EXPO_PUBLIC_API_URL must be a public https:// address for "${profile}" builds: ${apiUrl}`);
  }
  return apiUrl.replace(/\/$/, "");
}

export function buildConfig(config: ExpoConfig, env: BuildEnvironment): ExpoConfig {
  releaseApiUrl(env);
  const projectId = env.EAS_PROJECT_ID?.trim();
  if (!projectId) return config;
  // The EAS project id is not secret, but it belongs to the person's Expo account, so it comes from the
  // environment (EAS_PROJECT_ID) instead of being committed.
  return { ...config, extra: { ...config.extra, eas: { ...(config.extra?.eas ?? {}), projectId } } };
}

export default ({ config }: ConfigContext): ExpoConfig =>
  buildConfig(config as ExpoConfig, {
    EAS_BUILD_PROFILE: process.env.EAS_BUILD_PROFILE,
    EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL,
    EAS_PROJECT_ID: process.env.EAS_PROJECT_ID,
  });
