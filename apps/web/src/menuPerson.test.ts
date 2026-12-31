import { expect, it } from "vitest";
import { menuPersonOf } from "./menuPerson.ts";

const people = [{ id: "ana" }, { id: "leo" }, { id: "nina" }];

it("puts on the menu whoever was chosen on this device, then whoever is looking, then the first person", () => {
  expect(menuPersonOf(people, "nina", "leo")).toBe("nina");
  expect(menuPersonOf(people, null, "leo")).toBe("leo");
  expect(menuPersonOf(people, "gone", "leo")).toBe("leo");
  expect(menuPersonOf(people, null, undefined)).toBe("ana");
  expect(menuPersonOf(people, null, "gone")).toBe("ana");
  expect(menuPersonOf([], "ana", "leo")).toBeUndefined();
});
