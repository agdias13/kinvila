/**
 * Reading whose birthday a calendar event is from its title, in English and
 * Portuguese: "Ana's 5th birthday", "Birthday: Ana", "Aniversário da Ana",
 * "Niver Ana", "🎂 Ana".
 */

const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const WORD = String.raw`(?:birthday|b-?day|anivers[aá]rio|anivers[aá]rios|niver|aniver)`;
const SAYS_BIRTHDAY = new RegExp(String.raw`(?<!\p{L})${WORD}(?!\p{L})|[🎂🎈]`, "iu");

/** Titles that mention a birthday, or an "aniversário", and are about something else: a party, a chore, a wedding. */
const SOMETHING_ELSE =
  /(?<!\p{L})(party|dinner|lunch|brunch|gift|gifts|present|presents|buy|cake|plan|card|festa|festinha|jantar|almoco|presente|presentes|comprar|bolo|casamento|namoro|noivado|bodas|empresa|anniversary|wedding)(?!\p{L})/u;

/** Whether a calendar is kept for birthdays, going by its name. */
export function isBirthdayCalendar(name: string): boolean {
  return new RegExp(String.raw`(?<!\p{L})(?:birthdays?|b-?days?|anivers[aá]rios?|nivers?)(?!\p{L})`, "iu").test(name.normalize("NFC"));
}

/** Whose birthday a title announces, or null when it does not. `any` is for calendars kept for birthdays, where a title may be only a name. */
export function birthdayName(title: string, any = false): string | null {
  const text = title.normalize("NFC").replace(/[\u2018\u2019\u00b4`]/g, "'").trim();
  if (SOMETHING_ELSE.test(plain(text))) return null;
  if (!any && !SAYS_BIRTHDAY.test(text)) return null;
  const name = text
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, " ")
    // An age says nothing about whose it is: "5th", "(35)", "35 anos", "turns 5".
    .replace(/\(\s*\d+[^)]*\)/g, " ")
    .replace(/(?<!\p{L})(?:turns|turning|faz|completa)\s+\d+(?:\s+(?:years?(?:\s+old)?|anos))?/giu, " ")
    .replace(/(?<![\p{L}\d])\d+\s*(?:st|nd|rd|th|º|ª|°|anos|years?(?:\s+old)?)(?!\p{L})/giu, " ")
    .replace(new RegExp(String.raw`(?<!\p{L})(?:happy|feliz)(?=\s+${WORD}(?!\p{L}))`, "giu"), " ")
    // "Aniversário da Ana": the little word goes with it. "Ana's birthday": so does the 's.
    .replace(new RegExp(String.raw`(?<!\p{L})${WORD}\s+(?:de|da|do|das|dos|of|for)(?!\p{L})`, "giu"), " ")
    .replace(new RegExp(String.raw`(?:'s|(?<=s)')?\s*(?<!\p{L})${WORD}(?!\p{L})`, "giu"), " ")
    .replace(/'s?(?=\s*$)/i, " ")
    .replace(/\s+/g, " ")
    .replace(/^\s*(?:de|da|do|of|for)\s+(?=\p{L})/iu, "")
    .replace(/^[\s\-–—:,.!|/]+|[\s\-–—:,!|/]+$/g, "")
    .trim();
  return /\p{L}/u.test(name) ? name : null;
}

interface Named {
  name: string;
  month: number;
  day: number;
}

/** Whether two birthdays are the same person's: the same day, and one name is the other or its beginning ("Ana" and "Ana Silva"). */
export function sameBirthday(a: Named, b: Named): boolean {
  if (a.month !== b.month || a.day !== b.day) return false;
  const [one, two] = [plain(a.name).trim(), plain(b.name).trim()];
  return one === two || one.startsWith(`${two} `) || two.startsWith(`${one} `);
}
