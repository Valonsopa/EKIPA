import { environmentOf } from "../admin-shell";
import { fill } from "../ui";

describe("admin shell helpers", () => {
  it("labels the environment from the host name", () => {
    expect(environmentOf("localhost")).toBe("local");
    expect(environmentOf("admin.ekipa.test")).toBe("local");
    expect(environmentOf("staging.admin.ekipa.app")).toBe("staging");
    expect(environmentOf("admin-staging.ekipa.app")).toBe("staging");
    expect(environmentOf("admin.ekipa.app")).toBe("production");
    // A .dev top-level domain alone is not a test environment.
    expect(environmentOf("admin.ekipa.dev")).toBe("production");
  });

  it("fills {placeholders} and leaves unknown ones", () => {
    expect(fill("Type {name} to confirm", { name: "@driton" })).toBe("Type @driton to confirm");
    expect(fill("Rows {from}–{to}", { from: 1 })).toBe("Rows 1–{to}");
  });
});
