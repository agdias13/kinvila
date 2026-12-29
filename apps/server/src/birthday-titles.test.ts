import { describe, expect, it } from "vitest";
import { birthdayName, isBirthdayCalendar, sameBirthday } from "./birthday-titles.ts";

describe("birthdayName", () => {
  it.each([
    ["Ana's birthday", "Ana"],
    ["Ana’s 35th Birthday", "Ana"],
    ["James' Birthday", "James"],
    ["Birthday: Ana Silva", "Ana Silva"],
    ["Happy Birthday Ana!", "Ana"],
    ["Birthday of Ana", "Ana"],
    ["Leo bday", "Leo"],
    ["Aniversário da Ana", "Ana"],
    ["Aniversário de João Pedro", "João Pedro"],
    ["ANIVERSARIO DO LÉO", "LÉO"],
    ["Aniversário Vó Maria (80 anos)", "Vó Maria"],
    ["Aniversário de 80 anos da Vó", "da Vó"],
    ["Niver Ana", "Ana"],
    ["Ana - Aniversário", "Ana"],
    ["🎂 Ana", "Ana"],
    ["Ana dos Santos 🎂", "Ana dos Santos"],
  ])("reads %s", (title, name) => {
    // A little word left at the front is not part of the name.
    expect(birthdayName(title)).toBe(name.replace(/^da /, ""));
  });

  it.each(["Dentist", "Birthday", "Ana's birthday party", "Festa de aniversário da Ana", "Aniversário de casamento", "Wedding anniversary", "Buy gift for Ana's birthday", "Universidade", "Daniver"])(
    "leaves %s out",
    (title) => expect(birthdayName(title)).toBeNull(),
  );

  it("takes a bare name from a calendar kept for birthdays", () => {
    expect(isBirthdayCalendar("Birthdays")).toBe(true);
    expect(isBirthdayCalendar("Aniversários")).toBe(true);
    expect(isBirthdayCalendar("Family")).toBe(false);
    expect(birthdayName("Ana Silva", true)).toBe("Ana Silva");
    expect(birthdayName("Ana Silva")).toBeNull();
  });
});

it("knows the same person's birthday under a longer name, and tells others apart", () => {
  const ana = { name: "Ana", month: 5, day: 2 };
  expect(sameBirthday(ana, { name: "ANA Silva", month: 5, day: 2 })).toBe(true);
  expect(sameBirthday({ ...ana, name: "João" }, { ...ana, name: "Joao" })).toBe(true);
  expect(sameBirthday(ana, { name: "Anabela", month: 5, day: 2 })).toBe(false);
  expect(sameBirthday(ana, { ...ana, day: 3 })).toBe(false);
});
