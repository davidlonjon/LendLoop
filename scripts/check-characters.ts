// Fails if a file tracked by git holds a character that is invisible in an
// editor and in a review: a control character other than tab, line feed and
// carriage return, or one that reverses or isolates the direction of the text
// after it. Such characters can make code read differently from what it does.
// Where one is needed, write it as an escape, such as \u202E.
// Runs with Node 22.18+ (built-in TypeScript support), no dependencies.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/gu;
// Images and fonts: their bytes aren't text.
const BINARY = /\.(png|jpe?g|webp|gif|ico|woff2?)$/i;

/** "file:line:column: U+202E" for each hidden character in the text. */
export function hiddenCharacters(file: string, text: string): string[] {
  const found: string[] = [];
  text.split("\n").forEach((line, index) => {
    for (const match of line.matchAll(HIDDEN)) {
      const code = match[0].codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
      found.push(`${file}:${index + 1}:${match.index + 1}: U+${code}`);
    }
  });
  return found;
}

/** Every text file git tracks under root, checked. */
export function checkCharacters(root: string): { errors: string[]; summary: string } {
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" })
    .split("\0")
    // A file deleted but not yet committed is still listed.
    .filter((file) => file !== "" && !BINARY.test(file) && existsSync(join(root, file)));
  const errors = files.flatMap((file) =>
    hiddenCharacters(file, readFileSync(join(root, file), "utf8")),
  );
  return { errors, summary: `PASS: ${files.length} files, no hidden characters.` };
}

function main(): number {
  const { errors, summary } = checkCharacters(fileURLToPath(new URL("..", import.meta.url)));
  if (errors.length) {
    console.error("Hidden characters found (write them as escapes, such as \\u202E):");
    for (const error of errors) console.error("- " + error);
    return 1;
  }
  console.log(summary);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exit(main());
}
