const key = "755.campus.student.v1";

export function chosenStudent() {
  try {
    const fromLink = new URLSearchParams(globalThis.location?.search).get(
      "student",
    );
    if (fromLink === "male" || fromLink === "female") return fromLink;
    return globalThis.localStorage?.getItem(key) === "female"
      ? "female"
      : "male";
  } catch {
    return "male";
  }
}

export function chooseStudent(sex) {
  const selected = sex === "female" ? "female" : "male";
  try {
    globalThis.localStorage?.setItem(key, selected);
    const url = new URL(globalThis.location.href);
    if (url.searchParams.has("student")) {
      url.searchParams.set("student", selected);
      globalThis.history.replaceState(globalThis.history.state, "", url);
    }
  } catch {
    /* The current play session still carries its selected student. */
  }
  return selected;
}
