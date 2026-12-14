const maxExportBytes = 2 * 1024 * 1024;

export function setupExportInput(form, sources, preview) {
  const { file, text } = form.elements;
  const label = form.querySelector("label");
  const status = form.querySelector("[role=status]");
  let selected;
  let revision = 0;

  function close() {
    revision++;
    selected = undefined;
    form.hidden = true;
    form.reset();
    status.textContent = "";
  }

  for (const source of sources) {
    source.open.addEventListener("click", () => {
      close();
      selected = source;
      label.firstChild.textContent = "Paste " + source.label + " export";
      form.hidden = false;
      text.focus();
    });
  }

  async function readExport(input) {
    if (!selected) return;
    const source = selected;
    const version = ++revision;
    const current = () => version === revision;
    status.textContent = "";
    try {
      const accepted = await preview(source, async () => {
        const size = typeof input === "string" ? new Blob([input]).size : input.size;
        if (size > maxExportBytes) throw Error("Use an export no larger than 2 MB.");
        return (typeof input === "string" ? input : await input.text()).replace(/^\uFEFF/, "").trim();
      }, current);
      if (current() && accepted) close();
    } catch (error) {
      if (current()) status.textContent = error.message;
    }
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    void readExport(text.value);
  });
  form.querySelector("[data-upload-export]").addEventListener("click", () => file.click());
  file.addEventListener("change", () => {
    const [input] = file.files;
    file.value = "";
    if (input) void readExport(input);
  });
  form.querySelector("[data-cancel-export]").addEventListener("click", () => {
    const trigger = selected?.open;
    close();
    trigger?.focus();
  });
  return close;
}
