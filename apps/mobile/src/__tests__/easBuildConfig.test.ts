import fs from "node:fs";
import path from "node:path";
import type { ExpoConfig } from "expo/config";
import { buildConfig, releaseApiUrl } from "../../app.config";

const mobileDir = path.resolve(__dirname, "../..");

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

function readJson(file: string): JsonObject {
  return JSON.parse(fs.readFileSync(path.join(mobileDir, file), "utf8")) as JsonObject;
}

function objectAt(value: Json | undefined, ...keys: string[]): JsonObject {
  let current: Json | undefined = value;
  for (const key of keys) {
    if (current === null || typeof current !== "object" || Array.isArray(current)) {
      throw new Error(`missing object at ${keys.join(".")}`);
    }
    current = current[key];
  }
  if (current === null || current === undefined || typeof current !== "object" || Array.isArray(current)) {
    throw new Error(`missing object at ${keys.join(".")}`);
  }
  return current;
}

/** Every key and string value anywhere in the document, with its path. */
function entries(value: Json, prefix = ""): { path: string; key: string; value: Json }[] {
  if (value === null || typeof value !== "object") return [];
  const pairs = Array.isArray(value)
    ? value.map((item, index) => [String(index), item] as const)
    : Object.entries(value);
  return pairs.flatMap(([key, item]) => [
    { path: `${prefix}${key}`, key, value: item },
    ...entries(item, `${prefix}${key}.`),
  ]);
}

describe("EAS build configuration (eas.json)", () => {
  const eas = readJson("eas.json");

  it("defines signed Android and iOS production builds whose credentials live on EAS", () => {
    const production = objectAt(eas, "build", "production");
    expect(production.environment).toBe("production");
    expect(production.distribution).toBe("store");
    expect(production.autoIncrement).toBe(true);

    const android = objectAt(production, "android");
    expect(android.buildType).toBe("app-bundle");
    expect(android.credentialsSource).toBe("remote");

    const ios = objectAt(production, "ios");
    expect(ios.credentialsSource).toBe("remote");
  });

  it("keeps internal test builds signed through EAS as well", () => {
    const preview = objectAt(eas, "build", "preview");
    expect(preview.environment).toBe("preview");
    expect(preview.distribution).toBe("internal");
    expect(objectAt(preview, "android").credentialsSource).toBe("remote");
    expect(objectAt(preview, "ios").credentialsSource).toBe("remote");
  });

  it("lets EAS own the build numbers", () => {
    expect(objectAt(eas, "cli").appVersionSource).toBe("remote");
  });

  it("has store submission profiles without any key files or passwords", () => {
    const submit = objectAt(eas, "submit", "production");
    expect(objectAt(submit, "android").track).toBe("internal");
    expect(objectAt(submit, "ios")).toBeDefined();
  });

  it("contains no signing keys, key paths, passwords or API URLs", () => {
    const forbiddenKeys = /keystore|password|serviceAccountKeyPath|ascApiKeyPath|ascApiKeyId|appleId|p8|p12|provisioningProfile|distributionCertificate|EXPO_PUBLIC_API_URL|env$/i;
    const forbiddenValues = /BEGIN [A-Z ]*PRIVATE KEY|\.jks$|\.keystore$|\.p8$|\.p12$|\.mobileprovision$|https?:\/\//i;
    for (const entry of entries(eas)) {
      expect({ path: entry.path, forbiddenKey: forbiddenKeys.test(entry.key) }).toEqual({
        path: entry.path,
        forbiddenKey: false,
      });
      if (typeof entry.value === "string") {
        expect({ path: entry.path, forbiddenValue: forbiddenValues.test(entry.value) }).toEqual({
          path: entry.path,
          forbiddenValue: false,
        });
      }
    }
  });

  it("has no local credentials file next to it, and git ignores signing files", () => {
    expect(fs.existsSync(path.join(mobileDir, "credentials.json"))).toBe(false);
    const gitignore = fs.readFileSync(path.join(mobileDir, "../../.gitignore"), "utf8").split(/\r?\n/);
    for (const pattern of ["credentials.json", "*.jks", "*.keystore", "*.p8", "*.p12", "*.mobileprovision"]) {
      expect(gitignore).toContain(pattern);
    }
  });
});

describe("app identifiers (app.json)", () => {
  it("names the Android package and iOS bundle", () => {
    const expo = objectAt(readJson("app.json"), "expo");
    expect(objectAt(expo, "android").package).toBe("app.ekipa.mobile");
    expect(objectAt(expo, "ios").bundleIdentifier).toBe("app.ekipa.mobile");
    expect(typeof expo.version).toBe("string");
  });
});

describe("API address per build environment (app.config.ts)", () => {
  const base: ExpoConfig = { name: "EKIPA", slug: "ekipa" };

  it("refuses a production or preview build without an https API address", () => {
    for (const profile of ["production", "preview"]) {
      expect(() => releaseApiUrl({ EAS_BUILD_PROFILE: profile })).toThrow(/EXPO_PUBLIC_API_URL is not set/);
      expect(() => releaseApiUrl({ EAS_BUILD_PROFILE: profile, EXPO_PUBLIC_API_URL: "http://api.example.test" })).toThrow(
        /https/,
      );
      expect(() =>
        releaseApiUrl({ EAS_BUILD_PROFILE: profile, EXPO_PUBLIC_API_URL: "https://localhost:8080" }),
      ).toThrow(/public https/);
      expect(() => releaseApiUrl({ EAS_BUILD_PROFILE: profile, EXPO_PUBLIC_API_URL: "not a url" })).toThrow(
        /not a valid address/,
      );
    }
  });

  it("accepts an https API address for release builds", () => {
    expect(
      releaseApiUrl({ EAS_BUILD_PROFILE: "production", EXPO_PUBLIC_API_URL: "https://api.example.test/" }),
    ).toBe("https://api.example.test");
  });

  it("leaves local development and exports alone", () => {
    expect(releaseApiUrl({})).toBeUndefined();
    expect(releaseApiUrl({ EXPO_PUBLIC_API_URL: "http://192.168.1.20:8080" })).toBe("http://192.168.1.20:8080");
    expect(buildConfig(base, {})).toEqual(base);
  });

  it("takes the EAS project id from the environment", () => {
    expect(buildConfig(base, { EAS_PROJECT_ID: "project-id-from-eas" }).extra).toEqual({
      eas: { projectId: "project-id-from-eas" },
    });
  });
});
